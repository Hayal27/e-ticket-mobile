import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const API_BASE_URL = 'https://station.backend.wingtechai.com';

// Vehicle level options
const vehicleLevelOptions = [
  { value: 1, display: "አነስተኛ ደረጃ 1" },
  { value: 2, display: "አነስተኛ ደረጃ 2" },
  { value: 3, display: "አነስተኛ ደረጃ 3" },
  { value: 4, display: "መለስተኛ ደረጃ 1" },
  { value: 5, display: "መለስተኛ ደረጃ 2" },
  { value: 6, display: "መለስተኛ ደረጃ 3" },
];

interface QueueItem {
  id: string | number;
  plateNo?: string;
  plateRegion?: string;
  source?: string;
  destination?: string;
  status?: string;
  vehicle_level?: string | number;
  agent?: number | string | null;
  casher?: number | string | null;
  created_at?: string;
  tariff_price?: number | string;
  price?: number | string;
  booked_seats?: number;
  remaining_seats?: number;
  seatCapacity?: number;
}

interface RequestItem {
  id: string | number;
  queue_id?: string | number;
  request_type?: string;
  cash_amount?: string | number;
  ticket_no?: string;
  ticket_total?: number | string | null;
  casher?: number | string | null;
  casher_name?: string | null;
  created_by?: number | string | null;
  created_by_name?: string | null;
  status?: string | null;
  created_at?: string;
}

interface DashboardData {
  queues: QueueItem[];
  requests: RequestItem[];
  stats?: {
    totalQueues?: number;
    activeQueues?: number;
    totalRequests?: number;
    pendingRequests?: number;
  };
}

