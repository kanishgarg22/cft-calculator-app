import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, StyleSheet } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

// ===== UNIT OPTIONS =====
const unitOptions = [
    { value: 'inches', label: 'In' },
    { value: 'feet', label: 'Ft' },
    { value: 'mm', label: 'Mm' },
    { value: 'soot', label: 'St' },
];

// ===== CONVERT TO INCHES =====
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

export default function RecordDetailScreen({ route, navigation }) {
    const { record } = route.params;

    // ✅ FIXED PDF GENERATION — NO JSDF, NO LATIN1 ERROR
    const generatePDF = async () => {
        try {
            // Create HTML content
            let htmlContent = `
        <html>
          <head>
            <style>
              body { font-family: Arial, sans-serif; padding: 20px; }
              h2 { color: #333; border-bottom: 2px solid #333; padding-bottom: 10px; }
              table { width: 100%; border-collapse: collapse; margin: 20px 0; }
              th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
              th { background-color: #f2f2f2; }
              .totals { margin-top: 20px; }
              .grand-total { font-weight: bold; font-size: 18px; color: #d32f2f; }
            </style>
          </head>
          <body>
            <h2>INVOICE</h2>
            <p><strong>Invoice #:</strong> ${record.invoiceNumber}</p>
            <p><strong>Date:</strong> ${record.date}</p>
            <p><strong>Sold To:</strong> ${record.soldToName}</p>

            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>L</th>
                  <th>W</th>
                  <th>H</th>
                  <th>Qty</th>
                  <th>CFT</th>
                  <th>Total CFT</th>
                  <th>Rate</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
      `;

            record.rows
                .filter(row => row.length && row.width && row.height)
                .forEach((row, i) => {
                    const cft = calculateCFT(row.length, row.width, row.height, row.lengthUnit, row.widthUnit, row.heightUnit);
                    const qty = parseFloat(row.quantity) || 0;
                    const rate = parseFloat(row.pricePerCft) || 0;
                    const totalCft = cft * qty;
                    const amount = totalCft * rate;

                    htmlContent += `
            <tr>
              <td>${i + 1}</td>
              <td>${row.length} ${unitOptions.find(u => u.value === row.lengthUnit)?.label || ''}</td>
              <td>${row.width} ${unitOptions.find(u => u.value === row.widthUnit)?.label || ''}</td>
              <td>${row.height} ${unitOptions.find(u => u.value === row.heightUnit)?.label || ''}</td>
              <td>${qty}</td>
              <td>${cft.toFixed(3)}</td>
              <td>${totalCft.toFixed(3)}</td>
              <td>Rs ${formatINR(rate)}</td>
              <td>Rs ${formatINR(amount)}</td>
            </tr>
          `;
                });

            htmlContent += `
              </tbody>
            </table>

            <div class="totals">
              <p><strong>Total CFT:</strong> ${record.totals.totalCFT.toFixed(4)}</p>
              <p><strong>Subtotal:</strong> Rs ${formatINR(record.totals.subtotal)}</p>
              <p><strong>GST (${record.gst}%):</strong> Rs ${formatINR(record.totals.gstAmt)}</p>
              <p class="grand-total"><strong>Grand Total:</strong> Rs ${formatINR(record.totals.grand)}</p>
            </div>
          </body>
        </html>
      `;

            // Generate PDF
            const { uri } = await Print.printToFileAsync({
                html: htmlContent,
                base64: false,
            });

            // Share PDF
            if (!(await Sharing.isAvailableAsync())) {
                Alert.alert('Error', 'Sharing is not available on this device');
                return;
            }

            await Sharing.shareAsync(uri, {
                mimeType: 'application/pdf',
                dialogTitle: 'Share Invoice PDF',
            });

        } catch (e) {
            Alert.alert('Error', 'Failed to generate PDF');
            console.error(e);
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Text style={styles.backText}>⬅️ Back</Text>
                </TouchableOpacity>
                <Text style={styles.title}>📄 Invoice Details</Text>
                <TouchableOpacity onPress={generatePDF} style={styles.pdfButton}>
                    <Text style={styles.pdfButtonText}>📥 PDF</Text>
                </TouchableOpacity>
            </View>

            <ScrollView style={styles.content}>
                <View style={styles.infoBox}>
                    <Text style={styles.infoLabel}>Invoice #:</Text>
                    <Text style={styles.infoValue}>{record.invoiceNumber}</Text>
                </View>

                <View style={styles.infoBox}>
                    <Text style={styles.infoLabel}>Date:</Text>
                    <Text style={styles.infoValue}>{record.date}</Text>
                </View>

                <View style={styles.infoBox}>
                    <Text style={styles.infoLabel}>Sold To:</Text>
                    <Text style={styles.infoValue}>{record.soldToName}</Text>
                </View>

                <View style={styles.tableHeader}>
                    <Text style={[styles.tableCell, { minWidth: 30 }]}>#</Text>
                    <Text style={[styles.tableCell, { minWidth: 80 }]}>L</Text>
                    <Text style={[styles.tableCell, { minWidth: 80 }]}>W</Text>
                    <Text style={[styles.tableCell, { minWidth: 80 }]}>H</Text>
                    <Text style={[styles.tableCell, { minWidth: 50 }]}>Qty</Text>
                    <Text style={[styles.tableCell, { minWidth: 70 }]}>CFT</Text>
                    <Text style={[styles.tableCell, { minWidth: 80 }]}>Total CFT</Text>
                    <Text style={[styles.tableCell, { minWidth: 80 }]}>Rate</Text>
                    <Text style={[styles.tableCell, { minWidth: 100 }]}>Amount</Text>
                </View>

                {record.rows
                    .filter(row => row.length && row.width && row.height)
                    .map((row, i) => {
                        const cft = calculateCFT(row.length, row.width, row.height, row.lengthUnit, row.widthUnit, row.heightUnit);
                        const qty = parseFloat(row.quantity) || 0;
                        const rate = parseFloat(row.pricePerCft) || 0;
                        const totalCft = cft * qty;
                        const amount = totalCft * rate;

                        return (
                            <View key={i} style={styles.tableRow}>
                                <Text style={[styles.tableCell, { minWidth: 30 }]}>{i + 1}</Text>
                                <Text style={[styles.tableCell, { minWidth: 80 }]}>
                                    {row.length} {unitOptions.find(u => u.value === row.lengthUnit)?.label || ''}
                                </Text>
                                <Text style={[styles.tableCell, { minWidth: 80 }]}>
                                    {row.width} {unitOptions.find(u => u.value === row.widthUnit)?.label || ''}
                                </Text>
                                <Text style={[styles.tableCell, { minWidth: 80 }]}>
                                    {row.height} {unitOptions.find(u => u.value === row.heightUnit)?.label || ''}
                                </Text>
                                <Text style={[styles.tableCell, { minWidth: 50 }]}>{qty}</Text>
                                <Text style={[styles.tableCell, { minWidth: 70 }]}>{cft.toFixed(3)}</Text>
                                <Text style={[styles.tableCell, { minWidth: 80 }]}>{totalCft.toFixed(3)}</Text>
                                <Text style={[styles.tableCell, { minWidth: 80 }]}>Rs {formatINR(rate)}</Text>
                                <Text style={[styles.tableCell, { minWidth: 100 }]}>Rs {formatINR(amount)}</Text>
                            </View>
                        );
                    })
                }

                <View style={styles.totalsBox}>
                    <Text style={styles.totalTitle}>📊 Invoice Totals</Text>
                    <View style={styles.totalRow}>
                        <Text style={styles.totalLabel}>Total CFT:</Text>
                        <Text style={styles.totalValue}>{record.totals.totalCFT.toFixed(4)}</Text>
                    </View>
                    <View style={styles.totalRow}>
                        <Text style={styles.totalLabel}>Subtotal:</Text>
                        <Text style={styles.totalValue}>Rs {formatINR(record.totals.subtotal)}</Text>
                    </View>
                    <View style={styles.totalRow}>
                        <Text style={styles.totalLabel}>GST ({record.gst}%):</Text>
                        <Text style={styles.totalValue}>Rs {formatINR(record.totals.gstAmt)}</Text>
                    </View>
                    <View style={[styles.totalRow, styles.grandTotalRow]}>
                        <Text style={styles.grandTotalLabel}>Grand Total:</Text>
                        <Text style={styles.grandTotalValue}>Rs {formatINR(record.totals.grand)}</Text>
                    </View>
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        backgroundColor: '#f5f5f5',
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },
    backButton: {
        padding: 8,
    },
    backText: {
        fontSize: 16,
    },
    title: {
        fontSize: 18,
        fontWeight: '600',
        color: '#333',
    },
    pdfButton: {
        backgroundColor: '#4CAF50',
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 6,
    },
    pdfButtonText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },
    content: {
        flex: 1,
    },
    infoBox: {
        flexDirection: 'row',
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },
    infoLabel: {
        fontWeight: '600',
        width: 100,
        color: '#555',
    },
    infoValue: {
        flex: 1,
        fontSize: 16,
    },
    tableHeader: {
        flexDirection: 'row',
        backgroundColor: '#e3f2fd',
        padding: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#ccc',
    },
    tableRow: {
        flexDirection: 'row',
        padding: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
        backgroundColor: '#fafafa',
    },
    tableCell: {
        fontSize: 12,
        paddingVertical: 4,
        textAlign: 'center',
        color: '#555',
    },
    totalsBox: {
        margin: 16,
        padding: 16,
        backgroundColor: '#e8f5e9',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#a5d6a7',
    },
    totalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#2e7d32',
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
        color: '#333',
    },
    grandTotalRow: {
        borderTopWidth: 1,
        borderTopColor: '#a5d6a7',
        marginTop: 8,
        paddingTop: 8,
    },
    grandTotalLabel: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#d32f2f',
    },
    grandTotalValue: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#d32f2f',
    },
});