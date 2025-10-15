import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  ScrollView,
  RefreshControl,
  Dimensions,
  StatusBar,
  Platform,
  Picker,
} from 'react-native';
import { SafeAreaView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width } = Dimensions.get('window');
const API_BASE_URL = 'https://station.backend.wingtechai.com'; // Production backend URL
const SUPPORT_WEBSITE = "https://www.lochina.com/report";
const DEVELOPER_NAME = "Hayal Tamrat";

interface QueueItem {
  id: string | number;
  plateNo?: string;
  plateRegion?: string;
  vehicle_level?: string | number;
  source?: string;
  destination?: string;
  status?: string;
  payment_status?: string;
  booked_seats?: number;
  bookedSeats?: number;
  ticketsBooked?: number;
  seat_capacity?: number;
  seatCapacity?: number;
  tariff_price?: number | string;
  price?: number | string;
  departure_time?: string;
  kilometers?: number;
}

interface TicketInfo {
  id: string | number;
  ticket_id?: string | number;
  passengerName: string;
  plateNo: string;
  plateRegion?: string;
  source: string;
  destination: string;
  vehicle_level: string | number;
  seat_number?: string;
  price: number | string;
  grossPrice?: number | string;
  serviceCharge?: number | string;
  transportBureauCharge?: number | string;
  created_at: string;
  status?: string;
  departure_time?: string;
  queue_id?: string | number;
  booking_time?: string;
  grossPriceForReprint?: number;
  is_reprinted?: boolean;
}

interface BookingHistoryItem {
  id: string | number;
  ticket_id?: string | number;
  passenger_name: string;
  plate_no: string;
  source: string;
  destination: string;
  vehicle_level: string | number;
  seat_number?: string;
  net_price: number;
  gross_price?: number;
  service_charge?: number;
  transport_bureau_charge?: number;
  booking_timestamp: string;
  status: string;
  queue_id: string | number;
}

interface RequestItem {
  id: string | number;
  queue_id: string | number;
  request_type: string;
  cash_amount?: number;
  ticket_number?: string;
  total_tickets?: number;
  casher?: string;
  status: string;
  created_at: string;
  plateNo?: string;
  bookedByMe?: number;
  totalPriceMe?: number;
}

interface Feedback {
  visible: boolean;
  message: string;
  type: 'success' | 'error' | 'warning' | 'info';
}

const VEHICLE_LEVELS: Array<{ value: string; display: string }> = [
  { value: "1", display: "አነስተኛ ደረጃ 1" },
  { value: "2", display: "አነስተኛ ደረጃ 2" },
  { value: "3", display: "አነስተኛ ደረጃ 3" },
  { value: "4", display: "መለስተኛ ደረጃ 1" },
  { value: "5", display: "መለስተኛ ደረጃ 2" },
  { value: "6", display: "መለስተኛ ደረጃ 3" },
];

const VEHICLE_LEVEL_DISPLAY_MAP: { [key: string]: string } =
  VEHICLE_LEVELS.reduce((acc, level) => {
    acc[level.value] = level.display;
    return acc;
  }, {} as { [key: string]: string });

const getVehicleLevelDisplay = (levelValue: string | number | undefined): string => {
  if (levelValue === undefined || levelValue === null) return 'N/A';
  const key = String(levelValue);
  return VEHICLE_LEVEL_DISPLAY_MAP.hasOwnProperty(key) ? VEHICLE_LEVEL_DISPLAY_MAP[key] : key;
};

const formatDateTime = (dateString: string | null | undefined) => {
  if (!dateString) return { day: 'N/A', date: 'N/A', time: 'N/A' };
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return { day: 'Invalid Date', date: '', time: '' };
    return {
      day: d.toLocaleDateString(undefined, { weekday: 'long' }),
      date: d.toLocaleDateString(),
      time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  } catch (e) { 
    return { day: 'Error', date: '', time: '' }; 
  }
};

