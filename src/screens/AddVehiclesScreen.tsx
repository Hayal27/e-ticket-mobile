import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE_URL = 'https://station.backend.wingtechai.com'; // Production backend URL

interface Vehicle {
  id: string | number;
  plateNo: string;
  plateRegion: string;
  vehicle_level: string;
  seat_capacity: number;
  status: string;
  created_at: string;
}

interface Employee {
  employee_id: string | number;
  first_name: string;
  last_name: string;
  role: string;
}

interface Tariff {
  id: string | number;
  source: string;
  destination: string;
  price: number;
  vehicle_level: string;
}

const VEHICLE_LEVELS = [
  { value: "1", display: "አነስተኛ ደረጃ 1" },
  { value: "2", display: "አነስተኛ ደረጃ 2" },
  { value: "3", display: "አነስተኛ ደረጃ 3" },
  { value: "4", display: "መለስተኛ ደረጃ 1" },
  { value: "5", display: "መለስተኛ ደረጃ 2" },
  { value: "6", display: "መለስተኛ ደረጃ 3" },
];

const AddVehiclesScreen: React.FC = () => {
  const [plateNo, setPlateNo] = useState('');
  const [plateRegion, setPlateRegion] = useState('');
  const [vehicleLevel, setVehicleLevel] = useState('');
  const [seatCapacity, setSeatCapacity] = useState('');
  const [selectedAgent, setSelectedAgent] = useState<Employee | null>(null);
  const [selectedCasher, setSelectedCasher] = useState<Employee | null>(null);
  const [selectedTariff, setSelectedTariff] = useState<Tariff | null>(null);
  
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [agents, setAgents] = useState<Employee[]>([]);
  const [cashers, setCashers] = useState<Employee[]>([]);
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [showCasherModal, setShowCasherModal] = useState(false);
  const [showTariffModal, setShowTariffModal] = useState(false);
  const [showLevelModal, setShowLevelModal] = useState(false);
  
  const [userToken, setUserToken] = useState<string | null>(null);

  useEffect(() => {
    getUserToken();
  }, []);

  useEffect(() => {
    if (userToken) {
      fetchInitialData();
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

  const fetchInitialData = async () => {
    setIsLoading(true);
    try {
      await Promise.all([
        fetchVehicles(),
        fetchAgents(),
        fetchCashers(),
        fetchTariffs(),
      ]);
    } catch (error) {
      console.error('Error fetching initial data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchVehicles = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/getVehicle`, {
        headers: { 'Authorization': `Bearer ${userToken}` }
      });
      const data = await response.json();
      setVehicles(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching vehicles:', error);
    }
  };

  const fetchAgents = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/getEmployee`, {
        headers: { 'Authorization': `Bearer ${userToken}` }
      });
      const data = await response.json();
      setAgents(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching agents:', error);
    }
  };

  const fetchCashers = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/getCashers`, {
        headers: { 'Authorization': `Bearer ${userToken}` }
      });
      const data = await response.json();
      setCashers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching cashers:', error);
    }
  };

  const fetchTariffs = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/getTariff`, {
        headers: { 'Authorization': `Bearer ${userToken}` }
      });
      const data = await response.json();
      setTariffs(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching tariffs:', error);
    }
  };

  const validateForm = () => {
    if (!plateNo.trim()) {
      Alert.alert('Error', 'Please enter plate number.');
      return false;
    }
    if (!plateRegion.trim()) {
      Alert.alert('Error', 'Please enter plate region.');
      return false;
    }
    if (!vehicleLevel) {
      Alert.alert('Error', 'Please select vehicle level.');
      return false;
    }
    if (!seatCapacity.trim() || isNaN(Number(seatCapacity)) || Number(seatCapacity) <= 0) {
      Alert.alert('Error', 'Please enter valid seat capacity.');
      return false;
    }
    if (!selectedAgent) {
      Alert.alert('Error', 'Please select an agent.');
      return false;
    }
    if (!selectedCasher) {
      Alert.alert('Error', 'Please select a casher.');
      return false;
    }
    if (!selectedTariff) {
      Alert.alert('Error', 'Please select a tariff.');
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/addVehicle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          plateNo: plateNo.trim(),
          plateRegion: plateRegion.trim(),
          vehicle_level: vehicleLevel,
          seat_capacity: Number(seatCapacity),
          agent_id: selectedAgent?.employee_id,
          casher_id: selectedCasher?.employee_id,
          tariff_id: selectedTariff?.id,
        }),
      });

      const result = await response.json();

      if (response.ok) {
        Alert.alert('Success', 'Vehicle added successfully!', [
          {
            text: 'OK',
            onPress: () => {
              // Reset form
              setPlateNo('');
              setPlateRegion('');
              setVehicleLevel('');
              setSeatCapacity('');
              setSelectedAgent(null);
              setSelectedCasher(null);
              setSelectedTariff(null);
              // Refresh vehicles list
              fetchVehicles();
            }
          }
        ]);
      } else {
        Alert.alert('Error', result.message || 'Failed to add vehicle.');
      }
    } catch (error) {
      console.error('Error adding vehicle:', error);
      Alert.alert('Error', 'Failed to add vehicle. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderEmployeeItem = ({ item }: { item: Employee }) => (
    <TouchableOpacity
      style={styles.modalItem}
      onPress={() => {
        if (showAgentModal) {
          setSelectedAgent(item);
          setShowAgentModal(false);
        } else if (showCasherModal) {
          setSelectedCasher(item);
          setShowCasherModal(false);
        }
      }}
    >
      <Text style={styles.modalItemText}>
        {item.first_name} {item.last_name} ({item.role})
      </Text>
    </TouchableOpacity>
  );

  const renderTariffItem = ({ item }: { item: Tariff }) => (
    <TouchableOpacity
      style={styles.modalItem}
      onPress={() => {
        setSelectedTariff(item);
        setShowTariffModal(false);
      }}
    >
      <Text style={styles.modalItemText}>
        {item.source} → {item.destination} - {item.price} ETB
      </Text>
      <Text style={styles.modalItemSubtext}>
        Level: {VEHICLE_LEVELS.find(l => l.value === item.vehicle_level)?.display || item.vehicle_level}
      </Text>
    </TouchableOpacity>
  );

  const renderLevelItem = ({ item }: { item: typeof VEHICLE_LEVELS[0] }) => (
    <TouchableOpacity
      style={styles.modalItem}
      onPress={() => {
        setVehicleLevel(item.value);
        setShowLevelModal(false);
      }}
    >
      <Text style={styles.modalItemText}>{item.display}</Text>
    </TouchableOpacity>
  );

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Add Vehicle</Text>
        <Text style={styles.headerSubtitle}>Register a new vehicle in the system</Text>
      </View>

      <View style={styles.formContainer}>
        {/* Plate Number */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Plate Number *</Text>
          <TextInput
            style={styles.textInput}
            placeholder="Enter plate number"
            value={plateNo}
            onChangeText={setPlateNo}
            autoCapitalize="characters"
          />
        </View>

        {/* Plate Region */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Plate Region *</Text>
          <TextInput
            style={styles.textInput}
            placeholder="Enter plate region"
            value={plateRegion}
            onChangeText={setPlateRegion}
          />
        </View>

        {/* Vehicle Level */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Vehicle Level *</Text>
          <TouchableOpacity
            style={styles.selectButton}
            onPress={() => setShowLevelModal(true)}
          >
            <Text style={[styles.selectButtonText, !vehicleLevel && styles.placeholderText]}>
              {vehicleLevel ? VEHICLE_LEVELS.find(l => l.value === vehicleLevel)?.display : 'Select vehicle level'}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#8E8E93" />
          </TouchableOpacity>
        </View>

        {/* Seat Capacity */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Seat Capacity *</Text>
          <TextInput
            style={styles.textInput}
            placeholder="Enter seat capacity"
            value={seatCapacity}
            onChangeText={setSeatCapacity}
            keyboardType="numeric"
          />
        </View>

        {/* Agent */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Agent *</Text>
          <TouchableOpacity
            style={styles.selectButton}
            onPress={() => setShowAgentModal(true)}
          >
            <Text style={[styles.selectButtonText, !selectedAgent && styles.placeholderText]}>
              {selectedAgent ? `${selectedAgent.first_name} ${selectedAgent.last_name}` : 'Select agent'}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#8E8E93" />
          </TouchableOpacity>
        </View>

        {/* Casher */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Casher *</Text>
          <TouchableOpacity
            style={styles.selectButton}
            onPress={() => setShowCasherModal(true)}
          >
            <Text style={[styles.selectButtonText, !selectedCasher && styles.placeholderText]}>
              {selectedCasher ? `${selectedCasher.first_name} ${selectedCasher.last_name}` : 'Select casher'}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#8E8E93" />
          </TouchableOpacity>
        </View>

        {/* Tariff */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Tariff *</Text>
          <TouchableOpacity
            style={styles.selectButton}
            onPress={() => setShowTariffModal(true)}
          >
            <Text style={[styles.selectButtonText, !selectedTariff && styles.placeholderText]}>
              {selectedTariff ? `${selectedTariff.source} → ${selectedTariff.destination}` : 'Select tariff'}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#8E8E93" />
          </TouchableOpacity>
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.submitButton, isSubmitting && styles.disabledButton]}
          onPress={handleSubmit}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="add-circle" size={20} color="#FFFFFF" />
              <Text style={styles.submitButtonText}>Add Vehicle</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Vehicle Level Modal */}
      <Modal
        visible={showLevelModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowLevelModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Vehicle Level</Text>
              <TouchableOpacity onPress={() => setShowLevelModal(false)}>
                <Ionicons name="close" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={VEHICLE_LEVELS}
              renderItem={renderLevelItem}
              keyExtractor={(item) => item.value}
              style={styles.modalList}
            />
          </View>
        </View>
      </Modal>

      {/* Agent Modal */}
      <Modal
        visible={showAgentModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowAgentModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Agent</Text>
              <TouchableOpacity onPress={() => setShowAgentModal(false)}>
                <Ionicons name="close" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={agents}
              renderItem={renderEmployeeItem}
              keyExtractor={(item) => String(item.employee_id)}
              style={styles.modalList}
            />
          </View>
        </View>
      </Modal>

      {/* Casher Modal */}
      <Modal
        visible={showCasherModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowCasherModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Casher</Text>
              <TouchableOpacity onPress={() => setShowCasherModal(false)}>
                <Ionicons name="close" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={cashers}
              renderItem={renderEmployeeItem}
              keyExtractor={(item) => String(item.employee_id)}
              style={styles.modalList}
            />
          </View>
        </View>
      </Modal>

      {/* Tariff Modal */}
      <Modal
        visible={showTariffModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowTariffModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Tariff</Text>
              <TouchableOpacity onPress={() => setShowTariffModal(false)}>
                <Ionicons name="close" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={tariffs}
              renderItem={renderTariffItem}
              keyExtractor={(item) => String(item.id)}
              style={styles.modalList}
            />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F2F2F7',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#8E8E93',
  },
  header: {
    backgroundColor: '#007AFF',
    paddingTop: 60,
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#FFFFFF',
    opacity: 0.8,
  },
  formContainer: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    borderRadius: 12,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1C1C1E',
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: '#F2F2F7',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1C1C1E',
  },
  selectButton: {
    backgroundColor: '#F2F2F7',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectButtonText: {
    fontSize: 16,
    color: '#1C1C1E',
  },
  placeholderText: {
    color: '#8E8E93',
  },
  submitButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  disabledButton: {
    backgroundColor: '#8E8E93',
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1C1C1E',
  },
  modalList: {
    flex: 1,
  },
  modalItem: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  modalItemText: {
    fontSize: 16,
    color: '#1C1C1E',
  },
  modalItemSubtext: {
    fontSize: 14,
    color: '#8E8E93',
    marginTop: 4,
  },
});

export default AddVehiclesScreen;