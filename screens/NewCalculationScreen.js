import React, { useState, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, Modal, Alert, StyleSheet,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { createRecord } from '../services/recordService';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

// ─── CONSTANTS ───
const MIN_ROWS = 7;

const UNIT_OPTIONS = [
  { value: 'inches', label: 'In' },
  { value: 'feet',   label: 'Ft' },
  { value: 'mm',     label: 'Mm' },
  { value: 'soot',   label: 'St' },
];

const convertToInches = (value, unit) => {
  if (!value || isNaN(Number(value))) return 0;
  const n = parseFloat(value);
  switch (unit) {
    case 'feet': return n * 12;
    case 'mm':   return n / 25.4;
    case 'soot': return n / 8;
    default:     return n;
  }
};

const calcCFT = (l, w, h, lu, wu, hu) => {
  if (!l || !w || !h) return 0;
  return (convertToInches(l, lu) * convertToInches(w, wu) * convertToInches(h, hu)) / 1728;
};

const formatINR = (num) => {
  if (num === null || num === undefined || isNaN(num)) return '0.00';
  return Number(num).toFixed(2);
};

const createDefaultRows = () =>
  Array(MIN_ROWS).fill(null).map((_, i) => ({
    id: Date.now() + i,
    itemName: '', length: '', width: '', height: '',
    lengthUnit: 'inches', widthUnit: 'inches', heightUnit: 'inches',
    quantity: '', pricePerCft: '',
  }));

export default function NewCalculationScreen({ navigation }) {
  const { currentUser } = useAuth();

  const today = new Date().toLocaleDateString('en-GB');
  const [invoiceNumber, setInvoiceNumber] = useState(`INV-${Date.now().toString().slice(-6)}`);
  const [invoiceDate, setInvoiceDate]     = useState(today);
  const [soldToName, setSoldToName]       = useState('');
  const [soldByName, setSoldByName]       = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [description, setDescription]     = useState('');

  // GST: % + manual override
  const [gstPercent, setGstPercent]     = useState('');
  const [gstManualAmt, setGstManualAmt] = useState('');

  // Rows
  const [rows, setRows] = useState(createDefaultRows());

  // Additional charges with plus/minus type
  const [additionalCharges, setAdditionalCharges] = useState([
    { id: Date.now() + 900, label: '', amount: '', type: 'plus' },
    { id: Date.now() + 901, label: '', amount: '', type: 'minus' },
  ]);

  // Unit modal
  const [showUnitModal, setShowUnitModal] = useState(false);
  const [unitTarget, setUnitTarget]       = useState({ row: -1, field: '' });

  // ─── CALCULATED TOTALS ───
  const totals = useCallback(() => {
    let totalCFT = 0, totalTCFT = 0, subtotal = 0;

    rows.forEach((row) => {
      if (row.length && row.width && row.height) {
        const cft      = calcCFT(row.length, row.width, row.height, row.lengthUnit, row.widthUnit, row.heightUnit);
        const qty      = (row.quantity === '' || row.quantity === null || row.quantity === undefined) ? 1 : (parseFloat(row.quantity) || 0);
        const rate     = parseFloat(row.pricePerCft) || 0;
        const totalCft = cft * qty;
        totalCFT  += cft;
        totalTCFT += totalCft;
        subtotal  += totalCft * rate;
      }
    });

    const misc = additionalCharges.reduce((sum, ch) => {
      const a = parseFloat(ch.amount) || 0;
      return ch.type === 'minus' ? sum - a : sum + a;
    }, 0);

    const gstValue    = parseFloat(gstPercent) || 0;
    const gstAmtCalc  = subtotal * (gstValue / 100);
    const gstAmt      = gstManualAmt !== '' ? (parseFloat(gstManualAmt) || 0) : gstAmtCalc;
    const grandTotal  = subtotal + gstAmt + misc;

    return { totalCFT, totalTCFT, subtotal, misc, gstAmt, gstAmtCalc, grandTotal };
  }, [rows, gstPercent, gstManualAmt, additionalCharges]);

  const t = totals();

  // ─── ROW ACTIONS ───
  const addRow = () => {
    const last = rows[rows.length - 1];
    setRows([...rows, {
      id: Date.now(), itemName: '', length: '', width: '', height: '',
      lengthUnit: last?.lengthUnit || 'inches',
      widthUnit:  last?.widthUnit  || 'inches',
      heightUnit: last?.heightUnit || 'inches',
      quantity: '', pricePerCft: '',
    }]);
  };

  const updateRow = (index, field, value) => {
    const n = [...rows]; n[index] = { ...n[index], [field]: value }; setRows(n);
  };

  const copyRow = (index) => {
    const n = [...rows];
    n.splice(index + 1, 0, { ...rows[index], id: Date.now() });
    setRows(n);
  };

  const deleteRow = (index) => {
    if (rows.length === 1) { Alert.alert('Cannot Delete', 'At least one row is required.'); return; }
    Alert.alert('Delete Row', 'Delete this row?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => setRows(rows.filter((_, i) => i !== index)) },
    ]);
  };

  // ─── CHARGE ACTIONS ───
  const addCharge = () =>
    setAdditionalCharges([...additionalCharges, { id: Date.now(), label: '', amount: '', type: 'plus' }]);

  const updateCharge = (index, field, value) => {
    const n = [...additionalCharges]; n[index] = { ...n[index], [field]: value }; setAdditionalCharges(n);
  };

  const removeCharge = (index) => setAdditionalCharges(prev => prev.filter((_, i) => i !== index));

  // ─── UNIT MODAL ───
  const openUnitSelector = (rowIndex, field) => {
    setUnitTarget({ row: rowIndex, field }); setShowUnitModal(true);
  };
  const selectUnit = (unitValue) => {
    updateRow(unitTarget.row, unitTarget.field, unitValue); setShowUnitModal(false);
  };

  // ─── SAVE RECORD ───
  const saveRecord = async () => {
    if (!soldToName.trim()) { Alert.alert('Error', 'Please enter Sold To Name'); return; }
    try {
      const data = {
        invoiceNumber, date: invoiceDate,
        soldToName: soldToName.trim(), buyerName: soldToName.trim(),
        soldByName: soldByName.trim(),
        vehicleNumber: vehicleNumber.trim(), description: description.trim(),
        gst: parseFloat(gstPercent) || 0,
        gstManualAmt: gstManualAmt !== '' ? parseFloat(gstManualAmt) || 0 : null,
        rows: [...rows], additionalCharges: [...additionalCharges], totals: t,
      };
      await createRecord(currentUser.uid, data);
      Alert.alert('Success', 'Record saved!');
      navigation.navigate('Records');
    } catch (e) {
      Alert.alert('Error', 'Failed to save record');
    }
  };

  // ─── BUILD HTML FOR PDF (matches web app format) ───
  const buildHTML = () => {
    const san = (s) => String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    const fmt = (num) => {
      if (num === null || num === undefined || isNaN(Number(num))) return '0.00';
      const n = Math.abs(Number(num)); const neg = Number(num) < 0;
      const [ip, dp] = n.toFixed(2).split('.');
      const fi = ip.length > 3 ? ip.slice(0,-3).replace(/\B(?=(\d{2})+(?!\d))/g,',') + ',' + ip.slice(-3) : ip;
      return (neg ? '-' : '') + fi + '.' + dp;
    };
    const getUL = (u) => UNIT_OPTIONS.find(x => x.value === u)?.label || 'In';

    let rowsHTML = ''; let grandTCFT = 0, grandAmt = 0, rowNum = 0;
    rows.forEach((row) => {
      const l = parseFloat(row.length)||0, w = parseFloat(row.width)||0, h = parseFloat(row.height)||0;
      if (l>0 && w>0 && h>0) {
        rowNum++;
        const cft = calcCFT(row.length, row.width, row.height, row.lengthUnit, row.widthUnit, row.heightUnit);
        const qty = (row.quantity===''||row.quantity===null||row.quantity===undefined) ? 1 : (parseFloat(row.quantity)||0);
        const rate = parseFloat(row.pricePerCft)||0;
        const tcft = cft * qty, amt = tcft * rate;
        grandTCFT += tcft; grandAmt += amt;
        rowsHTML += `<tr>
          <td class="tc c">${rowNum}</td>
          <td class="tc l">${san(row.itemName || 'Item '+rowNum)}</td>
          <td class="tc c">${row.length} ${getUL(row.lengthUnit)}</td>
          <td class="tc c">${row.width} ${getUL(row.widthUnit)}</td>
          <td class="tc c">${row.height} ${getUL(row.heightUnit)}</td>
          <td class="tc c">${cft.toFixed(3)}</td>
          <td class="tc c">${qty}</td>
          <td class="tc c b">${tcft.toFixed(3)}</td>
          <td class="tc r">₹${fmt(rate)}</td>
          <td class="tc r b hl">₹${fmt(amt)}</td>
        </tr>`;
      }
    });
    if (rowNum === 0) rowsHTML = '<tr><td colspan="10" class="empty">No items added</td></tr>';

    let chargesHtml = '';
    additionalCharges.forEach((ch) => {
      const a = parseFloat(ch.amount)||0;
      if (a > 0) chargesHtml += `<div class="ch-item"><span class="ch-label">${san(ch.label||'Charge')}</span><span class="ch-amt ${ch.type==='minus'?'ded':'add'}">${ch.type==='minus'?'−':'+'} ₹${fmt(a)}</span></div>`;
    });

    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Invoice - ${san(soldToName||'Customer')}</title>
<style>
  @page{margin:0;size:A4 portrait}*{margin:0;padding:0;box-sizing:border-box}
  body{font-family:'Segoe UI',Arial,sans-serif;font-size:11px;color:#111827;background:#FFF9FA;padding:25px;line-height:1.5}
  .hdr{text-align:center;padding:26px 0;margin-bottom:24px;background:#DCF0C3;border-radius:8px;border:1px solid #A8D080}
  .hdr h1{font-size:30px;font-weight:800;letter-spacing:5px;margin-bottom:4px;color:#1E5C0A}
  .hdr p{font-size:11px;color:#6B7280;letter-spacing:1px}
  .info-c{display:flex;justify-content:space-between;margin-bottom:22px;gap:18px}
  .info-b{flex:1;border:1px solid #E5E7EB;border-radius:8px;padding:14px;background:#fff}
  .info-t{font-weight:700;font-size:11px;text-transform:uppercase;color:#6B7280;border-bottom:1.5px solid #E5E7EB;padding-bottom:7px;margin-bottom:10px;letter-spacing:.8px}
  .info-r{display:flex;padding:5px 0;border-bottom:1px dashed #E5E7EB}
  .info-r:last-child{border-bottom:none}
  .info-l{width:90px;font-weight:600;color:#6B7280;font-size:11px}
  .info-v{flex:1;color:#111827;font-weight:500;font-size:11px}
  .info-v.b{font-weight:700}
  .s-title{font-weight:700;font-size:13px;color:#374151;margin-bottom:10px;text-transform:uppercase;letter-spacing:.8px;padding-bottom:5px;border-bottom:2px solid #374151;display:inline-block}
  .tbl{width:100%;border-collapse:collapse;margin-bottom:22px}
  .tbl th{background:#DCF0C3;color:#1E5C0A;padding:11px 6px;text-align:center;font-size:10px;text-transform:uppercase;font-weight:700;letter-spacing:.5px;border-bottom:2px solid #A8D080}
  .tc{border:1px solid #E5E7EB;padding:9px 6px;font-size:11px}
  .tc.c{text-align:center}.tc.l{text-align:left;padding-left:10px}.tc.r{text-align:right;padding-right:10px}
  .tc.b{font-weight:700}.tc.hl{background:#fff;color:#111827;font-weight:700}
  .tbl tr:nth-child(even) td{background:#FFF9FA}
  .t-row td{background:#DCF0C3!important;font-weight:700;color:#1E5C0A;padding:11px 6px;font-size:12px;border-top:2px solid #A8D080}
  .empty{text-align:center;padding:36px;color:#6B7280;font-style:italic;border:1px solid #E5E7EB}
  .pay-c{margin-top:28px;page-break-inside:avoid}
  .pay-b{border:1px solid #E5E7EB;border-radius:8px;overflow:hidden}
  .pay-h{background:#fff;color:#111827;padding:14px 20px;text-align:center;border-bottom:1px solid #E5E7EB}
  .pay-h h2{font-size:14px;font-weight:700;letter-spacing:2px;text-transform:uppercase}
  .pay-bd{padding:18px;background:#fff}
  .pay-r{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px dashed #E5E7EB;font-size:13px}
  .pay-r:last-child{border-bottom:none}
  .pay-l{color:#6B7280;font-weight:500}.pay-v{font-weight:600;color:#111827;font-size:13px}
  .ch-sec{background:#fff;border-radius:6px;padding:13px;margin:12px 0;border:1px solid #E5E7EB}
  .ch-t{font-weight:700;color:#374151;margin-bottom:8px;font-size:11px;text-transform:uppercase;letter-spacing:.5px}
  .ch-item{display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px dashed #E5E7EB;font-size:12px}
  .ch-item:last-child{border-bottom:none}.ch-label{color:#6B7280}.ch-amt{font-weight:600}
  .ch-amt.add{color:#2A7020}.ch-amt.ded{color:#B03030}
  .gt-sec{background:#DCF0C3;margin:0 -18px -18px -18px;padding:22px 28px;display:flex;justify-content:space-between;align-items:center;border-top:2px solid #A8D080}
  .gt-l{color:#2A4A00;font-size:16px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase}
  .gt-v{color:#1E3800;font-size:26px;font-weight:800;letter-spacing:.5px}
  .ftr{margin-top:36px;padding-top:22px;border-top:1px solid #E5E7EB}
  .sig-c{display:flex;justify-content:space-between;margin-top:46px}
  .sig-b{width:30%;text-align:center}
  .sig-l{border-top:1.5px solid #E5E7EB;width:140px;margin:0 auto;padding-top:7px;font-size:11px;color:#6B7280;font-weight:500}
  .ty{text-align:center;margin-top:26px;padding:14px;background:#fff;border-radius:6px;border:1px solid #E5E7EB}
  .ty p{color:#374151;font-weight:700;font-size:13px;letter-spacing:.8px}
  .ty small{color:#6B7280;font-size:10px}
</style></head><body>
<div class="hdr"><h1>INVOICE</h1><p>Tax Invoice / Bill of Supply</p></div>
<div class="info-c">
  <div class="info-b">
    <div class="info-t">Invoice Details</div>
    <div class="info-r"><span class="info-l">Invoice No:</span><span class="info-v b">${san(invoiceNumber)}</span></div>
    <div class="info-r"><span class="info-l">Date:</span><span class="info-v">${san(invoiceDate)}</span></div>
  </div>
  <div class="info-b">
    <div class="info-t">Party Details</div>
    <div class="info-r"><span class="info-l">Buyer:</span><span class="info-v b">${san(soldToName||'Customer')}</span></div>
    <div class="info-r"><span class="info-l">Seller:</span><span class="info-v">${san(soldByName||'N/A')}</span></div>
    ${vehicleNumber ? `<div class="info-r"><span class="info-l">Vehicle No:</span><span class="info-v b">${san(vehicleNumber)}</span></div>` : ''}
    ${description ? `<div class="info-r"><span class="info-l">Description:</span><span class="info-v">${san(description)}</span></div>` : ''}
  </div>
</div>
<div class="s-title">Material Details</div>
<table class="tbl">
  <thead><tr>
    <th style="width:4%">#</th><th style="width:15%;text-align:left">Item Name</th>
    <th style="width:9%">Length</th><th style="width:9%">Width</th><th style="width:9%">Height</th>
    <th style="width:8%">CFT/pc</th><th style="width:7%">Qty</th>
    <th style="width:11%">Total CFT</th><th style="width:12%">Rate</th><th style="width:16%">Amount</th>
  </tr></thead>
  <tbody>
    ${rowsHTML}
    ${rowNum > 0 ? `<tr class="t-row"><td colspan="7" style="text-align:right;padding-right:14px">SUBTOTAL</td><td style="text-align:center">${grandTCFT.toFixed(3)} CFT</td><td></td><td style="text-align:right;padding-right:10px">₹${fmt(grandAmt)}</td></tr>` : ''}
  </tbody>
</table>
<div class="pay-c"><div class="pay-b">
  <div class="pay-h"><h2>Payment Summary</h2></div>
  <div class="pay-bd">
    <div class="pay-r"><span class="pay-l">Subtotal Amount</span><span class="pay-v">₹${fmt(t.subtotal)}</span></div>
    ${(gstPercent||gstManualAmt) && t.gstAmt > 0 ? `<div class="pay-r"><span class="pay-l">GST${gstPercent ? ` @ ${gstPercent}%` : ''}</span><span class="pay-v">₹${fmt(t.gstAmt)}</span></div>` : ''}
    ${chargesHtml ? `<div class="ch-sec"><div class="ch-t">Adjustments</div>${chargesHtml}</div>` : ''}
    ${t.misc !== 0 ? `<div class="pay-r"><span class="pay-l">Net Adjustments</span><span class="pay-v" style="color:${t.misc>=0?'#6B8030':'#D06060'}">${t.misc>=0?'+':''}₹${fmt(t.misc)}</span></div>` : ''}
    <div class="gt-sec"><span class="gt-l">Balance</span><span class="gt-v">₹${fmt(t.grandTotal)}</span></div>
  </div>
</div></div>
<div class="ftr">
  <div class="sig-c">
    <div class="sig-b"><div class="sig-l">Customer Signature</div></div>
    <div class="sig-b"><div class="sig-l">Authorized Signature</div></div>
  </div>
  <div class="ty"><p>Thank You For Your Business!</p><small>This is a computer generated invoice</small></div>
</div>
</body></html>`;
  };

  // ─── PREVIEW PDF ───
  const previewPDF = async () => {
    try {
      const html = buildHTML();
      await Print.printAsync({ html });
    } catch (e) {
      Alert.alert('Error', 'Failed to preview PDF');
    }
  };

  // ─── DOWNLOAD PDF ───
  const downloadPDF = async () => {
    try {
      const html = buildHTML();
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      const safeName = invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
      const dest = `${FileSystem.documentDirectory}${safeName}_${Date.now()}.pdf`;
      await FileSystem.copyAsync({ from: uri, to: dest });
      Alert.alert('PDF Ready', `Invoice saved to your device`, [
        { text: 'OK' },
        { text: 'Share', onPress: async () => {
          if (!(await Sharing.isAvailableAsync())) { Alert.alert('Error', 'Sharing not available'); return; }
          await Sharing.shareAsync(dest, { mimeType: 'application/pdf', dialogTitle: 'Share Invoice PDF' });
        }},
      ]);
    } catch (e) {
      Alert.alert('Error', 'Failed to generate PDF');
    }
  };

  // ─── RENDER ───
  return (
    <ScrollView style={styles.outer} contentContainerStyle={styles.scrollContent}>

      {/* INVOICE DETAILS */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>🧾 Invoice Details</Text>
        <View style={styles.rowFlex}>
          <Text style={styles.label}>Invoice #</Text>
          <TextInput value={invoiceNumber} onChangeText={setInvoiceNumber} style={styles.inputSmall} />
        </View>
        <View style={styles.rowFlex}>
          <Text style={styles.label}>Date</Text>
          <TextInput value={invoiceDate} onChangeText={setInvoiceDate} style={styles.inputSmall} placeholder="DD/MM/YYYY" />
        </View>
      </View>

      {/* CUSTOMER & SELLER */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>🏢 Customer & Seller</Text>
        {[
          { label: 'Sold To', value: soldToName, set: setSoldToName, ph: 'Customer name' },
          { label: 'Sold By', value: soldByName, set: setSoldByName, ph: 'Your company name' },
          { label: 'Vehicle No', value: vehicleNumber, set: setVehicleNumber, ph: 'e.g. MH12AB1234' },
          { label: 'Description', value: description, set: setDescription, ph: 'e.g. Teak wood, Pine...' },
        ].map(({ label, value, set, ph }) => (
          <View style={styles.rowFlex} key={label}>
            <Text style={styles.label}>{label}</Text>
            <TextInput value={value} onChangeText={set} placeholder={ph} style={styles.inputLarge} />
          </View>
        ))}
      </View>

      {/* ITEMS TABLE */}
      <View style={styles.card}>
        <View style={styles.tableHeaderRow}>
          <Text style={styles.sectionTitle}>📦 Items</Text>
          <Text style={styles.rowCountBadge}>{rows.length} Rows</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={styles.table}>
            {/* Table header */}
            <View style={[styles.row, styles.tableHead]}>
              {[['#', 34], ['Item', 100], ['L', 100], ['W', 100], ['H', 100],
                ['CFT', 76], ['Qty', 58], ['T.CFT', 80], ['Rate', 90], ['Amount', 100]]
                .map(([h, w]) => (
                  <Text key={h} style={[styles.headerCell, { minWidth: w }]}>{h}</Text>
                ))}
            </View>

            {/* Table rows */}
            {rows.map((row, index) => {
              const cft      = calcCFT(row.length, row.width, row.height, row.lengthUnit, row.widthUnit, row.heightUnit);
              const qty      = (row.quantity === '' || row.quantity === null || row.quantity === undefined) ? 1 : (parseFloat(row.quantity) || 0);
              const totalCft = cft * qty;
              const amount   = totalCft * (parseFloat(row.pricePerCft) || 0);
              const bg       = index % 2 === 0 ? styles.rowEven : styles.rowOdd;

              return (
                <View key={row.id} style={[styles.row, bg]}>
                  {/* # */}
                  <View style={[styles.cellWrap, { minWidth: 34 }]}>
                    <Text style={styles.cellNum}>{index + 1}</Text>
                  </View>

                  {/* Item name */}
                  <View style={[styles.inputCell, { minWidth: 100 }]}>
                    <TextInput value={row.itemName} onChangeText={v => updateRow(index, 'itemName', v)} placeholder="Item" style={[styles.tinyInput, { textAlign: 'left', paddingLeft: 4, width: 88 }]} />
                  </View>

                  {/* L / W / H */}
                  {[['length', 'lengthUnit'], ['width', 'widthUnit'], ['height', 'heightUnit']].map(([dim, unitField]) => (
                    <View key={dim} style={[styles.dimCell, { minWidth: 100 }]}>
                      <TextInput value={row[dim]} onChangeText={v => updateRow(index, dim, v)} keyboardType="decimal-pad" style={styles.dimInput} placeholder="" />
                      <TouchableOpacity onPress={() => openUnitSelector(index, unitField)} style={styles.unitBtn}>
                        <Text style={styles.unitBtnText}>{UNIT_OPTIONS.find(u => u.value === row[unitField])?.label || 'In'} ▼</Text>
                      </TouchableOpacity>
                    </View>
                  ))}

                  {/* CFT */}
                  <View style={[styles.cellWrap, styles.calcWrap, { minWidth: 76 }]}>
                    <Text style={[styles.cellCalc]}>{cft.toFixed(4)}</Text>
                  </View>

                  {/* Qty */}
                  <View style={[styles.inputCell, { minWidth: 58 }]}>
                    <TextInput value={row.quantity} onChangeText={v => updateRow(index, 'quantity', v)} keyboardType="number-pad" style={[styles.tinyInput, { textAlign: 'right', width: 46 }]} placeholder="1" />
                  </View>

                  {/* T.CFT */}
                  <View style={[styles.cellWrap, styles.calcWrap, { minWidth: 80 }]}>
                    <Text style={styles.cellCalc}>{totalCft.toFixed(4)}</Text>
                  </View>

                  {/* Rate */}
                  <View style={[styles.rateCell, { minWidth: 90 }]}>
                    <Text style={styles.rateCellRupee}>₹</Text>
                    <TextInput value={row.pricePerCft} onChangeText={v => updateRow(index, 'pricePerCft', v)} keyboardType="decimal-pad" style={styles.rateInput} placeholder="" />
                  </View>

                  {/* Amount */}
                  <View style={[styles.cellWrap, styles.amountWrap, { minWidth: 100, borderRightWidth: 0 }]}>
                    <Text style={styles.cellAmount}>₹ {formatINR(amount)}</Text>
                  </View>
                </View>
              );
            })}

            {/* Table footer totals */}
            <View style={[styles.row, styles.tableFooter]}>
              <Text style={[styles.footerCell, { minWidth: 34 + 100 + 100 + 100 + 100 + 76 + 58 }]}>TOTAL</Text>
              <Text style={[styles.footerCell, { minWidth: 80 }]}>{t.totalTCFT.toFixed(4)}</Text>
              <Text style={[styles.footerCell, { minWidth: 90 }]}></Text>
              <Text style={[styles.footerCell, styles.amountCell, { minWidth: 100, borderRightWidth: 0 }]}>₹{formatINR(t.subtotal)}</Text>
            </View>
          </View>
        </ScrollView>
        <TouchableOpacity onPress={addRow} style={styles.addRowBtn}>
          <Text style={styles.addRowBtnText}>+ Add Row</Text>
        </TouchableOpacity>
      </View>

      {/* GST */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>🧾 GST</Text>
        <View style={styles.rowFlex}>
          <Text style={styles.label}>GST %</Text>
          <TextInput
            value={gstPercent}
            onChangeText={v => { setGstPercent(v); setGstManualAmt(''); }}
            placeholder="0"
            keyboardType="decimal-pad"
            style={[styles.inputSmall, { textAlign: 'right' }]}
          />
        </View>
        <View style={styles.rowFlex}>
          <Text style={[styles.label, { color: '#888' }]}>Manual ₹</Text>
          <TextInput
            value={gstManualAmt}
            onChangeText={setGstManualAmt}
            placeholder={t.gstAmtCalc > 0 ? formatINR(t.gstAmtCalc) : '0.00'}
            keyboardType="decimal-pad"
            style={[styles.inputSmall, { textAlign: 'right' }]}
          />
        </View>
        {(gstPercent || gstManualAmt) && t.gstAmt > 0 && (
          <Text style={styles.gstPreview}>
            GST Amount: ₹{formatINR(t.gstAmt)}{gstManualAmt !== '' ? ' (Manual)' : ` (${gstPercent}%)`}
          </Text>
        )}
      </View>

      {/* ADJUSTMENTS / ADDITIONAL CHARGES */}
      <View style={styles.card}>
        <View style={styles.tableHeaderRow}>
          <Text style={styles.sectionTitle}>💸 Adjustments</Text>
          <Text style={styles.rowCountBadge}>{additionalCharges.length} Rows</Text>
        </View>

        {additionalCharges.length > 0 && (
          <View style={styles.chargesTable}>
            {/* Header row */}
            <View style={styles.chargesHeader}>
              <Text style={[styles.chargesHeaderCell, { flex: 1 }]}>Description</Text>
              <Text style={[styles.chargesHeaderCell, { width: 70, textAlign: 'center' }]}>Type</Text>
              <Text style={[styles.chargesHeaderCell, { width: 100, textAlign: 'right', paddingRight: 6 }]}>Amount (₹)</Text>
              <Text style={[styles.chargesHeaderCell, { width: 28 }]}></Text>
            </View>
            {additionalCharges.map((charge, index) => (
              <View key={charge.id} style={styles.chargeRow}>
                <TextInput
                  value={charge.label}
                  onChangeText={v => updateCharge(index, 'label', v)}
                  placeholder="Description..."
                  style={styles.chargeInput}
                />
                <View style={styles.typeContainer}>
                  <TouchableOpacity
                    onPress={() => updateCharge(index, 'type', 'plus')}
                    style={[styles.typeBtn, charge.type === 'plus' ? styles.typeBtnPlus : styles.typeBtnInactive]}
                  >
                    <Text style={[styles.typeBtnText, charge.type === 'plus' ? styles.typeBtnTextPlus : {}]}>+</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => updateCharge(index, 'type', 'minus')}
                    style={[styles.typeBtn, charge.type === 'minus' ? styles.typeBtnMinus : styles.typeBtnInactive]}
                  >
                    <Text style={[styles.typeBtnText, charge.type === 'minus' ? styles.typeBtnTextMinus : {}]}>−</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.chargeAmountWrap}>
                  <Text style={styles.chargeRupee}>₹</Text>
                  <TextInput
                    value={charge.amount}
                    onChangeText={v => updateCharge(index, 'amount', v)}
                    placeholder="0.00"
                    keyboardType="decimal-pad"
                    style={styles.chargeAmountInput}
                  />
                </View>
                <TouchableOpacity onPress={() => removeCharge(index)} style={styles.chargeRemoveBtn}>
                  <Text style={styles.chargeRemoveText}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        <TouchableOpacity onPress={addCharge} style={styles.addRowBtn}>
          <Text style={styles.addRowBtnText}>+ Add Row</Text>
        </TouchableOpacity>

        {additionalCharges.some(c => parseFloat(c.amount) > 0) && (
          <View style={styles.chargeSummary}>
            <Text style={styles.chargeSummaryLabel}>Net Adjustments</Text>
            <Text style={[styles.chargeSummaryValue, t.misc < 0 ? styles.negativeAmt : {}]}>
              {t.misc >= 0 ? '+' : ''}₹{formatINR(t.misc)}
            </Text>
          </View>
        )}
      </View>

      {/* INVOICE SUMMARY */}
      <View style={styles.totalsCard}>
        <Text style={styles.totalTitle}>📊 Invoice Summary</Text>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Subtotal</Text>
          <Text style={styles.totalValue}>₹{formatINR(t.subtotal)}</Text>
        </View>
        {(gstPercent || gstManualAmt) && t.gstAmt > 0 && (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>GST{gstPercent ? ` (${gstPercent}%)` : ' (Manual)'}</Text>
            <Text style={styles.totalValue}>₹{formatINR(t.gstAmt)}</Text>
          </View>
        )}
        {additionalCharges.some(c => parseFloat(c.amount) > 0) && (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Adjustments</Text>
            <Text style={[styles.totalValue, { color: t.misc >= 0 ? '#1E5C0A' : '#D06060' }]}>
              {t.misc >= 0 ? '+' : ''}₹{formatINR(t.misc)}
            </Text>
          </View>
        )}
        <View style={styles.grandTotalBar}>
          <Text style={styles.grandTotalLabel}>Balance</Text>
          <Text style={styles.grandTotalValue}>₹{formatINR(t.grandTotal)}</Text>
        </View>
      </View>

      {/* ACTION BUTTONS */}
      <View style={styles.btnContainer}>
        <TouchableOpacity onPress={saveRecord} style={styles.btnSave}>
          <Text style={styles.btnText}>💾 Save Record</Text>
        </TouchableOpacity>
        <View style={styles.btnRow}>
          <TouchableOpacity onPress={previewPDF} style={[styles.btnPreview, { flex: 1 }]}>
            <Text style={styles.btnTextDark}>👁 Preview</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={downloadPDF} style={[styles.btnDownload, { flex: 1 }]}>
            <Text style={styles.btnText}>📥 Download PDF</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* UNIT SELECTOR MODAL */}
      <Modal visible={showUnitModal} transparent animationType="slide" onRequestClose={() => setShowUnitModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Unit</Text>
            {UNIT_OPTIONS.map(unit => (
              <TouchableOpacity key={unit.value} onPress={() => selectUnit(unit.value)} style={styles.modalOption}>
                <Text style={styles.modalOptionText}>{unit.label} ({unit.value})</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={() => setShowUnitModal(false)} style={styles.modalCloseBtn}>
              <Text style={styles.modalCloseText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const C = {
  primary:   '#1E5C0A',
  light:     '#DCF0C3',
  medium:    '#6B8030',
  bg:        '#F5F9F0',
  cardBg:    '#fff',
  border:    '#DCF0C3',
  rowEven:   '#FAFEF8',
};

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: C.bg },
  scrollContent: { paddingBottom: 80 },

  // Cards / sections
  card: {
    margin: 16, marginBottom: 0, padding: 16,
    backgroundColor: C.cardBg, borderRadius: 10,
    borderWidth: 1, borderColor: C.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 3, elevation: 2,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: C.primary, marginBottom: 14 },

  tableHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  rowCountBadge: {
    backgroundColor: C.light, color: C.primary,
    fontSize: 12, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 3,
    borderRadius: 12, overflow: 'hidden',
  },

  // Form rows
  rowFlex: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 },
  label: { width: 90, fontSize: 13, color: '#555', fontWeight: '500' },
  inputSmall: {
    flex: 1, borderWidth: 1, borderColor: C.medium,
    padding: 8, borderRadius: 6, fontSize: 14, backgroundColor: '#fff',
  },
  inputLarge: {
    flex: 1, borderWidth: 1, borderColor: C.medium,
    padding: 10, borderRadius: 6, fontSize: 15, backgroundColor: '#fff',
  },

  // Table
  tableWrapper: { margin: 16, marginBottom: 0 },
  table: { borderWidth: 1, borderColor: '#C8E4A0' },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#D8EDB8' },
  tableHead: { backgroundColor: C.primary },
  tableFooter: { backgroundColor: C.light, borderTopWidth: 2, borderTopColor: '#A8D080' },
  rowEven: { backgroundColor: C.rowEven },
  rowOdd:  { backgroundColor: '#fff' },
  headerCell: {
    fontWeight: '700', paddingVertical: 10, paddingHorizontal: 6,
    fontSize: 11, textAlign: 'center', color: '#fff', textTransform: 'uppercase',
    borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.2)',
  },
  footerCell: {
    fontWeight: '700', paddingVertical: 10, paddingHorizontal: 6,
    fontSize: 12, textAlign: 'center', color: C.primary,
    borderRightWidth: 1, borderRightColor: '#B0D890',
  },
  // View-based cell wrappers — stretch to full row height so borders are straight
  cellWrap: {
    alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 6,
    borderRightWidth: 1, borderRightColor: '#D8EDB8',
  },
  calcWrap:   { backgroundColor: 'transparent' },
  amountWrap: { backgroundColor: 'transparent' },
  cellNum:    { fontSize: 12, textAlign: 'center', color: '#555' },
  cellCalc:   { fontSize: 12, textAlign: 'center', color: C.primary, fontWeight: '500' },
  cellAmount: { fontSize: 12, textAlign: 'center', color: C.primary, fontWeight: '700' },

  // Legacy text-cell styles (still used by footer)
  cell: {
    paddingVertical: 10, paddingHorizontal: 6, fontSize: 12, textAlign: 'center', color: '#555',
    borderRightWidth: 1, borderRightColor: '#D8EDB8',
  },
  calcCell: { color: C.primary, fontWeight: '500' },
  amountCell: { color: C.primary, fontWeight: '700' },
  dimCell: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 4, alignSelf: 'stretch',
    borderRightWidth: 1, borderRightColor: '#D8EDB8',
  },
  dimInput: {
    borderWidth: 1, borderColor: C.medium, padding: 4, borderRadius: 4,
    fontSize: 12, textAlign: 'right', backgroundColor: '#fff', width: 58,
  },
  unitBtn: {
    paddingHorizontal: 5, paddingVertical: 4, borderWidth: 1,
    borderColor: C.medium, borderRadius: 4, backgroundColor: C.light, marginLeft: 3,
  },
  unitBtnText: { fontSize: 10, fontWeight: '700', color: C.primary },
  inputCell: {
    justifyContent: 'center', alignItems: 'center', alignSelf: 'stretch',
    borderRightWidth: 1, borderRightColor: '#D8EDB8',
  },
  tinyInput: {
    borderWidth: 1, borderColor: C.medium, padding: 4, borderRadius: 4,
    fontSize: 12, textAlign: 'right', backgroundColor: '#fff', width: 56,
  },
  rateCell: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, alignSelf: 'stretch',
    borderRightWidth: 1, borderRightColor: '#D8EDB8',
  },
  rateCellRupee: { fontSize: 11, fontWeight: '700', color: C.primary, marginRight: 2 },
  rateInput: {
    borderWidth: 1, borderColor: C.medium, padding: 4, borderRadius: 4,
    fontSize: 12, textAlign: 'right', backgroundColor: '#fff', width: 52,
  },
  actionCell: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, paddingVertical: 6 },
  actionBtnCopy:   { padding: 5, borderRadius: 4, backgroundColor: C.light },
  actionBtnDelete: { padding: 5, borderRadius: 4, backgroundColor: '#FFE5E5' },
  actionBtnAdd:    { padding: 5, borderRadius: 4, backgroundColor: C.light },
  actionText: { fontSize: 15 },
  addRowBtn: { marginTop: 12, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: C.medium, alignItems: 'center', backgroundColor: C.light },
  addRowBtnText: { color: C.primary, fontSize: 15, fontWeight: '700' },

  // GST
  gstPreview: { marginTop: 6, fontSize: 13, color: C.medium, fontStyle: 'italic' },

  // Adjustments
  chargesTable: { marginBottom: 6, borderWidth: 1, borderColor: '#D8EDB8', borderRadius: 6, overflow: 'hidden' },
  chargesHeader: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 8, backgroundColor: C.light },
  chargesHeaderCell: { fontSize: 11, fontWeight: '700', color: C.primary },
  chargeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8, gap: 6, borderTopWidth: 1, borderTopColor: '#E8F4E0', backgroundColor: '#fff' },
  chargeInput: {
    flex: 1, minWidth: 0, borderWidth: 1, borderColor: '#D0E8B8', paddingVertical: 7, paddingHorizontal: 8,
    borderRadius: 5, fontSize: 12, backgroundColor: '#FAFEF8',
  },
  typeContainer: { flexDirection: 'row', gap: 4, width: 68, justifyContent: 'center', flexShrink: 0 },
  typeBtn: {
    width: 30, height: 30, borderRadius: 6, borderWidth: 1.5,
    justifyContent: 'center', alignItems: 'center',
  },
  typeBtnInactive: { borderColor: '#ccc', backgroundColor: '#f5f5f5' },
  typeBtnPlus:     { borderColor: C.primary, backgroundColor: C.light },
  typeBtnMinus:    { borderColor: '#D06060', backgroundColor: '#FFECEC' },
  typeBtnText:     { fontSize: 17, fontWeight: '700', color: '#bbb' },
  typeBtnTextPlus:  { color: C.primary },
  typeBtnTextMinus: { color: '#D06060' },
  chargeAmountWrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#D0E8B8', borderRadius: 5, backgroundColor: '#FAFEF8', paddingLeft: 6, width: 100, flexShrink: 0 },
  chargeRupee: { fontSize: 12, fontWeight: '700', color: C.primary },
  chargeAmountInput: { flex: 1, paddingVertical: 7, paddingHorizontal: 4, fontSize: 12, textAlign: 'right' },
  chargeRemoveBtn: { width: 26, alignItems: 'center', flexShrink: 0 },
  chargeRemoveText: { fontSize: 15, color: '#D06060', fontWeight: '700' },
  chargeSummary: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.border },
  chargeSummaryLabel: { fontSize: 14, fontWeight: '600', color: '#555' },
  chargeSummaryValue: { fontSize: 14, fontWeight: '700', color: C.primary },
  negativeAmt: { color: '#D06060' },

  // Totals
  totalsCard: {
    margin: 16, marginBottom: 0, padding: 16,
    backgroundColor: C.cardBg, borderRadius: 10,
    borderWidth: 1, borderColor: C.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 3, elevation: 2,
  },
  totalTitle: { fontSize: 17, fontWeight: '700', color: C.primary, marginBottom: 12, textAlign: 'center' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: '#F0F8E8' },
  totalLabel: { fontSize: 15, color: '#555' },
  totalValue: { fontSize: 15, fontWeight: '600', color: C.primary },
  grandTotalBar: {
    marginTop: 12, padding: 14,
    backgroundColor: C.primary, borderRadius: 8,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  grandTotalLabel: { fontSize: 17, fontWeight: '700', color: '#fff' },
  grandTotalValue: { fontSize: 18, fontWeight: '800', color: '#fff' },

  // Buttons
  btnContainer: { margin: 16, marginBottom: 40, gap: 12 },
  btnRow:      { flexDirection: 'row', gap: 12 },
  btnSave:     { backgroundColor: C.primary, padding: 15, borderRadius: 8, alignItems: 'center' },
  btnPreview:  { backgroundColor: C.light, borderWidth: 1.5, borderColor: C.medium, padding: 14, borderRadius: 8, alignItems: 'center' },
  btnDownload: { backgroundColor: C.medium, padding: 14, borderRadius: 8, alignItems: 'center' },
  btnText:     { color: '#fff', fontSize: 15, fontWeight: '700' },
  btnTextDark: { color: C.primary, fontSize: 15, fontWeight: '700' },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: {
    backgroundColor: '#fff', padding: 20, borderRadius: 12,
    width: '80%', maxWidth: 300, borderWidth: 2, borderColor: C.light,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 16, textAlign: 'center', color: C.primary },
  modalOption: { padding: 13, borderBottomWidth: 1, borderBottomColor: C.light },
  modalOptionText: { fontSize: 16, textAlign: 'center', color: C.primary },
  modalCloseBtn: { padding: 12, marginTop: 8, backgroundColor: C.primary, borderRadius: 6 },
  modalCloseText: { color: '#fff', fontSize: 16, textAlign: 'center', fontWeight: '700' },
});
