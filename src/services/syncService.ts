import AsyncStorage from '@react-native-async-storage/async-storage';
import { dbOperations } from './database';
import { Platform } from 'react-native';

// Dynamically import NetInfo only on native platforms
let NetInfo: any = null;
if (Platform.OS !== 'web') {
  NetInfo = require('@react-native-community/netinfo').default;
}

const API_BASE_URL = 'https://station.backend.wingtechai.com';

// Sync status
let isSyncing = false;

interface SyncQueueItem {
  id?: number;
  table_name: string;
  record_id: string;
  operation: 'INSERT' | 'UPDATE' | 'DELETE';
  data: string;
  retry_count: number;
  last_error?: string;
}

// Add item to sync queue
export const addToSyncQueue = async (
  tableName: string,
  recordId: string,
  operation: 'INSERT' | 'UPDATE' | 'DELETE',
  data: any
) => {
  try {
    await dbOperations.insert('sync_queue', {
      table_name: tableName,
      record_id: recordId,
      operation,
      data: JSON.stringify(data),
      retry_count: 0,
    });
    console.log(`Added to sync queue: ${tableName} - ${operation} - ${recordId}`);
  } catch (error) {
    console.error('Error adding to sync queue:', error);
  }
};

// Get pending sync items
export const getPendingSyncItems = async (): Promise<SyncQueueItem[]> => {
  try {
    const items = await dbOperations.getAllAsync(
      'SELECT * FROM sync_queue WHERE retry_count < 5 ORDER BY created_at ASC'
    );
    return items as SyncQueueItem[];
  } catch (error) {
    console.error('Error getting pending sync items:', error);
    return [];
  }
};

// Sync single item
const syncItem = async (item: SyncQueueItem): Promise<boolean> => {
  try {
    const token = await AsyncStorage.getItem('userToken');
    if (!token) {
      console.log('No auth token found, skipping sync');
      return false;
    }

    const data = JSON.parse(item.data);
    let endpoint = '';
    let method = 'POST';

    // Map table names to API endpoints
    switch (item.table_name) {
      case 'ticket':
        endpoint = '/api/tickets';
        if (item.operation === 'UPDATE') {
          endpoint = `/api/tickets/${item.record_id}`;
          method = 'PUT';
        } else if (item.operation === 'DELETE') {
          endpoint = `/api/tickets/${item.record_id}`;
          method = 'DELETE';
        }
        break;
      
      case 'bookings':
        endpoint = '/api/bookings';
        if (item.operation === 'UPDATE') {
          endpoint = `/api/bookings/${item.record_id}`;
          method = 'PUT';
        }
        break;
      
      case 'queue':
        endpoint = '/api/queue';
        if (item.operation === 'UPDATE') {
          endpoint = `/api/queue/${item.record_id}`;
          method = 'PUT';
        }
        break;
      
      case 'vehicle':
        endpoint = '/api/vehicles';
        if (item.operation === 'UPDATE') {
          endpoint = `/api/vehicles/${item.record_id}`;
          method = 'PUT';
        }
        break;
      
      default:
        console.log(`No sync endpoint for table: ${item.table_name}`);
        return false;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: method !== 'DELETE' ? JSON.stringify(data) : undefined,
    });

    if (response.ok) {
      // Mark as synced in local database
      await dbOperations.markAsSynced(item.table_name, item.record_id);
      
      // Remove from sync queue
      await dbOperations.delete('sync_queue', { id: item.id! });
      
      console.log(`Successfully synced: ${item.table_name} - ${item.record_id}`);
      return true;
    } else {
      const errorText = await response.text();
      throw new Error(`Sync failed: ${response.status} - ${errorText}`);
    }
  } catch (error: any) {
    console.error(`Error syncing item:`, error);
    
    // Update retry count and error
    await dbOperations.update(
      'sync_queue',
      {
        retry_count: item.retry_count + 1,
        last_error: error.message,
        updated_at: new Date().toISOString(),
      },
      { id: item.id! }
    );
    
    return false;
  }
};

