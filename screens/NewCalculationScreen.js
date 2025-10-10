import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
  StyleSheet,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

// ===== UNIT OPTIONS =====
const unitOptions = [
  { value: 'inches', label: 'In' },
  { value: 'feet', label: 'Ft' },
  { value: 'mm', label: 'Mm' },
  { value: 'soot', label: 'St' },
];

// ===== GST OPTIONS =====
const gstOptions = [
  { value: 0, label: 'No GST' },
  { value: 5, label: 'GST 5%' },
  { value: 18, label: 'GST 18%' },
];

// ===== CONVERT TO INCHES =====
const convertToInches = (value, unit) => {
  if (value === '' || value === null || isNaN(Number(value))) return 0;
  const num = parseFloat(value);
  switch (unit) {
    case 'feet':
      return num * 12;
    case 'mm':
      return num / 25.4;
    case 'soot':
      return num / 8;
    default:
      return num;
  }
};

// ===== CALCULATE CFT =====
const calculateCFT = (l, w, h, lUnit, wUnit, hUnit) => {
  if (!l || !w || !h) return 0;
  const li = convertToInches(l, lUnit);
  const wi = convertToInches(w, wUnit);
  const hi = convertToInches(h, hUnit);
  return (li * wi * hi) / 1728;
};

// ===== FORMAT INR =====
const formatINR = (num) => {
  if (num === null || num === undefined || isNaN(num)) return '0.00';
  return Number(num).toFixed(2);
};

