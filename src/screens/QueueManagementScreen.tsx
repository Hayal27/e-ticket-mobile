import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView,
  Alert, ActivityIndicator, Modal, FlatList, RefreshControl, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logActivity } from '../services/activityLog';

const API_BASE_URL = 'https://station.backend.wingtechai.com';

const VEHICLE_LEVELS = [
  { value: '1', display: 'አነስተኛ ደረጃ 1' },
  { value: '2', display: 'አነስተኛ ደረጃ 2' },
  { value: '3', display: 'አነስተኛ ደረጃ 3' },
  { value: '4', display: 'መለስተኛ ደረጃ 1' },
  { value: '5', display: 'መለስተኛ ደረጃ 2' },
  { value: '6', display: 'መለስተኛ ደረጃ 3' },
];

interface Vehicle {
  id: number;
  plateNo: string;
  carType: string;
  seatCapacity: number;
  vehicle_level: string;
}

interface Tariff {
  id: number;
  source: string;
  destination: string;
  price: number;
  vehicle_level: string;
}

interface Queue {
  id: string;
  vehicle_id: string;
  plate_no?: string;
  status: string;
  source?: string;
  destination?: string;
  price?: number;
}

const QueueManagementScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [queues, setQueues] = useState<Queue[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [selectedTariff, setSelectedTariff] = useState<Tariff | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [showTariffModal, setShowTariffModal] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [userToken, setUserToken] = useState<string | null>(null);

  useEffect(() => {
    getUserToken();
  }, []);

  useEffect(() => {
    if (userToken) fetchAllData();
  }, [userToken]);

  const getUserToken = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      setUserToken(token);
    } catch (error) {
      console.error('Error getting user token:', error);
    }
  };

  const fetchAllData = async () => {
    if (!userToken) return;
    setIsLoading(true);
    try {
      const [vehiclesRes, tariffsRes, queuesRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/getVehicle`, { headers: { Authorization: `Bearer ${userToken}` } }),
        fetch(`${API_BASE_URL}/api/getTariff`, { headers: { Authorization: `Bearer ${userToken}` } }),
        fetch(`${API_BASE_URL}/api/getQueues`, { headers: { Authorization: `Bearer ${userToken}` } }),
      ]);

      if (vehiclesRes.ok) {
        const data = await vehiclesRes.json();
        setVehicles(Array.isArray(data) ? data : data.vehicles || []);
      }
      if (tariffsRes.ok) {
        const data = await tariffsRes.json();
        setTariffs(Array.isArray(data) ? data : data.tariffs || []);
      }
      if (queuesRes.ok) {
        const data = await queuesRes.json();
        setQueues(Array.isArray(data) ? data : data.queues || []);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      Alert.alert('Error', 'Failed to load data');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const handleSubmit = async () => {
    if (!userToken || !selectedVehicle || !selectedTariff) {
      Alert.alert('Error', 'Please select both vehicle and tariff');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/addQueues`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          plateNo: selectedVehicle.plateNo,
          tariffId: selectedTariff.id,
        }),
      });

      if (response.ok) {
        const result = await response.json();
        
        // Log activity
        try {
          await logActivity.queueCreated(
            result.queue?.id || `queue_${Date.now()}`,
            `${selectedVehicle.plateNo} - ${selectedTariff.source} to ${selectedTariff.destination}`,
            {
              vehicle: selectedVehicle.plateNo,
              tariff: selectedTariff.id,
              source: selectedTariff.source,
              destination: selectedTariff.destination,
              price: selectedTariff.price,
            }
          );
        } catch (logError) {
          console.error('Error logging activity:', logError);
        }
        
        Alert.alert('Success', 'Queue created successfully');
        setSelectedVehicle(null);
        setSelectedTariff(null);
        setShowAddForm(false);
        fetchAllData();
      } else {
        const errorData = await response.json();
        Alert.alert('Error', errorData.message || 'Failed to create queue');
      }
    } catch (error) {
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getVehicleLevelDisplay = (level: string) => {
    const option = VEHICLE_LEVELS.find(opt => opt.value === String(level));
    return option ? option.display : level;
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'waiting': return '#f59e0b';
      case 'in progress': return '#3b82f6';
      case 'completed': return '#10b981';
      default: return '#6b7280';
    }
  };

  const filteredQueues = useMemo(() => {
    let filtered = [...queues];
    if (statusFilter !== 'All') filtered = filtered.filter(q => q.status === statusFilter);
    if (searchTerm.trim()) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(q =>
        q.vehicle_id?.toLowerCase().includes(search) ||
        q.plate_no?.toLowerCase().includes(search) ||
        q.source?.toLowerCase().includes(search) ||
        q.destination?.toLowerCase().includes(search)
      );
    }
    return filtered;
  }, [queues, searchTerm, statusFilter]);

  const renderQueueCard = ({ item }: { item: Queue }) => (
    <View style={styles.queueCard}>
      <View style={styles.queueHeader}>
        <View style={styles.queueIcon}>
          <Ionicons name="list" size={24} color="#3b82f6" />
        </View>
        <View style={styles.queueInfo}>
          <Text style={styles.queueId}>Queue #{item.id}</Text>
          <Text style={styles.vehicleId}>{item.plate_no || item.vehicle_id}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) + '20' }]}>
          <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
            {item.status}
          </Text>
        </View>
      </View>
      {(item.source || item.destination) && (
        <View style={styles.routeContainer}>
          <Text style={styles.routeText}>{item.source} → {item.destination}</Text>
        </View>
      )}
      {item.price && (
        <View style={styles.priceContainer}>
          <Ionicons name="cash" size={16} color="#10b981" />
          <Text style={styles.priceText}>{item.price} Birr</Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#1f2937" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Queue Management</Text>
          <TouchableOpacity onPress={() => setShowAddForm(true)}>
            <Ionicons name="add-circle" size={28} color="#3b82f6" />
          </TouchableOpacity>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search" size={20} color="#6b7280" />
          <TextInput
            style={styles.searchInput}
            value={searchTerm}
            onChangeText={setSearchTerm}
            placeholder="Search queues..."
            placeholderTextColor="#9ca3af"
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterChips}>
          {['All', 'Waiting', 'In Progress', 'Completed'].map((status) => (
            <TouchableOpacity
              key={status}
              style={[styles.chip, statusFilter === status && styles.chipActive]}
              onPress={() => setStatusFilter(status)}
            >
              <Text style={[styles.chipText, statusFilter === status && styles.chipTextActive]}>
                {status}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{queues.length}</Text>
            <Text style={styles.statLabel}>Total</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{vehicles.length}</Text>
            <Text style={styles.statLabel}>Vehicles</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{tariffs.length}</Text>
            <Text style={styles.statLabel}>Routes</Text>
          </View>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      ) : (
        <FlatList
          data={filteredQueues}
          renderItem={renderQueueCard}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => { setIsRefreshing(true); fetchAllData(); }} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="list-outline" size={64} color="#d1d5db" />
              <Text style={styles.emptyText}>No queues found</Text>
            </View>
          }
        />
      )}

      <Modal visible={showAddForm} animationType="slide" transparent={true}>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create New Queue</Text>
              <TouchableOpacity onPress={() => setShowAddForm(false)}>
                <Ionicons name="close" size={24} color="#6b7280" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.formScroll}>
              <TouchableOpacity style={styles.selectButton} onPress={() => setShowVehicleModal(true)}>
                <Text style={selectedVehicle ? styles.selectButtonText : styles.selectPlaceholder}>
                  {selectedVehicle ? selectedVehicle.plateNo : 'Select Vehicle'}
                </Text>
                <Ionicons name="chevron-forward" size={20} color="#6b7280" />
              </TouchableOpacity>

              <TouchableOpacity style={styles.selectButton} onPress={() => setShowTariffModal(true)}>
                <Text style={selectedTariff ? styles.selectButtonText : styles.selectPlaceholder}>
                  {selectedTariff ? `${selectedTariff.source} → ${selectedTariff.destination}` : 'Select Route'}
                </Text>
                <Ionicons name="chevron-forward" size={20} color="#6b7280" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.submitButton, (!selectedVehicle || !selectedTariff) && styles.submitButtonDisabled]}
                onPress={handleSubmit}
                disabled={!selectedVehicle || !selectedTariff || isSubmitting}
              >
                {isSubmitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitButtonText}>Create Queue</Text>}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={showVehicleModal} animationType="slide" transparent={true}>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Vehicle</Text>
              <TouchableOpacity onPress={() => setShowVehicleModal(false)}>
                <Ionicons name="close" size={24} color="#6b7280" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={vehicles}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.listItem}
                  onPress={() => { setSelectedVehicle(item); setShowVehicleModal(false); }}
                >
                  <Text style={styles.listItemText}>{item.plateNo} - {item.carType}</Text>
                </TouchableOpacity>
              )}
              keyExtractor={(item) => item.id.toString()}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={showTariffModal} animationType="slide" transparent={true}>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Route</Text>
              <TouchableOpacity onPress={() => setShowTariffModal(false)}>
                <Ionicons name="close" size={24} color="#6b7280" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={tariffs}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.listItem}
                  onPress={() => { setSelectedTariff(item); setShowTariffModal(false); }}
                >
                  <Text style={styles.listItemText}>{item.source} → {item.destination} ({item.price} Birr)</Text>
                </TouchableOpacity>
              )}
              keyExtractor={(item) => item.id.toString()}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  header: { backgroundColor: '#fff', paddingTop: Platform.OS === 'ios' ? 50 : 20, paddingBottom: 16, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#1f2937' },
  searchBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f3f4f6', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12 },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 16, color: '#1f2937' },
  filterChips: { marginBottom: 12 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#f3f4f6', marginRight: 8 },
  chipActive: { backgroundColor: '#3b82f6' },
  chipText: { fontSize: 14, color: '#6b7280', fontWeight: '500' },
  chipTextActive: { color: '#fff' },
  statsContainer: { flexDirection: 'row', gap: 8 },
  statCard: { flex: 1, backgroundColor: '#eff6ff', padding: 12, borderRadius: 12, alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: 'bold', color: '#3b82f6' },
  statLabel: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  listContainer: { padding: 16 },
  queueCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  queueHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  queueIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  queueInfo: { flex: 1 },
  queueId: { fontSize: 16, fontWeight: 'bold', color: '#1f2937' },
  vehicleId: { fontSize: 14, color: '#6b7280', marginTop: 2 },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  statusText: { fontSize: 12, fontWeight: '600' },
  routeContainer: { paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  routeText: { fontSize: 14, color: '#374151' },
  priceContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  priceText: { fontSize: 16, fontWeight: '600', color: '#10b981', marginLeft: 8 },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 18, fontWeight: '600', color: '#6b7280', marginTop: 16 },
  modalContainer: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1f2937' },
  formScroll: { padding: 20 },
  selectButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, padding: 16, marginBottom: 16 },
  selectButtonText: { fontSize: 16, color: '#1f2937' },
  selectPlaceholder: { fontSize: 16, color: '#9ca3af' },
  submitButton: { backgroundColor: '#3b82f6', borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  submitButtonDisabled: { backgroundColor: '#93c5fd' },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  listItem: { padding: 16, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  listItemText: { fontSize: 16, color: '#1f2937' },
});

export default QueueManagementScreen;