// Sync all pending items
export const syncAllPendingItems = async (): Promise<{ success: number; failed: number }> => {
  // Check network connectivity
  let isConnected = true;
  if (Platform.OS !== 'web' && NetInfo) {
    const networkState = await NetInfo.fetch();
    isConnected = networkState.isConnected ?? false;
  } else {
    // On web, check navigator.onLine
    isConnected = navigator.onLine;
  }
  
  if (!isConnected) {
    console.log('No internet connection, skipping sync');
    return { success: 0, failed: 0 };
  }

  const pendingItems = await getPendingSyncItems();
  console.log(`Found ${pendingItems.length} items to sync`);

  let successCount = 0;
  let failedCount = 0;

  for (const item of pendingItems) {
    const success = await syncItem(item);
    if (success) {
      successCount++;
    } else {
      failedCount++;
    }
  }

  console.log(`Sync completed: ${successCount} success, ${failedCount} failed`);
  return { success: successCount, failed: failedCount };
};

// Sync all pending data (alias for UI components)
export const syncAllPendingData = async (): Promise<{ 
  success: boolean; 
  synced: number; 
  failed: number; 
  error?: string 
}> => {
  if (isSyncing) {
    return { success: false, synced: 0, failed: 0, error: 'Sync already in progress' };
  }
  
  try {
    isSyncing = true;
    const result = await syncAllPendingItems();
    
    return {
      success: true,
      synced: result.success,
      failed: result.failed,
    };
  } catch (error: any) {
    return {
      success: false,
      synced: 0,
      failed: 0,
      error: error.message || 'Unknown error',
    };
  } finally {
    isSyncing = false;
  }
};

// Download data from server to local database
export const downloadDataFromServer = async (tableName: string, endpoint: string) => {
  try {
    const token = await AsyncStorage.getItem('userToken');
    if (!token) {
      console.log('No auth token found');
      return false;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (response.ok) {
      const data = await response.json();
      
      // Clear existing data
      await dbOperations.deleteAll(tableName);
      
      // Insert new data
      if (Array.isArray(data)) {
        for (const record of data) {
          await dbOperations.insert(tableName, { ...record, synced: 1 });
        }
      } else if (data.data && Array.isArray(data.data)) {
        for (const record of data.data) {
          await dbOperations.insert(tableName, { ...record, synced: 1 });
        }
      }
      
      console.log(`Downloaded ${tableName} data from server`);
      return true;
    } else {
      console.error(`Failed to download ${tableName}:`, response.status);
      return false;
    }
  } catch (error) {
    console.error(`Error downloading ${tableName}:`, error);
    return false;
  }
};

// Initial data sync after login
export const initialDataSync = async (stationId?: number) => {
  try {
    console.log('Starting initial data sync...');
    
    // Download reference data
    await downloadDataFromServer('roles', '/api/roles');
    await downloadDataFromServer('departments', '/api/departments');
    await downloadDataFromServer('country', '/api/locations/countries');
    await downloadDataFromServer('state', '/api/locations/states');
    await downloadDataFromServer('city', '/api/locations/cities');
    await downloadDataFromServer('station', '/api/locations/stations');
    
    // Download operational data
    if (stationId) {
      await downloadDataFromServer('queue', `/api/queue/station/${stationId}`);
      await downloadDataFromServer('vehicle', `/api/vehicles/station/${stationId}`);
      await downloadDataFromServer('tariff', '/api/tariff');
    }
    
    console.log('Initial data sync completed');
    return true;
  } catch (error) {
    console.error('Error in initial data sync:', error);
    return false;
  }
};

// Auto-sync service - runs periodically
let syncInterval: NodeJS.Timeout | null = null;

export const startAutoSync = (intervalMinutes: number = 5) => {
  if (syncInterval) {
    clearInterval(syncInterval);
  }

  syncInterval = setInterval(async () => {
    console.log('Running auto-sync...');
    await syncAllPendingItems();
  }, intervalMinutes * 60 * 1000);

  console.log(`Auto-sync started (every ${intervalMinutes} minutes)`);
};

export const stopAutoSync = () => {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
    console.log('Auto-sync stopped');
  }
};

export default {
  addToSyncQueue,
  getPendingSyncItems,
  syncAllPendingItems,
  syncAllPendingData,
  downloadDataFromServer,
  initialDataSync,
  startAutoSync,
  stopAutoSync,
};