export default function NewCalculationScreen({ navigation }) {
  const [nextId, setNextId] = useState(1);

  const today = new Date().toLocaleDateString('en-GB');
  const [invoiceNumber, setInvoiceNumber] = useState(
    `INV-${Date.now().toString().slice(-6)}`
  );
  const [invoiceDate, setInvoiceDate] = useState(today);

  const [soldToName, setSoldToName] = useState('');
  const [soldByName, setSoldByName] = useState('');

  const [gst, setGst] = useState(0);
  const [rows, setRows] = useState([
    {
      id: 1,
      itemName: '',
      length: '',
      width: '',
      height: '',
      lengthUnit: 'inches',
      widthUnit: 'inches',
      heightUnit: 'inches',
      quantity: '1',
      pricePerCft: '',
    },
  ]);

  const [additionalCharges, setAdditionalCharges] = useState([]);

  const [discount, setDiscount] = useState('');
  const [advancePaid, setAdvancePaid] = useState('');

  const [showUnitModal, setShowUnitModal] = useState(false);
  const [unitTarget, setUnitTarget] = useState({ row: -1, field: '' });

  const totals = useCallback(() => {
    let totalCFT = 0;
    let subtotal = 0;

    rows.forEach((row) => {
      if (row.length && row.width && row.height) {
        const cft = calculateCFT(
          row.length,
          row.width,
          row.height,
          row.lengthUnit,
          row.widthUnit,
          row.heightUnit
        );
        const qty = parseFloat(row.quantity) || 0;
        const rate = parseFloat(row.pricePerCft) || 0;
        totalCFT += cft * qty;
        subtotal += cft * qty * rate;
      }
    });

    const misc = additionalCharges.reduce(
      (sum, charge) => sum + (parseFloat(charge.amount) || 0),
      0
    );
    const gstAmt = (subtotal + misc) * (gst / 100);
    const grandTotal = subtotal + misc + gstAmt;

    const discountAmt = parseFloat(discount) || 0;
    const totalAfterDiscount = grandTotal - discountAmt;
    const advanceAmt = parseFloat(advancePaid) || 0;
    const balanceDue = totalAfterDiscount - advanceAmt;

    return {
      totalCFT,
      subtotal,
      misc,
      gstAmt,
      grandTotal,
      discountAmt,
      totalAfterDiscount,
      advanceAmt,
      balanceDue,
    };
  }, [rows, gst, additionalCharges, discount, advancePaid]);

  const t = totals();

  const addRow = () => {
    const lastRow = rows[rows.length - 1];
    const newId = nextId + 1;
    setNextId(newId);
    setRows([
      ...rows,
      {
        id: newId,
        itemName: '',
        length: '',
        width: '',
        height: '',
        lengthUnit: lastRow?.lengthUnit || 'inches',
        widthUnit: lastRow?.widthUnit || 'inches',
        heightUnit: lastRow?.heightUnit || 'inches',
        quantity: '1',
        pricePerCft: '',
      },
    ]);
  };

  const copyRow = (index) => {
    const rowToCopy = rows[index];
    const newId = nextId + 1;
    setNextId(newId);
    const newRow = {
      ...rowToCopy,
      id: newId,
    };
    const newRows = [...rows];
    newRows.splice(index + 1, 0, newRow);
    setRows(newRows);
  };

  const deleteRow = (index) => {
    if (rows.length === 1) {
      Alert.alert('Cannot Delete', 'At least one item row is required.');
      return;
    }

    Alert.alert(
      'Delete Row',
      'Are you sure you want to delete this row?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            const newRows = rows.filter((_, i) => i !== index);
            setRows(newRows);
          },
        },
      ],
      { cancelable: true }
    );
  };

  const updateRow = (index, field, value) => {
    const newRows = [...rows];
    newRows[index] = { ...newRows[index], [field]: value };
    setRows(newRows);
  };

  const addCharge = () => {
    setAdditionalCharges([
      ...additionalCharges,
      { id: Date.now(), label: '', amount: '' },
    ]);
  };

  const updateCharge = (index, field, value) => {
    const newCharges = [...additionalCharges];
    newCharges[index] = { ...newCharges[index], [field]: value };
    setAdditionalCharges(newCharges);
  };

  const removeCharge = (index) => {
    setAdditionalCharges((prev) => prev.filter((_, i) => i !== index));
  };

  const openUnitSelector = (rowIndex, unitField) => {
    setUnitTarget({ row: rowIndex, field: unitField });
    setShowUnitModal(true);
  };

  const selectUnit = (unitValue) => {
    const { row, field } = unitTarget;
    updateRow(row, field, unitValue);
    setShowUnitModal(false);
  };

  const saveRecord = async () => {
    if (!soldToName.trim()) {
      Alert.alert('Error', 'Please enter Sold To Name');
      return;
    }

    try {
      const record = {
        id: Date.now(),
        invoiceNumber,
        date: invoiceDate,
        soldToName: soldToName.trim(),
        soldByName: soldByName.trim(),
        gst,
        rows: [...rows],
        additionalCharges: [...additionalCharges],
        discount,
        advancePaid,
        totals: t,
      };

      const savedRecords = await AsyncStorage.getItem('cftRecords');
      const records = savedRecords ? JSON.parse(savedRecords) : [];
      records.unshift(record);
      await AsyncStorage.setItem('cftRecords', JSON.stringify(records));

      Alert.alert('Success', 'Record saved successfully!');
      navigation.navigate('Records');
    } catch (e) {
      Alert.alert('Error', 'Failed to save record');
      console.error(e);
    }
  };

  const generatePDF = async () => {
    try {
      let htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      padding: 30px;
      background-color: #fff;
      color: #333;
      line-height: 1.6;
    }
    
    .header {
      text-align: center;
      margin-bottom: 25px;
      padding-bottom: 15px;
      border-bottom: 3px double #D1A980;
    }
    
    .invoice-title {
      font-size: 28px;
      font-weight: bold;
      color: #748873;
      margin-bottom: 5px;
      letter-spacing: 2px;
    }
    
    .invoice-subtitle {
      font-size: 14px;
      color: #666;
      font-style: italic;
    }
    
    .info-section {
      margin: 20px 0;
      padding: 12px;
      background-color: #F9F9F9;
      border-left: 4px solid #748873;
      border-radius: 4px;
    }
    
    .section-title {
      font-size: 16px;
      font-weight: bold;
      color: #748873;
      margin-bottom: 8px;
    }
    
    .info-row {
      margin: 5px 0;
      font-size: 13px;
    }
    
    .info-label {
      font-weight: 600;
      color: #555;
      display: inline-block;
      min-width: 100px;
    }
    
    .info-value {
      color: #333;
    }
    
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 15px 0;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
    }
    
    th {
      background: linear-gradient(135deg, #748873 0%, #5a6d5a 100%);
      color: white;
      padding: 10px 6px;
      text-align: center;
      font-weight: 600;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      border: 1px solid #5a6d5a;
    }
    
    td {
      border: 1px solid #ddd;
      padding: 8px 6px;
      text-align: center;
      font-size: 12px;
    }
    
    tr:nth-child(even) {
      background-color: #FAFAFA;
    }
    
    .item-name {
      font-weight: 600;
      color: #333;
      text-align: left;
      padding-left: 10px;
    }
    
    .amount-cell {
      color: #748873;
      font-weight: 600;
    }
    
    /* ✅ NEW: Table footer row styles */
    .table-footer {
      background-color: #E5E0D8 !important;
      font-weight: bold;
      font-size: 13px;
    }
    
    .table-footer td {
      padding: 12px 6px;
      color: #748873;
      border-top: 2px solid #748873;
    }
    
    .totals-section {
      margin-top: 25px;
      padding: 15px;
      background-color: #F9F9F9;
      border-radius: 8px;
      border: 2px solid #E5E0D8;
    }
    
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      font-size: 14px;
      border-bottom: 1px dashed #ddd;
    }
    
    .total-label {
      color: #555;
      font-weight: 500;
    }
    
    .total-value {
      color: #748873;
      font-weight: 600;
    }
    
    .discount-row {
      color: #d32f2f;
    }
    
    .discount-row .total-value {
      color: #d32f2f;
    }
    
    .grand-total {
      margin-top: 12px;
      padding-top: 12px;
      border-top: 3px double #D1A980;
      font-size: 16px;
      font-weight: bold;
    }
    
    .grand-total .total-label,
    .grand-total .total-value {
      color: #748873;
      font-size: 16px;
    }
    
    .balance-due {
      margin-top: 12px;
      padding: 12px;
      background: linear-gradient(135deg, #748873 0%, #5a6d5a 100%);
      color: white;
      border-radius: 6px;
      font-size: 18px;
      font-weight: bold;
      text-align: center;
    }
    
    .footer {
      margin-top: 40px;
      text-align: center;
      font-size: 11px;
      color: #999;
      font-style: italic;
      padding-top: 15px;
      border-top: 2px solid #E5E0D8;
    }
  </style>
</head>
<body>

  <!-- HEADER -->
  <div class="header">
    <div class="invoice-title">CFT INVOICE</div>
    <div class="invoice-subtitle">Professional Wood/Material Calculator</div>
  </div>

  <!-- INVOICE DETAILS -->
  <div class="info-section">
    <div class="section-title">🧾 Invoice Details</div>
    <div class="info-row">
      <span class="info-label">Invoice Number:</span>
      <span class="info-value">${invoiceNumber}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Date:</span>
      <span class="info-value">${invoiceDate}</span>
    </div>
  </div>

  <!-- CUSTOMER & SELLER INFO -->
  <div class="info-section">
    <div class="section-title">🏢 Customer & Seller</div>
    <div class="info-row">
      <span class="info-label">Sold To:</span>
      <span class="info-value">${soldToName || 'Not Specified'}</span>
    </div>
    <div class="info-row">
      <span class="info-label">Sold By:</span>
      <span class="info-value">${soldByName || 'Not Specified'}</span>
    </div>
  </div>

  <!-- ITEMS TABLE -->
  <div class="section-title" style="margin-top: 25px;">📦 Items</div>
  <table>
    <thead>
      <tr>
        <th style="width: 30px;">#</th>
        <th style="width: 140px;">Item Name</th>
        <th style="width: 60px;">L</th>
        <th style="width: 60px;">W</th>
        <th style="width: 60px;">H</th>
        <th style="width: 70px;">CFT</th>
        <th style="width: 50px;">Qty</th>
        <th style="width: 80px;">Total CFT</th>
        <th style="width: 80px;">Rate</th>
        <th style="width: 90px;">Amount</th>
      </tr>
    </thead>
    <tbody>
`;

      let hasValidItems = false;
      let grandTotalCFT = 0;  // ✅ Track total CFT
      let grandTotalAmount = 0;  // ✅ Track total amount

      rows.forEach((row, i) => {
        if (row.length && row.width && row.height) {
          hasValidItems = true;
          const cft = calculateCFT(
            row.length,
            row.width,
            row.height,
            row.lengthUnit,
            row.widthUnit,
            row.heightUnit
          );
          const qty = parseFloat(row.quantity) || 0;
          const rate = parseFloat(row.pricePerCft) || 0;
          const totalCft = cft * qty;
          const amount = totalCft * rate;

          // ✅ Add to totals
          grandTotalCFT += totalCft;
          grandTotalAmount += amount;

          htmlContent += `
      <tr>
        <td>${i + 1}</td>
        <td class="item-name">${row.itemName || 'Unnamed Item'}</td>
        <td>${row.length} ${unitOptions.find((u) => u.value === row.lengthUnit)?.label || 'In'}</td>
        <td>${row.width} ${unitOptions.find((u) => u.value === row.widthUnit)?.label || 'In'}</td>
        <td>${row.height} ${unitOptions.find((u) => u.value === row.heightUnit)?.label || 'In'}</td>
        <td>${cft.toFixed(4)}</td>
        <td>${qty}</td>
        <td>${totalCft.toFixed(4)}</td>
        <td>₹${formatINR(rate)}</td>
        <td class="amount-cell">₹${formatINR(amount)}</td>
      </tr>
`;
        }
      });

      if (!hasValidItems) {
        htmlContent += `
      <tr>
        <td colspan="10" style="text-align: center; padding: 20px; color: #999; font-style: italic;">
          No items added
        </td>
      </tr>
`;
      } else {
        // ✅ ADD FOOTER ROW WITH TOTALS
        htmlContent += `
      <tr class="table-footer">
        <td colspan="7" style="text-align: right; padding-right: 15px;">TOTAL:</td>
        <td style="font-weight: bold;">${grandTotalCFT.toFixed(4)}</td>
        <td></td>
        <td class="amount-cell" style="font-weight: bold;">₹${formatINR(grandTotalAmount)}</td>
      </tr>
`;
      }

      htmlContent += `
    </tbody>
  </table>
`;

      // ✅ REMOVED: Additional Charges Description Table
      // No separate table for additional charges

      // ✅ NEW: Totals Section with correct structure
      htmlContent += `
  <div class="totals-section">
    <div class="total-row">
      <span class="total-label">Total Amount:</span>
      <span class="total-value">₹${formatINR(t.subtotal)}</span>
    </div>
    
    <div class="total-row">
      <span class="total-label">GST (${gst}%):</span>
      <span class="total-value">₹${formatINR(t.gstAmt)}</span>
    </div>
`;

      // ✅ Show Additional Charges if present
      if (t.misc > 0) {
        htmlContent += `
    <div class="total-row">
      <span class="total-label">Additional Charges:</span>
      <span class="total-value">₹${formatINR(t.misc)}</span>
    </div>
`;
      }

      // ✅ Show Discount if present
      if (t.discountAmt > 0) {
        htmlContent += `
    <div class="total-row discount-row">
      <span class="total-label">Discount (-):</span>
      <span class="total-value">₹${formatINR(t.discountAmt)}</span>
    </div>
`;
      }

      // ✅ Grand Total (calculated based on whether there's a discount)
      const finalGrandTotal = t.discountAmt > 0 ? t.totalAfterDiscount : t.grandTotal;
      htmlContent += `
    <div class="total-row grand-total">
      <span class="total-label">Grand Total:</span>
      <span class="total-value">₹${formatINR(finalGrandTotal)}</span>
    </div>
`;

      // ✅ Show Advance Payment if present
      if (t.advanceAmt > 0) {
        htmlContent += `
    <div class="total-row discount-row">
      <span class="total-label">Advance Payment (-):</span>
      <span class="total-value">₹${formatINR(t.advanceAmt)}</span>
    </div>
`;
      }

      htmlContent += `
  </div>
`;

      // ✅ Show Balance Due if applicable
      if (t.discountAmt > 0 || t.advanceAmt > 0) {
        htmlContent += `
  <div class="balance-due">
    BALANCE DUE: ₹${formatINR(t.balanceDue)}
  </div>
`;
      }

      htmlContent += `
  <div class="footer">
    Generated by CFT Calculator Pro • Thank you for your business!
  </div>

</body>
</html>
`;

      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        base64: false,
      });

      const safeFileName = invoiceNumber.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');
      const destinationPath = `${FileSystem.documentDirectory}${safeFileName}_${Date.now()}.pdf`;

      await FileSystem.copyAsync({
        from: uri,
        to: destinationPath,
      });

      Alert.alert(
        '✅ PDF Saved Successfully!',
        `Invoice saved to your device`,
        [
          {
            text: 'OK',
            style: 'default',
          },
          {
            text: 'Share PDF',
            onPress: async () => {
              if (!(await Sharing.isAvailableAsync())) {
                Alert.alert('Error', 'Sharing is not available on this device');
                return;
              }
              await Sharing.shareAsync(destinationPath, {
                mimeType: 'application/pdf',
                dialogTitle: 'Share Invoice PDF',
              });
            },
            style: 'default',
          },
        ],
        { cancelable: true }
      );
    } catch (e) {
      Alert.alert('Error', 'Failed to generate PDF. Please try again.');
      console.error('PDF Generation Error:', e);
    }
  };

  return (
    <ScrollView style={styles.outerScroll} contentContainerStyle={styles.scrollContent}>
      {/* INVOICE DETAILS */}
      <View style={styles.invoiceBox}>
        <Text style={styles.sectionTitle}>🧾 Invoice Details</Text>
        <View style={styles.rowFlex}>
          <Text style={styles.label}>Invoice #:</Text>
          <TextInput value={invoiceNumber} onChangeText={setInvoiceNumber} style={styles.inputSmall} />
        </View>
        <View style={styles.rowFlex}>
          <Text style={styles.label}>Date:</Text>
          <TextInput
            value={invoiceDate}
            onChangeText={setInvoiceDate}
            style={styles.inputSmall}
            placeholder="DD/MM/YYYY"
          />
        </View>
      </View>

      {/* CUSTOMER & SELLER */}
      <View style={styles.customerBox}>
        <Text style={styles.sectionTitle}>🏢 Customer & Seller</Text>
        <View style={styles.rowFlex}>
          <Text style={styles.label}>Sold To:</Text>
          <TextInput
            value={soldToName}
            onChangeText={setSoldToName}
            placeholder="Customer name"
            style={styles.inputLarge}
          />
        </View>
        <View style={styles.rowFlex}>
          <Text style={styles.label}>Sold By:</Text>
          <TextInput
            value={soldByName}
            onChangeText={setSoldByName}
            placeholder="Your company name"
            style={styles.inputLarge}
          />
        </View>
      </View>

      {/* ITEMS TABLE */}
      <View style={styles.tableWrapper}>
        <Text style={styles.sectionTitle}>📦 Items</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={true} style={styles.horizontalScroll}>
          <View style={styles.table}>
            <View style={[styles.row, styles.header]}>
              <Text style={[styles.headerCell, { minWidth: 30 }]}>#</Text>
              <Text style={[styles.headerCell, { minWidth: 120 }]}>Item Name</Text>
              <Text style={[styles.headerCell, { minWidth: 100 }]}>L</Text>
              <Text style={[styles.headerCell, { minWidth: 100 }]}>W</Text>
              <Text style={[styles.headerCell, { minWidth: 100 }]}>H</Text>
              <Text style={[styles.headerCell, { minWidth: 80 }]}>CFT</Text>
              <Text style={[styles.headerCell, { minWidth: 60 }]}>Qty</Text>
              <Text style={[styles.headerCell, { minWidth: 90 }]}>Total CFT</Text>
              <Text style={[styles.headerCell, { minWidth: 80 }]}>Rate</Text>
              <Text style={[styles.headerCell, { minWidth: 100 }]}>Amount</Text>
              <Text style={[styles.headerCell, { minWidth: 120 }]}>Actions</Text>
            </View>

            {rows.map((row, index) => {
              const cft = calculateCFT(
                row.length,
                row.width,
                row.height,
                row.lengthUnit,
                row.widthUnit,
                row.heightUnit
              );
              const totalCft = cft * (parseFloat(row.quantity) || 0);
              const amount = totalCft * (parseFloat(row.pricePerCft) || 0);

              return (
                <View key={row.id} style={styles.row}>
                  <Text style={[styles.cell, { minWidth: 30 }]}>{index + 1}</Text>

                  <View style={[styles.inputCell, { minWidth: 120 }]}>
                    <TextInput
                      value={row.itemName}
                      onChangeText={(text) => updateRow(index, 'itemName', text)}
                      placeholder="e.g. Teak Wood"
                      style={styles.tinyInput}
                    />
                  </View>

                  <View style={[styles.dimensionCell, { minWidth: 100 }]}>
                    <View style={styles.inputWithUnit}>
                      <TextInput
                        value={row.length}
                        onChangeText={(text) => updateRow(index, 'length', text)}
                        keyboardType="numeric"
                        style={styles.tinyInput}
                        placeholder="0"
                      />
                      <TouchableOpacity
                        onPress={() => openUnitSelector(index, 'lengthUnit')}
                        style={styles.unitButtonInline}
                      >
                        <Text style={styles.unitTextInline}>
                          {unitOptions.find((u) => u.value === row.lengthUnit)?.label || 'In'} ▼
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={[styles.dimensionCell, { minWidth: 100 }]}>
                    <View style={styles.inputWithUnit}>
                      <TextInput
                        value={row.width}
                        onChangeText={(text) => updateRow(index, 'width', text)}
                        keyboardType="numeric"
                        style={styles.tinyInput}
                        placeholder="0"
                      />
                      <TouchableOpacity
                        onPress={() => openUnitSelector(index, 'widthUnit')}
                        style={styles.unitButtonInline}
                      >
                        <Text style={styles.unitTextInline}>
                          {unitOptions.find((u) => u.value === row.widthUnit)?.label || 'In'} ▼
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={[styles.dimensionCell, { minWidth: 100 }]}>
                    <View style={styles.inputWithUnit}>
                      <TextInput
                        value={row.height}
                        onChangeText={(text) => updateRow(index, 'height', text)}
                        keyboardType="numeric"
                        style={styles.tinyInput}
                        placeholder="0"
                      />
                      <TouchableOpacity
                        onPress={() => openUnitSelector(index, 'heightUnit')}
                        style={styles.unitButtonInline}
                      >
                        <Text style={styles.unitTextInline}>
                          {unitOptions.find((u) => u.value === row.heightUnit)?.label || 'In'} ▼
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <Text style={[styles.cell, styles.calcText, { minWidth: 80 }]}>
                    {isNaN(cft) ? '0.0000' : cft.toFixed(4)}
                  </Text>

                  <View style={[styles.inputCell, { minWidth: 60 }]}>
                    <TextInput
                      value={row.quantity}
                      onChangeText={(text) => updateRow(index, 'quantity', text)}
                      keyboardType="numeric"
                      style={styles.tinyInput}
                      placeholder="1"
                    />
                  </View>

                  <Text style={[styles.cell, styles.calcText, { minWidth: 90 }]}>
                    {isNaN(totalCft) ? '0.0000' : totalCft.toFixed(4)}
                  </Text>

                  <View style={[styles.inputCell, { minWidth: 80 }]}>
                    <TextInput
                      value={row.pricePerCft}
                      onChangeText={(text) => updateRow(index, 'pricePerCft', text)}
                      keyboardType="numeric"
                      style={styles.tinyInput}
                      placeholder="0.00"
                    />
                  </View>

                  <Text style={[styles.cell, styles.amountText, { minWidth: 100 }]}>
                    ₹{formatINR(amount)}
                  </Text>

                  <View style={[styles.actionCell, { minWidth: 120 }]}>
                    <TouchableOpacity onPress={() => copyRow(index)} style={styles.actionButtonCopy}>
                      <Text style={styles.actionText}>📋</Text>
                    </TouchableOpacity>

                    <TouchableOpacity onPress={() => deleteRow(index)} style={styles.actionButtonDelete}>
                      <Text style={styles.actionText}>🗑️</Text>
                    </TouchableOpacity>

                    {index === rows.length - 1 && (
                      <TouchableOpacity onPress={addRow} style={styles.actionButtonAdd}>
                        <Text style={styles.actionText}>➕</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </View>

      {/* ADDITIONAL CHARGES */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>💸 Additional Charges</Text>
        {additionalCharges.map((charge, index) => (
          <View key={charge.id} style={styles.chargeRow}>
            <TextInput
              value={charge.label}
              onChangeText={(text) => updateCharge(index, 'label', text)}
              placeholder="Charge description"
              style={styles.inputChargeLabel}
            />
            <TextInput
              value={charge.amount}
              onChangeText={(text) => updateCharge(index, 'amount', text)}
              placeholder="0.00"
              keyboardType="numeric"
              style={styles.inputChargeAmount}
            />
            <TouchableOpacity onPress={() => removeCharge(index)} style={styles.removeButton}>
              <Text style={styles.removeText}>🗑️</Text>
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity onPress={addCharge} style={styles.textButton}>
          <Text style={styles.textButtonText}>+ Add Charge</Text>
        </TouchableOpacity>
      </View>

      {/* DISCOUNT & ADVANCE PAYMENT */}
      <View style={styles.discountAdvanceBox}>
        <Text style={styles.sectionTitle}>💵 Discount & Advance Payment</Text>
        
        <View style={styles.rowFlex}>
          <Text style={styles.label}>Discount Amount:</Text>
          <View style={styles.inputWithRupee}>
            <Text style={styles.rupeeSymbol}>₹</Text>
            <TextInput
              value={discount}
              onChangeText={setDiscount}
              placeholder="0.00"
              keyboardType="numeric"
              style={styles.inputMoney}
            />
          </View>
        </View>

        <View style={styles.rowFlex}>
          <Text style={styles.label}>Advance Paid:</Text>
          <View style={styles.inputWithRupee}>
            <Text style={styles.rupeeSymbol}>₹</Text>
            <TextInput
              value={advancePaid}
              onChangeText={setAdvancePaid}
              placeholder="0.00"
              keyboardType="numeric"
              style={styles.inputMoney}
            />
          </View>
        </View>
      </View>

      {/* GST */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🧾 GST</Text>
        <View style={styles.gstContainer}>
          {gstOptions.map((option) => (
            <TouchableOpacity
              key={option.value}
              onPress={() => setGst(option.value)}
              style={[
                styles.gstButton,
                gst === option.value && styles.gstButtonActive,
              ]}
            >
              <Text style={styles.gstButtonText}>{option.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* TOTALS */}
      <View style={styles.totalsBox}>
        <Text style={styles.totalTitle}>📊 Invoice Totals</Text>
        
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total CFT:</Text>
          <Text style={styles.totalValue}>{t.totalCFT.toFixed(4)}</Text>
        </View>
        
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Subtotal:</Text>
          <Text style={styles.totalValue}>₹{formatINR(t.subtotal)}</Text>
        </View>
        
        {t.misc > 0 && (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Additional Charges:</Text>
            <Text style={styles.totalValue}>₹{formatINR(t.misc)}</Text>
          </View>
        )}
        
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>GST ({gst}%):</Text>
          <Text style={styles.totalValue}>₹{formatINR(t.gstAmt)}</Text>
        </View>
        
        <View style={[styles.totalRow, styles.grandTotalRow]}>
          <Text style={styles.grandTotalLabel}>Grand Total:</Text>
          <Text style={styles.grandTotalValue}>₹{formatINR(t.grandTotal)}</Text>
        </View>

        {t.discountAmt > 0 && (
          <>
            <View style={[styles.totalRow, styles.discountRow]}>
              <Text style={styles.discountLabel}>Discount (-):</Text>
              <Text style={styles.discountValue}>₹{formatINR(t.discountAmt)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total After Discount:</Text>
              <Text style={styles.totalValue}>₹{formatINR(t.totalAfterDiscount)}</Text>
            </View>
          </>
        )}

        {t.advanceAmt > 0 && (
          <View style={[styles.totalRow, styles.discountRow]}>
            <Text style={styles.discountLabel}>Advance Paid (-):</Text>
            <Text style={styles.discountValue}>₹{formatINR(t.advanceAmt)}</Text>
          </View>
        )}

        {(t.discountAmt > 0 || t.advanceAmt > 0) && (
          <View style={styles.balanceDueBox}>
            <Text style={styles.balanceDueText}>
              BALANCE DUE: ₹{formatINR(t.balanceDue)}
            </Text>
          </View>
        )}
      </View>

      {/* BUTTONS */}
      <View style={styles.buttonRow}>
        <TouchableOpacity onPress={generatePDF} style={styles.pdfButton}>
          <Text style={styles.buttonText}>📥 Download & Save PDF</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={saveRecord} style={styles.saveButton}>
          <Text style={styles.buttonText}>💾 Save Record</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => navigation.navigate('Records')}
          style={styles.recordsButton}
        >
          <Text style={styles.buttonText}>📁 View All Records</Text>
        </TouchableOpacity>
      </View>

      {/* UNIT MODAL */}
      <Modal
        visible={showUnitModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowUnitModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Unit</Text>
            {unitOptions.map((unit) => (
              <TouchableOpacity
                key={unit.value}
                onPress={() => selectUnit(unit.value)}
                style={styles.modalOption}
              >
                <Text style={styles.modalOptionText}>{unit.label}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              onPress={() => setShowUnitModal(false)}
              style={styles.modalCloseButton}
            >
              <Text style={styles.modalCloseText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  outerScroll: {
    flex: 1,
    backgroundColor: '#F8F8F8',
  },
  scrollContent: {
    paddingBottom: 80,
  },
  invoiceBox: {
    margin: 16,
    padding: 16,
    backgroundColor: '#E5E0D8',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1A980',
  },
  customerBox: {
    margin: 16,
    padding: 16,
    backgroundColor: '#E5E0D8',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1A980',
  },
  discountAdvanceBox: {
    margin: 16,
    padding: 16,
    backgroundColor: '#FFF9F0',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1A980',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
    color: '#748873',
  },
  rowFlex: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  label: {
    width: 130,
    fontSize: 14,
    color: '#555',
  },
  inputSmall: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1A980',
    padding: 8,
    borderRadius: 6,
    fontSize: 14,
    backgroundColor: '#fff',
  },
  inputLarge: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1A980',
    padding: 10,
    borderRadius: 6,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  inputWithRupee: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D1A980',
    borderRadius: 6,
    backgroundColor: '#fff',
    paddingLeft: 10,
  },
  rupeeSymbol: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#748873',
    marginRight: 5,
  },
  inputMoney: {
    flex: 1,
    padding: 8,
    fontSize: 16,
  },
  tableWrapper: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  horizontalScroll: {
    minHeight: 200,
  },
  table: {
    minWidth: 1150,
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E0D8',
    backgroundColor: '#FAFAFA',
  },
  header: {
    backgroundColor: '#E5E0D8',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  headerCell: {
    fontWeight: 'bold',
    paddingVertical: 10,
    paddingHorizontal: 6,
    fontSize: 12,
    textAlign: 'center',
    color: '#748873',
  },
  cell: {
    paddingVertical: 12,
    paddingHorizontal: 6,
    fontSize: 12,
    textAlign: 'center',
    color: '#555',
  },
  calcText: {
    color: '#748873',
    fontWeight: '500',
  },
  amountText: {
    color: '#748873',
    fontWeight: '600',
  },
  dimensionCell: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputCell: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputWithUnit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tinyInput: {
    borderWidth: 1,
    borderColor: '#D1A980',
    padding: 4,
    borderRadius: 4,
    fontSize: 12,
    textAlign: 'center',
    backgroundColor: '#fff',
    width: 60,
  },
  unitButtonInline: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#D1A980',
    borderRadius: 4,
    backgroundColor: '#E5E0D8',
  },
  unitTextInline: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#748873',
  },
  actionCell: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  actionButtonCopy: {
    padding: 6,
    borderRadius: 4,
    backgroundColor: '#E5E0D8',
  },
  actionButtonDelete: {
    padding: 6,
    borderRadius: 4,
    backgroundColor: '#FFE5E5',
  },
  actionButtonAdd: {
    padding: 6,
    borderRadius: 4,
    backgroundColor: '#B0DB9C',
  },
  actionText: {
    fontSize: 16,
  },
  section: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  chargeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  inputChargeLabel: {
    flex: 2,
    borderWidth: 1,
    borderColor: '#D1A980',
    padding: 8,
    borderRadius: 6,
    fontSize: 14,
    backgroundColor: '#fff',
  },
  inputChargeAmount: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1A980',
    padding: 8,
    borderRadius: 6,
    fontSize: 14,
    textAlign: 'right',
    backgroundColor: '#fff',
  },
  removeButton: {
    padding: 4,
  },
  removeText: {
    fontSize: 16,
    color: '#d32f2f',
  },
  textButton: {
    marginTop: 8,
    padding: 10,
    alignItems: 'center',
  },
  textButtonText: {
    color: '#748873',
    fontSize: 14,
    fontWeight: '600',
  },
  gstContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  gstButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#D1A980',
    borderRadius: 6,
    backgroundColor: '#F8F8F8',
  },
  gstButtonActive: {
    backgroundColor: '#E5E0D8',
    borderColor: '#748873',
  },
  gstButtonText: {
    fontSize: 14,
    color: '#748873',
  },
  totalsBox: {
    margin: 16,
    padding: 16,
    backgroundColor: '#F8F8F8',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1A980',
  },
  totalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#748873',
    marginBottom: 12,
    textAlign: 'center',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  totalLabel: {
    fontSize: 16,
    color: '#555',
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#748873',
  },
  grandTotalRow: {
    borderTopWidth: 2,
    borderTopColor: '#D1A980',
    marginTop: 8,
    paddingTop: 8,
  },
  grandTotalLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#748873',
  },
  grandTotalValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#748873',
  },
  discountRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#ddd',
  },
  discountLabel: {
    fontSize: 16,
    color: '#d32f2f',
    fontWeight: '600',
  },
  discountValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#d32f2f',
  },
  balanceDueBox: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#748873',
    borderRadius: 6,
    alignItems: 'center',
  },
  balanceDueText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  buttonRow: {
    flexDirection: 'column',
    gap: 12,
    margin: 16,
    marginBottom: 40,
  },
  pdfButton: {
    backgroundColor: '#D1A980',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  saveButton: {
    backgroundColor: '#748873',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  recordsButton: {
    backgroundColor: '#748873',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#F8F8F8',
    padding: 20,
    borderRadius: 10,
    width: '80%',
    maxWidth: 300,
    borderColor: '#D1A980',
    borderWidth: 2,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    textAlign: 'center',
    color: '#748873',
  },
  modalOption: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E0D8',
  },
  modalOptionText: {
    fontSize: 16,
    textAlign: 'center',
    color: '#748873',
  },
  modalCloseButton: {
    padding: 12,
    marginTop: 8,
    backgroundColor: '#748873',
    borderRadius: 6,
  },
  modalCloseText: {
    color: '#fff',
    fontSize: 16,
    textAlign: 'center',
    fontWeight: 'bold',
  },
});