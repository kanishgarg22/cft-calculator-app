import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, StyleSheet } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const unitOptions = [
  { value: 'inches', label: 'In' },
  { value: 'feet', label: 'Ft' },
  { value: 'mm', label: 'Mm' },
  { value: 'soot', label: 'St' },
];

const convertToInches = (value, unit) => {
  if (value === '' || value === null || isNaN(Number(value))) return 0;
  const num = parseFloat(value);
  switch (unit) {
    case 'feet': return num * 12;
    case 'mm': return num / 25.4;
    case 'soot': return num / 8;
    default: return num;
  }
};

const calculateCFT = (l, w, h, lUnit, wUnit, hUnit) => {
  if (!l || !w || !h) return 0;
  return (convertToInches(l, lUnit) * convertToInches(w, wUnit) * convertToInches(h, hUnit)) / 1728;
};

const formatINR = (num) => {
  if (num === null || num === undefined || isNaN(num)) return '0.00';
  return Number(num).toFixed(2);
};

export default function RecordDetailScreen({ route, navigation }) {
  const { record } = route.params;

  const generatePDF = async () => {
    try {
      let html = `
        <html><head><style>
          body { font-family: Arial, sans-serif; padding: 20px; }
          h2 { color: #1E5C0A; border-bottom: 2px solid #6B8030; padding-bottom: 10px; }
          table { width: 100%; border-collapse: collapse; margin: 20px 0; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          th { background-color: #DCF0C3; color: #1E5C0A; }
          .grand-total { font-weight: bold; font-size: 18px; color: #1E5C0A; }
        </style></head><body>
          <h2>CFT INVOICE</h2>
          <p><strong>Invoice #:</strong> ${record.invoiceNumber}</p>
          <p><strong>Date:</strong> ${record.date}</p>
          <p><strong>Sold To:</strong> ${record.buyerName || record.soldToName || ''}</p>
          ${record.soldByName ? `<p><strong>Sold By:</strong> ${record.soldByName}</p>` : ''}
          ${record.vehicleNumber ? `<p><strong>Vehicle No:</strong> ${record.vehicleNumber}</p>` : ''}
          ${record.description ? `<p><strong>Description:</strong> ${record.description}</p>` : ''}
          <table>
            <thead><tr>
              <th>#</th><th>Item</th><th>L</th><th>W</th><th>H</th>
              <th>Qty</th><th>CFT</th><th>Total CFT</th><th>Rate</th><th>Amount</th>
            </tr></thead>
            <tbody>`;

      record.rows.filter(r => r.length && r.width && r.height).forEach((row, i) => {
        const cft = calculateCFT(row.length, row.width, row.height, row.lengthUnit, row.widthUnit, row.heightUnit);
        const qty = parseFloat(row.quantity) || 0;
        const rate = parseFloat(row.pricePerCft) || 0;
        const totalCft = cft * qty;
        const amount = totalCft * rate;
        html += `<tr>
          <td>${i + 1}</td>
          <td>${row.itemName || ''}</td>
          <td>${row.length} ${unitOptions.find(u => u.value === row.lengthUnit)?.label || ''}</td>
          <td>${row.width} ${unitOptions.find(u => u.value === row.widthUnit)?.label || ''}</td>
          <td>${row.height} ${unitOptions.find(u => u.value === row.heightUnit)?.label || ''}</td>
          <td>${qty}</td><td>${cft.toFixed(3)}</td><td>${totalCft.toFixed(3)}</td>
          <td>₹${formatINR(rate)}</td><td>₹${formatINR(amount)}</td>
        </tr>`;
      });

      const grandTotal = record.totals?.grandTotal || record.totals?.grand || 0;
      html += `</tbody></table>
        <p><strong>Total CFT:</strong> ${(record.totals?.totalCFT || 0).toFixed(4)}</p>
        <p><strong>Subtotal:</strong> ₹${formatINR(record.totals?.subtotal)}</p>
        <p><strong>GST (${record.gst || 0}%):</strong> ₹${formatINR(record.totals?.gstAmt)}</p>
        <p class="grand-total"><strong>Grand Total:</strong> ₹${formatINR(grandTotal)}</p>
        </body></html>`;

      const { uri } = await Print.printToFileAsync({ html, base64: false });
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Error', 'Sharing not available');
        return;
      }
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Share Invoice PDF' });
    } catch (e) {
      Alert.alert('Error', 'Failed to generate PDF');
    }
  };

  const grandTotal = record.totals?.grandTotal || record.totals?.grand || 0;
  const buyerLabel = record.buyerName || record.soldToName || '—';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Invoice Details</Text>
        <TouchableOpacity onPress={generatePDF} style={styles.pdfButton}>
          <Text style={styles.pdfButtonText}>📥 PDF</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Info rows */}
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Invoice #</Text>
            <Text style={styles.infoValue}>{record.invoiceNumber}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Date</Text>
            <Text style={styles.infoValue}>{record.date}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Sold To</Text>
            <Text style={styles.infoValue}>{buyerLabel}</Text>
          </View>
          {record.soldByName ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Sold By</Text>
              <Text style={styles.infoValue}>{record.soldByName}</Text>
            </View>
          ) : null}
          {record.vehicleNumber ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Vehicle No</Text>
              <Text style={styles.infoValue}>{record.vehicleNumber}</Text>
            </View>
          ) : null}
          {record.description ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Description</Text>
              <Text style={styles.infoValue}>{record.description}</Text>
            </View>
          ) : null}
        </View>

        {/* Items table */}
        <Text style={styles.sectionTitle}>📦 Items</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View>
            <View style={styles.tableHeader}>
              {['#', 'Item', 'L', 'W', 'H', 'Qty', 'CFT', 'T.CFT', 'Rate', 'Amount'].map(h => (
                <Text key={h} style={[styles.tableCell, styles.headerCell, h === 'Item' ? { minWidth: 100 } : {}]}>{h}</Text>
              ))}
            </View>
            {record.rows.filter(r => r.length && r.width && r.height).map((row, i) => {
              const cft = calculateCFT(row.length, row.width, row.height, row.lengthUnit, row.widthUnit, row.heightUnit);
              const qty = parseFloat(row.quantity) || 0;
              const rate = parseFloat(row.pricePerCft) || 0;
              const totalCft = cft * qty;
              const amount = totalCft * rate;
              return (
                <View key={i} style={[styles.tableRow, i % 2 === 0 ? styles.tableRowEven : {}]}>
                  <Text style={styles.tableCell}>{i + 1}</Text>
                  <Text style={[styles.tableCell, { minWidth: 100 }]}>{row.itemName || '—'}</Text>
                  <Text style={styles.tableCell}>{row.length} {unitOptions.find(u => u.value === row.lengthUnit)?.label}</Text>
                  <Text style={styles.tableCell}>{row.width} {unitOptions.find(u => u.value === row.widthUnit)?.label}</Text>
                  <Text style={styles.tableCell}>{row.height} {unitOptions.find(u => u.value === row.heightUnit)?.label}</Text>
                  <Text style={styles.tableCell}>{qty}</Text>
                  <Text style={styles.tableCell}>{cft.toFixed(3)}</Text>
                  <Text style={styles.tableCell}>{totalCft.toFixed(3)}</Text>
                  <Text style={styles.tableCell}>₹{formatINR(rate)}</Text>
                  <Text style={[styles.tableCell, styles.amountCell]}>₹{formatINR(amount)}</Text>
                </View>
              );
            })}
          </View>
        </ScrollView>

        {/* Totals */}
        <View style={styles.totalsBox}>
          <Text style={styles.totalTitle}>📊 Invoice Totals</Text>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total CFT:</Text>
            <Text style={styles.totalValue}>{(record.totals?.totalCFT || 0).toFixed(4)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Subtotal:</Text>
            <Text style={styles.totalValue}>₹{formatINR(record.totals?.subtotal)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>GST ({record.gst || 0}%):</Text>
            <Text style={styles.totalValue}>₹{formatINR(record.totals?.gstAmt)}</Text>
          </View>
          <View style={[styles.totalRow, styles.grandTotalRow]}>
            <Text style={styles.grandTotalLabel}>Grand Total:</Text>
            <Text style={styles.grandTotalValue}>₹{formatINR(grandTotal)}</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F9F0' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 16, backgroundColor: '#DCF0C3',
    borderBottomWidth: 1, borderBottomColor: '#6B8030',
  },
  backButton: { padding: 8 },
  backText: { fontSize: 16, color: '#1E5C0A', fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '700', color: '#1E5C0A' },
  pdfButton: {
    backgroundColor: '#1E5C0A', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 6,
  },
  pdfButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  content: { flex: 1 },
  infoCard: {
    margin: 16, backgroundColor: '#fff', borderRadius: 10,
    borderWidth: 1, borderColor: '#DCF0C3',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 3, elevation: 2,
  },
  infoRow: {
    flexDirection: 'row', padding: 14,
    borderBottomWidth: 1, borderBottomColor: '#F0F8E8',
  },
  infoLabel: { fontWeight: '700', width: 110, color: '#1E5C0A', fontSize: 14 },
  infoValue: { flex: 1, fontSize: 14, color: '#333' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1E5C0A', marginHorizontal: 16, marginBottom: 8 },
  tableHeader: { flexDirection: 'row', backgroundColor: '#DCF0C3', paddingVertical: 8 },
  tableRow: { flexDirection: 'row', paddingVertical: 8, backgroundColor: '#fff' },
  tableRowEven: { backgroundColor: '#FAFEF8' },
  tableCell: { minWidth: 70, fontSize: 12, paddingHorizontal: 6, textAlign: 'center', color: '#555' },
  headerCell: { fontWeight: '700', color: '#1E5C0A' },
  amountCell: { color: '#1E5C0A', fontWeight: '600' },
  totalsBox: {
    margin: 16, padding: 16, backgroundColor: '#fff',
    borderRadius: 10, borderWidth: 1, borderColor: '#DCF0C3',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 3, elevation: 2,
  },
  totalTitle: { fontSize: 18, fontWeight: 'bold', color: '#1E5C0A', marginBottom: 12, textAlign: 'center' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  totalLabel: { fontSize: 15, color: '#555' },
  totalValue: { fontSize: 15, fontWeight: '600', color: '#333' },
  grandTotalRow: { borderTopWidth: 2, borderTopColor: '#DCF0C3', marginTop: 8, paddingTop: 8 },
  grandTotalLabel: { fontSize: 18, fontWeight: 'bold', color: '#1E5C0A' },
  grandTotalValue: { fontSize: 18, fontWeight: 'bold', color: '#1E5C0A' },
});
