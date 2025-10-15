import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Modal,
  FlatList,
  RefreshControl,
  Platform,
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

const PLATE_REGIONS = [
  { value: 'oro', display: 'Oromia (ORO)' },
  { value: 'sida', display: 'Sidama (SIDA)' },
  { value: 'tig', display: 'Tigray (TIG)' },
  { value: 'aa', display: 'Addis Ababa (AA)' },
  { value: 'am', display: 'Amhara (AM)' },
  { value: 'som', display: 'Somali (SOM)' },
];

interface Vehicle {
  id?: number;
  carType: string;
  carLevel: string;
  plateNo: string;
  seatCapacity: number;
  plateRegion: string;
  side_number: string;
  carOwner: string;
  vehicle_level?: string;
}

const VehicleManagementScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState<Vehicle>({
    carType: '',
    carLevel: '',
    plateNo: '',
    seatCapacity: 0,
    plateRegion: '',
    side_number: '',
    carOwner: '',
  });
  
  const [searchTerm, setSearchTerm] = useState('');
  const [filterLevel, setFilterLevel] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showLevelModal, setShowLevelModal] = useState(false);
  const [showRegionModal, setShowRegionModal] = useState(false);
  const [userToken, setUserToken] = useState<string | null>(null);

  useEffect(() => {
    getUserToken();
  }, []);

  useEffect(() => {
    if (userToken) {
      fetchVehicles();
    }
  }, [userToken]);

  const getUserToken = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      setUserToken(token);
    } catch (error) {
      console.error('Error getting user token:', error);
    }
  };

  const fetchVehicles = async () => {
    if (!userToken) return;
    
    setIsLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/getvehicle`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      
      if (response.ok) {
        const data = await response.json();
        const vehicleList = Array.isArray(data) ? data : data.vehicles || [];
        setVehicles(vehicleList);
      } else {
        Alert.alert('Error', 'Failed to fetch vehicles');
      }
    } catch (error) {
      console.error('Error fetching vehicles:', error);
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchVehicles();
  };

  const handleSubmit = async () => {
    if (!userToken) {
      Alert.alert('Error', 'You must be logged in');
      return;
    }

    // Validation
    if (!formData.carType || !formData.carLevel || !formData.plateNo || 
        !formData.seatCapacity || !formData.plateRegion || !formData.side_number || 
        !formData.carOwner) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (formData.seatCapacity <= 0) {
      Alert.alert('Error', 'Seat capacity must be greater than 0');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/addvehicle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        const result = await response.json();
        
        // Log activity
        try {
          await logActivity.vehicleCreated(
            result.vehicle?.id || `${formData.plateRegion}-${formData.plateNo}`,
            `${formData.plateRegion}-${formData.plateNo}`,
            {
              carType: formData.carType,
              carLevel: formData.carLevel,
              seatCapacity: formData.seatCapacity,
              carOwner: formData.carOwner,
              side_number: formData.side_number,
            }
          );
        } catch (logError) {
          console.error('Error logging activity:', logError);
        }
        
        Alert.alert('Success', 'Vehicle added successfully');
        setFormData({
          carType: '',
          carLevel: '',
          plateNo: '',
          seatCapacity: 0,
          plateRegion: '',
          side_number: '',
          carOwner: '',
        });
        setShowForm(false);
        fetchVehicles();
      } else {
        const errorData = await response.json();
        Alert.alert('Error', errorData.message || 'Failed to add vehicle');
      }
    } catch (error) {
      console.error('Error adding vehicle:', error);
      Alert.alert('Error', 'Network error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getVehicleLevelDisplay = (level: string) => {
    const option = VEHICLE_LEVELS.find(opt => opt.value === String(level));
    return option ? option.display : level;
  };

  const filteredVehicles = useMemo(() => {
    let filtered = [...vehicles];
    
    if (filterLevel !== 'all') {
      filtered = filtered.filter(v => String(v.vehicle_level || v.carLevel) === filterLevel);
    }
    
    if (searchTerm.trim()) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(v =>
        v.plateNo?.toLowerCase().includes(search) ||
        v.carType?.toLowerCase().includes(search) ||
        v.carOwner?.toLowerCase().includes(search) ||
        v.plateRegion?.toLowerCase().includes(search)
      );
    }
    
    return filtered;
  }, [vehicles, searchTerm, filterLevel]);

  const renderVehicleCard = ({ item }: { item: Vehicle }) => (
    <View style={styles.vehicleCard}>
      <View style={styles.vehicleHeader}>
        <View style={styles.vehicleIcon}>
          <Ionicons name="car" size={24} color="#3b82f6" />
        </View>
        <View style={styles.vehicleInfo}>
          <Text style={styles.plateNo}>{item.plateNo}</Text>
          <Text style={styles.carType}>{item.carType}</Text>
        </View>
        <View style={styles.levelBadge}>
          <Text style={styles.levelText}>
            {getVehicleLevelDisplay(item.vehicle_level || item.carLevel)}
          </Text>
        </View>
      </View>
      
      <View style={styles.vehicleDetails}>
        <View style={styles.detailRow}>
          <Ionicons name="location" size={16} color="#6b7280" />
          <Text style={styles.detailText}>{item.plateRegion}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="people" size={16} color="#6b7280" />
          <Text style={styles.detailText}>{item.seatCapacity} seats</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="person" size={16} color="#6b7280" />
          <Text style={styles.detailText}>{item.carOwner}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="pricetag" size={16} color="#6b7280" />
          <Text style={styles.detailText}>#{item.side_number}</Text>
        </View>
      </View>
    </View>
  );

  const renderForm = () => (
    <Modal
      visible={showForm}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setShowForm(false)}
    >
      <View style={styles.modalContainer}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Add New Vehicle</Text>
            <TouchableOpacity onPress={() => setShowForm(false)}>
              <Ionicons name="close" size={24} color="#6b7280" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.formScroll}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Vehicle Type *</Text>
              <TextInput
                style={styles.input}
                value={formData.carType}
                onChangeText={(text) => setFormData({ ...formData, carType: text })}
                placeholder="Enter vehicle type"
                placeholderTextColor="#9ca3af"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Vehicle Level *</Text>
              <TouchableOpacity
                style={styles.selectInput}
                onPress={() => setShowLevelModal(true)}
              >
                <Text style={formData.carLevel ? styles.selectText : styles.selectPlaceholder}>
                  {formData.carLevel ? getVehicleLevelDisplay(formData.carLevel) : 'Select Level'}
                </Text>
                <Ionicons name="chevron-down" size={20} color="#6b7280" />
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Plate Number *</Text>
              <TextInput
                style={styles.input}
                value={formData.plateNo}
                onChangeText={(text) => setFormData({ ...formData, plateNo: text })}
                placeholder="Enter plate number"
                placeholderTextColor="#9ca3af"
                autoCapitalize="characters"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Seat Capacity *</Text>
              <TextInput
                style={styles.input}
                value={formData.seatCapacity ? String(formData.seatCapacity) : ''}
                onChangeText={(text) => setFormData({ ...formData, seatCapacity: parseInt(text) || 0 })}
                placeholder="Enter seat capacity"
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Plate Region *</Text>
              <TouchableOpacity
                style={styles.selectInput}
                onPress={() => setShowRegionModal(true)}
              >
                <Text style={formData.plateRegion ? styles.selectText : styles.selectPlaceholder}>
                  {formData.plateRegion ? 
                    PLATE_REGIONS.find(r => r.value === formData.plateRegion)?.display : 
                    'Select Region'}
                </Text>
                <Ionicons name="chevron-down" size={20} color="#6b7280" />
              </TouchableOpacity>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Side Number *</Text>
              <TextInput
                style={styles.input}
                value={formData.side_number}
                onChangeText={(text) => setFormData({ ...formData, side_number: text })}
                placeholder="Enter side number"
                placeholderTextColor="#9ca3af"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Car Owner *</Text>
              <TextInput
                style={styles.input}
                value={formData.carOwner}
                onChangeText={(text) => setFormData({ ...formData, carOwner: text })}
                placeholder="Enter car owner name"
                placeholderTextColor="#9ca3af"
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
                  <Text style={styles.submitButtonText}>Add Vehicle</Text>
                </>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>

      {/* Level Selection Modal */}
      <Modal
        visible={showLevelModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowLevelModal(false)}
      >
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
                  setFormData({ ...formData, carLevel: level.value });
                  setShowLevelModal(false);
                }}
              >
                <Text style={styles.pickerItemText}>{level.display}</Text>
                {formData.carLevel === level.value && (
                  <Ionicons name="checkmark" size={20} color="#3b82f6" />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Region Selection Modal */}
      <Modal
        visible={showRegionModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowRegionModal(false)}
      >
        <TouchableOpacity
          style={styles.overlayModal}
          activeOpacity={1}
          onPress={() => setShowRegionModal(false)}
        >
          <View style={styles.pickerModal}>
            <Text style={styles.pickerTitle}>Select Plate Region</Text>
            {PLATE_REGIONS.map((region) => (
              <TouchableOpacity
                key={region.value}
                style={styles.pickerItem}
                onPress={() => {
                  setFormData({ ...formData, plateRegion: region.value });
                  setShowRegionModal(false);
                }}
              >
                <Text style={styles.pickerItemText}>{region.display}</Text>
                {formData.plateRegion === region.value && (
                  <Ionicons name="checkmark" size={20} color="#3b82f6" />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </Modal>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#1f2937" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Vehicle Management</Text>
          <TouchableOpacity onPress={() => setShowForm(true)}>
            <Ionicons name="add-circle" size={28} color="#3b82f6" />
          </TouchableOpacity>
        </View>

        {/* Search and Filter */}
        <View style={styles.searchContainer}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={20} color="#6b7280" />
            <TextInput
              style={styles.searchInput}
              value={searchTerm}
              onChangeText={setSearchTerm}
              placeholder="Search vehicles..."
              placeholderTextColor="#9ca3af"
            />
          </View>
        </View>

        {/* Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterChips}>
          <TouchableOpacity
            style={[styles.chip, filterLevel === 'all' && styles.chipActive]}
            onPress={() => setFilterLevel('all')}
          >
            <Text style={[styles.chipText, filterLevel === 'all' && styles.chipTextActive]}>
              All
            </Text>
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

        {/* Stats */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{vehicles.length}</Text>
            <Text style={styles.statLabel}>Total Vehicles</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{filteredVehicles.length}</Text>
            <Text style={styles.statLabel}>Filtered</Text>
          </View>
        </View>
      </View>

      {/* Vehicle List */}
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3b82f6" />
          <Text style={styles.loadingText}>Loading vehicles...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredVehicles}
          renderItem={renderVehicleCard}
          keyExtractor={(item, index) => item.id?.toString() || index.toString()}
          contentContainerStyle={styles.listContainer}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="car-outline" size={64} color="#d1d5db" />
              <Text style={styles.emptyText}>No vehicles found</Text>
              <Text style={styles.emptySubtext}>Add your first vehicle to get started</Text>
            </View>
          }
        />
      )}

      {renderForm()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  header: {
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingBottom: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1f2937',
  },
  searchContainer: {
    marginBottom: 12,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 16,
    color: '#1f2937',
  },
  filterChips: {
    marginBottom: 12,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f3f4f6',
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: '#3b82f6',
  },
  chipText: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
  },
  chipTextActive: {
    color: '#fff',
  },
  statsContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#eff6ff',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#3b82f6',
  },
  statLabel: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 4,
  },
  listContainer: {
    padding: 16,
  },
  vehicleCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  vehicleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  vehicleIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#eff6ff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  vehicleInfo: {
    flex: 1,
  },
  plateNo: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1f2937',
  },
  carType: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 2,
  },
  levelBadge: {
    backgroundColor: '#dbeafe',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  levelText: {
    fontSize: 12,
    color: '#1e40af',
    fontWeight: '600',
  },
  vehicleDetails: {
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
    paddingTop: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  detailText: {
    fontSize: 14,
    color: '#6b7280',
    marginLeft: 8,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#6b7280',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#6b7280',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#9ca3af',
    marginTop: 8,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1f2937',
  },
  formScroll: {
    padding: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1f2937',
  },
  selectInput: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectText: {
    fontSize: 16,
    color: '#1f2937',
  },
  selectPlaceholder: {
    fontSize: 16,
    color: '#9ca3af',
  },
  submitButton: {
    backgroundColor: '#3b82f6',
    borderRadius: 12,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  submitButtonDisabled: {
    backgroundColor: '#93c5fd',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  overlayModal: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pickerModal: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: '80%',
    maxHeight: '70%',
  },
  pickerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1f2937',
    marginBottom: 16,
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  pickerItemText: {
    fontSize: 16,
    color: '#374151',
  },
});

export default VehicleManagementScreen;
