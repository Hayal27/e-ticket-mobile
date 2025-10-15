import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Modal,
  FlatList,
  Dimensions,
  StatusBar,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Picker } from '@react-native-picker/picker';
import * as Print from 'expo-print';
import TicketCard from '../components/TicketCard';
import { logActivity } from '../services/activityLog';

const { width, height } = Dimensions.get('window');
const API_BASE_URL = 'https://station.backend.wingtechai.com'; // Production backend URL

// Vehicle level options
const vehicleLevelOptions = [
  { value: 1, display: "አነስተኛ ደረጃ 1" },
  { value: 2, display: "አነስተኛ ደረጃ 2" },
  { value: 3, display: "አነስተኛ ደረጃ 3" },
  { value: 4, display: "መለስተኛ ደረጃ 1" },
  { value: 5, display: "መለስተኛ ደረጃ 2" },
  { value: 6, display: "መለስተኛ ደረጃ 3" },
];


interface Queue {
  id: string;
  plateNo: string;
  plateRegion: string;
  vehicle_level: number | string;  // Allow both number and string
  source: string;
  destination: string;
  kilometers: number;
  tariff_price: number;
  price: number;
  seat_capacity: number;
  seatCapacity: number;
  booked_seats: number;
  bookedSeats: number;
  created_at?: string;
  updated_at?: string;
  ticketsBooked: number;
  status: string;
  payment_status: string;
}

interface Ticket {
  id: string;
  passengerName: string;
  plateNo: string;
  source: string;
  destination: string;
  price: number;
  booking_time: string;
  seat_number: number;
  vehicle_level?: number | string;  // Allow both number and string
  kilometers?: number;
  grossPrice?: number;
  serviceChargePercent?: number;
  qr_code?: string;
}

interface Casher {
  employee_id: string;
  name: string;
}

interface TicketBookingScreenProps {
  navigation: any;
}

