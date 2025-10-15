import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isOfflineMode, setOfflineMode, checkNetworkConnectivity, offlineFirstAPI } from '../services/offlineFirstApi';
import { syncAllPendingData } from '../services/syncService';
import activitySyncService from '../services/activitySyncService';

const OfflineModeToggle: React.FC = () => {
  const [offline, setOffline] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStats, setSyncStats] = useState({
    totalPending: 0,
    vehicles: 0,
    queues: 0,
    tickets: 0,
    tariffs: 0,
  });
  const [pendingActivities, setPendingActivities] = useState(0);

  useEffect(() => {
    loadStatus();
    const interval = setInterval(loadStatus, 5000); // Check every 5 seconds
    return () => clearInterval(interval);
  }, []);

  const loadStatus = async () => {
    const mode = await isOfflineMode();
    const connected = await checkNetworkConnectivity();
    const stats = await offlineFirstAPI.sync.getStats();
    const activities = await activitySyncService.getPendingActivities();
    
    setOffline(mode);
    setIsConnected(connected);
    setPendingCount(stats.totalPending);
    setSyncStats(stats);
    setPendingActivities(activities.length);
  };

  const toggleOfflineMode = async () => {
    const totalPending = pendingCount + pendingActivities;
    
    if (!offline && totalPending > 0) {
      // Switching to online mode with pending data
      Alert.alert(
        'Pending Data',
        `You have ${pendingCount} pending items and ${pendingActivities} activities to sync. Do you want to sync now?`,
        [
          {
            text: 'Sync Now',
            onPress: async () => {
              await handleSync();
              await setOfflineMode(false);
              setOffline(false);
            },
          },
          {
            text: 'Go Online Without Sync',
            onPress: async () => {
              await setOfflineMode(false);
              setOffline(false);
            },
          },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } else {
      // Simple toggle
      const newMode = !offline;
      await setOfflineMode(newMode);
      setOffline(newMode);
      
      // Auto-sync activities when going online
      if (!newMode && totalPending > 0) {
        console.log('🌐 Going online - auto-syncing activities...');
        setTimeout(() => {
          activitySyncService.autoSyncOnOnline();
        }, 1000);
      }
      
      Alert.alert(
        'Mode Changed',
        newMode 
          ? 'You are now in OFFLINE mode. All data will be saved locally and synced when you go online.'
          : 'You are now in ONLINE mode. Activities will sync automatically.'
      );
    }
  };

  const handleSync = async () => {
    if (!isConnected) {
      Alert.alert('No Connection', 'Please connect to the internet to sync data.');
      return;
    }

    const totalPending = pendingCount + pendingActivities;
    if (totalPending === 0) {
      Alert.alert('Nothing to Sync', 'All data is already synced.');
      return;
    }

    Alert.alert(
      'Sync Data',
      `Sync ${pendingCount} pending items and ${pendingActivities} activities?\n\n` +
      `Vehicles: ${syncStats.vehicles}\n` +
      `Queues: ${syncStats.queues}\n` +
      `Tickets: ${syncStats.tickets}\n` +
      `Tariffs: ${syncStats.tariffs}\n` +
      `Activities: ${pendingActivities}`,
      [
        {
          text: 'Sync Now',
          onPress: async () => {
            setIsSyncing(true);
            try {
              // Sync regular data
              const result = await syncAllPendingData();
              
              // Sync activities
              const activityResult = await activitySyncService.syncPendingActivities();
              
              const totalSynced = result.synced + activityResult.synced;
              const totalFailed = result.failed + activityResult.failed;
              
              if (result.success && activityResult.success) {
                Alert.alert(
                  'Sync Complete',
                  `✅ Successfully synced:\n` +
                  `• ${result.synced} data items\n` +
                  `• ${activityResult.synced} activities\n` +
                  (totalFailed > 0 ? `\n❌ Failed: ${totalFailed} items` : '')
                );
              } else {
                Alert.alert(
                  'Sync Partially Complete',
                  `Synced: ${totalSynced} items\n` +
                  `Failed: ${totalFailed} items\n\n` +
                  (result.error || 'Some items could not be synced.')
                );
              }
              
              await loadStatus();
            } catch (error: any) {
              Alert.alert('Sync Error', error.message || 'Failed to sync data');
            } finally {
              setIsSyncing(false);
            }
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  return (
    <View style={styles.container}>
      {/* Offline Mode Toggle */}
      <TouchableOpacity
        style={[styles.modeButton, offline ? styles.offlineButton : styles.onlineButton]}
        onPress={toggleOfflineMode}
      >
        <Ionicons
          name={offline ? 'cloud-offline' : 'cloud-done'}
          size={20}
          color="#fff"
        />
        <Text style={styles.modeText}>
          {offline ? 'OFFLINE' : 'ONLINE'}
        </Text>
      </TouchableOpacity>

      {/* Network Status */}
      <View style={[styles.statusIndicator, isConnected ? styles.connected : styles.disconnected]}>
        <Ionicons
          name={isConnected ? 'wifi' : 'wifi-outline'}
          size={16}
          color={isConnected ? '#34C759' : '#FF3B30'}
        />
      </View>

      {/* Sync Button */}
      {(pendingCount > 0 || pendingActivities > 0) && (
        <TouchableOpacity
          style={styles.syncButton}
          onPress={handleSync}
          disabled={isSyncing || !isConnected}
        >
          {isSyncing ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="sync" size={18} color="#fff" />
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{pendingCount + pendingActivities}</Text>
              </View>
            </>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
  },
  offlineButton: {
    backgroundColor: '#FF9500',
  },
  onlineButton: {
    backgroundColor: '#34C759',
  },
  modeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  statusIndicator: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  connected: {
    backgroundColor: 'rgba(52, 199, 89, 0.1)',
  },
  disconnected: {
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
  },
  syncButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#FF3B30',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
});

export default OfflineModeToggle;