const TicketBookingScreen: React.FC = () => {
  // Core state
  const [queueList, setQueueList] = useState<QueueItem[]>([]);
  const [filteredQueues, setFilteredQueues] = useState<QueueItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [userToken, setUserToken] = useState<string | null>(null);
  
  // View management
  const [activeView, setActiveView] = useState<'queues' | 'history' | 'requests' | 'massBooking'>('queues');
  
  // Booking state
  const [selectedQueue, setSelectedQueue] = useState<QueueItem | null>(null);
  const [passengerName, setPassengerName] = useState('');
  const [isBooking, setIsBooking] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [ticketInfo, setTicketInfo] = useState<TicketInfo | TicketInfo[] | null>(null);
  
  // Mass booking state
  const [showMassBookingModal, setShowMassBookingModal] = useState(false);
  const [massQueue, setMassQueue] = useState<QueueItem | null>(null);
  const [massCount, setMassCount] = useState('');
  const [massError, setMassError] = useState('');
  const [massLoading, setMassLoading] = useState(false);
  
  // History state
  const [bookingHistory, setBookingHistory] = useState<BookingHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearchTerm, setHistorySearchTerm] = useState('');
  
  // Request list state
  const [requestList, setRequestList] = useState<RequestItem[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  
  // Feedback
  const [feedback, setFeedback] = useState<Feedback>({ visible: false, message: '', type: 'info' });

  // Additional state for enhanced features
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage] = useState(10);
  const [bookingSummary, setBookingSummary] = useState<{ [queueId: string]: { booked_tickets: number; total_price: number } }>({});
  const [statusUpdateLoading, setStatusUpdateLoading] = useState<{ [queueId: string]: boolean }>({});
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [activeQueueForRequest, setActiveQueueForRequest] = useState<QueueItem | null>(null);
  const [requestType, setRequestType] = useState('');
  const [cashAmount, setCashAmount] = useState('');
  const [ticketNumber, setTicketNumber] = useState('');
  const [totalTickets, setTotalTickets] = useState('');
  const [casher, setCasher] = useState('');
  const [cashers, setCashers] = useState<any[]>([]);
  const [loadingCashers, setLoadingCashers] = useState(false);
  const [casherError, setCasherError] = useState('');

  useEffect(() => {
    getUserToken();
  }, []);

  useEffect(() => {
    if (userToken) {
      fetchQueues();
    }
  }, [userToken]);

  useEffect(() => {
    filterQueues();
  }, [queueList, searchTerm]);

  const getUserToken = async () => {
    try {
      let token = await AsyncStorage.getItem('userToken');
      
      // For development: create a test token if none exists
      if (!token) {
        // You can replace this with a real token from your backend
        token = 'test-token-for-development';
        await AsyncStorage.setItem('userToken', token);
        console.log('Created test token for development');
      }
      
      setUserToken(token);
    } catch (error) {
      console.error('Error getting user token:', error);
      // Fallback to test token
      setUserToken('test-token-for-development');
    }
  };

  const fetchQueues = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/getActiveQueuesf`, {
        headers: {
          'Content-Type': 'application/json',
          ...(userToken && { 'Authorization': `Bearer ${userToken}` })
        }
      });
      if (!response.ok) {
        if (response.status === 403) {
          Alert.alert('Authentication Error', 'Access denied. Please log in again.');
          // Clear the token if it's invalid
          await AsyncStorage.removeItem('userToken');
          setUserToken(null);
          return;
        } else if (response.status === 401) {
          Alert.alert('Authentication Required', 'Please log in to access this feature.');
          return;
        } else {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
      }

      const data = await response.json();
      
      const queues = Array.isArray(data) ? data : data?.queue || [];
      if (Array.isArray(queues)) {
        setQueueList(queues.filter(q => q.status?.toLowerCase() === 'active'));
      } else {
        console.error("Invalid queue data", data);
        setQueueList([]);
      }
    } catch (error) {
      console.error("Error fetching queues:", error);
      Alert.alert('Error', `Failed to fetch available buses: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setQueueList([]);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  const filterQueues = () => {
    if (!searchTerm.trim()) {
      setFilteredQueues(queueList);
      return;
    }

    const filtered = queueList.filter(queue => {
      const searchLower = searchTerm.toLowerCase();
      return (
        queue.plateNo?.toLowerCase().includes(searchLower) ||
        queue.source?.toLowerCase().includes(searchLower) ||
        queue.destination?.toLowerCase().includes(searchLower) ||
        getVehicleLevelDisplay(queue.vehicle_level).toLowerCase().includes(searchLower)
      );
    });
    
    setFilteredQueues(filtered);
  };

  const onRefresh = () => {
    setIsRefreshing(true);
    fetchQueues();
  };

  const handleBookTicket = (queue: QueueItem) => {
    setSelectedQueue(queue);
    setShowBookingModal(true);
  };

  const confirmBooking = async () => {
    if (!passengerName.trim()) {
      Alert.alert('Error', 'Please enter passenger name.');
      return;
    }

    if (!selectedQueue) return;

    setIsBooking(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/initiate-single-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          queueId: selectedQueue.id,
          passengerName: passengerName.trim(),
        }),
      });

      const result = await response.json();
      
      if (response.ok && result.internalBookingId) {
        Alert.alert(
          'Booking Initiated',
          `Booking ID: ${result.internalBookingId}\nAmount: ${result.totalAmount} ${result.currency}\n\nIn a real app, this would redirect to payment gateway.`,
          [
            {
              text: 'OK',
              onPress: () => {
                setShowBookingModal(false);
                setPassengerName('');
                setSelectedQueue(null);
                fetchQueues();
              }
            }
          ]
        );
      } else {
        Alert.alert('Error', result.message || 'Failed to initiate booking.');
      }
    } catch (error) {
      console.error('Booking error:', error);
      Alert.alert('Error', 'Failed to book ticket. Please try again.');
    } finally {
      setIsBooking(false);
    }
  };

  // Fetch booking history
  const fetchBookingHistory = useCallback(async () => {
    if (!userToken) return;
    setHistoryLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/getBookingHistory`, {
        headers: { 'Authorization': `Bearer ${userToken}` }
      });
      const data = await response.json();
      setBookingHistory(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching booking history:', error);
      setBookingHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, [userToken]);

  // Fetch requests
  const fetchRequests = useCallback(async () => {
    if (!userToken) return;
    setRequestsLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/getRequests`, {
        headers: { 'Authorization': `Bearer ${userToken}` }
      });
      const data = await response.json();
      setRequestList(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching requests:', error);
      setRequestList([]);
    } finally {
      setRequestsLoading(false);
    }
  }, [userToken]);

  // Load data based on active view
  useEffect(() => {
    if (userToken) {
      if (activeView === 'history') {
        fetchBookingHistory();
      } else if (activeView === 'requests') {
        fetchRequests();
      }
      // Always fetch booking summary for queue view
      if (activeView === 'queues') {
        fetchBookingSummary();
      }
    }
  }, [userToken, activeView, fetchBookingHistory, fetchRequests]);

  // Fetch booking summary for individual user
  const fetchBookingSummary = useCallback(async () => {
    if (!userToken) return;
    try {
      const response = await fetch(`${API_BASE_URL}/api/getTicketBookingSummaryIndividual`, {
        headers: { 'Authorization': `Bearer ${userToken}` }
      });
      const data = await response.json();
      const summaryArr = data?.summary || [];
      const summaryMap: { [queueId: string]: { booked_tickets: number; total_price: number } } = {};
      summaryArr.forEach((row: any) => {
        summaryMap[row.queue_id] = {
          booked_tickets: row.booked_tickets,
          total_price: row.total_price
        };
      });
      setBookingSummary(summaryMap);
    } catch (error) {
      console.error('Error fetching booking summary:', error);
      setBookingSummary({});
    }
  }, [userToken]);

  // Fetch cashers for request forms
  const fetchCashers = useCallback(async () => {
    setLoadingCashers(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/getCashers`);
      const data = await response.json();
      setCashers(Array.isArray(data) ? data : []);
      setLoadingCashers(false);
    } catch (error) {
      console.error('Error fetching cashers:', error);
      setCasherError('Unable to load cashers');
      setLoadingCashers(false);
    }
  }, []);

  // Handle request submission
  const handleRequestSubmit = async () => {
    if (!activeQueueForRequest || !requestType || !casher) {
      Alert.alert('Error', 'Please select request type and casher.');
      return;
    }

    const mySummary = bookingSummary[activeQueueForRequest.id] || { booked_tickets: 0, total_price: 0 };
    const payload = {
      queueId: activeQueueForRequest.id,
      requestType,
      cashAmount,
      ticketNumber,
      totalTickets,
      casher,
      bookedByMe: mySummary.booked_tickets,
      totalPriceMe: mySummary.total_price
    };

    try {
      const response = await fetch(`${API_BASE_URL}/api/submitRequest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`
        },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      
      if (response.ok) {
        setFeedback({ visible: true, message: 'Request submitted successfully!', type: 'success' });
        setShowRequestModal(false);
        resetRequestForm();
        fetchRequests();
      } else {
        Alert.alert('Error', result.message || 'Failed to submit request.');
      }
    } catch (error) {
      console.error('Request submission error:', error);
      Alert.alert('Error', 'Failed to submit request. Please try again.');
    }
  };

  // Reset request form
  const resetRequestForm = () => {
    setRequestType('');
    setCashAmount('');
    setTicketNumber('');
    setTotalTickets('');
    setCasher('');
    setActiveQueueForRequest(null);
  };

  // Handle status update (placeholder for future implementation)
  const handleStatusUpdate = async (queueId: string | number, newStatus: string) => {
    setStatusUpdateLoading(prev => ({ ...prev, [queueId]: true }));
    try {
      // Placeholder for status update API call
      await new Promise(resolve => setTimeout(resolve, 1000));
      setFeedback({ visible: true, message: 'Status updated successfully!', type: 'success' });
      fetchQueues();
    } catch (error) {
      console.error('Status update error:', error);
      setFeedback({ visible: true, message: 'Failed to update status.', type: 'error' });
    } finally {
      setStatusUpdateLoading(prev => ({ ...prev, [queueId]: false }));
    }
  };

  // Check if queue can submit request
  const canSubmitRequest = (queue: QueueItem) => {
    const status = queue.status?.toLowerCase() || '';
    const paymentStatus = queue.payment_status?.toLowerCase() || '';
    
    return (
      (status === 'active' && paymentStatus === 'pending') ||
      (status === 'completed' && paymentStatus === 'rejected') ||
      (status === 'completed' && paymentStatus === 'pending')
    );
  };

  // Handle mass booking
  const handleMassBooking = async () => {
    if (!massQueue || !userToken) {
      setMassError('Please select a queue. Auth token missing.');
      return;
    }

    const booked = massQueue?.booked_seats ?? massQueue?.bookedSeats ?? massQueue?.ticketsBooked ?? 0;
    const capacity = massQueue?.seat_capacity ?? massQueue?.seatCapacity ?? 0;
    const left = capacity - booked;
    const count = parseInt(massCount, 10);

    if (isNaN(count) || count <= 0) {
      setMassError('Enter a valid positive number of tickets.');
      return;
    }
    if (count > left) {
      setMassError(`Only ${left} seat(s) are available for ${massQueue.plateNo}. Cannot book ${count}.`);
      return;
    }

    setMassLoading(true);
    const names = Array.from({ length: count }, (_, i) => `Passenger ${i + 1}`);

    try {
      const response = await fetch(`${API_BASE_URL}/api/bookTicketsMass`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`
        },
        body: JSON.stringify({
          queueId: massQueue.id,
          passengerNames: names
        })
      });

      const result = await response.json();
      
      if (response.ok && result.tickets) {
        setFeedback({ visible: true, message: `${count} tickets booked successfully!`, type: 'success' });
        setMassCount('');
        setMassError('');
        fetchQueues();
        setShowMassBookingModal(false);
      } else {
        setMassError(result.message || 'Error booking tickets. Please try again.');
      }
    } catch (error) {
      console.error('Mass booking error:', error);
      setMassError('Error booking tickets. Please try again.');
    } finally {
      setMassLoading(false);
    }
  };

  const renderQueueItem = ({ item }: { item: QueueItem }) => {
    const booked = item.booked_seats ?? item.bookedSeats ?? item.ticketsBooked ?? 0;
    const capacity = item.seat_capacity ?? item.seatCapacity ?? 0;
    const available = capacity - booked;
    const isFull = available <= 0;
    const isActive = item.status?.toLowerCase() === 'active';
    
    const grossPriceValue = item.tariff_price ?? item.price;
    const grossPriceNum = grossPriceValue !== undefined && grossPriceValue !== null ? parseFloat(String(grossPriceValue)) : NaN;
    const isValidPrice = !isNaN(grossPriceNum) && grossPriceNum > 0;
    const serviceCharge = isValidPrice ? grossPriceNum * 0.025 : NaN;
    const transportBureauCharge = isValidPrice ? grossPriceNum * 0.005 : NaN;
    const netPrice = isValidPrice ? grossPriceNum - (serviceCharge + transportBureauCharge) : NaN;
    const netPriceDisplay = !isNaN(netPrice) ? netPrice.toFixed(2) : 'N/A';

    const getStatusColor = () => {
      if (!isActive) return '#FF3B30';
      if (isFull) return '#FF9500';
      return '#34C759';
    };

    return (
      <View style={styles.queueCard}>
        <View style={styles.queueHeader}>
          <View style={styles.queueTitleContainer}>
            <Ionicons name="bus" size={20} color="#007AFF" />
            <Text style={styles.queueTitle}>{item.plateNo || 'N/A'}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor() }]}>
            <Text style={styles.statusText}>{item.status || 'Unknown'}</Text>
          </View>
        </View>

        <View style={styles.queueDetails}>
          <View style={styles.routeContainer}>
            <Ionicons name="location" size={16} color="#8E8E93" />
            <Text style={styles.routeText}>
              {item.source} → {item.destination}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Level:</Text>
            <Text style={styles.detailValue}>{getVehicleLevelDisplay(item.vehicle_level)}</Text>
          </View>

          {item.departure_time && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Departure:</Text>
              <Text style={styles.detailValue}>{formatDateTime(item.departure_time).time}</Text>
            </View>
          )}

          <View style={styles.seatsAndPriceContainer}>
            <View style={styles.seatsContainer}>
              <Ionicons name="people" size={16} color="#8E8E93" />
              <Text style={[styles.seatsText, { color: available <= 5 ? '#FF3B30' : '#34C759' }]}>
                {available}/{capacity} seats
              </Text>
            </View>
            <View style={styles.priceContainer}>
              <Text style={styles.priceText}>{netPriceDisplay} ETB</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.bookButton,
            (!isActive || isFull || !isValidPrice) && styles.disabledBookButton
          ]}
          onPress={() => handleBookTicket(item)}
          disabled={!isActive || isFull || !isValidPrice}
        >
          <Ionicons 
            name="card" 
            size={16} 
            color={(!isActive || isFull || !isValidPrice) ? '#8E8E93' : '#FFFFFF'} 
          />
          <Text style={[
            styles.bookButtonText,
            (!isActive || isFull || !isValidPrice) && styles.disabledBookButtonText
          ]}>
            {isFull ? 'Fully Booked' : 'Book Now'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading available buses...</Text>
      </View>
    );
  }

  // Render view selector
  const renderViewSelector = () => (
    <View style={styles.viewSelector}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.viewSelectorContent}>
        <TouchableOpacity
          style={[styles.viewSelectorButton, activeView === 'queues' && styles.activeViewButton]}
          onPress={() => setActiveView('queues')}
        >
          <Ionicons name="bus" size={16} color={activeView === 'queues' ? '#FFFFFF' : '#007AFF'} />
          <Text style={[styles.viewSelectorText, activeView === 'queues' && styles.activeViewText]}>
            Queues
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.viewSelectorButton, activeView === 'massBooking' && styles.activeViewButton]}
          onPress={() => setActiveView('massBooking')}
        >
          <Ionicons name="albums" size={16} color={activeView === 'massBooking' ? '#FFFFFF' : '#007AFF'} />
          <Text style={[styles.viewSelectorText, activeView === 'massBooking' && styles.activeViewText]}>
            Mass Booking
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.viewSelectorButton, activeView === 'history' && styles.activeViewButton]}
          onPress={() => setActiveView('history')}
        >
          <Ionicons name="time" size={16} color={activeView === 'history' ? '#FFFFFF' : '#007AFF'} />
          <Text style={[styles.viewSelectorText, activeView === 'history' && styles.activeViewText]}>
            History
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.viewSelectorButton, activeView === 'requests' && styles.activeViewButton]}
          onPress={() => setActiveView('requests')}
        >
          <Ionicons name="document-text" size={16} color={activeView === 'requests' ? '#FFFFFF' : '#007AFF'} />
          <Text style={[styles.viewSelectorText, activeView === 'requests' && styles.activeViewText]}>
            Requests
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#007AFF" />
      
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Ticket Booking Management</Text>
        <Text style={styles.headerSubtitle}>Manage queues, book tickets, and track history</Text>
      </View>

      {/* View Selector */}
      {renderViewSelector()}

      {/* Content based on active view */}
      {activeView === 'queues' && (
        <>
          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color="#8E8E93" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by plate, route, level..."
              value={searchTerm}
              onChangeText={setSearchTerm}
            />
            {searchTerm.length > 0 && (
              <TouchableOpacity onPress={() => setSearchTerm('')} style={styles.clearButton}>
                <Ionicons name="close-circle" size={20} color="#8E8E93" />
              </TouchableOpacity>
            )}
          </View>

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => setShowMassBookingModal(true)}
            >
              <Ionicons name="albums" size={16} color="#FFFFFF" />
              <Text style={styles.actionButtonText}>Mass Booking</Text>
            </TouchableOpacity>
          </View>

          {/* Queue List */}
          <FlatList
            data={filteredQueues}
            renderItem={renderQueueItem}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.listContainer}
            refreshControl={
              <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="bus" size={64} color="#C7C7CC" />
                <Text style={styles.emptyTitle}>No Buses Available</Text>
                <Text style={styles.emptySubtitle}>
                  {searchTerm ? 'No buses match your search criteria.' : 'No buses found. Please check back later.'}
                </Text>
              </View>
            }
            showsVerticalScrollIndicator={false}
          />
        </>
      )}

      {activeView === 'massBooking' && (
        <ScrollView style={styles.massBookingContainer} refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
        }>
          <View style={styles.massBookingContent}>
            <Text style={styles.sectionTitle}>Mass Ticket Booking</Text>
            <Text style={styles.sectionSubtitle}>Book multiple tickets efficiently in one go</Text>

            {massError ? (
              <View style={styles.errorContainer}>
                <Ionicons name="warning" size={20} color="#FF3B30" />
                <Text style={styles.errorText}>{massError}</Text>
              </View>
            ) : null}

            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Select Queue</Text>
              <View style={styles.pickerContainer}>
                <ScrollView style={styles.pickerScrollView} nestedScrollEnabled>
                  <TouchableOpacity
                    style={[styles.pickerItem, !massQueue && styles.selectedPickerItem]}
                    onPress={() => {
                      setMassQueue(null);
                      setMassError('');
                      setMassCount('');
                    }}
                  >
                    <Text style={styles.pickerItemText}>-- Select Queue --</Text>
                  </TouchableOpacity>
                  {queueList.map(q => {
                    const booked = q.booked_seats ?? q.bookedSeats ?? q.ticketsBooked ?? 0;
                    const cap = q.seat_capacity ?? q.seatCapacity ?? 0;
                    const left = cap - booked;
                    const grossPriceValue = q.tariff_price ?? q.price;
                    const grossPriceNum = grossPriceValue !== undefined && grossPriceValue !== null ? parseFloat(String(grossPriceValue)) : NaN;
                    const isValidPrice = !isNaN(grossPriceNum) && grossPriceNum > 0;
                    const serviceCharge = isValidPrice ? grossPriceNum * 0.025 : NaN;
                    const transportBureauCharge = isValidPrice ? grossPriceNum * 0.005 : NaN;
                    const netPrice = isValidPrice ? grossPriceNum - (serviceCharge + transportBureauCharge) : NaN;
                    const netPriceDisplay = !isNaN(netPrice) ? netPrice.toFixed(2) : 'N/A';

                    return (
                      <TouchableOpacity
                        key={String(q.id)}
                        style={[
                          styles.pickerItem,
                          massQueue?.id === q.id && styles.selectedPickerItem,
                          left <= 0 && styles.disabledPickerItem
                        ]}
                        onPress={() => {
                          if (left > 0) {
                            setMassQueue(q);
                            setMassError('');
                            setMassCount('');
                          }
                        }}
                        disabled={left <= 0}
                      >
                        <Text style={[
                          styles.pickerItemText,
                          left <= 0 && styles.disabledPickerItemText
                        ]}>
                          {q.plateNo} ({left} seats left - {q.source} to {q.destination} @ {netPriceDisplay} ETB)
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </View>

            {massQueue && (
              <View style={styles.selectedQueueDetails}>
                <Text style={styles.detailsTitle}>Selected Queue Details</Text>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Vehicle:</Text>
                  <Text style={styles.detailValue}>{massQueue.plateNo}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Route:</Text>
                  <Text style={styles.detailValue}>{massQueue.source} → {massQueue.destination}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Available Seats:</Text>
                  <Text style={styles.detailValue}>
                    {(massQueue.seat_capacity ?? massQueue.seatCapacity ?? 0) - (massQueue.booked_seats ?? massQueue.bookedSeats ?? massQueue.ticketsBooked ?? 0)}
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Number of Tickets</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Enter number of tickets"
                value={massCount}
                onChangeText={(text) => {
                  setMassCount(text);
                  setMassError('');
                }}
                keyboardType="numeric"
                editable={!!massQueue}
              />
            </View>

            <TouchableOpacity
              style={[
                styles.massBookButton,
                (massLoading || !massQueue || !massCount || parseInt(massCount, 10) <= 0) && styles.disabledButton
              ]}
              onPress={handleMassBooking}
              disabled={massLoading || !massQueue || !massCount || parseInt(massCount, 10) <= 0}
            >
              {massLoading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  <Text style={styles.massBookButtonText}>Book {massCount || 0} Tickets</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {activeView === 'history' && (
        <View style={styles.historyContainer}>
          <View style={styles.historyHeader}>
            <Text style={styles.sectionTitle}>Booking History</Text>
            <TouchableOpacity onPress={fetchBookingHistory} disabled={historyLoading}>
              <Ionicons name="refresh" size={24} color="#007AFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color="#8E8E93" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search booking history..."
              value={historySearchTerm}
              onChangeText={setHistorySearchTerm}
            />
          </View>

          {historyLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#007AFF" />
              <Text style={styles.loadingText}>Loading booking history...</Text>
            </View>
          ) : (
            <FlatList
              data={bookingHistory.filter(item => 
                !historySearchTerm || 
                item.passenger_name.toLowerCase().includes(historySearchTerm.toLowerCase()) ||
                item.plate_no.toLowerCase().includes(historySearchTerm.toLowerCase())
              )}
              renderItem={({ item }) => (
                <View style={styles.historyCard}>
                  <View style={styles.historyCardHeader}>
                    <Text style={styles.historyCardTitle}>{item.passenger_name}</Text>
                    <Text style={styles.historyCardPrice}>{item.net_price.toFixed(2)} ETB</Text>
                  </View>
                  <View style={styles.historyCardDetails}>
                    <Text style={styles.historyCardRoute}>
                      {item.plate_no} • {item.source} → {item.destination}
                    </Text>
                    <Text style={styles.historyCardDate}>
                      {formatDateTime(item.booking_timestamp).date} {formatDateTime(item.booking_timestamp).time}
                    </Text>
                  </View>
                </View>
              )}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={styles.listContainer}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Ionicons name="time" size={64} color="#C7C7CC" />
                  <Text style={styles.emptyTitle}>No Booking History</Text>
                  <Text style={styles.emptySubtitle}>Your booking history will appear here</Text>
                </View>
              }
            />
          )}
        </View>
      )}

      {activeView === 'requests' && (
        <View style={styles.requestsContainer}>
          <View style={styles.requestsHeader}>
            <Text style={styles.sectionTitle}>Request Management</Text>
            <TouchableOpacity onPress={fetchRequests} disabled={requestsLoading}>
              <Ionicons name="refresh" size={24} color="#007AFF" />
            </TouchableOpacity>
          </View>

          {requestsLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#007AFF" />
              <Text style={styles.loadingText}>Loading requests...</Text>
            </View>
          ) : (
            <FlatList
              data={requestList}
              renderItem={({ item }) => (
                <View style={styles.requestCard}>
                  <View style={styles.requestCardHeader}>
                    <Text style={styles.requestCardTitle}>
                      {item.request_type.charAt(0).toUpperCase() + item.request_type.slice(1)} Request
                    </Text>
                    <View style={[
                      styles.requestStatusBadge,
                      { backgroundColor: item.status === 'approved' ? '#34C759' : item.status === 'pending' ? '#FF9500' : '#FF3B30' }
                    ]}>
                      <Text style={styles.requestStatusText}>{item.status}</Text>
                    </View>
                  </View>
                  <View style={styles.requestCardDetails}>
                    <Text style={styles.requestCardInfo}>
                      Queue: {item.plateNo || 'N/A'}
                    </Text>
                    {item.cash_amount && (
                      <Text style={styles.requestCardInfo}>
                        Amount: {item.cash_amount} ETB
                      </Text>
                    )}
                    {item.ticket_number && (
                      <Text style={styles.requestCardInfo}>
                        Ticket: {item.ticket_number}
                      </Text>
                    )}
                    <Text style={styles.requestCardDate}>
                      {formatDateTime(item.created_at).date} {formatDateTime(item.created_at).time}
                    </Text>
                  </View>
                </View>
              )}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={styles.listContainer}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Ionicons name="document-text" size={64} color="#C7C7CC" />
                  <Text style={styles.emptyTitle}>No Requests</Text>
                  <Text style={styles.emptySubtitle}>Your requests will appear here</Text>
                </View>
              }
            />
          )}
        </View>
      )}

      {/* Booking Modal */}
      <Modal
        visible={showBookingModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowBookingModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Book Ticket</Text>
              <TouchableOpacity
                onPress={() => setShowBookingModal(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalContent}>
              {selectedQueue && (
                <>
                  <View style={styles.busDetailsContainer}>
                    <Text style={styles.busDetailsTitle}>Bus Details</Text>
                    <View style={styles.busDetail}>
                      <Text style={styles.busDetailLabel}>Plate Number:</Text>
                      <Text style={styles.busDetailValue}>{selectedQueue.plateNo}</Text>
                    </View>
                    <View style={styles.busDetail}>
                      <Text style={styles.busDetailLabel}>Route:</Text>
                      <Text style={styles.busDetailValue}>
                        {selectedQueue.source} → {selectedQueue.destination}
                      </Text>
                    </View>
                    <View style={styles.busDetail}>
                      <Text style={styles.busDetailLabel}>Level:</Text>
                      <Text style={styles.busDetailValue}>
                        {getVehicleLevelDisplay(selectedQueue.vehicle_level)}
                      </Text>
                    </View>
                    {selectedQueue.departure_time && (
                      <View style={styles.busDetail}>
                        <Text style={styles.busDetailLabel}>Departure:</Text>
                        <Text style={styles.busDetailValue}>
                          {formatDateTime(selectedQueue.departure_time).time}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.passengerInputContainer}>
                    <Text style={styles.inputLabel}>Passenger Name *</Text>
                    <TextInput
                      style={styles.passengerInput}
                      placeholder="Enter passenger name"
                      value={passengerName}
                      onChangeText={setPassengerName}
                      editable={!isBooking}
                    />
                  </View>

                  <View style={styles.modalButtons}>
                    <TouchableOpacity
                      style={styles.cancelButton}
                      onPress={() => setShowBookingModal(false)}
                      disabled={isBooking}
                    >
                      <Text style={styles.cancelButtonText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.confirmButton, (!passengerName.trim() || isBooking) && styles.disabledButton]}
                      onPress={confirmBooking}
                      disabled={!passengerName.trim() || isBooking}
                    >
                      {isBooking ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <>
                          <Ionicons name="card" size={16} color="#FFFFFF" />
                          <Text style={styles.confirmButtonText}>Book Now</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Mass Booking Modal */}
      <Modal
        visible={showMassBookingModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowMassBookingModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Mass Booking</Text>
              <TouchableOpacity
                onPress={() => setShowMassBookingModal(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>Use the Mass Booking tab for detailed booking options</Text>
          </View>
        </View>
      </Modal>

      {/* Feedback Modal */}
      {feedback.visible && (
        <Modal
          visible={feedback.visible}
          animationType="fade"
          transparent={true}
          onRequestClose={() => setFeedback({ visible: false, message: '', type: 'info' })}
        >
          <View style={styles.feedbackOverlay}>
            <View style={styles.feedbackContainer}>
              <View style={[
                styles.feedbackHeader,
                { backgroundColor: feedback.type === 'success' ? '#34C759' : feedback.type === 'error' ? '#FF3B30' : '#007AFF' }
              ]}>
                <Ionicons 
                  name={feedback.type === 'success' ? 'checkmark-circle' : feedback.type === 'error' ? 'close-circle' : 'information-circle'} 
                  size={24} 
                  color="#FFFFFF" 
                />
                <Text style={styles.feedbackTitle}>
                  {feedback.type === 'success' ? 'Success' : feedback.type === 'error' ? 'Error' : 'Info'}
                </Text>
              </View>
              <View style={styles.feedbackContent}>
                <Text style={styles.feedbackMessage}>{feedback.message}</Text>
                <TouchableOpacity
                  style={styles.feedbackButton}
                  onPress={() => setFeedback({ visible: false, message: '', type: 'info' })}
                >
                  <Text style={styles.feedbackButtonText}>OK</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </SafeAreaView>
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
    paddingTop: 20,
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#FFFFFF',
    opacity: 0.8,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    margin: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    ...(Platform.OS === 'web' ? {
      boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    } : {
      shadowColor: '#000',
      shadowOffset: {
        width: 0,
        height: 2,
      },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    }),
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#1C1C1E',
  },
  clearButton: {
    padding: 4,
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  queueCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 12,
    ...(Platform.OS === 'web' ? {
      boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    } : {
      shadowColor: '#000',
      shadowOffset: {
        width: 0,
        height: 2,
      },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    }),
  },
  queueHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  queueTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  queueTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginLeft: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  queueDetails: {
    padding: 16,
  },
  routeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  routeText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1C1C1E',
    marginLeft: 8,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 14,
    color: '#8E8E93',
  },
  detailValue: {
    fontSize: 14,
    color: '#1C1C1E',
    fontWeight: '500',
  },
  seatsAndPriceContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E5EA',
  },
  seatsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  seatsText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 4,
  },
  priceContainer: {
    alignItems: 'flex-end',
  },
  priceText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#34C759',
  },
  bookButton: {
    backgroundColor: '#007AFF',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    margin: 16,
    borderRadius: 8,
  },
  disabledBookButton: {
    backgroundColor: '#E5E5EA',
  },
  bookButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  disabledBookButtonText: {
    color: '#8E8E93',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 16,
    color: '#8E8E93',
    textAlign: 'center',
    paddingHorizontal: 40,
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
    maxHeight: '80%',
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
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1C1C1E',
  },
  modalSubtitle: {
    fontSize: 16,
    color: '#8E8E93',
    textAlign: 'center',
    padding: 20,
  },
  closeButton: {
    padding: 4,
  },
  modalContent: {
    flex: 1,
  },
  busDetailsContainer: {
    backgroundColor: '#F2F2F7',
    margin: 20,
    padding: 16,
    borderRadius: 12,
  },
  busDetailsTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginBottom: 12,
  },
  busDetail: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  busDetailLabel: {
    fontSize: 14,
    color: '#8E8E93',
  },
  busDetailValue: {
    fontSize: 14,
    color: '#1C1C1E',
    fontWeight: '500',
  },
  passengerInputContainer: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1C1C1E',
    marginBottom: 8,
  },
  passengerInput: {
    backgroundColor: '#F2F2F7',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1C1C1E',
  },
  modalButtons: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: '#E5E5EA',
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#1C1C1E',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmButton: {
    flex: 1,
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  disabledButton: {
    backgroundColor: '#8E8E93',
    opacity: 0.6,
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  // View Selector Styles
  viewSelector: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  viewSelectorContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  viewSelectorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    borderRadius: 20,
    backgroundColor: '#F2F2F7',
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  activeViewButton: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  viewSelectorText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
    marginLeft: 6,
  },
  activeViewText: {
    color: '#FFFFFF',
  },
  // Action Buttons
  actionButtons: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  actionButton: {
    backgroundColor: '#34C759',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    marginRight: 8,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  // Mass Booking Styles
  massBookingContainer: {
    flex: 1,
  },
  massBookingContent: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: 16,
    color: '#8E8E93',
    marginBottom: 24,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  errorText: {
    color: '#FF3B30',
    fontSize: 14,
    marginLeft: 8,
    flex: 1,
  },
  inputContainer: {
    marginBottom: 20,
  },
  textInput: {
    backgroundColor: '#F2F2F7',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1C1C1E',
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  pickerContainer: {
    backgroundColor: '#F2F2F7',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E5EA',
    maxHeight: 200,
  },
  pickerScrollView: {
    maxHeight: 200,
  },
  pickerItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  selectedPickerItem: {
    backgroundColor: '#007AFF',
  },
  disabledPickerItem: {
    backgroundColor: '#F5F5F5',
    opacity: 0.6,
  },
  pickerItemText: {
    fontSize: 16,
    color: '#1C1C1E',
  },
  disabledPickerItemText: {
    color: '#8E8E93',
  },
  selectedQueueDetails: {
    backgroundColor: '#E8F5E8',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  detailsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginBottom: 12,
  },
  massBookButton: {
    backgroundColor: '#007AFF',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    marginTop: 20,
  },
  massBookButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  // History Styles
  historyContainer: {
    flex: 1,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  historyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  historyCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  historyCardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1C1C1E',
    flex: 1,
  },
  historyCardPrice: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#34C759',
  },
  historyCardDetails: {
    marginTop: 8,
  },
  historyCardRoute: {
    fontSize: 14,
    color: '#8E8E93',
    marginBottom: 4,
  },
  historyCardDate: {
    fontSize: 12,
    color: '#8E8E93',
  },
  // Request Styles
  requestsContainer: {
    flex: 1,
  },
  requestsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  requestCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  requestCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  requestCardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1C1C1E',
    flex: 1,
  },
  requestStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  requestStatusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  requestCardDetails: {
    marginTop: 8,
  },
  requestCardInfo: {
    fontSize: 14,
    color: '#8E8E93',
    marginBottom: 4,
  },
  requestCardDate: {
    fontSize: 12,
    color: '#8E8E93',
    marginTop: 4,
  },
  // Feedback Modal Styles
  feedbackOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  feedbackContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    margin: 20,
    overflow: 'hidden',
    minWidth: width * 0.8,
  },
  feedbackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  feedbackTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  feedbackContent: {
    padding: 20,
  },
  feedbackMessage: {
    fontSize: 16,
    color: '#1C1C1E',
    marginBottom: 20,
    textAlign: 'center',
  },
  feedbackButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignSelf: 'center',
  },
  feedbackButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default TicketBookingScreen;