import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Alert,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { fetchRecords, deleteRecord as deleteFromFirestore } from '../services/recordService';

export default function RecordsScreen({ navigation }) {
  const { currentUser, logout } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadRecords();
    const unsub = navigation.addListener('focus', loadRecords);
    return unsub;
  }, [navigation]);

  const loadRecords = async () => {
    setLoading(true);
    try {
      const data = await fetchRecords(currentUser.uid);
      setRecords(data);
    } catch (e) {
      Alert.alert('Error', 'Failed to load records');
    } finally {
      setLoading(false);
    }
  };

  const deleteRecord = async (id) => {
    Alert.alert('Delete Record', 'Are you sure you want to delete this record?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await deleteFromFirestore(currentUser.uid, id);
            setRecords((prev) => prev.filter((r) => r.id !== id));
          } catch (e) {
            Alert.alert('Error', 'Failed to delete record');
          }
        },
      },
    ]);
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: logout },
    ]);
  };

  const viewRecord = (record) => {
    navigation.navigate('RecordDetail', { record });
  };

  // ✅ Helper function to safely get grand total (backward compatible)
  const getGrandTotal = (totals) => {
    if (!totals) return 0;
    return totals.grandTotal || totals.grand || 0;
  };

  // ✅ Helper function to get balance due
  const getBalanceDue = (totals) => {
    if (!totals) return null;
    return totals.balanceDue;
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.outerScroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={styles.title}>📁 Saved Records</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('NewCalculation')}
          style={styles.newButton}
        >
          <Text style={styles.newButtonText}>➕ New Calculation</Text>
        </TouchableOpacity>
      </View>

      {records.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>No records saved yet.</Text>
          <Text style={styles.emptySubtitle}>
            Create a calculation and tap "Save Record" to see it here.
          </Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('NewCalculation')}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>Create First Record</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={records}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => {
            const grandTotal = getGrandTotal(item.totals);
            const balanceDue = getBalanceDue(item.totals);
            const hasDiscount = item.discount && parseFloat(item.discount) > 0;
            const hasAdvance = item.advancePaid && parseFloat(item.advancePaid) > 0;

            return (
              <View style={styles.recordCard}>
                <TouchableOpacity
                  onPress={() => viewRecord(item)}
                  style={styles.recordTouchable}
                >
                  <Text style={styles.recordName}>
                    {item.buyerName || item.soldToName || 'Unnamed Customer'}
                  </Text>
                  <Text style={styles.recordMeta}>
                    Invoice: <Text style={styles.invoiceNumber}>{item.invoiceNumber}</Text> | Date:{' '}
                    {item.date}
                  </Text>

                  {item.soldByName ? (
                    <Text style={styles.recordMeta}>
                      Sold By: <Text style={styles.soldByText}>{item.soldByName}</Text>
                    </Text>
                  ) : null}

                  {item.vehicleNumber ? (
                    <Text style={styles.recordMeta}>
                      Vehicle: <Text style={styles.soldByText}>{item.vehicleNumber}</Text>
                    </Text>
                  ) : null}

                  {item.description ? (
                    <Text style={styles.recordMeta}>
                      Desc: <Text style={{ color: '#555' }}>{item.description}</Text>
                    </Text>
                  ) : null}

                  {/* ✅ Show Grand Total */}
                  <Text style={styles.recordTotal}>
                    Grand Total:{' '}
                    <Text style={styles.amountHighlight}>
                      ₹{grandTotal.toFixed(2)}
                    </Text>
                  </Text>

                  {/* ✅ Show Discount if exists */}
                  {hasDiscount && (
                    <Text style={styles.recordDiscount}>
                      Discount: <Text style={styles.discountAmount}>-₹{parseFloat(item.discount).toFixed(2)}</Text>
                    </Text>
                  )}

                  {/* ✅ Show Advance if exists */}
                  {hasAdvance && (
                    <Text style={styles.recordDiscount}>
                      Advance Paid: <Text style={styles.discountAmount}>-₹{parseFloat(item.advancePaid).toFixed(2)}</Text>
                    </Text>
                  )}

                  {/* ✅ Show Balance Due if discount or advance exists */}
                  {(hasDiscount || hasAdvance) && balanceDue !== null && (
                    <Text style={styles.recordBalance}>
                      Balance Due:{' '}
                      <Text style={styles.balanceAmount}>
                        ₹{balanceDue.toFixed(2)}
                      </Text>
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => deleteRecord(item.id)}
                  style={styles.deleteButton}
                >
                  <Text style={styles.deleteText}>🗑️</Text>
                </TouchableOpacity>
              </View>
            );
          }}
          showsVerticalScrollIndicator={false}
          scrollEnabled={false}
          contentContainerStyle={{ paddingBottom: 40 }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F9F0',
  },
  outerScroll: {
    flex: 1,
    backgroundColor: '#F5F9F0',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 80,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 32,
    paddingHorizontal: 2,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#1E5C0A',
    letterSpacing: 0.5,
  },
  newButton: {
    backgroundColor: '#1E5C0A',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  newButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  loadingText: {
    textAlign: 'center',
    marginTop: 60,
    fontSize: 18,
    color: '#1E5C0A',
    fontWeight: '500',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
    marginTop: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1E5C0A',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 15,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
  },
  primaryButton: {
    backgroundColor: '#1E5C0A',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  recordCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 18,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#DCF0C3',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  recordTouchable: {
    flex: 1,
  },
  recordName: {
    fontSize: 17,
    fontWeight: '600',
    color: '#333',
    marginBottom: 6,
  },
  recordMeta: {
    fontSize: 13,
    color: '#666',
    marginBottom: 4,
    lineHeight: 18,
  },
  invoiceNumber: {
    fontWeight: '600',
    color: '#1E5C0A',
  },
  soldByText: {
    fontWeight: '500',
    color: '#1E5C0A',
  },
  recordTotal: {
    fontSize: 15,
    fontWeight: '600',
    color: '#555',
    marginTop: 4,
  },
  amountHighlight: {
    color: '#1E5C0A',
    fontWeight: '700',
  },
  // ✅ NEW: Discount and Advance styling
  recordDiscount: {
    fontSize: 13,
    color: '#666',
    marginTop: 3,
  },
  discountAmount: {
    color: '#d32f2f',
    fontWeight: '600',
  },
  // ✅ NEW: Balance Due styling
  recordBalance: {
    fontSize: 15,
    fontWeight: '600',
    color: '#555',
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#DCF0C3',
  },
  balanceAmount: {
    color: '#1E5C0A',
    fontWeight: '700',
    fontSize: 16,
  },
  deleteButton: {
    padding: 10,
    marginLeft: 12,
  },
  deleteText: {
    fontSize: 20,
    color: '#1E5C0A',
  },
});