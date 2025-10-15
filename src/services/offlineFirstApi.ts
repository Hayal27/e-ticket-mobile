import AsyncStorage from '@react-native-async-storage/async-storage';
import { dbOperations } from './database';
import { addToSyncQueue } from './syncService';
import { Platform } from 'react-native';

// Dynamically import NetInfo only on native platforms
let NetInfo: any = null;
if (Platform.OS !== 'web') {
  NetInfo = require('@react-native-community/netinfo').default;
}

const API_BASE_URL = 'https://station.backend.wingtechai.com';

// Generate unique IDs for offline records
const generateOfflineId = (prefix: string = 'offline') => {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

// Check if user is in offline mode (preference)
export const isOfflineMode = async (): Promise<boolean> => {
  try {
    const mode = await AsyncStorage.getItem('offlineMode');
    return mode === 'true';
  } catch (error) {
    return false;
  }
};

// Set offline mode
export const setOfflineMode = async (offline: boolean) => {
  try {
    await AsyncStorage.setItem('offlineMode', offline ? 'true' : 'false');
    console.log(`Offline mode ${offline ? 'enabled' : 'disabled'}`);
  } catch (error) {
    console.error('Error setting offline mode:', error);
  }
};

// Check network connectivity
export const checkNetworkConnectivity = async (): Promise<boolean> => {
  if (Platform.OS === 'web') {
    return navigator.onLine;
  }
  
  try {
    const state = await NetInfo.fetch();
    return state.isConnected === true;
  } catch (error) {
    console.error('Error checking network:', error);
    return false;
  }
};

// Offline-First API Wrapper
export const offlineFirstAPI = {
  // ==================== VEHICLE OPERATIONS ====================
  
  vehicles: {
    // Get all vehicles
    getAll: async () => {
      const offline = await isOfflineMode();
      
      if (offline) {
        // Get from local database
        const vehicles = await dbOperations.getAllAsync('vehicle');
        return vehicles;
      } else {
        // Try to fetch from server and update local cache
        try {
          const token = await AsyncStorage.getItem('userToken');
          const response = await fetch(`${API_BASE_URL}/api/vehicles`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          
          if (response.ok) {
            const vehicles = await response.json();
            
            // Update local cache
            for (const vehicle of vehicles) {
              const existing = await dbOperations.getFirstAsync('vehicle', { id: vehicle.id });
              if (existing) {
                await dbOperations.update('vehicle', { ...vehicle, synced: 1 }, { id: vehicle.id });
              } else {
                await dbOperations.insert('vehicle', { ...vehicle, synced: 1 });
              }
            }
            
            return vehicles;
          }
        } catch (error) {
          console.log('Failed to fetch from server, using local data:', error);
        }
        
        // Fallback to local data
        return await dbOperations.getAllAsync('vehicle');
      }
    },
    
    // Add vehicle
    add: async (vehicleData: any) => {
      const offline = await isOfflineMode();
      const vehicleId = generateOfflineId('vehicle');
      
      const vehicle = {
        id: vehicleId,
        ...vehicleData,
        synced: 0,
        created_at: new Date().toISOString(),
      };
      
      // Always save to local database first
      await dbOperations.insert('vehicle', vehicle);
      
      if (!offline) {
        // Try to sync immediately if online
        try {
          const token = await AsyncStorage.getItem('userToken');
          const response = await fetch(`${API_BASE_URL}/api/vehicles`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(vehicleData)
          });
          
          if (response.ok) {
            const result = await response.json();
            // Update with server ID
            await dbOperations.update('vehicle', { 
              id: result.id, 
              synced: 1 
            }, { id: vehicleId });
            return { success: true, vehicle: result };
          }
        } catch (error) {
          console.log('Failed to sync immediately, will sync later:', error);
        }
      }
      
      // Add to sync queue for later
      await addToSyncQueue('vehicle', vehicleId, 'INSERT', vehicle);
      return { success: true, vehicle };
    },
    
    // Update vehicle
    update: async (vehicleId: string, updates: any) => {
      // Update local database
      await dbOperations.update('vehicle', { ...updates, synced: 0 }, { id: vehicleId });
      
      const offline = await isOfflineMode();
      if (!offline) {
        // Try immediate sync
        try {
          const token = await AsyncStorage.getItem('userToken');
          const response = await fetch(`${API_BASE_URL}/api/vehicles/${vehicleId}`, {
            method: 'PUT',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(updates)
          });
          
          if (response.ok) {
            await dbOperations.update('vehicle', { synced: 1 }, { id: vehicleId });
            return { success: true };
          }
        } catch (error) {
          console.log('Failed to sync update, will sync later:', error);
        }
      }
      
      // Add to sync queue
      await addToSyncQueue('vehicle', vehicleId, 'UPDATE', updates);
      return { success: true };
    },
  },
  
  // ==================== QUEUE OPERATIONS ====================
  
  queues: {
    // Get all queues
    getAll: async (filters?: any) => {
      const offline = await isOfflineMode();
      
      if (offline) {
        return await dbOperations.getAllAsync('queue', filters);
      } else {
        try {
          const token = await AsyncStorage.getItem('userToken');
          const response = await fetch(`${API_BASE_URL}/api/queue`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          
          if (response.ok) {
            const queues = await response.json();
            
            // Update local cache
            for (const queue of queues) {
              const existing = await dbOperations.getFirstAsync('queue', { id: queue.id });
              if (existing) {
                await dbOperations.update('queue', { ...queue, synced: 1 }, { id: queue.id });
              } else {
                await dbOperations.insert('queue', { ...queue, synced: 1 });
              }
            }
            
            return queues;
          }
        } catch (error) {
          console.log('Failed to fetch queues, using local data:', error);
        }
        
        return await dbOperations.getAllAsync('queue', filters);
      }
    },
    
    // Add queue
    add: async (queueData: any) => {
      const queueId = generateOfflineId('queue');
      const queue = {
        id: queueId,
        ...queueData,
        synced: 0,
        created_at: new Date().toISOString(),
      };
      
      await dbOperations.insert('queue', queue);
      
      const offline = await isOfflineMode();
      if (!offline) {
        try {
          const token = await AsyncStorage.getItem('userToken');
          const response = await fetch(`${API_BASE_URL}/api/queue`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(queueData)
          });
          
          if (response.ok) {
            const result = await response.json();
            await dbOperations.update('queue', { id: result.id, synced: 1 }, { id: queueId });
            return { success: true, queue: result };
          }
        } catch (error) {
          console.log('Failed to sync queue, will sync later:', error);
        }
      }
      
      await addToSyncQueue('queue', queueId, 'INSERT', queue);
      return { success: true, queue };
    },
  },
  
  // ==================== TARIFF OPERATIONS ====================
  
  tariffs: {
    // Get all tariffs
    getAll: async (filters?: any) => {
      const offline = await isOfflineMode();
      
      if (offline) {
        return await dbOperations.getAllAsync('tariff', filters);
      } else {
        try {
          const token = await AsyncStorage.getItem('userToken');
          const response = await fetch(`${API_BASE_URL}/api/tariffs`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          
          if (response.ok) {
            const tariffs = await response.json();
            
            // Update local cache
            for (const tariff of tariffs) {
              const existing = await dbOperations.getFirstAsync('tariff', { id: tariff.id });
              if (existing) {
                await dbOperations.update('tariff', { ...tariff, synced: 1 }, { id: tariff.id });
              } else {
                await dbOperations.insert('tariff', { ...tariff, synced: 1 });
              }
            }
            
            return tariffs;
          }
        } catch (error) {
          console.log('Failed to fetch tariffs, using local data:', error);
        }
        
        return await dbOperations.getAllAsync('tariff', filters);
      }
    },
    
    // Add tariff
    add: async (tariffData: any) => {
      const tariffId = generateOfflineId('tariff');
      const tariff = {
        id: tariffId,
        ...tariffData,
        synced: 0,
        created_at: new Date().toISOString(),
      };
      
      await dbOperations.insert('tariff', tariff);
      
      const offline = await isOfflineMode();
      if (!offline) {
        try {
          const token = await AsyncStorage.getItem('userToken');
          const response = await fetch(`${API_BASE_URL}/api/tariffs`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(tariffData)
          });
          
          if (response.ok) {
            const result = await response.json();
            await dbOperations.update('tariff', { id: result.id, synced: 1 }, { id: tariffId });
            return { success: true, tariff: result };
          }
        } catch (error) {
          console.log('Failed to sync tariff, will sync later:', error);
        }
      }
      
      await addToSyncQueue('tariff', tariffId, 'INSERT', tariff);
      return { success: true, tariff };
    },
  },
  
  // ==================== TICKET OPERATIONS ====================
  
  tickets: {
    // Get tickets
    getAll: async (filters?: any) => {
      const offline = await isOfflineMode();
      
      if (offline) {
        let query = 'SELECT * FROM ticket WHERE 1=1';
        const params: any[] = [];
        
        if (filters?.station_id) {
          query += ' AND station_id = ?';
          params.push(filters.station_id);
        }
        
        if (filters?.status) {
          query += ' AND status = ?';
          params.push(filters.status);
        }
        
        query += ' ORDER BY created_at DESC';
        
        return await dbOperations.getAllAsync('ticket');
      } else {
        try {
          const token = await AsyncStorage.getItem('userToken');
          const response = await fetch(`${API_BASE_URL}/api/tickets`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          
          if (response.ok) {
            const tickets = await response.json();
            
            // Update local cache
            for (const ticket of tickets) {
              const existing = await dbOperations.getFirstAsync('ticket', { id: ticket.id });
              if (existing) {
                await dbOperations.update('ticket', { ...ticket, synced: 1 }, { id: ticket.id });
              } else {
                await dbOperations.insert('ticket', { ...ticket, synced: 1 });
              }
            }
            
            return tickets;
          }
        } catch (error) {
          console.log('Failed to fetch tickets, using local data:', error);
        }
        
        return await dbOperations.getAllAsync('ticket');
      }
    },
    
    // Book ticket
    book: async (ticketData: any) => {
      const userData = await AsyncStorage.getItem('userData');
      const user = userData ? JSON.parse(userData) : null;
      const stationId = await AsyncStorage.getItem('userStationId');
      
      const ticketId = generateOfflineId('ticket');
      const ticket = {
        id: ticketId,
        queue_id: ticketData.queue_id,
        passenger_name: ticketData.passenger_name,
        passenger_phone: ticketData.passenger_phone || '',
        passenger_email: ticketData.passenger_email || '',
        seat_number: ticketData.seat_number,
        price: ticketData.price,
        status: 'booked',
        payment_status: ticketData.payment_status || 'pending',
        payment_method: ticketData.payment_method || '',
        transaction_id: ticketData.transaction_id || '',
        booked_by: user?.user_id,
        station_id: stationId ? parseInt(stationId) : null,
        booking_date: new Date().toISOString(),
        travel_date: ticketData.travel_date || new Date().toISOString(),
        synced: 0,
      };
      
      // Save to local database
      await dbOperations.insert('ticket', ticket);
      
      // Update queue available seats locally
      const queue = await dbOperations.getFirstAsync('queue', { id: ticketData.queue_id });
      if (queue) {
        await dbOperations.update('queue', {
          available_seats: (queue.available_seats || 0) - 1,
          synced: 0
        }, { id: ticketData.queue_id });
      }
      
      const offline = await isOfflineMode();
      if (!offline) {
        try {
          const token = await AsyncStorage.getItem('userToken');
          const response = await fetch(`${API_BASE_URL}/api/tickets`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(ticketData)
          });
          
          if (response.ok) {
            const result = await response.json();
            await dbOperations.update('ticket', { id: result.id, synced: 1 }, { id: ticketId });
            return { success: true, ticket: result };
          }
        } catch (error) {
          console.log('Failed to sync ticket, will sync later:', error);
        }
      }
      
      // Add to sync queue
      await addToSyncQueue('ticket', ticketId, 'INSERT', ticket);
      return { success: true, ticket };
    },
  },
  
  // ==================== SYNC STATUS ====================
  
  sync: {
    // Get pending sync count
    getPendingCount: async (): Promise<number> => {
      try {
        const items = await dbOperations.getAllAsync('sync_queue');
        return items.length;
      } catch (error) {
        return 0;
      }
    },
    
    // Get sync statistics
    getStats: async () => {
      try {
        // Safely get each table's data with individual error handling
        let pendingItems = [];
        let unsyncedVehicles = [];
        let unsyncedQueues = [];
        let unsyncedTickets = [];
        let unsyncedTariffs = [];
        
        try {
          pendingItems = await dbOperations.getAllAsync('sync_queue');
        } catch (e) {
          console.log('sync_queue table not ready yet');
        }
        
        try {
          unsyncedVehicles = await dbOperations.getAllAsync('vehicle', { synced: 0 });
        } catch (e) {
          console.log('vehicle table not ready yet');
        }
        
        try {
          unsyncedQueues = await dbOperations.getAllAsync('queue', { synced: 0 });
        } catch (e) {
          console.log('queue table not ready yet');
        }
        
        try {
          unsyncedTickets = await dbOperations.getAllAsync('ticket', { synced: 0 });
        } catch (e) {
          console.log('ticket table not ready yet');
        }
        
        try {
          unsyncedTariffs = await dbOperations.getAllAsync('tariff', { synced: 0 });
        } catch (e) {
          console.log('tariff table not ready yet');
        }
        
        return {
          totalPending: pendingItems.length,
          vehicles: unsyncedVehicles.length,
          queues: unsyncedQueues.length,
          tickets: unsyncedTickets.length,
          tariffs: unsyncedTariffs.length,
        };
      } catch (error) {
        console.error('Error getting sync stats:', error);
        return {
          totalPending: 0,
          vehicles: 0,
          queues: 0,
          tickets: 0,
          tariffs: 0,
        };
      }
    },
  },
};

export default offlineFirstAPI;
