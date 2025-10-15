import AsyncStorage from '@react-native-async-storage/async-storage';
import { dbOperations } from './database';
import { Platform } from 'react-native';

// Dynamically import NetInfo only on native platforms
let NetInfo: any = null;
if (Platform.OS !== 'web') {
  NetInfo = require('@react-native-community/netinfo').default;
}

const API_BASE_URL = 'https://station.backend.wingtechai.com';

interface ActivityLog {
  id: string;
  user_id: number;
  user_name: string;
  action_type: string;
  entity_type: string;
  entity_id: string | null;
  entity_name: string | null;
  description: string;
  details: string | null;
  timestamp: string;
  synced: number;
  sync_timestamp: string | null;
  status: string;
}

/**
 * Activity Sync Service
 * Automatically syncs activities to their respective API endpoints when online
 */
export const activitySyncService = {
  /**
   * Submit a single activity to its appropriate API endpoint
   */
  submitActivityToEndpoint: async (activity: ActivityLog): Promise<boolean> => {
    try {
      const token = await AsyncStorage.getItem('userToken');
      if (!token) {
        console.error('No auth token found');
        return false;
      }

      const details = activity.details ? JSON.parse(activity.details) : {};
      let endpoint = '';
      let method = 'POST';
      let body: any = {};

      // Map entity types to their API endpoints and prepare request data
      switch (activity.entity_type) {
        case 'vehicle':
          if (activity.action_type === 'CREATE') {
            endpoint = '/api/addvehicle';
            body = {
              carType: details.carType,
              carLevel: details.carLevel,
              plateNo: details.plateNo || activity.entity_name?.split('-')[1],
              plateRegion: details.plateRegion || activity.entity_name?.split('-')[0],
              seatCapacity: details.seatCapacity,
              side_number: details.side_number,
              carOwner: details.carOwner,
            };
          }
          break;

        case 'queue':
          if (activity.action_type === 'CREATE') {
            endpoint = '/api/addQueues';
            body = {
              plateNo: details.vehicle || details.plate_no,
              tariffId: details.tariff,
            };
          }
          break;

        case 'tariff':
          if (activity.action_type === 'CREATE') {
            endpoint = '/api/addTariff';
            body = {
              source: details.source,
              destination: details.destination,
              price: details.price,
              vehicle_level: details.vehicle_level,
              distance: details.distance,
              service_charge: details.service_charge,
            };
          }
          break;

        case 'ticket':
          if (activity.action_type === 'CREATE') {
            endpoint = '/api/bookTiket';
            body = {
              queueId: details.queue_id,
              passengerName: activity.entity_name,
              price: details.price,
            };
          }
          break;

        default:
          console.log(`No endpoint mapping for entity type: ${activity.entity_type}`);
          return false;
      }

      if (!endpoint) {
        console.log(`No endpoint for activity: ${activity.action_type} ${activity.entity_type}`);
        return false;
      }

      console.log(`Submitting activity to ${endpoint}:`, body);

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      if (response.ok) {
        console.log(`✅ Activity synced successfully: ${activity.description}`);
        return true;
      } else {
        const errorText = await response.text();
        console.error(`❌ Failed to sync activity: ${response.status} - ${errorText}`);
        return false;
      }
    } catch (error) {
      console.error('Error submitting activity:', error);
      return false;
    }
  },

  /**
   * Get all pending (unsynced) activities
   */
  getPendingActivities: async (): Promise<ActivityLog[]> => {
    try {
      const activities = await dbOperations.getAllAsync('activity_log', { synced: 0 });
      return activities as ActivityLog[];
    } catch (error) {
      console.error('Error getting pending activities:', error);
      return [];
    }
  },

  /**
   * Mark activity as synced
   */
  markActivityAsSynced: async (activityId: string): Promise<void> => {
    try {
      await dbOperations.update(
        'activity_log',
        {
          synced: 1,
          status: 'synced',
          sync_timestamp: new Date().toISOString(),
        },
        { id: activityId }
      );
    } catch (error) {
      console.error('Error marking activity as synced:', error);
    }
  },

  /**
   * Sync all pending activities to server
   * This is called automatically when going online
   */
  syncPendingActivities: async (): Promise<{
    success: boolean;
    synced: number;
    failed: number;
    total: number;
  }> => {
    try {
      const pendingActivities = await activitySyncService.getPendingActivities();
      
      if (pendingActivities.length === 0) {
        console.log('No pending activities to sync');
        return { success: true, synced: 0, failed: 0, total: 0 };
      }

      console.log(`📤 Syncing ${pendingActivities.length} pending activities...`);

      let syncedCount = 0;
      let failedCount = 0;

      // Sync activities one by one
      for (const activity of pendingActivities) {
        const success = await activitySyncService.submitActivityToEndpoint(activity);
        
        if (success) {
          await activitySyncService.markActivityAsSynced(activity.id);
          syncedCount++;
        } else {
          failedCount++;
        }
      }

      console.log(`✅ Sync complete: ${syncedCount} synced, ${failedCount} failed`);

      return {
        success: failedCount === 0,
        synced: syncedCount,
        failed: failedCount,
        total: pendingActivities.length,
      };
    } catch (error) {
      console.error('Error syncing pending activities:', error);
      return { success: false, synced: 0, failed: 0, total: 0 };
    }
  },

  /**
   * Auto-sync when network becomes available
   * Call this when offline mode is disabled
   */
  autoSyncOnOnline: async (): Promise<void> => {
    try {
      console.log('🌐 Network available - auto-syncing activities...');
      const result = await activitySyncService.syncPendingActivities();
      
      if (result.total > 0) {
        console.log(`📊 Auto-sync result: ${result.synced}/${result.total} activities synced`);
      }
    } catch (error) {
      console.error('Error in auto-sync:', error);
    }
  },

  /**
   * Check network status and sync if online
   */
  checkAndSync: async (): Promise<void> => {
    try {
      // Check if we have internet connection
      let isConnected = true;
      
      if (Platform.OS !== 'web' && NetInfo) {
        const netInfoState = await NetInfo.fetch();
        isConnected = netInfoState.isConnected ?? false;
      }

      if (isConnected) {
        await activitySyncService.autoSyncOnOnline();
      } else {
        console.log('📴 No network connection - activities will sync when online');
      }
    } catch (error) {
      console.error('Error checking network and syncing:', error);
    }
  },
};

export default activitySyncService;
