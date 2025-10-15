import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  Platform,
  Dimensions,
  TouchableOpacity,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

// Conditional import for QR Code - only for mobile platforms
let QRCode: any = null;
if (Platform.OS !== 'web') {
  try {
    QRCode = require('react-native-qrcode-svg').default;
  } catch (error) {
    console.warn('QR Code library not available:', error);
  }
}

const { width } = Dimensions.get('window');

// Vehicle level options
const vehicleLevelOptions = [
  { value: 1, display: "አነስተኛ ደረጃ 1" },
  { value: 2, display: "አነስተኛ ደረጃ 2" },
  { value: 3, display: "አነስተኛ ደረጃ 3" },
  { value: 4, display: "መለስተኛ ደረጃ 1" },
  { value: 5, display: "መለስተኛ ደረጃ 2" },
  { value: 6, display: "መለስተኛ ደረጃ 3" },
];

interface TicketCardProps {
  ticket: {
    id?: string;
    passengerName: string;
    plateNo: string;
    source: string;
    destination: string;
    price?: number;
    grossPrice?: number;
    grossPriceForReprint?: number;
    booking_time?: string;
    created_at?: string;
    seat_number?: number;
    vehicle_level?: number | string;  // Allow both number and string
    kilometers?: number;
    serviceChargePercent?: number;
    service_charge?: number;
    qr_code?: string;
  };
}

const formatDateTime = (dateString: string) => {
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      return { day: 'N/A', date: 'N/A', time: 'N/A' };
    }
    
    const day = date.toLocaleDateString('en-US', { weekday: 'long' });
    const dateStr = date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
    const time = date.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
    
    return { day, date: dateStr, time };
  } catch (error) {
    return { day: 'N/A', date: 'N/A', time: 'N/A' };
  }
};