const CasherScreen: React.FC = () => {
  const [dashboardData, setDashboardData] = useState<DashboardData>({ queues: [], requests: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedTab, setSelectedTab] = useState<'queues' | 'requests'>('queues');
  const [searchTerm, setSearchTerm] = useState('');
  const [userToken, setUserToken] = useState<string | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptData, setReceiptData] = useState<any>(null);
  const [printedReceipts, setPrintedReceipts] = useState<Set<string | number>>(new Set());

  useEffect(() => {
    getUserToken();
  }, []);

  useEffect(() => {
    if (userToken) {
      fetchDashboardData();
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

  const fetchDashboardData = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/casher-dashboard`, {
        headers: { 'Authorization': `Bearer ${userToken}` }
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log('Dashboard API Response:', data);
        
        // Use activeQueues like the web version does
        const queues = Array.isArray(data.activeQueues) ? data.activeQueues : 
                      Array.isArray(data.queues) ? data.queues : [];
        console.log('Total queues received:', queues.length);
        console.log('Queue statuses:', queues.map((q: any) => ({ id: q.id, plateNo: q.plateNo, status: q.status })));
        
        setDashboardData({
          queues: queues,
          requests: Array.isArray(data.requests) ? data.requests : [],
          stats: data.stats || {}
        });
      } else {
        throw new Error('Failed to fetch dashboard data');
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      Alert.alert('Error', 'Failed to fetch dashboard data. Please try again.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [userToken]);

  const onRefresh = () => {
    setIsRefreshing(true);
    fetchDashboardData();
  };

  const formatDateTime = (dateString: string | undefined) => {
    if (!dateString) return { date: 'N/A', time: 'N/A' };
    try {
      const d = new Date(dateString);
      if (isNaN(d.getTime())) return { date: 'Invalid Date', time: '' };
      return {
        date: d.toLocaleDateString(),
        time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
    } catch (e) {
      return { date: 'Error', time: '' };
    }
  };

  const getStatusColor = (status: string | undefined) => {
    const lowerStatus = status?.toLowerCase() || 'unknown';
    switch (lowerStatus) {
      case 'active': return '#34C759';
      case 'completed': return '#007AFF';
      case 'cancelled': return '#FF3B30';
      case 'pending': return '#FF9500';
      default: return '#8E8E93';
    }
  };

  const handleStatusUpdate = () => {
    Alert.alert(
      'Coming Soon',
      'Request status updates will be available in a future update.',
      [{ text: 'OK' }]
    );
  };

  // Simple QR code generation function (creates a data URL for QR code)
  const generateQRCodeDataURL = (data: string): string => {
    // For now, we'll create a simple placeholder QR code
    // In production, you would use a proper QR code library like 'qrcode'
    const size = 100;
    const qrSvg = `
      <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
        <rect width="${size}" height="${size}" fill="white"/>
        <rect x="10" y="10" width="80" height="80" fill="black"/>
        <rect x="20" y="20" width="60" height="60" fill="white"/>
        <text x="50" y="55" text-anchor="middle" font-size="8" fill="black">QR</text>
      </svg>
    `;
    return `data:image/svg+xml;base64,${btoa(qrSvg)}`;
  };

  const printCheckoutReceipt = async (queue: QueueItem) => {
    // Check if receipt has already been printed
    if (printedReceipts.has(queue.id)) {
      Alert.alert(
        'Already Printed',
        'Receipt for this vehicle has already been printed. Each receipt can only be printed once.',
        [{ text: 'OK' }]
      );
      return;
    }

    try {
      // Format date/time
      const { date, time } = formatDateTime(queue.created_at);
      
      // Calculate prices using the same logic as TicketBookingScreen
      const grossPricePerTicketValue = queue?.tariff_price ?? queue?.price;
      const grossPricePerTicketNum = (grossPricePerTicketValue !== undefined && grossPricePerTicketValue !== null) ? parseFloat(String(grossPricePerTicketValue)) : NaN;
      const isValidGrossPrice = !isNaN(grossPricePerTicketNum) && grossPricePerTicketNum > 0;
      const booked = queue?.booked_seats ?? 0;
      
      // Use same calculation as TicketBookingScreen: 3.5% service charge, 0.5% transport bureau
      const serviceChargePerTicket = isValidGrossPrice ? grossPricePerTicketNum * 0.035 : 0;
      const transportBureauChargePerTicket = isValidGrossPrice ? grossPricePerTicketNum * 0.005 : 0;
      const netPricePerTicket = isValidGrossPrice ? grossPricePerTicketNum - (serviceChargePerTicket + transportBureauChargePerTicket) : NaN;
      
      const totalGrossPrice = isValidGrossPrice && booked > 0 ? (grossPricePerTicketNum * booked) : NaN;
      const totalServiceCharge = !isNaN(serviceChargePerTicket) && booked > 0 ? (serviceChargePerTicket * booked) : NaN;
      const totalTransportBureauCharge = !isNaN(transportBureauChargePerTicket) && booked > 0 ? (transportBureauChargePerTicket * booked) : NaN;
      const totalNetPrice = !isNaN(netPricePerTicket) && booked > 0 ? (netPricePerTicket * booked) : NaN;

      // Map vehicle_level to Amharic display
      let levelDisplay = queue.vehicle_level ?? '';
      if (
        queue.vehicle_level !== undefined &&
        queue.vehicle_level !== null &&
        vehicleLevelOptions.some(opt => String(opt.value) === String(queue.vehicle_level))
      ) {
        const found = vehicleLevelOptions.find(opt => String(opt.value) === String(queue.vehicle_level));
        levelDisplay = found ? found.display : String(queue.vehicle_level);
      }

      // Generate QR code data
      const qrData = `QueueID:${queue.id};PlateNo:${queue.plateNo};Status:${queue.status};Date:${date}`;
      const qrCodeDataURL = generateQRCodeDataURL(qrData);

      // Store receipt data for modal display
      const receiptInfo = {
        queue,
        date,
        time,
        levelDisplay,
        booked,
        grossPricePerTicketNum,
        isValidGrossPrice,
        totalGrossPrice,
        totalServiceCharge,
        totalTransportBureauCharge,
        totalNetPrice,
        qrCodeDataURL
      };
      
      setReceiptData(receiptInfo);
      setShowReceiptModal(true);
    } catch (error) {
      console.error('Error generating receipt:', error);
      Alert.alert('Error', 'Failed to generate receipt. Please try again.');
    }
  };

  const handleActualPrint = async () => {
    if (!receiptData) return;
    
    const { queue, date, time, levelDisplay, booked, grossPricePerTicketNum, isValidGrossPrice, totalGrossPrice, totalServiceCharge, totalTransportBureauCharge, totalNetPrice, qrCodeDataURL } = receiptData;
    
    const receiptHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Vehicle Checkout Receipt - ${queue.plateNo}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 0;
              padding: 20px;
              background: white;
            }
            .ticket {
              max-width: 400px;
              margin: 0 auto;
              border: 2px solid #0c410c;
              border-radius: 12px;
              overflow: hidden;
              box-shadow: 0 4px 8px rgba(0,0,0,0.1);
            }
            .header {
              background: #0c410c;
              color: white;
              padding: 16px;
              text-align: center;
            }
            .header h1 {
              margin: 0;
              font-size: 18px;
              font-weight: bold;
            }
            .header p {
              margin: 4px 0 0 0;
              font-size: 12px;
              opacity: 0.8;
            }
            .content {
              padding: 16px;
            }
            .section {
              margin-bottom: 16px;
              padding: 12px;
              border-radius: 8px;
              background: #f8f9fa;
            }
            .section-title {
              font-weight: bold;
              color: #333;
              margin-bottom: 8px;
              font-size: 14px;
            }
            .vehicle-name {
              font-size: 18px;
              font-weight: bold;
              color: #333;
              margin-bottom: 8px;
            }
            .info-row {
              display: flex;
              justify-content: space-between;
              margin-bottom: 4px;
            }
            .info-label {
              color: #666;
              font-size: 12px;
            }
            .info-value {
              font-weight: bold;
              color: #333;
              font-size: 12px;
            }
            .route-section {
              background: #e8f5e8;
            }
            .pricing-section {
              background: #fff8e1;
            }
            .time-section {
              background: #f3e5f5;
            }
            .pricing-divider {
              height: 1px;
              background: #ffe082;
              margin: 8px 0;
            }
            .final-tariff {
              font-size: 16px;
              font-weight: bold;
              color: #2e7d32;
            }
            .qr-section {
              text-align: center;
              padding: 16px;
              background: #f8f9fa;
              border-radius: 8px;
            }
            .footer {
              background: #f5f5f5;
              padding: 12px;
              text-align: center;
              border-top: 1px solid #e0e0e0;
              font-size: 10px;
              color: #666;
            }
            @media print {
              body { margin: 0; padding: 10px; }
              .ticket { box-shadow: none; }
            }
          </style>
        </head>
        <body>
          <div class="ticket">
            <div class="header">
              <h1>ሎንቺና የመኪና የመውጫ ደረሰኝ</h1>
              <p>Vehicle Checkout Receipt</p>
            </div>
            
            <div class="content">
              <div class="section">
                <div class="section-title">Vehicle Information</div>
                <div class="vehicle-name">${queue.plateNo || 'N/A'}</div>
                <div class="info-row">
                  <span class="info-label">Region:</span>
                  <span class="info-value">${queue.plateRegion || 'N/A'}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Level:</span>
                  <span class="info-value">${levelDisplay}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Status:</span>
                  <span class="info-value">${queue.status || 'Unknown'}</span>
                </div>
              </div>

              <div class="section route-section">
                <div class="section-title">Route Details</div>
                <div class="info-row">
                  <span class="info-label">From:</span>
                  <span class="info-value">${queue.source || 'N/A'}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">To:</span>
                  <span class="info-value">${queue.destination || 'N/A'}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Booked Seats:</span>
                  <span class="info-value">${booked}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Seat Capacity:</span>
                  <span class="info-value">${queue.seatCapacity ?? 'N/A'}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Agent:</span>
                  <span class="info-value">${queue.agent ?? 'N/A'}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Casher:</span>
                  <span class="info-value">${queue.casher ?? 'N/A'}</span>
                </div>
              </div>

              <div class="section pricing-section">
                <div class="section-title">Pricing Breakdown</div>
                <div class="info-row">
                  <span class="info-label">Gross Tariff/Ticket:</span>
                  <span class="info-value">${isValidGrossPrice ? grossPricePerTicketNum.toFixed(2) : 'N/A'} ETB</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Total Gross Tariff:</span>
                  <span class="info-value">${!isNaN(totalGrossPrice) ? totalGrossPrice.toFixed(2) : 'N/A'} ETB</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Service Charge (3.5%):</span>
                  <span class="info-value">${!isNaN(totalServiceCharge) ? totalServiceCharge.toFixed(2) : 'N/A'} ETB</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Transport Office (0.5%):</span>
                  <span class="info-value">${!isNaN(totalTransportBureauCharge) ? totalTransportBureauCharge.toFixed(2) : 'N/A'} ETB</span>
                </div>
                <div class="pricing-divider"></div>
                <div class="info-row">
                  <span class="info-label final-tariff">Final Total:</span>
                  <span class="info-value final-tariff">${!isNaN(totalNetPrice) ? totalNetPrice.toFixed(2) : 'N/A'} ETB</span>
                </div>
              </div>

              <div class="section time-section">
                <div class="section-title">Checkout Information</div>
                ${(date !== 'Invalid Date' && date !== 'Error' && date !== 'N/A') ? `
                <div class="info-row">
                  <span class="info-label">Date:</span>
                  <span class="info-value">${date}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Time:</span>
                  <span class="info-value">${time}</span>
                </div>
                ` : `
                <div style="text-align: center; color: #999;">
                  Checkout time not available
                </div>
                `}
              </div>

              <div class="qr-section">
                <div class="section-title">Verification Code</div>
                <div style="margin-top: 8px; padding: 16px; border: 2px dashed #e0e0e0; border-radius: 8px;">
                  <img src="${qrCodeDataURL}" alt="QR Code" style="width:80px;height:80px;"/>
                  <div style="font-size:10px;margin-top:4px;color:#666;">Scan for verification</div>
                </div>
              </div>
            </div>

            <div class="footer">
              <div>For issues: https://www.lochina.com/report</div>
              <div>Powered By: <strong>Hayal Tamrat</strong></div>
            </div>
          </div>
        </body>
      </html>
    `;

    try {
      // Check if Print is available
      if (Print && Print.printAsync) {
        // Sunmi POS optimized printing options
        const printOptions = {
          html: receiptHtml,
          width: 576, // 72mm width in pixels (8 pixels per mm)
          height: undefined, // Auto height
          orientation: 'portrait',
          margins: {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0
          },
          // Sunmi POS specific options
          printerUrl: undefined, // Let Sunmi handle printer selection
          base64: false
        };

        await Print.printAsync(printOptions);
        
        // Mark receipt as printed
        setPrintedReceipts(prev => new Set(prev).add(queue.id));
        
        Alert.alert('Success', 'Receipt printed successfully on Sunmi POS!');
      } else {
        Alert.alert('Error', 'Printing is not available. Please check Sunmi POS printer connection.');
      }
    } catch (error) {
      console.error('Sunmi POS Print error:', error);
      
      // More specific error handling for Sunmi POS
      let errorMessage = 'Failed to print receipt.';
      if (error instanceof Error) {
        if (error.message?.includes('printer')) {
          errorMessage = 'Sunmi POS printer not found. Please check printer connection.';
        } else if (error.message?.includes('permission')) {
          errorMessage = 'Printer permission denied. Please enable printer permissions in app settings.';
        }
      }
      
      Alert.alert('Print Error', errorMessage);
    }
    
    setShowReceiptModal(false);
  };

  // Helper function to check if a date is today
  const isToday = (dateString: string | undefined) => {
    if (!dateString) return false;
    
    try {
      const date = new Date(dateString);
      const today = new Date();
      
      return date.getDate() === today.getDate() &&
             date.getMonth() === today.getMonth() &&
             date.getFullYear() === today.getFullYear();
    } catch (error) {
      return false;
    }
  };

  // Filter to show only today's completed queues
  const filteredQueues = dashboardData.queues.filter(queue => {
    // Only show completed queues
    if (queue.status?.toLowerCase() !== 'completed') return false;
    
    // Only show today's queues
    if (!isToday(queue.created_at)) return false;
    
    if (!searchTerm.trim()) return true;
    const searchLower = searchTerm.toLowerCase();
    return (
      queue.plateNo?.toLowerCase().includes(searchLower) ||
      queue.source?.toLowerCase().includes(searchLower) ||
      queue.destination?.toLowerCase().includes(searchLower) ||
      queue.status?.toLowerCase().includes(searchLower)
    );
  });

  const filteredRequests = dashboardData.requests.filter(request => {
    if (!searchTerm.trim()) return true;
    const searchLower = searchTerm.toLowerCase();
    return (
      request.request_type?.toLowerCase().includes(searchLower) ||
      request.casher_name?.toLowerCase().includes(searchLower) ||
      request.created_by_name?.toLowerCase().includes(searchLower) ||
      (request.status || '')?.toLowerCase().includes(searchLower)
    );
  });

  const renderQueueItem = ({ item: queue }: { item: QueueItem }) => {
    const booked = queue.booked_seats ?? 0;
    const capacity = queue.seatCapacity ?? 0;
    const remaining = capacity - booked;
    
    // Calculate pricing using the same logic as TicketBookingScreen
    const grossPriceValue = queue.tariff_price ?? queue.price;
    const grossPriceNum = (grossPriceValue !== undefined && grossPriceValue !== null) 
      ? parseFloat(String(grossPriceValue)) : NaN;
    const isValidGrossPrice = !isNaN(grossPriceNum) && grossPriceNum > 0;
    
    const pricing = {
      grossPriceNum,
      isValid: isValidGrossPrice
    };
    
    // Fix vehicle level display like TicketBookingScreen
    let levelDisplay = 'N/A';
    if (queue.vehicle_level && !isNaN(Number(queue.vehicle_level))) {
      const levelOption = vehicleLevelOptions.find(opt => opt.value === Number(queue.vehicle_level));
      levelDisplay = levelOption ? levelOption.display : `Level ${queue.vehicle_level}`;
    }
    
    const isCompleted = queue.status?.toLowerCase() === 'completed';
    
    return (
      <View style={styles.queueCard}>
        <View style={styles.queueHeader}>
          <View style={styles.queueTitleContainer}>
            <Text style={styles.queuePlateNo}>{queue.plateNo || 'N/A'}</Text>
            <Text style={styles.queueRegion}>{queue.plateRegion || 'N/A'}</Text>
          </View>
          <View style={styles.statusContainer}>
            <View style={[styles.statusBadge, { backgroundColor: isCompleted ? '#E8F5E8' : '#FFF3E0' }]}>
              <Text style={[styles.statusText, { color: isCompleted ? '#2E7D32' : '#F57C00' }]}>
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
              <Text style={styles.statLabel}>Booked</Text>
              <Text style={styles.statValue}>{booked}</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Capacity</Text>
              <Text style={styles.statValue}>{capacity}</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>Level</Text>
              <Text style={styles.statValue}>{levelDisplay}</Text>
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
          <TouchableOpacity
            style={[
              styles.bookButton,
              printedReceipts.has(queue.id) && styles.printedButton
            ]}
            onPress={() => printCheckoutReceipt(queue)}
            disabled={printedReceipts.has(queue.id)}
          >
            <Ionicons 
              name={printedReceipts.has(queue.id) ? "checkmark-circle" : "print"} 
              size={16} 
              color={printedReceipts.has(queue.id) ? "#34C759" : "#FFF"} 
            />
            <Text style={[
              styles.bookButtonText,
              printedReceipts.has(queue.id) && styles.printedButtonText
            ]}>
              {printedReceipts.has(queue.id) ? "Printed" : "Print Receipt"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderRequestItem = ({ item }: { item: RequestItem }) => {
    const dateTime = formatDateTime(item.created_at);
    
    return (
      <View style={styles.itemCard}>
        <View style={styles.itemHeader}>
          <View style={styles.itemTitleContainer}>
            <Ionicons name="receipt" size={20} color="#007AFF" />
            <Text style={styles.itemTitle}>Request #{item.id}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status || undefined) }]}>
            <Text style={styles.statusText}>{item.status || 'Unknown'}</Text>
          </View>
        </View>

        <View style={styles.itemDetails}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Type:</Text>
            <Text style={styles.detailValue}>{item.request_type || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Ticket Total:</Text>
            <Text style={styles.detailValue}>{item.ticket_total || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Casher:</Text>
            <Text style={styles.detailValue}>{item.casher_name || item.casher || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Created By:</Text>
            <Text style={styles.detailValue}>{item.created_by_name || item.created_by || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Created:</Text>
            <Text style={styles.detailValue}>{dateTime.date} {dateTime.time}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={handleStatusUpdate}
        >
          <Ionicons name="information-circle" size={16} color="#FF9500" />
          <Text style={[styles.actionButtonText, { color: '#FF9500' }]}>Coming Soon</Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading dashboard...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Casher Dashboard</Text>
        <Text style={styles.headerSubtitle}>Today's completed queues and requests</Text>
      </View>

      {/* Stats Cards */}
      {dashboardData.stats && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{filteredQueues.length}</Text>
            <Text style={styles.statLabel}>Today's Completed Queues</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{dashboardData.stats.totalRequests || 0}</Text>
            <Text style={styles.statLabel}>Total Requests</Text>
          </View>
        </ScrollView>
      )}

      {/* Tab Selector */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, selectedTab === 'queues' && styles.activeTab]}
          onPress={() => setSelectedTab('queues')}
        >
          <Text style={[styles.tabText, selectedTab === 'queues' && styles.activeTabText]}>
            Today's Completed ({filteredQueues.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, selectedTab === 'requests' && styles.activeTab]}
          onPress={() => setSelectedTab('requests')}
        >
          <Text style={[styles.tabText, selectedTab === 'requests' && styles.activeTabText]}>
            Requests (Coming Soon)
          </Text>
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="#8E8E93" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder={`Search ${selectedTab}...`}
          value={searchTerm}
          onChangeText={setSearchTerm}
        />
        {searchTerm.length > 0 && (
          <TouchableOpacity onPress={() => setSearchTerm('')} style={styles.clearButton}>
            <Ionicons name="close-circle" size={20} color="#8E8E93" />
          </TouchableOpacity>
        )}
      </View>

      {/* Content List */}
      <FlatList
        data={selectedTab === 'queues' ? filteredQueues : filteredRequests}
        renderItem={selectedTab === 'queues' ? renderQueueItem : renderRequestItem}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContainer}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons 
              name={selectedTab === 'queues' ? 'bus' : 'receipt'} 
              size={64} 
              color="#C7C7CC" 
            />
            <Text style={styles.emptyTitle}>No {selectedTab} found</Text>
            <Text style={styles.emptySubtitle}>
              {searchTerm ? `No ${selectedTab} match your search criteria.` : 
               selectedTab === 'queues' ? 'No completed queues available for today.' : 
               'Request management coming soon.'}
            </Text>
          </View>
        }
        showsVerticalScrollIndicator={false}
      />

      {/* Receipt Preview Modal */}
      <Modal
        visible={showReceiptModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowReceiptModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.receiptModalContainer}>
            <View style={styles.receiptModalHeader}>
              <Text style={styles.receiptModalTitle}>Receipt Preview</Text>
              <TouchableOpacity
                onPress={() => setShowReceiptModal(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>

            {receiptData && (
              <ScrollView style={styles.receiptPreview}>
                <View style={styles.receiptCard}>
                  <View style={styles.receiptHeader}>
                    <Text style={styles.receiptHeaderText}>የመኪና የመውጫ ደረሰኝ</Text>
                    <Text style={styles.receiptHeaderSubtext}>(Vehicle Checkout Receipt)</Text>
                  </View>
                  
                  <View style={styles.receiptContent}>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Plate No:</Text>
                      <Text style={styles.receiptValue}>{receiptData.queue.plateNo || 'N/A'}</Text>
                    </View>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Region:</Text>
                      <Text style={styles.receiptValue}>{receiptData.queue.plateRegion || 'N/A'}</Text>
                    </View>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Level:</Text>
                      <Text style={styles.receiptValue}>{receiptData.levelDisplay}</Text>
                    </View>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Route:</Text>
                      <Text style={styles.receiptValue}>{receiptData.queue.source} → {receiptData.queue.destination}</Text>
                    </View>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Booked Seats:</Text>
                      <Text style={styles.receiptValue}>{receiptData.booked}</Text>
                    </View>
                    
                    <View style={styles.receiptDivider} />
                    
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Gross Tariff/Ticket:</Text>
                      <Text style={styles.receiptValue}>
                        {receiptData.isValidGrossPrice ? receiptData.grossPricePerTicketNum.toFixed(2) : 'N/A'} ETB
                      </Text>
                    </View>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Total Gross Tariff:</Text>
                      <Text style={styles.receiptValue}>
                        {!isNaN(receiptData.totalGrossPrice) ? receiptData.totalGrossPrice.toFixed(2) : 'N/A'} ETB
                      </Text>
                    </View>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Service Charge (3.5%):</Text>
                      <Text style={styles.receiptValue}>
                        {!isNaN(receiptData.totalServiceCharge) ? receiptData.totalServiceCharge.toFixed(2) : 'N/A'} ETB
                      </Text>
                    </View>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>T.B. Charge (0.5%):</Text>
                      <Text style={styles.receiptValue}>
                        {!isNaN(receiptData.totalTransportBureauCharge) ? receiptData.totalTransportBureauCharge.toFixed(2) : 'N/A'} ETB
                      </Text>
                    </View>
                    <View style={[styles.receiptRow, styles.totalRow]}>
                      <Text style={styles.totalLabel}>Total Tariff:</Text>
                      <Text style={styles.totalValue}>
                        {!isNaN(receiptData.totalNetPrice) ? receiptData.totalNetPrice.toFixed(2) : 'N/A'} ETB
                      </Text>
                    </View>
                    
                    <View style={styles.receiptDivider} />
                    
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Date:</Text>
                      <Text style={styles.receiptValue}>{receiptData.date}</Text>
                    </View>
                    <View style={styles.receiptRow}>
                      <Text style={styles.receiptLabel}>Time:</Text>
                      <Text style={styles.receiptValue}>{receiptData.time}</Text>
                    </View>
                  </View>
                </View>
              </ScrollView>
            )}

            <View style={styles.receiptModalButtons}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setShowReceiptModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.printButton}
                onPress={handleActualPrint}
              >
                <Ionicons name="print" size={16} color="#FFFFFF" />
                <Text style={styles.printButtonText}>Print Receipt</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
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
  statsContainer: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  statCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginRight: 12,
    minWidth: 120,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 4,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 8,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 6,
  },
  activeTab: {
    backgroundColor: '#007AFF',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#8E8E93',
  },
  activeTabText: {
    color: '#FFFFFF',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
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
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  itemTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemTitle: {
    fontSize: 16,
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
  itemDetails: {
    padding: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 14,
    color: '#8E8E93',
    flex: 1,
  },
  detailValue: {
    fontSize: 14,
    color: '#1C1C1E',
    fontWeight: '500',
    flex: 2,
    textAlign: 'right',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2F2F7',
    paddingVertical: 12,
    margin: 16,
    borderRadius: 8,
  },
  actionButtonText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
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
    justifyContent: 'center',
    alignItems: 'center',
  },
  receiptModalContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    margin: 20,
    maxHeight: '80%',
    width: '90%',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  receiptModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  receiptModalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1C1C1E',
  },
  closeButton: {
    padding: 4,
  },
  receiptPreview: {
    flex: 1,
    padding: 20,
  },
  receiptCard: {
    backgroundColor: '#F8F9FA',
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E9ECEF',
  },
  receiptHeader: {
    backgroundColor: '#007AFF',
    borderRadius: 6,
    padding: 12,
    marginBottom: 16,
    alignItems: 'center',
  },
  receiptHeaderText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  receiptHeaderSubtext: {
    color: '#FFFFFF',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  receiptContent: {
    paddingHorizontal: 8,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  receiptLabel: {
    fontSize: 14,
    color: '#6C757D',
    flex: 1,
  },
  receiptValue: {
    fontSize: 14,
    color: '#1C1C1E',
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
  },
  receiptDivider: {
    height: 1,
    backgroundColor: '#DEE2E6',
    marginVertical: 12,
  },
  totalRow: {
    backgroundColor: '#E3F2FD',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 4,
    marginVertical: 4,
  },
  totalLabel: {
    fontSize: 16,
    color: '#1565C0',
    fontWeight: 'bold',
    flex: 1,
  },
  totalValue: {
    fontSize: 16,
    color: '#1565C0',
    fontWeight: 'bold',
    flex: 1,
    textAlign: 'right',
  },
  receiptModalButtons: {
    flexDirection: 'row',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#E5E5EA',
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
  printButton: {
    flex: 1,
    backgroundColor: '#007AFF',
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  printButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  printedButton: {
    backgroundColor: '#E8F5E8',
    borderColor: '#34C759',
    borderWidth: 1,
  },
  printedButtonText: {
    color: '#34C759',
  },
  // TicketBookingScreen-style queue card styles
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
});

export default CasherScreen;
