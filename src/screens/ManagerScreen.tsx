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
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE_URL = 'https://station.backend.wingtechai.com'; // Production backend URL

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
    completedRequests?: number;
    totalRevenue?: number;
  };
}

const ManagerScreen: React.FC = () => {
  const [dashboardData, setDashboardData] = useState<DashboardData>({ queues: [], requests: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedTab, setSelectedTab] = useState<'overview' | 'queues' | 'requests'>('overview');
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportType, setExportType] = useState<'queues' | 'requests'>('queues');
  const [isExporting, setIsExporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [userToken, setUserToken] = useState<string | null>(null);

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
      const response = await fetch(`${API_BASE_URL}/api/manager-dashboard`, {
        headers: { 'Authorization': `Bearer ${userToken}` }
      });
      
      if (response.ok) {
        const data = await response.json();
        setDashboardData({
          queues: Array.isArray(data.queues) ? data.queues : [],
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

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const dataToExport = exportType === 'queues' ? dashboardData.queues : dashboardData.requests;
      
      // Create CSV content
      let csvContent = '';
      if (exportType === 'queues') {
        csvContent = 'ID,Plate No,Region,Source,Destination,Status,Level,Agent,Casher,Created At\n';
        dataToExport.forEach((queue: QueueItem) => {
          csvContent += `${queue.id},"${queue.plateNo || ''}","${queue.plateRegion || ''}","${queue.source || ''}","${queue.destination || ''}","${queue.status || ''}","${queue.vehicle_level || ''}","${queue.agent || ''}","${queue.casher || ''}","${queue.created_at || ''}"\n`;
        });
      } else {
        csvContent = 'ID,Queue ID,Type,Amount,Ticket No,Ticket Total,Casher,Created By,Status,Created At\n';
        dataToExport.forEach((request: RequestItem) => {
          csvContent += `${request.id},"${request.queue_id || ''}","${request.request_type || ''}","${request.cash_amount || ''}","${request.ticket_no || ''}","${request.ticket_total || ''}","${request.casher_name || request.casher || ''}","${request.created_by_name || request.created_by || ''}","${request.status || ''}","${request.created_at || ''}"\n`;
        });
      }

      // Share the CSV content
      await Share.share({
        message: csvContent,
        title: `${exportType.charAt(0).toUpperCase() + exportType.slice(1)} Export - ${new Date().toLocaleDateString()}`,
      });

      setShowExportModal(false);
    } catch (error) {
      console.error('Error exporting data:', error);
      Alert.alert('Error', 'Failed to export data. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const filteredQueues = dashboardData.queues.filter(queue => {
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
      request.status?.toLowerCase().includes(searchLower)
    );
  });

  const renderOverview = () => (
    <ScrollView style={styles.overviewContainer} showsVerticalScrollIndicator={false}>
      {/* Stats Grid */}
      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <Ionicons name="bus" size={24} color="#007AFF" />
          <Text style={styles.statNumber}>{dashboardData.stats?.totalQueues || 0}</Text>
          <Text style={styles.statLabel}>Total Queues</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="checkmark-circle" size={24} color="#34C759" />
          <Text style={styles.statNumber}>{dashboardData.stats?.activeQueues || 0}</Text>
          <Text style={styles.statLabel}>Active Queues</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="receipt" size={24} color="#FF9500" />
          <Text style={styles.statNumber}>{dashboardData.stats?.totalRequests || 0}</Text>
          <Text style={styles.statLabel}>Total Requests</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="time" size={24} color="#FF9500" />
          <Text style={styles.statNumber}>{dashboardData.stats?.pendingRequests || 0}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="checkmark-done" size={24} color="#34C759" />
          <Text style={styles.statNumber}>{dashboardData.stats?.completedRequests || 0}</Text>
          <Text style={styles.statLabel}>Completed</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="cash" size={24} color="#007AFF" />
          <Text style={styles.statNumber}>{dashboardData.stats?.totalRevenue || 0}</Text>
          <Text style={styles.statLabel}>Revenue (ETB)</Text>
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.quickActionsContainer}>
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.quickActionsGrid}>
          <TouchableOpacity 
            style={styles.quickActionCard}
            onPress={() => {
              setExportType('queues');
              setShowExportModal(true);
            }}
          >
            <Ionicons name="download" size={24} color="#007AFF" />
            <Text style={styles.quickActionText}>Export Queues</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.quickActionCard}
            onPress={() => {
              setExportType('requests');
              setShowExportModal(true);
            }}
          >
            <Ionicons name="document-text" size={24} color="#007AFF" />
            <Text style={styles.quickActionText}>Export Requests</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.quickActionCard}
            onPress={onRefresh}
          >
            <Ionicons name="refresh" size={24} color="#007AFF" />
            <Text style={styles.quickActionText}>Refresh Data</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.quickActionCard}
            onPress={() => Alert.alert('Info', 'Analytics feature coming soon!')}
          >
            <Ionicons name="analytics" size={24} color="#007AFF" />
            <Text style={styles.quickActionText}>Analytics</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Recent Activity */}
      <View style={styles.recentActivityContainer}>
        <Text style={styles.sectionTitle}>Recent Requests</Text>
        {dashboardData.requests.slice(0, 5).map((request, index) => {
          const dateTime = formatDateTime(request.created_at);
          return (
            <View key={index} style={styles.activityItem}>
              <View style={styles.activityIcon}>
                <Ionicons name="receipt" size={16} color="#007AFF" />
              </View>
              <View style={styles.activityContent}>
                <Text style={styles.activityTitle}>
                  {request.request_type} Request #{request.id}
                </Text>
                <Text style={styles.activitySubtitle}>
                  By {request.created_by_name || request.created_by} • {dateTime.date}
                </Text>
              </View>
              <View style={[styles.activityStatus, { backgroundColor: getStatusColor(request.status) }]}>
                <Text style={styles.activityStatusText}>{request.status}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );

  const renderQueueItem = ({ item }: { item: QueueItem }) => {
    const dateTime = formatDateTime(item.created_at);
    
    return (
      <View style={styles.itemCard}>
        <View style={styles.itemHeader}>
          <View style={styles.itemTitleContainer}>
            <Ionicons name="bus" size={20} color="#007AFF" />
            <Text style={styles.itemTitle}>{item.plateNo || 'N/A'}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
            <Text style={styles.statusText}>{item.status || 'Unknown'}</Text>
          </View>
        </View>

        <View style={styles.itemDetails}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Route:</Text>
            <Text style={styles.detailValue}>{item.source} → {item.destination}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Region:</Text>
            <Text style={styles.detailValue}>{item.plateRegion || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Level:</Text>
            <Text style={styles.detailValue}>{item.vehicle_level || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Agent:</Text>
            <Text style={styles.detailValue}>{item.agent || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Casher:</Text>
            <Text style={styles.detailValue}>{item.casher || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Created:</Text>
            <Text style={styles.detailValue}>{dateTime.date} {dateTime.time}</Text>
          </View>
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
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
            <Text style={styles.statusText}>{item.status || 'Unknown'}</Text>
          </View>
        </View>

        <View style={styles.itemDetails}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Type:</Text>
            <Text style={styles.detailValue}>{item.request_type || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Amount:</Text>
            <Text style={styles.detailValue}>{item.cash_amount || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Ticket No:</Text>
            <Text style={styles.detailValue}>{item.ticket_no || 'N/A'}</Text>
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
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading manager dashboard...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Manager Dashboard</Text>
        <Text style={styles.headerSubtitle}>Monitor and manage operations</Text>
      </View>

      {/* Tab Selector */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, selectedTab === 'overview' && styles.activeTab]}
          onPress={() => setSelectedTab('overview')}
        >
          <Text style={[styles.tabText, selectedTab === 'overview' && styles.activeTabText]}>
            Overview
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, selectedTab === 'queues' && styles.activeTab]}
          onPress={() => setSelectedTab('queues')}
        >
          <Text style={[styles.tabText, selectedTab === 'queues' && styles.activeTabText]}>
            Queues ({dashboardData.queues.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, selectedTab === 'requests' && styles.activeTab]}
          onPress={() => setSelectedTab('requests')}
        >
          <Text style={[styles.tabText, selectedTab === 'requests' && styles.activeTabText]}>
            Requests ({dashboardData.requests.length})
          </Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {selectedTab === 'overview' ? (
        renderOverview()
      ) : (
        <>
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

          {/* List */}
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
                  {searchTerm ? `No ${selectedTab} match your search criteria.` : `No ${selectedTab} available at the moment.`}
                </Text>
              </View>
            }
            showsVerticalScrollIndicator={false}
          />
        </>
      )}

      {/* Export Modal */}
      <Modal
        visible={showExportModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowExportModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Export {exportType.charAt(0).toUpperCase() + exportType.slice(1)}</Text>
              <TouchableOpacity
                onPress={() => setShowExportModal(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalContent}>
              <Text style={styles.exportDescription}>
                Export {exportType} data as CSV format. You can share or save the exported data.
              </Text>

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setShowExportModal(false)}
                  disabled={isExporting}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.exportButton, isExporting && styles.disabledButton]}
                  onPress={handleExport}
                  disabled={isExporting}
                >
                  {isExporting ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons name="download" size={16} color="#FFFFFF" />
                      <Text style={styles.exportButtonText}>Export</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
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
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 16,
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
  overviewContainer: {
    flex: 1,
    paddingHorizontal: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  statCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    width: '48%',
    marginBottom: 12,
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
    color: '#1C1C1E',
    marginTop: 8,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#8E8E93',
    textAlign: 'center',
  },
  quickActionsContainer: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginBottom: 16,
  },
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  quickActionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    width: '48%',
    marginBottom: 12,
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
  quickActionText: {
    fontSize: 14,
    color: '#1C1C1E',
    marginTop: 8,
    textAlign: 'center',
  },
  recentActivityContainer: {
    marginBottom: 24,
  },
  activityItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  activityIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F2F2F7',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  activityContent: {
    flex: 1,
  },
  activityTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1C1C1E',
    marginBottom: 2,
  },
  activitySubtitle: {
    fontSize: 12,
    color: '#8E8E93',
  },
  activityStatus: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activityStatusText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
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
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    margin: 20,
    width: '90%',
    maxWidth: 400,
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
  closeButton: {
    padding: 4,
  },
  modalContent: {
    padding: 20,
  },
  exportDescription: {
    fontSize: 16,
    color: '#8E8E93',
    marginBottom: 20,
    lineHeight: 22,
  },
  modalButtons: {
    flexDirection: 'row',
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
  exportButton: {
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
  exportButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
});

export default ManagerScreen;