const TicketCard: React.FC<TicketCardProps> = ({ ticket }) => {
  const [qrCodeSvg, setQrCodeSvg] = useState<string>('');
  const [showPrintSuccess, setShowPrintSuccess] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    // Generate QR code data for both mobile and web
    const qrPayload = JSON.stringify({
      id: ticket.id || Date.now().toString(),
      passenger: ticket.passengerName,
      plateNo: ticket.plateNo,
      bookingTime: ticket.created_at || ticket.booking_time,
      seat: ticket.seat_number || 'N/A',
      price: ticket.grossPrice || ticket.price,
      source: ticket.source,
      destination: ticket.destination
    });
    setQrCodeSvg(qrPayload);
  }, [ticket]);

  // Generate HTML content for printing
  const generatePrintHTML = () => {
    const pricing = computeTicketPricing();
    const dateTime = ticket.created_at || ticket.booking_time;
    const { day, date, time } = dateTime
      ? formatDateTime(dateTime)
      : { day: 'N/A', date: 'N/A', time: 'N/A' };

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Ticket - ${ticket.passengerName}</title>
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
            .passenger-name {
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
                ${ticket.kilometers ? `
                <div class="info-row">
                  <span class="info-label">Distance:</span>
                  <span class="info-value">${ticket.kilometers} KM</span>
                </div>
                ` : ''}
              </div>

              <div class="section pricing-section">
                <div class="section-title">Pricing Breakdown</div>
                <div class="info-row">
                  <span class="info-label">Gross Tariff:</span>
                  <span class="info-value">${pricing.isValid ? pricing.grossPriceNum.toFixed(2) : 'N/A'} ETB</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Service Charge (${pricing.serviceChargePercent}%):</span>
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

              <div class="section time-section">
                <div class="section-title">Booking Information</div>
                ${(day !== 'N/A') ? `
                <div class="info-row">
                  <span class="info-label">Day:</span>
                  <span class="info-value">${day}</span>
                </div>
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
                  Booking time not available
                </div>
                `}
              </div>

              <div class="qr-section">
                <div class="section-title">Verification Code</div>
                <div style="margin-top: 8px; padding: 16px; border: 2px dashed #e0e0e0; border-radius: 8px;">
                  QR Code: ${ticket.id || 'N/A'}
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
  };

  // Handle printing logic
  const handlePrint = async () => {
    if (Platform.OS === 'web') {
      // Web printing
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(generatePrintHTML());
        printWindow.document.close();
        printWindow.print();
        printWindow.close();
        setShowPrintSuccess(true);
      }
      return;
    }

    // Mobile printing
    setIsPrinting(true);
    try {
      const htmlContent = generatePrintHTML();
      
      // Check if Print is available
      if (!Print || !Print.printAsync) {
        Alert.alert('Print Error', 'Printing is not available. Please check Sunmi POS printer connection.');
        return;
      }

      // Sunmi POS optimized printing options
      const printOptions = {
        html: htmlContent,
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

      // Print the ticket
      await Print.printAsync(printOptions);

      // Show success popup on mobile
      setShowPrintSuccess(true);
      
      // Auto-hide success popup after 3 seconds
      setTimeout(() => {
        setShowPrintSuccess(false);
      }, 3000);

    } catch (error) {
      console.error('Sunmi POS Print error:', error);
      
      // More specific error handling for Sunmi POS
      let errorMessage = 'Failed to print ticket.';
      if (error instanceof Error) {
        if (error.message?.includes('printer')) {
          errorMessage = 'Sunmi POS printer not found. Please check printer connection.';
        } else if (error.message?.includes('permission')) {
          errorMessage = 'Printer permission denied. Please enable printer permissions in app settings.';
        }
      }
      
      Alert.alert('Print Error', errorMessage);
    } finally {
      setIsPrinting(false);
    }
  };

  // Handle sharing as alternative to printing
  const handleShare = async () => {
    try {
      const htmlContent = generatePrintHTML();
      
      // Create PDF from HTML
      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        width: 612,
        height: 792,
        base64: false,
      });

      // Share the PDF
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: 'Share Ticket',
          UTI: 'com.adobe.pdf',
        });
      } else {
        Alert.alert('Share Error', 'Sharing is not available on this device');
      }
    } catch (error) {
      console.error('Share error:', error);
      Alert.alert('Share Error', 'Failed to share ticket. Please try again.');
    }
  };

  // Use the same pricing calculation logic as TicketBookingScreen
  const computeTicketPricing = () => {
    // Use grossPrice if available, otherwise try to reverse-calculate from net price
    let grossPriceValue = ticket.grossPrice || ticket.grossPriceForReprint;
    
    // If no grossPrice available, try to reverse-calculate from net price
    if (!grossPriceValue && ticket.price) {
      // This is a fallback - the net price was stored as 'price'
      // We need to reverse-calculate the gross price
      const netPrice = parseFloat(String(ticket.price));
      if (!isNaN(netPrice) && netPrice > 0) {
        // Reverse calculation: gross = net / (1 - service_rate - transport_rate)
        const serviceRate = 0.035; // 3.5%
        const transportRate = 0.005; // 0.5%
        grossPriceValue = netPrice / (1 - serviceRate - transportRate);
      }
    }
    
    const grossPriceNum = grossPriceValue ? parseFloat(String(grossPriceValue)) : NaN;
    const isValidGrossPrice = !isNaN(grossPriceNum) && grossPriceNum > 0;

    if (!isValidGrossPrice) {
      return {
        grossPriceNum: 0,
        service_charge: 0,
        transport_bureau_charge: 0,
        net_price: 0,
        serviceChargePercent: 3.5,
        isValid: false
      };
    }

    // Use the same logic as TicketBookingScreen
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

  const pricing = computeTicketPricing();
  
  const dateTime = ticket.created_at || ticket.booking_time;
  const { day, date, time } = dateTime
    ? formatDateTime(dateTime)
    : { day: 'N/A', date: 'N/A', time: 'N/A' };

  return (
    <View style={styles.container}>
      {/* Header with Logo and Title */}
      <View style={styles.header}>
        <View style={styles.logoContainer}>
          <Image 
            source={require('../../assets/logo.png')} 
            style={styles.logoImage}
            resizeMode="contain"
          />
        </View>
        <Text style={styles.headerTitle}>ሎንቺና የጉዞ ትኬት</Text>
        <Text style={styles.headerSubtitle}>ለ አንደኛ ጊዞ ብቻ የሚያገለግል</Text>
      </View>

      {/* Ticket Content */}
      <View style={styles.content}>
        {/* Passenger Info */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.iconContainer}>
              <Ionicons name="person" size={16} color="#007AFF" />
            </View>
            <Text style={styles.sectionTitle}>Passenger</Text>
          </View>
          <Text style={styles.passengerName}>{ticket.passengerName}</Text>
          
          <View style={styles.infoRow}>
            <View style={styles.infoItem}>
              <Ionicons name="car" size={14} color="#666" />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Plate No</Text>
                <Text style={styles.infoValue}>{ticket.plateNo}</Text>
              </View>
            </View>
            <View style={styles.infoItem}>
              <Ionicons name="grid" size={14} color="#666" />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Seat No</Text>
                <Text style={styles.infoValue}>{ticket.seat_number || 'N/A'}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Route Information */}
        <View style={[styles.section, styles.routeSection]}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconContainer, styles.greenIcon]}>
              <Ionicons name="location" size={16} color="#2E7D32" />
            </View>
            <Text style={styles.sectionTitle}>Route Details</Text>
          </View>
          
          <View style={styles.routeInfo}>
            <View style={styles.routeItem}>
              <Text style={styles.routeLabel}>From:</Text>
              <Text style={styles.routeValue}>{ticket.source}</Text>
            </View>
            <View style={styles.routeItem}>
              <Text style={styles.routeLabel}>To:</Text>
              <Text style={styles.routeValue}>{ticket.destination}</Text>
            </View>
            <View style={styles.routeItem}>
              <Text style={styles.routeLabel}>Level:</Text>
              <Text style={styles.routeValue}>
                {(() => {
                  console.log('TicketCard - Debug vehicle_level:', {
                    vehicle_level: ticket.vehicle_level,
                    type: typeof ticket.vehicle_level,
                    isNumber: !isNaN(Number(ticket.vehicle_level)),
                    numberValue: Number(ticket.vehicle_level)
                  });
                  
                  if (ticket.vehicle_level !== undefined && ticket.vehicle_level !== null && !isNaN(Number(ticket.vehicle_level))) {
                    const levelValue = Number(ticket.vehicle_level);
                    const levelOption = vehicleLevelOptions.find(opt => opt.value === levelValue);
                    console.log('TicketCard - Level lookup:', {
                      levelValue,
                      levelOption,
                      availableOptions: vehicleLevelOptions
                    });
                    return levelOption ? levelOption.display : `Level ${ticket.vehicle_level}`;
                  }
                  return 'N/A';
                })()}
              </Text>
            </View>
            {ticket.kilometers && (
              <View style={styles.routeItem}>
                <Text style={styles.routeLabel}>Distance:</Text>
                <Text style={styles.routeValue}>{ticket.kilometers} KM</Text>
              </View>
            )}
          </View>
        </View>

        {/* Pricing Information */}
        <View style={[styles.section, styles.pricingSection]}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconContainer, styles.yellowIcon]}>
              <Ionicons name="cash" size={16} color="#F57C00" />
            </View>
            <Text style={styles.sectionTitle}>Pricing Breakdown</Text>
          </View>
          
          <View style={styles.pricingInfo}>
            <View style={styles.pricingItem}>
              <Text style={styles.pricingLabel}>Gross Tariff:</Text>
              <Text style={styles.pricingValue}>
                {pricing.isValid ? pricing.grossPriceNum.toFixed(2) : 'N/A'} ETB
              </Text>
            </View>
            <View style={styles.pricingItem}>
              <Text style={styles.pricingLabel}>Service Charge ({pricing.serviceChargePercent}%):</Text>
              <Text style={styles.pricingValue}>
                {pricing.isValid ? pricing.service_charge.toFixed(2) : 'N/A'} ETB
              </Text>
            </View>
            <View style={styles.pricingItem}>
              <Text style={styles.pricingLabel}>Transport Office (0.5%):</Text>
              <Text style={styles.pricingValue}>
                {pricing.isValid ? pricing.transport_bureau_charge.toFixed(2) : 'N/A'} ETB
              </Text>
            </View>
            <View style={styles.pricingDivider} />
            <View style={styles.pricingItem}>
              <Text style={styles.finalTariffLabel}>Final Tariff:</Text>
              <Text style={styles.finalTariffValue}>
                {pricing.isValid ? pricing.net_price.toFixed(2) : 'N/A'} ETB
              </Text>
            </View>
          </View>
        </View>

        {/* Date and Time Information */}
        <View style={[styles.section, styles.timeSection]}>
          <View style={styles.sectionHeader}>
            <View style={[styles.iconContainer, styles.purpleIcon]}>
              <Ionicons name="time" size={16} color="#7B1FA2" />
            </View>
            <Text style={styles.sectionTitle}>Booking Information</Text>
          </View>
          
          {(day !== 'Invalid Date' && day !== 'Error' && day !== 'N/A') ? (
            <View style={styles.timeInfo}>
              <View style={styles.timeItem}>
                <Text style={styles.timeLabel}>Day:</Text>
                <Text style={styles.timeValue}>{day}</Text>
              </View>
              <View style={styles.timeItem}>
                <Text style={styles.timeLabel}>Date:</Text>
                <Text style={styles.timeValue}>{date}</Text>
              </View>
              <View style={styles.timeItem}>
                <Text style={styles.timeLabel}>Time:</Text>
                <Text style={styles.timeValue}>{time}</Text>
              </View>
            </View>
          ) : (
            <View style={styles.noTimeContainer}>
              <Text style={styles.noTimeText}>Booking time not available</Text>
            </View>
          )}
        </View>

        {/* QR Code */}
        <View style={styles.qrSection}>
          <Text style={styles.qrTitle}>Verification Code</Text>
          <View style={styles.qrContainer}>
            {QRCode && Platform.OS !== 'web' && qrCodeSvg ? (
              <QRCode
                value={qrCodeSvg}
                size={80}
                backgroundColor="white"
                color="black"
              />
            ) : qrCodeSvg ? (
              <View style={styles.qrPlaceholder}>
                <Ionicons name="qr-code" size={40} color="#007AFF" />
                <Text style={styles.qrPlaceholderText}>QR Generated</Text>
              </View>
            ) : (
              <View style={styles.qrPlaceholder}>
                <Ionicons name="qr-code" size={40} color="#CCC" />
                <Text style={styles.qrPlaceholderText}>No QR Code</Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {/* Print Actions */}
      <View style={styles.printActions}>
        <TouchableOpacity
          style={[styles.printButton, isPrinting && styles.disabledButton]}
          onPress={handlePrint}
          disabled={isPrinting}
        >
          {isPrinting ? (
            <View style={styles.loadingContainer}>
              <Text style={styles.loadingText}>Printing...</Text>
            </View>
          ) : (
            <>
              <Ionicons name="print" size={20} color="#FFF" />
              <Text style={styles.printButtonText}>Print Ticket</Text>
            </>
          )}
        </TouchableOpacity>

        {Platform.OS !== 'web' && (
          <TouchableOpacity
            style={styles.shareButton}
            onPress={handleShare}
          >
            <Ionicons name="share" size={20} color="#007AFF" />
            <Text style={styles.shareButtonText}>Share</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          For issues: https://www.lochina.com/report
        </Text>
        <Text style={styles.footerText}>
          Powered By: <Text style={styles.footerBold}>Hayal Tamrat</Text>
        </Text>
      </View>

      {/* Print Success Modal */}
      <Modal
        visible={showPrintSuccess}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowPrintSuccess(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.successModal}>
            <View style={styles.successHeader}>
              <View style={styles.successIconContainer}>
                <Ionicons name="checkmark-circle" size={60} color="#2E7D32" />
              </View>
              <Text style={styles.successTitle}>Print Successful!</Text>
              <Text style={styles.successMessage}>
                Your ticket has been sent to the printer successfully.
              </Text>
            </View>

            <View style={styles.successDetails}>
              <View style={styles.successDetailItem}>
                <Ionicons name="person" size={16} color="#666" />
                <Text style={styles.successDetailText}>{ticket.passengerName}</Text>
              </View>
              <View style={styles.successDetailItem}>
                <Ionicons name="car" size={16} color="#666" />
                <Text style={styles.successDetailText}>{ticket.plateNo}</Text>
              </View>
              <View style={styles.successDetailItem}>
                <Ionicons name="location" size={16} color="#666" />
                <Text style={styles.successDetailText}>{ticket.source} → {ticket.destination}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.successButton}
              onPress={() => setShowPrintSuccess(false)}
            >
              <Text style={styles.successButtonText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    overflow: 'hidden',
    marginVertical: 6,
    maxWidth: width - 60,
    alignSelf: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  header: {
    backgroundColor: '#0c410cff',
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  logoContainer: {
    marginBottom: 6,
  },
  logoImage: {
    width: 32,
    height: 32,
  },
  headerTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  headerSubtitle: {
    color: '#B3D9FF',
    fontSize: 10,
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 2,
  },
  content: {
    padding: 14,
  },
  section: {
    backgroundColor: '#F8F9FA',
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
  },
  routeSection: {
    backgroundColor: '#E8F5E8',
  },
  pricingSection: {
    backgroundColor: '#FFF8E1',
  },
  timeSection: {
    backgroundColor: '#F3E5F5',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  iconContainer: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#E3F2FD',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  greenIcon: {
    backgroundColor: '#E8F5E8',
  },
  yellowIcon: {
    backgroundColor: '#FFF8E1',
  },
  purpleIcon: {
    backgroundColor: '#F3E5F5',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  passengerName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  infoTextContainer: {
    marginLeft: 6,
  },
  infoLabel: {
    fontSize: 10,
    color: '#666',
  },
  infoValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#333',
  },
  routeInfo: {
    gap: 6,
  },
  routeItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  routeLabel: {
    fontSize: 12,
    color: '#666',
  },
  routeValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#333',
  },
  pricingInfo: {
    gap: 6,
  },
  pricingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pricingLabel: {
    fontSize: 12,
    color: '#666',
  },
  pricingValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#333',
  },
  pricingDivider: {
    height: 1,
    backgroundColor: '#FFE082',
    marginVertical: 6,
  },
  finalTariffLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
  },
  finalTariffValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  timeInfo: {
    gap: 6,
  },
  timeItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timeLabel: {
    fontSize: 12,
    color: '#666',
  },
  timeValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#333',
  },
  noTimeContainer: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  noTimeText: {
    fontSize: 12,
    color: '#999',
  },
  qrSection: {
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    borderRadius: 8,
    padding: 12,
  },
  qrTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  qrContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrPlaceholder: {
    width: 80,
    height: 80,
    backgroundColor: '#F5F5F5',
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#E0E0E0',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrPlaceholderText: {
    fontSize: 8,
    color: '#999',
    marginTop: 4,
    textAlign: 'center',
  },
  footer: {
    backgroundColor: '#F5F5F5',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    alignItems: 'center',
  },
  footerText: {
    fontSize: 10,
    color: '#666',
    textAlign: 'center',
    marginBottom: 2,
  },
  footerBold: {
    fontWeight: 'bold',
    color: '#333',
  },
  printActions: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#F8F9FA',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    gap: 12,
  },
  printButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2E7D32',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  printButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#007AFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  shareButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  disabledButton: {
    backgroundColor: '#CCC',
    opacity: 0.6,
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  successModal: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 350,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
  successHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  successIconContainer: {
    marginBottom: 16,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2E7D32',
    marginBottom: 8,
    textAlign: 'center',
  },
  successMessage: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
  },
  successDetails: {
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  successDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  successDetailText: {
    fontSize: 14,
    color: '#333',
    marginLeft: 12,
    fontWeight: '500',
  },
  successButton: {
    backgroundColor: '#2E7D32',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2E7D32',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  successButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

export default TicketCard;