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

interface Tariff {
  id: number;
  source: string;
  destination: string;
  price: number;
  vehicle_level: string;
  distance?: number;
  duration?: string;
  service_charge?: number;
  status?: string;
}

interface TariffFormData {
  source: string;
  destination: string;
  price: string;
  vehicle_level: string;
  distance: string;
  service_charge: string;
}

const TariffManagementScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState<TariffFormData>({
    source: '',
    destination: '',
    price: '',
    vehicle_level: '',
    distance: '',
    service_charge: '',
  });
  
  const [searchTerm, setSearchTerm] = useState('');
  const [filterLevel, setFilterLevel] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showLevelModal, setShowLevelModal] = useState(false);
  const [userToken, setUserToken] = useState<string | null>(null);

  useEffect(() => {
    getUserToken();
  }, []);

  useEffect(() => {
    if (userToken) fetchTariffs();
  }, [userToken]);

  const getUserToken = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      setUserToken(token);
    } catch (error) {
      console.error('Error getting user token:', error);
    }
  };

  const fetchTariffs = async () => {
    if (!userToken) return;
    setIsLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/getTariff`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      
      if (response.ok) {
        const data = await response.json();
        setTariffs(Array.isArray(data) ? data : data.tariffs || []);
      } else {
        Alert.alert('Error', 'Failed to fetch tariffs');
      }
    } catch (error) {
      console.error('Error fetching tariffs:', error);
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const handleSubmit = async () => {
    if (!userToken) {
      Alert.alert('Error', 'You must be logged in');
      return;
    }

    if (!formData.source || !formData.destination || !formData.price || !formData.vehicle_level) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    const price = parseFloat(formData.price);
    if (isNaN(price) || price <= 0) {
      Alert.alert('Error', 'Price must be a valid positive number');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        source: formData.source,
        destination: formData.destination,
        price: price,
        vehicle_level: formData.vehicle_level,
        distance: formData.distance ? parseFloat(formData.distance) : undefined,
        service_charge: formData.service_charge ? parseFloat(formData.service_charge) : undefined,
      };

      const response = await fetch(`${API_BASE_URL}/api/addTariff`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const result = await response.json();
        
        // Log activity
        try {
          await logActivity.tariffCreated(
            result.tariff?.id || `tariff_${Date.now()}`,
            `${formData.source} to ${formData.destination}`,
            {
              source: formData.source,
              destination: formData.destination,
              price: price,
              vehicle_level: formData.vehicle_level,
              distance: formData.distance,
              service_charge: formData.service_charge,
            }
          );
        } catch (logError) {
          console.error('Error logging activity:', logError);
        }
        
        Alert.alert('Success', 'Tariff added successfully');
        setFormData({
          source: '',
          destination: '',
          price: '',
          vehicle_level: '',
          distance: '',
          service_charge: '',
        });
        setShowForm(false);
        fetchTariffs();
      } else {
        const errorData = await response.json();
        Alert.alert('Error', errorData.message || 'Failed to add tariff');
      }
    } catch (error) {
      console.error('Error adding tariff:', error);
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getVehicleLevelDisplay = (level: string) => {
    const option = VEHICLE_LEVELS.find(opt => opt.value === String(level));
    return option ? option.display : level;
  };

  const filteredTariffs = useMemo(() => {
    let filtered = [...tariffs];
    
    if (filterLevel !== 'all') {
      filtered = filtered.filter(t => String(t.vehicle_level) === filterLevel);
    }
    
    if (searchTerm.trim()) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(t =>
        t.source?.toLowerCase().includes(search) ||
        t.destination?.toLowerCase().includes(search) ||
        t.price?.toString().includes(search)
      );
    }
    
    return filtered;
  }, [tariffs, searchTerm, filterLevel]);

  const avgPrice = useMemo(() => {
    if (tariffs.length === 0) return 0;
    const sum = tariffs.reduce((acc, t) => acc + (t.price || 0), 0);
    return (sum / tariffs.length).toFixed(2);
  }, [tariffs]);

  const renderTariffCard = ({ item }: { item: Tariff }) => (
    <View style={styles.tariffCard}>
      <View style={styles.tariffHeader}>
        <View style={styles.tariffIcon}>
          <Ionicons name="pricetag" size={24} color="#8b5cf6" />
        </View>
        <View style={styles.tariffInfo}>
          <Text style={styles.routeText}>{item.source} → {item.destination}</Text>
          <Text style={styles.levelText}>{getVehicleLevelDisplay(item.vehicle_level)}</Text>
        </View>
        <View style={styles.priceBadge}>
          <Text style={styles.priceText}>{item.price} Birr</Text>
        </View>
      </View>
      
      {(item.distance || item.service_charge) && (
        <View style={styles.tariffDetails}>
          {item.distance && (
            <View style={styles.detailRow}>
              <Ionicons name="navigate" size={16} color="#6b7280" />
              <Text style={styles.detailText}>{item.distance} km</Text>
            </View>
          )}
          {item.service_charge && (
            <View style={styles.detailRow}>
              <Ionicons name="cash-outline" size={16} color="#6b7280" />
              <Text style={styles.detailText}>Service: {item.service_charge} Birr</Text>
            </View>
          )}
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
          <Text style={styles.headerTitle}>Tariff Management</Text>
          <TouchableOpacity onPress={() => setShowForm(true)}>
            <Ionicons name="add-circle" size={28} color="#8b5cf6" />
          </TouchableOpacity>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search" size={20} color="#6b7280" />
          <TextInput
            style={styles.searchInput}
            value={searchTerm}
            onChangeText={setSearchTerm}
            placeholder="Search tariffs..."
            placeholderTextColor="#9ca3af"
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterChips}>
          <TouchableOpacity
            style={[styles.chip, filterLevel === 'all' && styles.chipActive]}
            onPress={() => setFilterLevel('all')}
          >
            <Text style={[styles.chipText, filterLevel === 'all' && styles.chipTextActive]}>All</Text>
          </TouchableOpacity>
          {VEHICLE_LEVELS.map((level) => (
            <TouchableOpacity
              key={level.value}
              style={[styles.chip, filterLevel === level.value && styles.chipActive]}
              onPress={() => setFilterLevel(level.value)}
            >
              <Text style={[styles.chipText, filterLevel === level.value && styles.chipTextActive]}>
                {level.display}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{tariffs.length}</Text>
            <Text style={styles.statLabel}>Total Routes</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{filteredTariffs.length}</Text>
            <Text style={styles.statLabel}>Filtered</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{avgPrice}</Text>
            <Text style={styles.statLabel}>Avg Price</Text>
          </View>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#8b5cf6" />
          <Text style={styles.loadingText}>Loading tariffs...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredTariffs}
          renderItem={renderTariffCard}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => { setIsRefreshing(true); fetchTariffs(); }} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="pricetag-outline" size={64} color="#d1d5db" />
              <Text style={styles.emptyText}>No tariffs found</Text>
              <Text style={styles.emptySubtext}>Add your first tariff to get started</Text>
            </View>
          }
        />
      )}

      <Modal visible={showForm} animationType="slide" transparent={true}>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add New Tariff</Text>
              <TouchableOpacity onPress={() => setShowForm(false)}>
                <Ionicons name="close" size={24} color="#6b7280" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.formScroll}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Source *</Text>
                <TextInput
                  style={styles.input}
                  value={formData.source}
                  onChangeText={(text) => setFormData({ ...formData, source: text })}
                  placeholder="Enter source location"
                  placeholderTextColor="#9ca3af"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Destination *</Text>
                <TextInput
                  style={styles.input}
                  value={formData.destination}
                  onChangeText={(text) => setFormData({ ...formData, destination: text })}
                  placeholder="Enter destination location"
                  placeholderTextColor="#9ca3af"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Price (Birr) *</Text>
                <TextInput
                  style={styles.input}
                  value={formData.price}
                  onChangeText={(text) => setFormData({ ...formData, price: text })}
                  placeholder="Enter price"
                  placeholderTextColor="#9ca3af"
                  keyboardType="decimal-pad"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Vehicle Level *</Text>
                <TouchableOpacity
                  style={styles.selectInput}
                  onPress={() => setShowLevelModal(true)}
                >
                  <Text style={formData.vehicle_level ? styles.selectText : styles.selectPlaceholder}>
                    {formData.vehicle_level ? getVehicleLevelDisplay(formData.vehicle_level) : 'Select Level'}
                  </Text>
                  <Ionicons name="chevron-down" size={20} color="#6b7280" />
                </TouchableOpacity>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Distance (km)</Text>
                <TextInput
                  style={styles.input}
                  value={formData.distance}
                  onChangeText={(text) => setFormData({ ...formData, distance: text })}
                  placeholder="Enter distance (optional)"
                  placeholderTextColor="#9ca3af"
                  keyboardType="decimal-pad"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Service Charge (Birr)</Text>
                <TextInput
                  style={styles.input}
                  value={formData.service_charge}
                  onChangeText={(text) => setFormData({ ...formData, service_charge: text })}
                  placeholder="Enter service charge (optional)"
                  placeholderTextColor="#9ca3af"
                  keyboardType="decimal-pad"
                />
              </View>

              <TouchableOpacity
                style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
                onPress={handleSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={20} color="#fff" />
                    <Text style={styles.submitButtonText}>Add Tariff</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={showLevelModal} animationType="fade" transparent={true}>
        <TouchableOpacity
          style={styles.overlayModal}
          activeOpacity={1}
          onPress={() => setShowLevelModal(false)}
        >
          <View style={styles.pickerModal}>
            <Text style={styles.pickerTitle}>Select Vehicle Level</Text>
            {VEHICLE_LEVELS.map((level) => (
              <TouchableOpacity
                key={level.value}
                style={styles.pickerItem}
                onPress={() => {
                  setFormData({ ...formData, vehicle_level: level.value });
                  setShowLevelModal(false);
                }}
              >
                <Text style={styles.pickerItemText}>{level.display}</Text>
                {formData.vehicle_level === level.value && (
                  <Ionicons name="checkmark" size={20} color="#8b5cf6" />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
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
  chipActive: { backgroundColor: '#8b5cf6' },
  chipText: { fontSize: 14, color: '#6b7280', fontWeight: '500' },
  chipTextActive: { color: '#fff' },
  statsContainer: { flexDirection: 'row', gap: 8 },
  statCard: { flex: 1, backgroundColor: '#f5f3ff', padding: 12, borderRadius: 12, alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: 'bold', color: '#8b5cf6' },
  statLabel: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  listContainer: { padding: 16 },
  tariffCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  tariffHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  tariffIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#f5f3ff', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  tariffInfo: { flex: 1 },
  routeText: { fontSize: 16, fontWeight: 'bold', color: '#1f2937' },
  levelText: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  priceBadge: { backgroundColor: '#dcfce7', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  priceText: { fontSize: 14, color: '#16a34a', fontWeight: '600' },
  tariffDetails: { borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: 12, flexDirection: 'row', gap: 16 },
  detailRow: { flexDirection: 'row', alignItems: 'center' },
  detailText: { fontSize: 14, color: '#6b7280', marginLeft: 6 },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { marginTop: 12, fontSize: 16, color: '#6b7280' },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 18, fontWeight: '600', color: '#6b7280', marginTop: 16 },
  emptySubtext: { fontSize: 14, color: '#9ca3af', marginTop: 8 },
  modalContainer: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1f2937' },
  formScroll: { padding: 20 },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 14, fontWeight: '600', color: '#374151', marginBottom: 8 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: '#1f2937' },
  selectInput: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { fontSize: 16, color: '#1f2937' },
  selectPlaceholder: { fontSize: 16, color: '#9ca3af' },
  submitButton: { backgroundColor: '#8b5cf6', borderRadius: 12, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 20 },
  submitButtonDisabled: { backgroundColor: '#c4b5fd' },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '600', marginLeft: 8 },
  overlayModal: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'center', alignItems: 'center' },
  pickerModal: { backgroundColor: '#fff', borderRadius: 16, padding: 20, width: '80%', maxHeight: '70%' },
  pickerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1f2937', marginBottom: 16 },
  pickerItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  pickerItemText: { fontSize: 16, color: '#374151' },
});

export default TariffManagementScreen;