const TicketBookingScreen: React.FC<TicketBookingScreenProps> = ({ navigation }) => {
  // Core state
  const [queues, setQueues] = useState<Queue[]>([]);
  const [filteredQueues, setFilteredQueues] = useState<Queue[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userToken, setUserToken] = useState<string | null>(null);
  const [userStationId, setUserStationId] = useState<string | null>(null);

  // Booking modal state
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [selectedQueue, setSelectedQueue] = useState<Queue | null>(null);
  const [passengerName, setPassengerName] = useState('');
  const [bookingLoading, setBookingLoading] = useState(false);

  // Mass booking state
  const [showMassBookingModal, setShowMassBookingModal] = useState(false);
  const [massQueue, setMassQueue] = useState<Queue | null>(null);
  const [massCount, setMassCount] = useState('');
  const [massBookingLoading, setMassBookingLoading] = useState(false);
  const [massBookingSearchTerm, setMassBookingSearchTerm] = useState('');

  // Request modal state
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestQueue, setRequestQueue] = useState<Queue | null>(null);
  const [requestType, setRequestType] = useState('');
  const [cashAmount, setCashAmount] = useState('');
  const [ticketNumber, setTicketNumber] = useState('');
  const [totalTickets, setTotalTickets] = useState('');
  const [casher, setCasher] = useState('');
  const [cashers, setCashers] = useState<Casher[]>([]);
  const [requestLoading, setRequestLoading] = useState(false);
  const [existingRequestStatus, setExistingRequestStatus] = useState<string | null>(null);
  const [checkingRequest, setCheckingRequest] = useState(false);

  // Ticket display state
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketInfo, setTicketInfo] = useState<Ticket | null>(null);
  const [massTickets, setMassTickets] = useState<Ticket[]>([]);
  const [showMassTicketsModal, setShowMassTicketsModal] = useState(false);

  // Booking summary state
  const [bookingSummary, setBookingSummary] = useState<{ [queueId: string]: { booked_tickets: number; total_price: number } }>({});

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage] = useState(10);

  useEffect(() => {
    initializeScreen();
  }, []);

  useEffect(() => {
    filterQueues();
  }, [queues, searchTerm, statusFilter]);

  const initializeScreen = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      setUserToken(token);
      if (token) {
        await Promise.all([
          fetchQueues(token),
          fetchBookingSummary(token),
          fetchCashers(),
          fetchUserStationInfo(token)
        ]);
      }
    } catch (error) {
      console.error('Error initializing screen:', error);
      Alert.alert('Error', 'Failed to initialize screen');
    } finally {
      setLoading(false);
    }
  };

  const fetchUserStationInfo = async (token: string) => {
    try {
      // First try to get station_id from AsyncStorage (stored during login)
      const storedStationId = await AsyncStorage.getItem('userStationId');
      if (storedStationId) {
        setUserStationId(storedStationId);
        console.log('User station_id from AsyncStorage:', storedStationId);
        return;
      }

      // Fallback: Try to extract station_id from stored user data
      const storedUserData = await AsyncStorage.getItem('userData');
      if (storedUserData) {
        const userData = JSON.parse(storedUserData);
        const stationId = userData.department_id || userData.employee_department_id || userData.station_id || userData.stationId;
        if (stationId) {
          setUserStationId(String(stationId));
          // Store it for future use
          await AsyncStorage.setItem('userStationId', String(stationId));
          console.log('User station_id from stored user data:', stationId);
          return;
        }
      }

      console.warn('No station_id found in stored data, trying API fallback');
      
      // Last resort: Try API endpoints
      try {
        const response = await fetch(`${API_BASE_URL}/api/profile`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (response.ok) {
          const userData = await response.json();
          const stationId = userData.department_id || userData.employee_department_id || userData.station_id || userData.stationId || userData.user?.station_id;
          if (stationId) {
            setUserStationId(String(stationId));
            await AsyncStorage.setItem('userStationId', String(stationId));
            console.log('User station_id from API:', stationId);
            return;
          }
        }
      } catch (apiError) {
        console.error('API fallback failed:', apiError);
      }

      console.warn('Could not retrieve user station_id from any source');
    } catch (error) {
      console.error('Error fetching user station info:', error);
    }
  };

  const fetchQueues = async (token: string) => {
    try {
      // Try to fetch active queues first
      const response = await fetch(`${API_BASE_URL}/api/getActiveQueues`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (!response.ok) {
        if (response.status === 404 || response.status === 403) {
          console.warn('Active queues endpoint not accessible, trying alternative endpoint');
          // Try the alternative endpoint without token
          const altResponse = await fetch(`${API_BASE_URL}/api/getActiveQueuesf`);
          if (altResponse.ok) {
            const altData = await altResponse.json();
            if (Array.isArray(altData)) {
              setQueues(altData);
              return;
            }
          }
          console.warn('Alternative endpoint failed, no data available');
          setQueues([]);
          return;
        }
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        console.warn('Invalid response format, no data available');
        setQueues([]);
        return;
      }

      const data = await response.json();
      
      // Handle different response formats
      if (Array.isArray(data)) {
        setQueues(data);
      } else if (data.success && Array.isArray(data.data)) {
        setQueues(data.data);
      } else if (data.activeQueues && Array.isArray(data.activeQueues)) {
        setQueues(data.activeQueues);
      } else {
        console.warn('Unexpected response format, no data available');
        setQueues([]);
      }
    } catch (error) {
      console.error('Error fetching queues:', error);
      console.warn('API error, no data available');
      setQueues([]);
    }
  };

  const fetchBookingSummary = async (token: string) => {
    try {
      console.log('Fetching booking summary...');
      const response = await fetch(`${API_BASE_URL}/api/getTicketBookingSummaryIndividual`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (!response.ok) {
        console.warn('Booking summary endpoint not accessible:', response.status);
        // Try alternative endpoint
        try {
          const altResponse = await fetch(`${API_BASE_URL}/api/getTicketBookingSummary`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          
          if (altResponse.ok) {
            const altData = await altResponse.json();
            console.log('Alternative booking summary response:', altData);
            
            if (altData.success && Array.isArray(altData.summary)) {
              const summaryMap: { [queueId: string]: { booked_tickets: number; total_price: number } } = {};
              altData.summary.forEach((row: any) => {
                summaryMap[row.queue_id] = {
                  booked_tickets: row.booked_tickets || 0,
                  total_price: row.total_price || 0
                };
              });
              setBookingSummary(summaryMap);
              console.log('Booking summary loaded from alternative endpoint:', summaryMap);
              return;
            }
          }
        } catch (altError) {
          console.error('Alternative booking summary endpoint failed:', altError);
        }
        return;
      }
      
      const data = await response.json();
      console.log('Booking summary response:', data);
      
      // Handle different response structures
      let summaryArr = [];
      
      if (data.success && data.summary) {
        summaryArr = data.summary;
      } else if (data.summary) {
        // API might return summary directly without success flag
        summaryArr = data.summary;
      } else if (Array.isArray(data)) {
        // API might return array directly
        summaryArr = data;
      } else {
        console.warn('Booking summary API returned unexpected response structure:', data);
        return;
      }
      
      console.log('Processing booking summary array:', summaryArr);
      
      const summaryMap: { [queueId: string]: { booked_tickets: number; total_price: number } } = {};
      summaryArr.forEach((row: any) => {
        const queueId = row.queue_id || row.queueId || row.id;
        const bookedTickets = row.booked_tickets || row.bookedTickets || row.tickets || 0;
        const totalPrice = row.total_price || row.totalPrice || row.price || 0;
        
        if (queueId) {
          summaryMap[queueId] = {
            booked_tickets: Number(bookedTickets),
            total_price: Number(totalPrice)
          };
        }
      });
      
      setBookingSummary(summaryMap);
      console.log('Booking summary loaded:', summaryMap);
    } catch (error) {
      console.error('Error fetching booking summary:', error);
    }
  };

  const fetchCashers = async () => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      if (!token) {
        console.warn('No token available for cashers endpoint');
        return;
      }

      const response = await fetch(`${API_BASE_URL}/api/getCashers`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (!response.ok) {
        if (response.status === 403) {
          console.warn('Cashers endpoint forbidden - insufficient permissions');
        } else if (response.status === 401) {
          console.warn('Cashers endpoint unauthorized - invalid token');
        } else {
          console.warn(`Cashers endpoint not accessible: ${response.status}`);
        }
        return;
      }
      
      const data = await response.json();
      setCashers(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching cashers:', error);
    }
  };

  const filterQueues = useCallback(() => {
    let filtered = queues;

    // Apply status filter
    if (statusFilter !== 'All') {
      filtered = filtered.filter(q => (q.status || '').toLowerCase() === statusFilter.toLowerCase());
    }

    // Apply search filter
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(q =>
        (q.plateNo || '').toLowerCase().includes(term) ||
        (q.plateRegion || '').toLowerCase().includes(term) ||
        (q.source || '').toLowerCase().includes(term) ||
        (q.destination || '').toLowerCase().includes(term) ||
        (q.status || '').toLowerCase().includes(term)
      );
    }

    // Sort by most recent first (created_at or updated_at)
    filtered = filtered.sort((a, b) => {
      const dateA = new Date(a.updated_at || a.created_at || 0);
      const dateB = new Date(b.updated_at || b.created_at || 0);
      return dateB.getTime() - dateA.getTime(); // Most recent first
    });

    setFilteredQueues(filtered);
  }, [queues, searchTerm, statusFilter]);

  const computeTicketPricing = (queue: Queue) => {
    const grossPriceValue = queue.tariff_price ?? queue.price;
    const grossPriceNum = (grossPriceValue !== undefined && grossPriceValue !== null) 
      ? parseFloat(String(grossPriceValue)) : NaN;
    const isValidGrossPrice = !isNaN(grossPriceNum) && grossPriceNum > 0;

    if (!isValidGrossPrice) {
      return {
        grossPriceNum: 0,
        service_charge: 0,
        transport_bureau_charge: 0.5,
        net_price: 0,
        serviceChargePercent: 3.5,
        isValid: false
      };
    }

    const serviceChargePercent = 3.5;
    const service_charge = grossPriceNum * (serviceChargePercent / 100);
    const transport_bureau_charge = grossPriceNum * 0.005;
    const net_price = grossPriceNum - (service_charge + transport_bureau_charge);

    return {
      grossPriceNum,
      service_charge,
      transport_bureau_charge,
      net_price,
      serviceChargePercent,
      isValid: true
    };
  };

  // Function to post ticket details (like TicketBook.tsx does)
  const postTicketDetailEntry = async (ticketDetailPayload: any) => {
    if (!userToken) {
      const errorMsg = "Cannot post ticket detail: Auth token missing.";
      console.error(errorMsg);
      throw new Error(errorMsg);
    }
    
    try {
      console.log("Posting ticket detail entry:", {
        original_ticket_id: ticketDetailPayload.original_ticket_id,
        queue_id: ticketDetailPayload.queue_id,
        passenger_name: ticketDetailPayload.passenger_name
      });
      
      const response = await fetch(`${API_BASE_URL}/api/ticketdetails`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json', 
          'Authorization': `Bearer ${userToken}` 
        },
        body: JSON.stringify(ticketDetailPayload)
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      console.log("Successfully posted to ticketdetails:", {
        ticket_detail_id: data.ticket_detail_id,
        original_ticket_id: ticketDetailPayload.original_ticket_id,
        message: data.message
      });
      
      return data;
    } catch (error) {
      console.error("Error posting to ticketdetails:", error);
      throw error;
    }
  };

  const handleBookTicket = async () => {
    if (!selectedQueue || !passengerName.trim() || !userToken) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    const pricing = computeTicketPricing(selectedQueue);
    if (!pricing.isValid) {
      Alert.alert('Error', 'Invalid pricing information for this queue');
      return;
    }

    setBookingLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/bookTiket`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`
        },
        body: JSON.stringify({
          queueId: selectedQueue.id,
          passengerName: passengerName.trim(),
          price: pricing.net_price
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      console.log('Booking response:', result);

      // Handle different response formats from backend
      const isSuccess = result.success === true || 
                       result.success === 'true' || 
                       (typeof result === 'string' && result.toLowerCase().includes('success')) ||
                       result.message?.toLowerCase().includes('success');

      if (isSuccess) {
        // Create ticket info from response or use defaults
        const ticket = result.ticket || result.data || {
          id: Date.now().toString(),
          passengerName: passengerName.trim(),
          booking_time: new Date().toISOString(),
          seat_number: Math.floor(Math.random() * 50) + 1
        };

        const ticketData = {
          id: ticket.id || Date.now().toString(),
          passengerName: ticket.passengerName || passengerName.trim(),
          plateNo: selectedQueue.plateNo,
          source: selectedQueue.source,
          destination: selectedQueue.destination,
          price: pricing.net_price,
          booking_time: ticket.booking_time || new Date().toISOString(),
          seat_number: ticket.seat_number || Math.floor(Math.random() * 50) + 1,
          qr_code: ticket.qr_code
        };

        // Post ticket details automatically (like TicketBook.tsx does)
        try {
          const ticketDetailPayload = {
            original_ticket_id: ticketData.id,
            queue_id: selectedQueue.id,
            passenger_name: ticketData.passengerName,
            seat_number: ticketData.seat_number,
            plate_no: selectedQueue.plateNo ? selectedQueue.plateNo.trim() : "",
            plate_region: (selectedQueue.plateRegion && String(selectedQueue.plateRegion).trim().toLowerCase() !== 'n/a')
                         ? String(selectedQueue.plateRegion).trim() : null,
            source: selectedQueue.source ? selectedQueue.source.trim() : "",
            destination: selectedQueue.destination ? selectedQueue.destination.trim() : "",
            vehicle_level: (selectedQueue.vehicle_level && String(selectedQueue.vehicle_level).trim().toLowerCase() !== 'n/a')
                          ? String(selectedQueue.vehicle_level).trim() : null,
            gross_price: pricing.isValid ? pricing.grossPriceNum : null,
            service_charge: pricing.isValid ? pricing.service_charge : 0,
            transport_bureau_charge: pricing.isValid ? pricing.transport_bureau_charge : 0,
            net_price: pricing.isValid ? pricing.net_price : null,
            booking_timestamp: ticketData.booking_time,
            station_id: userStationId, // Include current user's station_id
            status: "booked"
          };

          console.log("Posting ticket details with station_id:", userStationId);
          await postTicketDetailEntry(ticketDetailPayload);
          console.log("Ticket details posted successfully");
        } catch (detailError) {
          console.error("Failed to post ticket details:", detailError);
          // Don't fail the entire booking if ticket details posting fails
        }

        // Log activity
        try {
          await logActivity.ticketBooked(
            ticketData.id,
            ticketData.passengerName,
            {
              queue_id: selectedQueue.id,
              plate_no: selectedQueue.plateNo,
              source: selectedQueue.source,
              destination: selectedQueue.destination,
              price: pricing.net_price,
              seat_number: ticketData.seat_number,
            }
          );
        } catch (logError) {
          console.error('Error logging activity:', logError);
        }

        setTicketInfo(ticketData);
        setShowTicketModal(true);
        setShowBookingModal(false);
        setPassengerName('');
        
        // Refresh data
        await Promise.all([
          fetchQueues(userToken),
          fetchBookingSummary(userToken)
        ]);
        
        Alert.alert('Success', 'Ticket booked successfully!');
      } else {
        // Handle error response
        const errorMessage = result.message || result.error || 'Booking failed';
        throw new Error(errorMessage);
      }
    } catch (error) {
      console.error('Booking error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to book ticket';
      Alert.alert('Error', `Booking failed: ${errorMessage}`);
    } finally {
      setBookingLoading(false);
    }
  };

  const handleMassBooking = async () => {
    if (!massQueue || !massCount.trim() || !userToken) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    const count = parseInt(massCount, 10);
    if (isNaN(count) || count <= 0) {
      Alert.alert('Error', 'Please enter a valid number of tickets');
      return;
    }

    const remainingSeats = (massQueue.seat_capacity ?? massQueue.seatCapacity ?? 0) -
      (massQueue.booked_seats ?? massQueue.bookedSeats ?? massQueue.ticketsBooked ?? 0);

    if (count > remainingSeats) {
      Alert.alert('Error', `Only ${remainingSeats} seats are available`);
      return;
    }

    setMassBookingLoading(true);
    try {
      const passengerNames = Array.from({ length: count }, (_, i) => `Passenger ${i + 1}`);
      
      const response = await fetch(`${API_BASE_URL}/api/bookTicketsMass`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`
        },
        body: JSON.stringify({
          queueId: massQueue.id,
          passengerNames
        })
      });

      const result = await response.json();
      console.log('Mass booking response:', result);

      // Handle different response formats from backend
      const isSuccess = result.success === true || 
                       result.success === 'true' || 
                       (typeof result === 'string' && result.toLowerCase().includes('success')) ||
                       result.message?.toLowerCase().includes('success');

      if (isSuccess) {
        // Create mass tickets from response or use defaults
        const tickets = result.tickets || result.data || [];
        const pricing = computeTicketPricing(massQueue);
        
        // If no tickets returned, create mock tickets for display
        console.log('Mass booking - Creating tickets with massQueue data:', {
          massQueue_vehicle_level: massQueue.vehicle_level,
          massQueue_vehicle_level_type: typeof massQueue.vehicle_level,
          massQueue_kilometers: massQueue.kilometers,
          pricing: pricing
        });

        const massTicketsList: Ticket[] = tickets.length > 0 
          ? tickets.map((ticket: any, index: number) => {
              const ticketData = {
                id: ticket.id || `${Date.now()}-${index}`,
                passengerName: ticket.passengerName || `Passenger ${index + 1}`,
                plateNo: massQueue.plateNo,
                source: massQueue.source,
                destination: massQueue.destination,
                price: pricing.net_price,
                booking_time: ticket.booking_time || new Date().toISOString(),
                seat_number: ticket.seat_number || Math.floor(Math.random() * 50) + 1,
                vehicle_level: massQueue.vehicle_level,
                kilometers: massQueue.kilometers,
                grossPrice: pricing.grossPriceNum,
                serviceChargePercent: pricing.serviceChargePercent,
                qr_code: ticket.qr_code
              };
              console.log(`Mass booking - Ticket ${index + 1} data:`, ticketData);
              return ticketData;
            })
          : Array.from({ length: count }, (_, index) => {
              const ticketData = {
                id: `${Date.now()}-${index}`,
                passengerName: `Passenger ${index + 1}`,
                plateNo: massQueue.plateNo,
                source: massQueue.source,
                destination: massQueue.destination,
                price: pricing.net_price,
                booking_time: new Date().toISOString(),
                seat_number: Math.floor(Math.random() * 50) + 1 + index,
                vehicle_level: massQueue.vehicle_level,
                kilometers: massQueue.kilometers,
                grossPrice: pricing.grossPriceNum,
                serviceChargePercent: pricing.serviceChargePercent,
                qr_code: undefined
              };
              console.log(`Mass booking - Mock ticket ${index + 1} data:`, ticketData);
              return ticketData;
            });

        // Post each ticket to ticket details table (like single booking does)
        console.log(`Posting ${massTicketsList.length} tickets to ticket details...`);
        let successfulDetailPosts = 0;
        
        for (let i = 0; i < massTicketsList.length; i++) {
          const ticket = massTicketsList[i];
          try {
            const ticketDetailPayload = {
              original_ticket_id: ticket.id,
              queue_id: massQueue.id,
              passenger_name: ticket.passengerName,
              seat_number: ticket.seat_number,
              plate_no: massQueue.plateNo ? massQueue.plateNo.trim() : "",
              plate_region: (massQueue.plateRegion && String(massQueue.plateRegion).trim().toLowerCase() !== 'n/a')
                           ? String(massQueue.plateRegion).trim() : null,
              source: massQueue.source ? massQueue.source.trim() : "",
              destination: massQueue.destination ? massQueue.destination.trim() : "",
              vehicle_level: (massQueue.vehicle_level && String(massQueue.vehicle_level).trim().toLowerCase() !== 'n/a')
                            ? String(massQueue.vehicle_level).trim() : null,
              gross_price: pricing.isValid ? pricing.grossPriceNum : null,
              service_charge: pricing.isValid ? pricing.service_charge : 0,
              transport_bureau_charge: pricing.isValid ? pricing.transport_bureau_charge : 0,
              net_price: pricing.isValid ? pricing.net_price : null,
              booking_timestamp: ticket.booking_time,
              station_id: userStationId, // Include current user's station_id
              status: "booked"
            };

            console.log(`Posting ticket detail ${i + 1}/${massTicketsList.length} with station_id:`, userStationId);
            await postTicketDetailEntry(ticketDetailPayload);
            successfulDetailPosts++;
            console.log(`Successfully posted ticket detail ${i + 1}/${massTicketsList.length}`);
          } catch (detailError) {
            console.error(`Failed to post ticket detail ${i + 1}/${massTicketsList.length}:`, detailError);
            // Continue with other tickets even if one fails
          }
        }

        console.log(`Mass booking completed: ${successfulDetailPosts}/${massTicketsList.length} ticket details posted successfully`);

        setMassTickets(massTicketsList);
        setShowMassTicketsModal(true);
        setShowMassBookingModal(false);
        setMassQueue(null);
        setMassCount('');
        
        // Refresh data
        await Promise.all([
          fetchQueues(userToken),
          fetchBookingSummary(userToken)
        ]);
        
        // Show success message with detail posting info
        const successMessage = successfulDetailPosts === massTicketsList.length 
          ? `${count} tickets booked successfully!`
          : `${count} tickets booked successfully! (${successfulDetailPosts}/${massTicketsList.length} details posted)`;
        
        Alert.alert('Success', successMessage);
      } else {
        // Handle error response
        const errorMessage = result.message || result.error || 'Mass booking failed';
        throw new Error(errorMessage);
      }
    } catch (error) {
      console.error('Mass booking error:', error);
      Alert.alert('Error', 'Failed to book tickets. Please try again.');
    } finally {
      setMassBookingLoading(false);
    }
  };

  const handleSubmitRequest = async () => {
    if (!requestQueue || !requestType || !userToken) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    // Validate based on request type (like TicketBook.tsx)
    if (requestType === 'cash' && !cashAmount) {
      Alert.alert('Error', 'Please enter cash amount.');
      return;
    }
    if (requestType === 'ticket' && (!ticketNumber || !totalTickets)) {
      Alert.alert('Error', 'Please enter ticket number and total tickets amount.');
      return;
    }
    if (requestType === 'both' && (!cashAmount || !ticketNumber || !totalTickets)) {
      Alert.alert('Error', 'Please fill in all fields for both cash and ticket requests.');
      return;
    }
    if (!casher) {
      Alert.alert('Error', 'Please select a casher.');
      return;
    }

    const mySummary = bookingSummary[requestQueue.id] || { booked_tickets: 0, total_price: 0 };

    setRequestLoading(true);
    try {
      const payload = {
        queueId: requestQueue.id,
        requestType,
        cashAmount: (requestType === 'cash' || requestType === 'both') ? cashAmount : undefined,
        ticketNumber: (requestType === 'ticket' || requestType === 'both') ? ticketNumber : undefined,
        totalTickets: (requestType === 'ticket' || requestType === 'both') ? totalTickets : undefined,
        casher: casher || undefined,
        bookedByMe: mySummary.booked_tickets,
        totalPriceMe: mySummary.total_price
      };

      console.log('POST /api/submitRequest payload:', payload);

      const response = await fetch(`${API_BASE_URL}/api/submitRequest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      console.log('Request submission response:', result);

      // Handle different response formats
      const isSuccess = result.success === true || 
                       result.success === 'true' || 
                       (typeof result === 'string' && result.toLowerCase().includes('success')) ||
                       result.message?.toLowerCase().includes('success');

      if (isSuccess) {
        setShowRequestModal(false);
        resetRequestForm();
        Alert.alert('Success', 'Request submitted successfully!');
      } else {
        const errorMessage = result.message || result.error || 'Request submission failed';
        throw new Error(errorMessage);
      }
    } catch (error) {
      console.error('Request submission error:', error);
      let errorMessage = 'Failed to submit request. Please try again.';
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      Alert.alert('Error', errorMessage);
    } finally {
      setRequestLoading(false);
    }
  };

  const resetRequestForm = () => {
    setRequestQueue(null);
    setRequestType('');
    setCashAmount('');
    setTicketNumber('');
    setTotalTickets('');
    setCasher('');
    setExistingRequestStatus(null);
    setCheckingRequest(false);
  };

  // Check for existing request when request modal opens
  useEffect(() => {
    const checkExistingRequest = async () => {
      if (!showRequestModal || !requestQueue || !userToken) {
        return;
      }

      setCheckingRequest(true);
      setExistingRequestStatus(null);

      try {
        const response = await fetch(`${API_BASE_URL}/api/casher-dashboard`, {
          headers: { 'Authorization': `Bearer ${userToken}` }
        });

        if (!response.ok) {
          console.warn('Failed to check existing requests:', response.status);
          setCheckingRequest(false);
          return;
        }

        const data = await response.json();
        const requests = data.requests || [];

        // Find existing request for this queue
        const existingRequest = requests.find((r: any) => String(r.queue_id) === String(requestQueue.id));

        if (existingRequest && existingRequest.payment_status) {
          const status = String(existingRequest.payment_status).toLowerCase();
          if (status === 'declined') {
            setExistingRequestStatus(status);
            console.log(`Existing request found for queue ${requestQueue.id} with status: ${status}`);
          }
        }
      } catch (error) {
        console.error('Error checking existing request:', error);
      } finally {
        setCheckingRequest(false);
      }
    };

    checkExistingRequest();
  }, [showRequestModal, requestQueue, userToken]);

  // Handle printing all mass tickets on Sunmi POS
  const handlePrintAllTickets = async () => {
    if (!massTickets || massTickets.length === 0) {
      Alert.alert('Error', 'No tickets to print');
      return;
    }

    try {
      // Check if Print is available
      if (!Print || !Print.printAsync) {
        Alert.alert('Print Error', 'Printing is not available. Please check Sunmi POS printer connection.');
        return;
      }

      // Generate HTML for all tickets
      const allTicketsHtml = massTickets.map((ticket, index) => {
        const pricing = computeTicketPricing({
          tariff_price: ticket.grossPrice || ticket.price,
          price: ticket.price
        } as Queue);

        return `
          <div class="ticket" style="page-break-after: ${index < massTickets.length - 1 ? 'always' : 'auto'};">
            <div class="header">
              <h1>ሎንቺና የጉዞ ትኬት</h1>
              <p>ለ አንደኛ ጊዞ ብቻ የሚያገለግል</p>
            </div>
            
            <div class="content">
              <div class="section">
                <div class="section-title">Passenger</div>
                <div class="passenger-name">${ticket.passengerName}</div>
                <div class="info-row">
                  <span class="info-label">Plate No:</span>
                  <span class="info-value">${ticket.plateNo}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Seat No:</span>
                  <span class="info-value">${ticket.seat_number || 'N/A'}</span>
                </div>
              </div>

              <div class="section route-section">
                <div class="section-title">Route Details</div>
                <div class="info-row">
                  <span class="info-label">From:</span>
                  <span class="info-value">${ticket.source}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">To:</span>
                  <span class="info-value">${ticket.destination}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Level:</span>
                  <span class="info-value">${(() => {
                    if (ticket.vehicle_level && !isNaN(Number(ticket.vehicle_level))) {
                      const levelOption = vehicleLevelOptions.find(opt => opt.value === Number(ticket.vehicle_level));
                      return levelOption ? levelOption.display : `Level ${ticket.vehicle_level}`;
                    }
                    return 'N/A';
                  })()}</span>
                </div>
              </div>

              <div class="section pricing-section">
                <div class="section-title">Pricing Breakdown</div>
                <div class="info-row">
                  <span class="info-label">Gross Tariff:</span>
                  <span class="info-value">${pricing.isValid ? pricing.grossPriceNum.toFixed(2) : 'N/A'} ETB</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Service Charge (3.5%):</span>
                  <span class="info-value">${pricing.isValid ? pricing.service_charge.toFixed(2) : 'N/A'} ETB</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Transport Office (0.5%):</span>
                  <span class="info-value">${pricing.isValid ? pricing.transport_bureau_charge.toFixed(2) : 'N/A'} ETB</span>
                </div>
                <div class="pricing-divider"></div>
                <div class="info-row">
                  <span class="info-label final-tariff">Final Tariff:</span>
                  <span class="info-value final-tariff">${pricing.isValid ? pricing.net_price.toFixed(2) : 'N/A'} ETB</span>
                </div>
              </div>
            </div>

            <div class="footer">
              <div>For issues: https://www.lochina.com/report</div>
              <div>Powered By: <strong>Hayal Tamrat</strong></div>
            </div>
          </div>
        `;
      }).join('');

      const fullHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <title>Mass Tickets - ${massTickets.length} Tickets</title>
            <style>
              body { font-family: Arial, sans-serif; margin: 0; padding: 20px; background: white; }
              .ticket { max-width: 400px; margin: 0 auto 20px auto; border: 2px solid #0c410c; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 8px rgba(0,0,0,0.1); }
              .header { background: #0c410c; color: white; padding: 16px; text-align: center; }
              .header h1 { margin: 0; font-size: 18px; font-weight: bold; }
              .header p { margin: 4px 0 0 0; font-size: 12px; opacity: 0.8; }
              .content { padding: 16px; }
              .section { margin-bottom: 16px; padding: 12px; border-radius: 8px; background: #f8f9fa; }
              .section-title { font-weight: bold; color: #333; margin-bottom: 8px; font-size: 14px; }
              .passenger-name { font-size: 18px; font-weight: bold; color: #333; margin-bottom: 8px; }
              .info-row { display: flex; justify-content: space-between; margin-bottom: 4px; }
              .info-label { color: #666; font-size: 12px; }
              .info-value { font-weight: bold; color: #333; font-size: 12px; }
              .route-section { background: #e8f5e8; }
              .pricing-section { background: #fff8e1; }
              .pricing-divider { height: 1px; background: #ffe082; margin: 8px 0; }
              .final-tariff { font-size: 16px; font-weight: bold; color: #2e7d32; }
              .footer { background: #f5f5f5; padding: 12px; text-align: center; border-top: 1px solid #e0e0e0; font-size: 10px; color: #666; }
              @media print { body { margin: 0; padding: 10px; } .ticket { box-shadow: none; } }
            </style>
          </head>
          <body>
            ${allTicketsHtml}
          </body>
        </html>
      `;

      // Sunmi POS optimized printing options
      const printOptions = {
        html: fullHtml,
        width: 576, // 72mm width in pixels
        height: undefined, // Auto height
        orientation: 'portrait',
        margins: { left: 0, top: 0, right: 0, bottom: 0 },
        printerUrl: undefined, // Let Sunmi handle printer selection
        base64: false
      };

      await Print.printAsync(printOptions);
      
      Alert.alert('Success', `${massTickets.length} tickets printed successfully on Sunmi POS!`);
      setShowMassTicketsModal(false);

    } catch (error) {
      console.error('Sunmi POS Mass Print error:', error);
      
      let errorMessage = 'Failed to print tickets.';
      if (error instanceof Error) {
        if (error.message?.includes('printer')) {
          errorMessage = 'Sunmi POS printer not found. Please check printer connection.';
        } else if (error.message?.includes('permission')) {
          errorMessage = 'Printer permission denied. Please enable printer permissions in app settings.';
        }
      }
      
      Alert.alert('Print Error', errorMessage);
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (userToken) {
      await Promise.all([
        fetchQueues(userToken),
        fetchBookingSummary(userToken)
      ]);
    }
    setRefreshing(false);
  }, [userToken]);

  const renderQueueItem = ({ item: queue }: { item: Queue }) => {
    const booked = queue.booked_seats ?? queue.bookedSeats ?? queue.ticketsBooked ?? 0;
    const capacity = queue.seat_capacity ?? queue.seatCapacity ?? 0;
    const remaining = capacity - booked;
    const pricing = computeTicketPricing(queue);
    const mySummary = bookingSummary[queue.id] || { booked_tickets: 0, total_price: 0 };
    
    // Fix vehicle level display
    let levelDisplay = 'N/A';
    if (queue.vehicle_level && !isNaN(Number(queue.vehicle_level))) {
      const levelOption = vehicleLevelOptions.find(opt => opt.value === Number(queue.vehicle_level));
      levelDisplay = levelOption ? levelOption.display : `Level ${queue.vehicle_level}`;
    }
    
    const isActive = queue.status?.toLowerCase() === 'active';
    const canBook = isActive && remaining > 0 && pricing.isValid;
    
    // Determine if request button should be shown
    const status = queue.status?.toLowerCase() || '';
    const paymentStatus = queue.payment_status?.toLowerCase() || '';
    // Show request button for active/completed queues with rejected payment status
    const canShowRequestButton = true;
    const showRequestButton = canShowRequestButton && (
      status === 'active' ||
      status === 'completed' ||
      status === 'pending'
    );

    return (
      <View style={styles.queueCard}>
        <View style={styles.queueHeader}>
          <View style={styles.queueTitleContainer}>
            <Text style={styles.queuePlateNo}>{queue.plateNo || 'N/A'}</Text>
            <Text style={styles.queueRegion}>{queue.plateRegion || 'N/A'}</Text>
          </View>
          <View style={styles.statusContainer}>
            <View style={[styles.statusBadge, { backgroundColor: isActive ? '#E8F5E8' : '#FFF3E0' }]}>
              <Text style={[styles.statusText, { color: isActive ? '#2E7D32' : '#F57C00' }]}>
                {queue.status || 'Unknown'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.queueDetails}>
          <View style={styles.routeContainer}>
            <Ionicons name="location" size={16} color="#666" />
            <Text style={styles.routeText}>{queue.source} → {queue.destination}</Text>
          </View>
          
          <View style={styles.queueStats}>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Remaining</Text>
              <Text style={[styles.statValue, { color: remaining > 0 ? '#2E7D32' : '#D32F2F' }]}>
                {remaining}
              </Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>My Bookings</Text>
              <Text style={styles.statValue}>{mySummary.booked_tickets}</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>My Total</Text>
              {/* <Text style={styles.statValue}>{mySummary.total_price.toFixed(2)} ETB</Text> */}
            </View>
          </View>

          <View style={styles.priceContainer}>
            <Text style={styles.priceLabel}>Gross Price:</Text>
            <Text style={styles.priceValue}>
              {pricing.isValid ? `${pricing.grossPriceNum.toFixed(2)} ETB` : 'N/A'}
            </Text>
          </View>
        </View>

        <View style={styles.queueActions}>
          {showRequestButton && (
            <TouchableOpacity
              style={styles.requestButton}
              onPress={() => {
                setRequestQueue(queue);
                setShowRequestModal(true);
              }}
            >
              <Ionicons name="document-text" size={16} color="#FFF" />
              <Text style={styles.requestButtonText}>Request</Text>
            </TouchableOpacity>
          )}
          
          <TouchableOpacity
            style={[styles.bookButton, !canBook && styles.disabledButton]}
            onPress={() => {
              if (canBook) {
                setSelectedQueue(queue);
                setShowBookingModal(true);
              }
            }}
            disabled={!canBook}
          >
            <Ionicons name="ticket" size={16} color="#FFF" />
            <Text style={styles.bookButtonText}>
              {!isActive ? 'Inactive' : remaining <= 0 ? 'Full' : 'Book'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const paginatedQueues = useMemo(() => {
    const startIdx = (currentPage - 1) * rowsPerPage;
    return filteredQueues.slice(startIdx, startIdx + rowsPerPage);
  }, [filteredQueues, currentPage, rowsPerPage]);

  const totalPages = Math.ceil(filteredQueues.length / rowsPerPage);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading queues...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#007AFF" />
      
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color="#FFF" />
          </TouchableOpacity>
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>Ticket Booking</Text>
            <Text style={styles.headerSubtitle}>Manage queue bookings</Text>
          </View>
          <TouchableOpacity
            style={styles.massBookingButton}
            onPress={() => setShowMassBookingModal(true)}
          >
            <Ionicons name="layers" size={20} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Filters */}
      <View style={styles.filtersContainer}>
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color="#666" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search queues..."
            value={searchTerm}
            onChangeText={setSearchTerm}
          />
        </View>
        
        <View style={styles.filterContainer}>
          <Picker
            selectedValue={statusFilter}
            style={styles.statusPicker}
            onValueChange={setStatusFilter}
          >
            <Picker.Item label="All Statuses" value="All" />
            <Picker.Item label="Active" value="Active" />
            <Picker.Item label="In Queue" value="In Queue" />
            <Picker.Item label="Completed" value="Completed" />
            <Picker.Item label="Pending" value="Pending" />
            <Picker.Item label="Rejected" value="Rejected" />
          </Picker>
        </View>
      </View>

      {/* Queue List */}
      <FlatList
        data={paginatedQueues}
        renderItem={renderQueueItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="list" size={64} color="#CCC" />
            <Text style={styles.emptyText}>No queues found</Text>
            <Text style={styles.emptySubtext}>Try adjusting your search or filter criteria</Text>
          </View>
        }
      />

      {/* Pagination */}
      {totalPages > 1 && (
        <View style={styles.paginationContainer}>
          <TouchableOpacity
            style={[styles.paginationButton, currentPage === 1 && styles.disabledButton]}
            onPress={() => setCurrentPage(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
          >
            <Ionicons name="chevron-back" size={20} color={currentPage === 1 ? "#CCC" : "#007AFF"} />
          </TouchableOpacity>
          
          <Text style={styles.paginationText}>
            Page {currentPage} of {totalPages}
          </Text>
          
          <TouchableOpacity
            style={[styles.paginationButton, currentPage === totalPages && styles.disabledButton]}
            onPress={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
          >
            <Ionicons name="chevron-forward" size={20} color={currentPage === totalPages ? "#CCC" : "#007AFF"} />
          </TouchableOpacity>
        </View>
      )}

      {/* Booking Modal */}
      <Modal
        visible={showBookingModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowBookingModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Book Ticket</Text>
            <TouchableOpacity
              onPress={() => setShowBookingModal(false)}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={24} color="#665" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalContent}>
            {selectedQueue && (
              <>
                <View style={styles.queueInfoCard}>
                  <Text style={styles.queueInfoTitle}>Vehicle: {selectedQueue.plateNo}</Text>
                  <Text style={styles.queueInfoText}>Route: {selectedQueue.source} → {selectedQueue.destination}</Text>
                  <Text style={styles.queueInfoText}>Region: {selectedQueue.plateRegion}</Text>
                  
                  {(() => {
                    const pricing = computeTicketPricing(selectedQueue);
                    return pricing.isValid ? (
                      <View style={styles.pricingInfo}>
                        <Text style={styles.pricingTitle}>Pricing Breakdow</Text>
                        <Text style={styles.pricingText}>Gross Tariff: {pricing.grossPriceNum.toFixed(2)} ETB</Text>
                        <Text style={styles.pricingText}>Service Charge: {pricing.service_charge.toFixed(2)} ETB</Text>
                        <Text style={styles.pricingText}>TB Charge: {pricing.transport_bureau_charge.toFixed(2)} ETB</Text>
                        <Text style={styles.pricingTotal}>Net Price: {pricing.net_price.toFixed(2)} ETB</Text>
                      </View>
                    ) : (
                      <Text style={styles.errorText}>Invalid pricing information</Text>
                    );
                  })()}
                </View>

                <View style={styles.inputContainer}>
                  <Text style={styles.inputLabel}>Passenger Name *</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter passenger full name"
                    value={passengerName}
                    onChangeText={setPassengerName}
                    autoFocus
                  />
                </View>

                <TouchableOpacity
                  style={[styles.submitButton, bookingLoading && styles.disabledButton]}
                  onPress={handleBookTicket}
                  disabled={bookingLoading}
                >
                  {bookingLoading ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <>
                      <Ionicons name="ticket" size={20} color="#FFF" />
                      <Text style={styles.submitButtonText}>Book Ticket</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Mass Booking Modal */}
      <Modal
        visible={showMassBookingModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowMassBookingModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderContent}>
              <View style={styles.modalHeaderIcon}>
                <Ionicons name="layers" size={24} color="#007AFF" />
              </View>
              <View style={styles.modalHeaderText}>
                <Text style={styles.modalTitle}>Mass Booking</Text>
                <Text style={styles.modalSubtitle}>Book multiple tickets efficiently</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => setShowMassBookingModal(false)}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
            {/* Available Queues Section */}
            <View style={styles.sectionContainer}>
              <View style={styles.sectionHeader}>
                <Ionicons name="bus" size={20} color="#007AFF" />
                <Text style={styles.sectionTitle}>Available Routes</Text>
              </View>
              
              {/* Search for Mass Booking */}
              <View style={styles.massBookingSearchContainer}>
                <Ionicons name="search" size={20} color="#666" style={styles.searchIcon} />
                <TextInput
                  style={styles.massBookingSearchInput}
                  placeholder="Search by plate number or route..."
                  value={massBookingSearchTerm}
                  onChangeText={setMassBookingSearchTerm}
                />
                {massBookingSearchTerm.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setMassBookingSearchTerm('')}
                    style={styles.clearSearchButton}
                  >
                    <Ionicons name="close-circle" size={20} color="#999" />
                  </TouchableOpacity>
                )}
              </View>
              
              <ScrollView 
                horizontal 
                showsHorizontalScrollIndicator={false}
                style={styles.queueCardsContainer}
                contentContainerStyle={styles.queueCardsContent}
              >
                {queues
                  .filter(q => {
                    const isActive = q.status?.toLowerCase() === 'active';
                    if (!isActive) return false;
                    
                    // Apply search filter
                    if (massBookingSearchTerm.trim()) {
                      const term = massBookingSearchTerm.toLowerCase();
                      return (
                        (q.plateNo || '').toLowerCase().includes(term) ||
                        (q.source || '').toLowerCase().includes(term) ||
                        (q.destination || '').toLowerCase().includes(term) ||
                        `${q.source} ${q.destination}`.toLowerCase().includes(term) ||
                        `${q.source} to ${q.destination}`.toLowerCase().includes(term)
                      );
                    }
                    
                    return true;
                  })
                  .map(q => {
                    const remaining = (q.seat_capacity ?? q.seatCapacity ?? 0) - 
                      (q.booked_seats ?? q.bookedSeats ?? q.ticketsBooked ?? 0);
                    const pricing = computeTicketPricing(q);
                    
                    // Fix vehicle level display for mass booking
                    let levelDisplay = 'N/A';
                    if (q.vehicle_level && !isNaN(Number(q.vehicle_level))) {
                      const levelOption = vehicleLevelOptions.find(opt => opt.value === Number(q.vehicle_level));
                      levelDisplay = levelOption ? levelOption.display : `Level ${q.vehicle_level}`;
                    }
                    
                    const isSelected = massQueue?.id === q.id;
                    const isAvailable = remaining > 0;

                    return (
                      <TouchableOpacity
                        key={q.id}
                        style={[
                          styles.queueSelectionCard,
                          isSelected && styles.selectedQueueCard,
                          !isAvailable && styles.unavailableQueueCard
                        ]}
                        onPress={() => {
                          if (isAvailable) {
                            setMassQueue(q);
                            setMassCount('');
                          }
                        }}
                        disabled={!isAvailable}
                      >
                        <View style={styles.queueCardHeader}>
                          <View style={styles.queueCardPlate}>
                            <Ionicons 
                              name="bus" 
                              size={16} 
                              color={isSelected ? "#007AFF" : isAvailable ? "#333" : "#999"} 
                            />
                            <Text style={[
                              styles.queueCardPlateText,
                              isSelected && styles.selectedQueueCardText,
                              !isAvailable && styles.unavailableQueueCardText
                            ]}>
                              {q.plateNo}
                            </Text>
                          </View>
                          {isSelected && (
                            <View style={styles.selectedIndicator}>
                              <Ionicons name="checkmark-circle" size={20} color="#007AFF" />
                            </View>
                          )}
                        </View>

                        <View style={styles.queueCardRoute}>
                          <Ionicons 
                            name="location" 
                            size={14} 
                            color={isAvailable ? "#666" : "#999"} 
                          />
                          <Text style={[
                            styles.queueCardRouteText,
                            !isAvailable && styles.unavailableQueueCardText
                          ]}>
                            {q.source}
                          </Text>
                        </View>
                        
                        <View style={styles.queueCardArrow}>
                          <Ionicons 
                            name="arrow-down" 
                            size={12} 
                            color={isAvailable ? "#007AFF" : "#999"} 
                          />
                        </View>
                        
                        <View style={styles.queueCardRoute}>
                          <Ionicons 
                            name="location" 
                            size={14} 
                            color={isAvailable ? "#666" : "#999"} 
                          />
                          <Text style={[
                            styles.queueCardRouteText,
                            !isAvailable && styles.unavailableQueueCardText
                          ]}>
                            {q.destination}
                          </Text>
                        </View>

                        <View style={styles.queueCardDetails}>
                          <View style={styles.queueCardDetailRow}>
                            <Text style={[
                              styles.queueCardDetailLabel,
                              !isAvailable && styles.unavailableQueueCardText
                            ]}>
                              Level:
                            </Text>
                            <Text style={[
                              styles.queueCardDetailValue,
                              !isAvailable && styles.unavailableQueueCardText
                            ]}>
                              {levelDisplay}
                            </Text>
                          </View>
                          
                          <View style={styles.queueCardDetailRow}>
                            <Text style={[
                              styles.queueCardDetailLabel,
                              !isAvailable && styles.unavailableQueueCardText
                            ]}>
                              Seats:
                            </Text>
                            <Text style={[
                              styles.queueCardDetailValue,
                              { color: remaining > 0 ? '#2E7D32' : '#D32F2F' }
                            ]}>
                              {remaining}/{q.seat_capacity ?? q.seatCapacity ?? 0}
                            </Text>
                          </View>
                          
                          <View style={styles.queueCardDetailRow}>
                            <Text style={[
                              styles.queueCardDetailLabel,
                              !isAvailable && styles.unavailableQueueCardText
                            ]}>
                              Gross Price:
                            </Text>
                            <Text style={[
                              styles.queueCardDetailValue,
                              styles.queueCardPrice,
                              !isAvailable && styles.unavailableQueueCardText
                            ]}>
                              {pricing.isValid ? `${pricing.grossPriceNum.toFixed(2)} ETB` : 'N/A'}
                            </Text>
                          </View>
                          
                          <View style={styles.queueCardDetailRow}>
                            <Text style={[
                              styles.queueCardDetailLabel,
                              !isAvailable && styles.unavailableQueueCardText
                            ]}>
                              Net Price:
                            </Text>
                            <Text style={[
                              styles.queueCardDetailValue,
                              styles.queueCardNetPrice,
                              !isAvailable && styles.unavailableQueueCardText
                            ]}>
                              {pricing.isValid ? `${pricing.net_price.toFixed(2)} ETB` : 'N/A'}
                            </Text>
                          </View>
                        </View>

                        {!isAvailable && (
                          <View style={styles.unavailableOverlay}>
                            <Text style={styles.unavailableText}>Fully Booked</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
              </ScrollView>
            </View>

            {/* Selected Queue Details */}
            {massQueue && (
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="checkmark-circle" size={20} color="#2E7D32" />
                  <Text style={styles.sectionTitle}>Selected Route Details</Text>
                </View>
                
                <View style={styles.selectedQueueDetails}>
                  <View style={styles.selectedQueueHeader}>
                    <View style={styles.selectedQueuePlate}>
                      <Ionicons name="bus" size={24} color="#007AFF" />
                      <Text style={styles.selectedQueuePlateText}>{massQueue.plateNo}</Text>
                    </View>
                    <View style={styles.selectedQueueRegion}>
                      <Text style={styles.selectedQueueRegionText}>{massQueue.plateRegion || 'N/A'}</Text>
                    </View>
                  </View>

                  <View style={styles.selectedQueueRoute}>
                    <View style={styles.routePoint}>
                      <View style={styles.routePointIcon}>
                        <Ionicons name="radio-button-on" size={16} color="#2E7D32" />
                      </View>
                      <Text style={styles.routePointText}>{massQueue.source}</Text>
                    </View>
                    <View style={styles.routeLine} />
                    <View style={styles.routePoint}>
                      <View style={styles.routePointIcon}>
                        <Ionicons name="location" size={16} color="#D32F2F" />
                      </View>
                      <Text style={styles.routePointText}>{massQueue.destination}</Text>
                    </View>
                  </View>

                  <View style={styles.selectedQueueStats}>
                    <View style={styles.statCard}>
                      <Ionicons name="people" size={20} color="#007AFF" />
                      <Text style={styles.statCardLabel}>Available Seats</Text>
                      <Text style={styles.statCardValue}>
                        {(massQueue.seat_capacity ?? massQueue.seatCapacity ?? 0) - 
                        (massQueue.booked_seats ?? massQueue.bookedSeats ?? massQueue.ticketsBooked ?? 0)}
                      </Text>
                    </View>
                    
                    <View style={styles.statCard}>
                      <Ionicons name="speedometer" size={20} color="#FF9500" />
                      <Text style={styles.statCardLabel}>Vehicle Level</Text>
                      <Text style={styles.statCardValue}>
                        {vehicleLevelOptions.find(opt => opt.value === massQueue.vehicle_level)?.display || massQueue.vehicle_level || 'N/A'}
                      </Text>
                    </View>
                  </View>

                  {(() => {
                    const pricing = computeTicketPricing(massQueue);
                    return pricing.isValid ? (
                      <View style={styles.pricingBreakdown}>
                        <Text style={styles.pricingBreakdownTitle}>Pricing Breakdown (Per Ticket)</Text>
                        <View style={styles.pricingRow}>
                          <Text style={styles.pricingLabel}>Gross Tariff:</Text>
                          <Text style={styles.pricingValue}>{pricing.grossPriceNum.toFixed(2)} ETB</Text>
                        </View>
                        <View style={styles.pricingRow}>
                          <Text style={styles.pricingLabel}>Service Charge ({pricing.serviceChargePercent}%):</Text>
                          <Text style={styles.pricingValue}>-{pricing.service_charge.toFixed(2)} ETB</Text>
                        </View>
                        <View style={styles.pricingRow}>
                          <Text style={styles.pricingLabel}>Transport Bureau (0.5%):</Text>
                          <Text style={styles.pricingValue}>-{pricing.transport_bureau_charge.toFixed(2)} ETB</Text>
                        </View>
                        <View style={[styles.pricingRow, styles.pricingTotal]}>
                          <Text style={styles.pricingTotalLabel}>Net Price per Ticket:</Text>
                          <Text style={styles.pricingTotalValue}>{pricing.net_price.toFixed(2)} ETB</Text>
                        </View>
                      </View>
                    ) : (
                      <View style={styles.pricingError}>
                        <Ionicons name="warning" size={20} color="#D32F2F" />
                        <Text style={styles.pricingErrorText}>Invalid pricing information</Text>
                      </View>
                    );
                  })()}
                </View>
              </View>
            )}

            {/* Booking Configuration */}
            {massQueue && (
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="settings" size={20} color="#007AFF" />
                  <Text style={styles.sectionTitle}>Booking Configuration</Text>
                </View>
                
                <View style={styles.bookingConfig}>
                  <View style={styles.inputContainer}>
                    <Text style={styles.inputLabel}>Number of Tickets *</Text>
                    <View style={styles.ticketCountContainer}>
                      <TouchableOpacity
                        style={[
                          styles.ticketCountButton,
                          parseInt(massCount, 10) <= 1 && styles.disabledButton
                        ]}
                        onPress={() => {
                          const current = parseInt(massCount, 10) || 0;
                          if (current > 1) {
                            setMassCount(String(current - 1));
                          }
                        }}
                        disabled={parseInt(massCount, 10) <= 1}
                      >
                        <Ionicons name="remove" size={20} color="#FFF" />
                      </TouchableOpacity>
                      
                      <TextInput
                        style={styles.ticketCountInput}
                        placeholder="0"
                        value={massCount}
                        onChangeText={setMassCount}
                        keyboardType="numeric"
                        textAlign="center"
                      />
                      
                      <TouchableOpacity
                        style={[
                          styles.ticketCountButton,
                          parseInt(massCount, 10) >= ((massQueue.seat_capacity ?? massQueue.seatCapacity ?? 0) - 
                          (massQueue.booked_seats ?? massQueue.bookedSeats ?? massQueue.ticketsBooked ?? 0)) && styles.disabledButton
                        ]}
                        onPress={() => {
                          const current = parseInt(massCount, 10) || 0;
                          const maxSeats = (massQueue.seat_capacity ?? massQueue.seatCapacity ?? 0) - 
                            (massQueue.booked_seats ?? massQueue.bookedSeats ?? massQueue.ticketsBooked ?? 0);
                          if (current < maxSeats) {
                            setMassCount(String(current + 1));
                          }
                        }}
                        disabled={parseInt(massCount, 10) >= ((massQueue.seat_capacity ?? massQueue.seatCapacity ?? 0) - 
                        (massQueue.booked_seats ?? massQueue.bookedSeats ?? massQueue.ticketsBooked ?? 0))}
                      >
                        <Ionicons name="add" size={20} color="#FFF" />
                      </TouchableOpacity>
                    </View>
                    
                    <Text style={styles.inputHint}>
                      Maximum: {(massQueue.seat_capacity ?? massQueue.seatCapacity ?? 0) - 
                      (massQueue.booked_seats ?? massQueue.bookedSeats ?? massQueue.ticketsBooked ?? 0)} tickets
                    </Text>
                  </View>

                  {massCount && parseInt(massCount, 10) > 0 && (
                    <View style={styles.bookingSummary}>
                      <View style={styles.summaryHeader}>
                        <Ionicons name="calculator" size={20} color="#2E7D32" />
                        <Text style={styles.summaryTitle}>Booking Summary</Text>
                      </View>
                      
                      <View style={styles.summaryContent}>
                        <View style={styles.summaryRow}>
                          <Text style={styles.summaryLabel}>Number of Tickets:</Text>
                          <Text style={styles.summaryValue}>{massCount}</Text>
                        </View>
                        
                        <View style={styles.summaryRow}>
                          <Text style={styles.summaryLabel}>Price per Ticket:</Text>
                          <Text style={styles.summaryValue}>
                            {(() => {
                              const pricing = computeTicketPricing(massQueue);
                              return pricing.isValid ? `${pricing.grossPriceNum.toFixed(2)} ETB` : 'N/A';
                            })()}
                          </Text>
                        </View>
                        
                        <View style={[styles.summaryRow, styles.summaryTotal]}>
                          <Text style={styles.summaryTotalLabel}>Total Amount:</Text>
                          <Text style={styles.summaryTotalValue}>
                            {(() => {
                              const count = parseInt(massCount, 10);
                              const pricing = computeTicketPricing(massQueue);
                              const total = pricing.isValid && !isNaN(count) ? pricing.grossPriceNum * count : 0;
                              return `${total.toFixed(2)} ETB`;
                            })()}
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.massBookButton,
                      (massBookingLoading || !massQueue || !massCount || parseInt(massCount, 10) <= 0) && styles.disabledButton
                    ]}
                    onPress={handleMassBooking}
                    disabled={massBookingLoading || !massQueue || !massCount || parseInt(massCount, 10) <= 0}
                  >
                    {massBookingLoading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <>
                        <Ionicons name="layers" size={20} color="#FFFFFF" />
                        <Text style={styles.massBookButtonText}>
                          Book {massCount || 0} Ticket{parseInt(massCount, 10) !== 1 ? 's' : ''}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Instructions */}
            <View style={styles.instructionsContainer}>
              <View style={styles.instructionItem}>
                <Ionicons name="information-circle" size={16} color="#007AFF" />
                <Text style={styles.instructionText}>Select a route from the available options above</Text>
              </View>
              <View style={styles.instructionItem}>
                <Ionicons name="information-circle" size={16} color="#007AFF" />
                <Text style={styles.instructionText}>Review pricing and seat availability before booking</Text>
              </View>
              <View style={styles.instructionItem}>
                <Ionicons name="information-circle" size={16} color="#007AFF" />
                <Text style={styles.instructionText}>All tickets will be generated with sequential passenger names</Text>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Request Modal */}
      <Modal
        visible={showRequestModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowRequestModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Submit Request</Text>
            <TouchableOpacity
              onPress={() => {
                setShowRequestModal(false);
                resetRequestForm();
              }}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalContent}>
            {requestQueue && (
              <>
                <View style={styles.queueInfoCard}>
                  <Text style={styles.queueInfoTitle}>Queue: {requestQueue.plateNo}</Text>
                  <Text style={styles.queueInfoText}>Route: {requestQueue.source} → {requestQueue.destination}</Text>
                </View>

                {/* Request Type Selection with Radio Buttons */}
                <View style={styles.requestTypeContainer}>
                  <Text style={styles.inputLabel}>Request Type *</Text>
                  <View style={styles.radioButtonGroup}>
                    <TouchableOpacity
                      style={[styles.radioButton, requestType === 'cash' && styles.radioButtonSelected]}
                      onPress={() => setRequestType('cash')}
                    >
                      <View style={[styles.radioCircle, requestType === 'cash' && styles.radioCircleSelected]}>
                        {requestType === 'cash' && <View style={styles.radioInner} />}
                      </View>
                      <Text style={[styles.radioText, requestType === 'cash' && styles.radioTextSelected]}>Cash Only</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.radioButton, requestType === 'ticket' && styles.radioButtonSelected]}
                      onPress={() => setRequestType('ticket')}
                    >
                      <View style={[styles.radioCircle, requestType === 'ticket' && styles.radioCircleSelected]}>
                        {requestType === 'ticket' && <View style={styles.radioInner} />}
                      </View>
                      <Text style={[styles.radioText, requestType === 'ticket' && styles.radioTextSelected]}>Ticket Only</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.radioButton, requestType === 'both' && styles.radioButtonSelected]}
                      onPress={() => setRequestType('both')}
                    >
                      <View style={[styles.radioCircle, requestType === 'both' && styles.radioCircleSelected]}>
                        {requestType === 'both' && <View style={styles.radioInner} />}
                      </View>
                      <Text style={[styles.radioText, requestType === 'both' && styles.radioTextSelected]}>Both</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Cash Fields */}
                {(requestType === 'cash' || requestType === 'both') && (
                  <View style={styles.requestSectionContainer}>
                    <View style={styles.requestSectionHeader}>
                      <Ionicons name="cash" size={20} color="#2E7D32" />
                      <Text style={styles.requestSectionTitle}>Cash Request Details</Text>
                    </View>
                    <View style={styles.inputContainer}>
                      <Text style={styles.inputLabel}>Cash Amount (ETB) *</Text>
                      <TextInput
                        style={styles.textInput}
                        placeholder="0.00"
                        value={cashAmount}
                        onChangeText={setCashAmount}
                        keyboardType="numeric"
                      />
                    </View>
                  </View>
                )}

                {/* Ticket Fields */}
                {(requestType === 'ticket' || requestType === 'both') && (
                  <View style={styles.requestSectionContainer}>
                    <View style={styles.requestSectionHeader}>
                      <Ionicons name="ticket" size={20} color="#007AFF" />
                      <Text style={styles.requestSectionTitle}>Ticket Request Details</Text>
                    </View>
                    <View style={styles.inputContainer}>
                      <Text style={styles.inputLabel}>Ticket Number *</Text>
                      <TextInput
                        style={styles.textInput}
                        placeholder="Enter ticket number"
                        value={ticketNumber}
                        onChangeText={setTicketNumber}
                      />
                    </View>
                    <View style={styles.inputContainer}>
                      <Text style={styles.inputLabel}>Total Tickets Amount *</Text>
                      <TextInput
                        style={styles.textInput}
                        placeholder="0"
                        value={totalTickets}
                        onChangeText={setTotalTickets}
                        keyboardType="numeric"
                      />
                    </View>
                  </View>
                )}

                {/* Casher Selection */}
                {requestType && (
                  <View style={styles.requestSectionContainer}>
                    <View style={styles.requestSectionHeader}>
                      <Ionicons name="person" size={20} color="#666" />
                      <Text style={styles.requestSectionTitle}>Casher Information</Text>
                    </View>
                    <View style={styles.inputContainer}>
                      <Text style={styles.inputLabel}>Casher *</Text>
                      {cashers.length > 0 ? (
                        <Picker
                          selectedValue={casher}
                          style={styles.picker}
                          onValueChange={setCasher}
                        >
                          <Picker.Item label="Select Casher" value="" />
                          {cashers.map(c => (
                            <Picker.Item
                              key={c.employee_id}
                              label={`${c.name} - ID: ${c.employee_id}`}
                              value={c.employee_id}
                            />
                          ))}
                        </Picker>
                      ) : (
                        <View style={styles.noCashersContainer}>
                          <Ionicons name="warning" size={20} color="#FF9500" />
                          <Text style={styles.noCashersText}>No cashers available</Text>
                        </View>
                      )}
                    </View>
                  </View>
                )}

                {/* Existing Request Status Warning */}
                {existingRequestStatus === 'declined' && (
                  <View style={[
                    styles.existingRequestWarning,
                    styles.warningDeclined
                  ]}>
                    <Ionicons 
                      name="alert-circle" 
                      size={20} 
                      color="#D32F2F" 
                    />
                    <Text style={[
                      styles.existingRequestText,
                      styles.warningTextDeclined
                    ]}>
                      A request for this queue already exists with status: {existingRequestStatus.toUpperCase()}
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.submitButton, 
                    (requestLoading || checkingRequest || existingRequestStatus === 'declined') && styles.disabledButton
                  ]}
                  onPress={handleSubmitRequest}
                  disabled={requestLoading || checkingRequest || existingRequestStatus === 'declined'}
                >
                  {requestLoading ? (
                    <ActivityIndicator color="#FFF" />
                  ) : checkingRequest ? (
                    <>
                      <ActivityIndicator color="#FFF" size="small" />
                      <Text style={styles.submitButtonText}>Checking...</Text>
                    </>
                  ) : existingRequestStatus === 'declined' ? (
                    <>
                      <Ionicons name="lock-closed" size={20} color="#FFF" />
                      <Text style={styles.submitButtonText}>Request {existingRequestStatus}</Text>
                    </>
                  ) : (
                    <>
                      <Ionicons name="send" size={20} color="#FFF" />
                      <Text style={styles.submitButtonText}>Submit Request</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* Ticket Display Modal */}
      <Modal
        visible={showTicketModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowTicketModal(false)}
      >
        <View style={styles.ticketModalOverlay}>
          <View style={styles.ticketModalContainer}>
            <View style={styles.ticketHeader}>
              <Text style={styles.ticketTitle}>Ticket Booked Successfully</Text>
              <TouchableOpacity
                onPress={() => setShowTicketModal(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            {ticketInfo && (
              <ScrollView style={styles.ticketContent}>
                <TicketCard
                  ticket={{
                    id: ticketInfo.id,
                    passengerName: ticketInfo.passengerName,
                    plateNo: ticketInfo.plateNo,
                    source: ticketInfo.source,
                    destination: ticketInfo.destination,
                    grossPrice: computeTicketPricing(selectedQueue || {} as Queue).grossPriceNum,
                    price: ticketInfo.price,
                    booking_time: ticketInfo.booking_time,
                    created_at: ticketInfo.booking_time,
                    seat_number: ticketInfo.seat_number,
                    vehicle_level: selectedQueue?.vehicle_level,
                    kilometers: selectedQueue?.kilometers,
                    serviceChargePercent: computeTicketPricing(selectedQueue || {} as Queue).serviceChargePercent,
                    qr_code: ticketInfo.qr_code
                  }}
                />

                <TouchableOpacity
                  style={styles.printButton}
                  onPress={() => {
                    Alert.alert('Print', 'Ticket ready for printing');
                    setShowTicketModal(false);
                  }}
                >
                  <Ionicons name="print" size={20} color="#FFF" />
                  <Text style={styles.printButtonText}>Print Ticket</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Mass Tickets Display Modal */}
      <Modal
        visible={showMassTicketsModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowMassTicketsModal(false)}
      >
        <View style={styles.ticketModalOverlay}>
          <View style={styles.ticketModalContainer}>
            <View style={styles.ticketHeader}>
              <Text style={styles.ticketTitle}>Mass Tickets Booked Successfully</Text>
              <TouchableOpacity
                onPress={() => setShowMassTicketsModal(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.ticketContent}>
              <View style={styles.massTicketsSummary}>
                <Text style={styles.massTicketsSummaryTitle}>
                  {massTickets.length} Tickets Booked
                </Text>
                {massTickets.length > 0 && (
                  <Text style={styles.massTicketsSummaryRoute}>
                    Route: {massTickets[0].source} → {massTickets[0].destination}
                  </Text>
                )}
           
              </View>

              {massTickets.map((ticket, index) => (
                <View key={ticket.id} style={styles.massTicketItem}>
                  <Text style={styles.massTicketIndex}>Ticket {index + 1}</Text>
                  <TicketCard
                    ticket={{
                      id: ticket.id,
                      passengerName: ticket.passengerName,
                      plateNo: ticket.plateNo,
                      source: ticket.source,
                      destination: ticket.destination,
                      grossPrice: ticket.grossPrice,
                      price: ticket.price,
                      booking_time: ticket.booking_time,
                      created_at: ticket.booking_time,
                      seat_number: ticket.seat_number,
                      vehicle_level: ticket.vehicle_level,
                      kilometers: ticket.kilometers,
                      serviceChargePercent: ticket.serviceChargePercent,
                      qr_code: ticket.qr_code
                    }}
                  />
                </View>
              ))}

              <TouchableOpacity
                style={styles.printButton}
                onPress={handlePrintAllTickets}
              >
                <Ionicons name="print" size={20} color="#FFF" />
                <Text style={styles.printButtonText}>Print All Tickets</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  header: {
    backgroundColor: '#007AFF',
    paddingTop: Platform.OS === 'ios' ? 44 : StatusBar.currentHeight || 0,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    padding: 8,
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFF',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#B3D9FF',
  },
  massBookingButton: {
    padding: 8,
  },
  filtersContainer: {
    backgroundColor: '#FFF',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
  },
  filterContainer: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
  },
  statusPicker: {
    height: 50,
  },
  listContainer: {
    padding: 16,
  },
  queueCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  queueHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  queueTitleContainer: {
    flex: 1,
  },
  queuePlateNo: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#007AFF',
  },
  queueRegion: {
    fontSize: 14,
    color: '#666',
  },
  statusContainer: {
    alignItems: 'flex-end',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  queueDetails: {
    marginBottom: 16,
  },
  routeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  routeText: {
    marginLeft: 8,
    fontSize: 16,
    color: '#333',
  },
  queueStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  statItem: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  priceContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  priceLabel: {
    fontSize: 16,
    color: '#666',
  },
  priceValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  queueActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  requestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FF9500',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  requestButtonText: {
    color: '#FFF',
    fontWeight: '600',
    marginLeft: 4,
  },
  bookButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007AFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  bookButtonText: {
    color: '#FFF',
    fontWeight: '600',
    marginLeft: 4,
  },
  disabledButton: {
    backgroundColor: '#CCC',
    opacity: 0.6,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#666',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 8,
    textAlign: 'center',
  },
  paginationContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: '#FFF',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  paginationButton: {
    padding: 8,
    marginHorizontal: 16,
  },
  paginationText: {
    fontSize: 16,
    color: '#333',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#FFF',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
    backgroundColor: '#F8F8F8',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    padding: 4,
  },
  modalContent: {
    flex: 1,
    padding: 16,
  },
  queueInfoCard: {
    backgroundColor: '#F0F8FF',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
  },
  queueInfoTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 8,
  },
  queueInfoText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  pricingInfo: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  pricingTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  pricingText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  pricingTotal: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2E7D32',
    marginTop: 8,
  },
  errorText: {
    fontSize: 14,
    color: '#D32F2F',
    fontStyle: 'italic',
  },
  inputContainer: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#FFF',
  },
  picker: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 8,
    backgroundColor: '#FFF',
  },
  totalContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#E8F5E8',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    borderRadius: 8,
    marginTop: 16,
  },
  submitButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  ticketModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ticketModalContainer: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    margin: 20,
    maxHeight: height * 0.8,
    width: width - 40,
  },
  ticketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
    backgroundColor: '#F8F8F8',
  },
  ticketTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  ticketContent: {
    padding: 16,
  },
  ticketCard: {
    backgroundColor: '#F8F8F8',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  ticketInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  ticketLabel: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
  },
  ticketValue: {
    fontSize: 14,
    color: '#333',
    fontWeight: 'bold',
  },
  qrContainer: {
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  qrPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 150,
    height: 150,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#E0E0E0',
    borderStyle: 'dashed',
  },
  qrPlaceholderText: {
    marginTop: 8,
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
  },
  printButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2E7D32',
    paddingVertical: 16,
    borderRadius: 8,
  },
  printButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  massTicketsSummary: {
    backgroundColor: '#E8F5E8',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#2E7D32',
  },
  massTicketsSummaryTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2E7D32',
    marginBottom: 8,
  },
  massTicketsSummaryRoute: {
    fontSize: 16,
    color: '#666',
    marginBottom: 8,
  },
  massTicketsSummaryTotal: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  massTicketItem: {
    marginBottom: 20,
  },
  massTicketIndex: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  // Advanced Mass Booking Modal Styles
  modalHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  modalHeaderIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E3F2FD',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  modalHeaderText: {
    flex: 1,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  sectionContainer: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 8,
  },
  queueCardsContainer: {
    marginBottom: 8,
  },
  queueCardsContent: {
    paddingHorizontal: 4,
  },
  queueSelectionCard: {
    width: 280,
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 16,
    marginRight: 12,
    borderWidth: 2,
    borderColor: '#E0E0E0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  selectedQueueCard: {
    borderColor: '#007AFF',
    backgroundColor: '#F8FBFF',
  },
  unavailableQueueCard: {
    opacity: 0.6,
    backgroundColor: '#F5F5F5',
  },
  queueCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  queueCardPlate: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  queueCardPlateText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 6,
  },
  selectedQueueCardText: {
    color: '#007AFF',
  },
  unavailableQueueCardText: {
    color: '#999',
  },
  selectedIndicator: {
    padding: 2,
  },
  queueCardRoute: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  queueCardRouteText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 6,
    fontWeight: '500',
  },
  queueCardArrow: {
    alignItems: 'center',
    marginVertical: 4,
  },
  queueCardDetails: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  queueCardDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  queueCardDetailLabel: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  queueCardDetailValue: {
    fontSize: 12,
    color: '#333',
    fontWeight: 'bold',
  },
  queueCardPrice: {
    color: '#FF9500',
  },
  queueCardNetPrice: {
    color: '#2E7D32',
  },
  unavailableOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
  },
  unavailableText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#D32F2F',
  },
  selectedQueueDetails: {
    backgroundColor: '#F8FBFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E3F2FD',
  },
  selectedQueueHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  selectedQueuePlate: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectedQueuePlateText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#007AFF',
    marginLeft: 8,
  },
  selectedQueueRegion: {
    backgroundColor: '#E3F2FD',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  selectedQueueRegionText: {
    fontSize: 12,
    color: '#007AFF',
    fontWeight: '600',
  },
  selectedQueueRoute: {
    marginBottom: 16,
  },
  routePoint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  routePointIcon: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  routePointText: {
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
  },
  routeLine: {
    width: 2,
    height: 20,
    backgroundColor: '#007AFF',
    marginLeft: 11,
    marginBottom: 8,
  },
  selectedQueueStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    marginHorizontal: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  statCardLabel: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 4,
  },
  statCardValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
  },
  pricingBreakdown: {
    backgroundColor: '#FFF',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  pricingBreakdownTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  pricingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  pricingLabel: {
    fontSize: 12,
    color: '#666',
  },
  pricingValue: {
    fontSize: 12,
    color: '#333',
    fontWeight: '500',
  },
  pricingTotal: {
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    paddingTop: 8,
    marginTop: 4,
  },
  pricingTotalLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  pricingTotalValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  pricingError: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  pricingErrorText: {
    fontSize: 14,
    color: '#D32F2F',
    marginLeft: 8,
  },
  bookingConfig: {
    backgroundColor: '#F8FBFF',
    borderRadius: 12,
    padding: 16,
  },
  ticketCountContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  ticketCountButton: {
    backgroundColor: '#007AFF',
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ticketCountInput: {
    borderWidth: 2,
    borderColor: '#007AFF',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    backgroundColor: '#FFF',
    marginHorizontal: 16,
    minWidth: 80,
  },
  inputHint: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  bookingSummary: {
    backgroundColor: '#E8F5E8',
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2E7D32',
    marginLeft: 8,
  },
  summaryContent: {
    backgroundColor: '#FFF',
    borderRadius: 8,
    padding: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#666',
  },
  summaryValue: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
  },
  summaryTotal: {
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    paddingTop: 8,
    marginTop: 4,
  },
  summaryTotalLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  summaryTotalValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  massBookButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2E7D32',
    paddingVertical: 16,
    borderRadius: 12,
    marginTop: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  massBookButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  instructionsContainer: {
    backgroundColor: '#F0F8FF',
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  instructionItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  instructionText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 8,
    flex: 1,
    lineHeight: 20,
  },
  // Mass Booking Search Styles
  massBookingSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F8F8',
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  massBookingSearchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: '#333',
  },
  clearSearchButton: {
    padding: 4,
    marginLeft: 8,
  },
  // Request form styles
  requestTypeContainer: {
    marginBottom: 20,
  },
  radioButtonGroup: {
    flexDirection: 'column',
    gap: 12,
    marginTop: 8,
  },
  radioButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E0E0E0',
    backgroundColor: '#FFF',
  },
  radioButtonSelected: {
    borderColor: '#007AFF',
    backgroundColor: '#F0F8FF',
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#CCC',
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleSelected: {
    borderColor: '#007AFF',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#007AFF',
  },
  radioText: {
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
  },
  radioTextSelected: {
    color: '#007AFF',
    fontWeight: '600',
  },
  requestSectionContainer: {
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E9ECEF',
  },
  requestSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  requestSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginLeft: 8,
  },
  noCashersContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#FFF3E0',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FFE0B2',
  },
  noCashersText: {
    marginLeft: 8,
    fontSize: 16,
    color: '#F57C00',
    fontWeight: '500',
  },
  existingRequestWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
  },
  warningPending: {
    backgroundColor: '#FFF3E0',
    borderColor: '#FFE0B2',
  },
  warningApproved: {
    backgroundColor: '#E8F5E8',
    borderColor: '#C8E6C9',
  },
  warningDeclined: {
    backgroundColor: '#FFEBEE',
    borderColor: '#FFCDD2',
  },
  existingRequestText: {
    marginLeft: 12,
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
  },
  warningTextPending: {
    color: '#F57C00',
  },
  warningTextApproved: {
    color: '#2E7D32',
  },
  warningTextDeclined: {
    color: '#D32F2F',
  },
});

export default TicketBookingScreen;