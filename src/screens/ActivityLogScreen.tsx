import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ActivityIndicator,
  Platform,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { activityLogService, ActivityLog } from '../services/activityLog';

const API_BASE_URL = 'https://station.backend.wingtechai.com';

const ActivityLogScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [filteredLogs, setFilteredLogs] = useState<ActivityLog[]>([]);
  const [statistics, setStatistics] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'pending' | 'synced' | 'today'>('all');

  useEffect(() => {
    loadLogs();
    loadStatistics();
  }, []);

  useEffect(() => {
    applyFilter();
  }, [selectedFilter, logs]);

  const loadLogs = async () => {
    try {
      const allLogs = await activityLogService.getAllLogs();
      setLogs(allLogs);
    } catch (error) {
      console.error('Error loading logs:', error);
      Alert.alert('Error', 'Failed to load activity logs');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const loadStatistics = async () => {
    try {
      const stats = await activityLogService.getStatistics();
      setStatistics(stats);
    } catch (error) {
      console.error('Error loading statistics:', error);
    }
  };

  const applyFilter = () => {
    let filtered = [...logs];

    switch (selectedFilter) {
      case 'pending':
        filtered = logs.filter(log => log.status === 'pending');
        break;
      case 'synced':
        filtered = logs.filter(log => log.status === 'synced');
        break;
      case 'today':
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayStr = today.toISOString();
        filtered = logs.filter(log => log.timestamp >= todayStr);
        break;
      default:
        // 'all' - no filter
        break;
    }

    setFilteredLogs(filtered);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadLogs();
    await loadStatistics();
  };

  const handleSubmitToServer = async () => {
    Alert.alert(
      'Submit Activities',
      'Submit all pending activities to the online server?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit',
          onPress: async () => {
            setIsSubmitting(true);
            try {
              const result = await activityLogService.submitLogsToServer(API_BASE_URL);
              
              if (result.success) {
                Alert.alert(
                  'Success',
                  result.message,
                  [{ text: 'OK', onPress: () => handleRefresh() }]
                );
              } else {
                Alert.alert('Error', result.message);
              }
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to submit activities');
            } finally {
              setIsSubmitting(false);
            }
          },
        },
      ]
    );
  };

  const handleClearOldLogs = () => {
    Alert.alert(
      'Clear Old Logs',
      'Delete synced activities older than 30 days?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            try {
              await activityLogService.clearOldLogs(30);
              Alert.alert('Success', 'Old logs cleared successfully');
              handleRefresh();
            } catch (error) {
              Alert.alert('Error', 'Failed to clear old logs');
            }
          },
        },
      ]
    );
  };

  const getActionIcon = (actionType: string) => {
    switch (actionType) {
      case 'CREATE':
        return { name: 'add-circle', color: '#34C759' };
      case 'UPDATE':
        return { name: 'create', color: '#007AFF' };
      case 'DELETE':
        return { name: 'trash', color: '#FF3B30' };
      case 'SYNC':
        return { name: 'sync', color: '#5856D6' };
      case 'LOGIN':
        return { name: 'log-in', color: '#32ADE6' };
      case 'LOGOUT':
        return { name: 'log-out', color: '#FF9500' };
      default:
        return { name: 'information-circle', color: '#8E8E93' };
    }
  };

  const getEntityIcon = (entityType: string) => {
    switch (entityType) {
      case 'vehicle':
        return 'bus';
      case 'queue':
        return 'list';
      case 'ticket':
        return 'ticket';
      case 'tariff':
        return 'pricetag';
      case 'user':
        return 'person';
      case 'system':
        return 'settings';
      default:
        return 'document';
    }
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const renderLogItem = ({ item }: { item: ActivityLog }) => {
    const actionIcon = getActionIcon(item.action_type);
    const entityIcon = getEntityIcon(item.entity_type);

    return (
      <View style={styles.logCard}>
        <View style={styles.logHeader}>
          <View style={styles.iconContainer}>
            <Ionicons name={actionIcon.name as any} size={24} color={actionIcon.color} />
          </View>
          <View style={styles.logInfo}>
            <Text style={styles.logDescription}>{item.description}</Text>
            <View style={styles.logMeta}>
              <Ionicons name={entityIcon as any} size={12} color="#8E8E93" />
              <Text style={styles.logMetaText}>{item.entity_type}</Text>
              <Text style={styles.logMetaText}>•</Text>
              <Text style={styles.logMetaText}>{item.user_name}</Text>
            </View>
          </View>
          <View style={styles.statusContainer}>
            {item.status === 'pending' && (
              <View style={[styles.statusBadge, { backgroundColor: '#FFF3CD' }]}>
                <Text style={[styles.statusText, { color: '#856404' }]}>Pending</Text>
              </View>
            )}
            {item.status === 'synced' && (
              <Ionicons name="checkmark-circle" size={20} color="#34C759" />
            )}
          </View>
        </View>
        <View style={styles.logFooter}>
          <Text style={styles.timestamp}>{formatTimestamp(item.timestamp)}</Text>
          {item.entity_name && (
            <Text style={styles.entityName}>{item.entity_name}</Text>
          )}
        </View>
      </View>
    );
  };

  const renderFilterButton = (filter: typeof selectedFilter, label: string, count?: number) => (
    <TouchableOpacity
      style={[styles.filterButton, selectedFilter === filter && styles.filterButtonActive]}
      onPress={() => setSelectedFilter(filter)}
    >
      <Text style={[styles.filterButtonText, selectedFilter === filter && styles.filterButtonTextActive]}>
        {label}
      </Text>
      {count !== undefined && (
        <View style={[styles.filterBadge, selectedFilter === filter && styles.filterBadgeActive]}>
          <Text style={[styles.filterBadgeText, selectedFilter === filter && styles.filterBadgeTextActive]}>
            {count}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading activities...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1a1a2e" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation?.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Activity Log</Text>
        <TouchableOpacity
          style={styles.headerButton}
          onPress={handleClearOldLogs}
        >
          <Ionicons name="trash-outline" size={22} color="#ffffff" />
        </TouchableOpacity>
      </View>

      {/* Statistics */}
      {statistics && (
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{statistics.total}</Text>
            <Text style={styles.statLabel}>Total</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: '#FF9500' }]}>{statistics.pending}</Text>
            <Text style={styles.statLabel}>Pending</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: '#34C759' }]}>{statistics.synced}</Text>
            <Text style={styles.statLabel}>Synced</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: '#007AFF' }]}>{statistics.today}</Text>
            <Text style={styles.statLabel}>Today</Text>
          </View>
        </View>
      )}

      {/* Submit Button */}
      {statistics && statistics.pending > 0 && (
        <TouchableOpacity
          style={styles.submitButton}
          onPress={handleSubmitToServer}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <>
              <Ionicons name="cloud-upload" size={20} color="#ffffff" />
              <Text style={styles.submitButtonText}>
                Submit {statistics.pending} Activities to Server
              </Text>
            </>
          )}
        </TouchableOpacity>
      )}

      {/* Filters */}
      <View style={styles.filtersContainer}>
        {renderFilterButton('all', 'All', logs.length)}
        {renderFilterButton('pending', 'Pending', statistics?.pending)}
        {renderFilterButton('synced', 'Synced', statistics?.synced)}
        {renderFilterButton('today', 'Today', statistics?.today)}
      </View>

      {/* Activity List */}
      <FlatList
        data={filteredLogs}
        renderItem={renderLogItem}
        keyExtractor={(item) => item.id!}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={['#007AFF']}
            tintColor="#007AFF"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="document-text-outline" size={64} color="#C7C7CC" />
            <Text style={styles.emptyText}>No activities found</Text>
            <Text style={styles.emptySubtext}>
              {selectedFilter === 'pending'
                ? 'All activities have been synced'
                : 'Start using the app to see activities'}
            </Text>
          </View>
        }
      />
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
    backgroundColor: '#1a1a2e',
    paddingTop: Platform.OS === 'ios' ? 50 : StatusBar.currentHeight ? StatusBar.currentHeight + 10 : 35,
    paddingBottom: 16,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    flex: 1,
    textAlign: 'center',
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statsContainer: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#8E8E93',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  submitButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  filtersContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  filterButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 6,
  },
  filterButtonActive: {
    backgroundColor: '#007AFF',
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#8E8E93',
  },
  filterButtonTextActive: {
    color: '#FFFFFF',
  },
  filterBadge: {
    backgroundColor: '#F2F2F7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    minWidth: 20,
    alignItems: 'center',
  },
  filterBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  filterBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#8E8E93',
  },
  filterBadgeTextActive: {
    color: '#FFFFFF',
  },
  listContent: {
    padding: 16,
    paddingTop: 0,
  },
  logCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  logHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F2F2F7',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  logInfo: {
    flex: 1,
  },
  logDescription: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1C1C1E',
    marginBottom: 4,
  },
  logMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  logMetaText: {
    fontSize: 12,
    color: '#8E8E93',
  },
  statusContainer: {
    marginLeft: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  logFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timestamp: {
    fontSize: 12,
    color: '#8E8E93',
  },
  entityName: {
    fontSize: 12,
    color: '#007AFF',
    fontWeight: '500',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#8E8E93',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#C7C7CC',
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 40,
  },
});

export default ActivityLogScreen;
