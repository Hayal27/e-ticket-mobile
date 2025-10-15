import { dbOperations } from './database';
import { addToSyncQueue } from './syncService';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Generate unique IDs for offline records
const generateOfflineId = (prefix: string = 'offline') => {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

// Offline Ticket Operations
export const offlineTicketAPI = {
  // Book ticket offline
  bookTicket: async (ticketData: any) => {
    try {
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
        local_id: ticketId,
      };

      await dbOperations.insert('ticket', ticket);

      // Update queue available seats
      await dbOperations.executeQuery(
        'UPDATE queue SET available_seats = available_seats - 1 WHERE id = ?',
        [ticketData.queue_id]
      );

      // Add to sync queue
      await addToSyncQueue('ticket', ticketId, 'INSERT', ticket);

      return { success: true, ticket };
    } catch (error) {
      console.error('Error booking ticket offline:', error);
      throw error;
    }
  },

  // Get tickets
  getTickets: async (filters?: any) => {
    try {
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

      if (filters?.date) {
        query += ' AND DATE(travel_date) = DATE(?)';
        params.push(filters.date);
      }

      query += ' ORDER BY created_at DESC';

      const tickets = await dbOperations.getAllAsync(query, params);
      return tickets;
    } catch (error) {
      console.error('Error getting tickets offline:', error);
      throw error;
    }
  },

  // Update ticket
  updateTicket: async (ticketId: string, updates: any) => {
    try {
      await dbOperations.update('ticket', { ...updates, synced: 0 }, 'id = ?', [ticketId]);
      
      // Add to sync queue
      await addToSyncQueue('ticket', ticketId, 'UPDATE', updates);

      return { success: true };
    } catch (error) {
      console.error('Error updating ticket offline:', error);
      throw error;
    }
  },

  // Cancel ticket
  cancelTicket: async (ticketId: string) => {
    try {
      const ticket = await dbOperations.getFirstAsync('SELECT * FROM ticket WHERE id = ?', [ticketId]);
      
      if (ticket) {
        await dbOperations.update('ticket', { status: 'cancelled', synced: 0 }, 'id = ?', [ticketId]);
        
        // Restore seat
        await dbOperations.executeQuery(
          'UPDATE queue SET available_seats = available_seats + 1 WHERE id = ?',
          [(ticket as any).queue_id]
        );

        // Add to sync queue
        await addToSyncQueue('ticket', ticketId, 'UPDATE', { status: 'cancelled' });
      }

      return { success: true };
    } catch (error) {
      console.error('Error cancelling ticket offline:', error);
      throw error;
    }
  },
};

// Offline Queue Operations
export const offlineQueueAPI = {
  // Get queues
  getQueues: async (stationId?: number) => {
    try {
      let query = 'SELECT * FROM queue WHERE 1=1';
      const params: any[] = [];

      if (stationId) {
        query += ' AND station_id = ?';
        params.push(stationId);
      }

      query += ' ORDER BY queue_position ASC';

      const queues = await dbOperations.getAllAsync(query, params);
      return queues;
    } catch (error) {
      console.error('Error getting queues offline:', error);
      throw error;
    }
  },

  // Get queue by ID
  getQueueById: async (queueId: string) => {
    try {
      const queue = await dbOperations.getFirstAsync('SELECT * FROM queue WHERE id = ?', [queueId]);
      return queue;
    } catch (error) {
      console.error('Error getting queue offline:', error);
      throw error;
    }
  },

  // Update queue
  updateQueue: async (queueId: string, updates: any) => {
    try {
      await dbOperations.update('queue', { ...updates, synced: 0 }, 'id = ?', [queueId]);
      
      // Add to sync queue
      await addToSyncQueue('queue', queueId, 'UPDATE', updates);

      return { success: true };
    } catch (error) {
      console.error('Error updating queue offline:', error);
      throw error;
    }
  },

  // Add queue
  addQueue: async (queueData: any) => {
    try {
      const queueId = generateOfflineId('queue');
      const queue = {
        id: queueId,
        ...queueData,
        synced: 0,
      };

      await dbOperations.insert('queue', queue);
      
      // Add to sync queue
      await addToSyncQueue('queue', queueId, 'INSERT', queue);

      return { success: true, queue };
    } catch (error) {
      console.error('Error adding queue offline:', error);
      throw error;
    }
  },
};

// Offline Vehicle Operations
export const offlineVehicleAPI = {
  // Get vehicles
  getVehicles: async (stationId?: number) => {
    try {
      let query = 'SELECT * FROM vehicle WHERE 1=1';
      const params: any[] = [];

      if (stationId) {
        query += ' AND station_id = ?';
        params.push(stationId);
      }

      const vehicles = await dbOperations.getAllAsync(query, params);
      return vehicles;
    } catch (error) {
      console.error('Error getting vehicles offline:', error);
      throw error;
    }
  },

  // Add vehicle
  addVehicle: async (vehicleData: any) => {
    try {
      const vehicleId = generateOfflineId('vehicle');
      const vehicle = {
        vehicle_id: vehicleId,
        ...vehicleData,
        synced: 0,
      };

      await dbOperations.insert('vehicle', vehicle);
      
      // Add to sync queue
      await addToSyncQueue('vehicle', vehicleId, 'INSERT', vehicle);

      return { success: true, vehicle };
    } catch (error) {
      console.error('Error adding vehicle offline:', error);
      throw error;
    }
  },

  // Update vehicle
  updateVehicle: async (vehicleId: string, updates: any) => {
    try {
      await dbOperations.update('vehicle', { ...updates, synced: 0 }, 'vehicle_id = ?', [vehicleId]);
      
      // Add to sync queue
      await addToSyncQueue('vehicle', vehicleId, 'UPDATE', updates);

      return { success: true };
    } catch (error) {
      console.error('Error updating vehicle offline:', error);
      throw error;
    }
  },
};

// Offline Tariff Operations
export const offlineTariffAPI = {
  // Get tariffs
  getTariffs: async () => {
    try {
      const tariffs = await dbOperations.getAllAsync('SELECT * FROM tariff WHERE status = ?', ['active']);
      return tariffs;
    } catch (error) {
      console.error('Error getting tariffs offline:', error);
      throw error;
    }
  },

  // Get tariff by route
  getTariffByRoute: async (source: string, destination: string, vehicleLevelId: number) => {
    try {
      const tariff = await dbOperations.getFirstAsync(
        'SELECT * FROM tariff WHERE source = ? AND destination = ? AND vehicle_level_id = ? AND status = ?',
        [source, destination, vehicleLevelId, 'active']
      );
      return tariff;
    } catch (error) {
      console.error('Error getting tariff offline:', error);
      throw error;
    }
  },
};

// Offline Location Operations
export const offlineLocationAPI = {
  // Get countries
  getCountries: async () => {
    try {
      const countries = await dbOperations.getAllAsync('SELECT * FROM country');
      return countries;
    } catch (error) {
      console.error('Error getting countries offline:', error);
      throw error;
    }
  },

  // Get states
  getStates: async (countryId?: number) => {
    try {
      let query = 'SELECT * FROM state';
      const params: any[] = [];

      if (countryId) {
        query += ' WHERE country_id = ?';
        params.push(countryId);
      }

      const states = await dbOperations.getAllAsync(query, params);
      return states;
    } catch (error) {
      console.error('Error getting states offline:', error);
      throw error;
    }
  },

  // Get cities
  getCities: async (zoneId?: number) => {
    try {
      let query = 'SELECT * FROM city';
      const params: any[] = [];

      if (zoneId) {
        query += ' WHERE zone_id = ?';
        params.push(zoneId);
      }

      const cities = await dbOperations.getAllAsync(query, params);
      return cities;
    } catch (error) {
      console.error('Error getting cities offline:', error);
      throw error;
    }
  },

  // Get stations
  getStations: async (townId?: number) => {
    try {
      let query = 'SELECT * FROM station';
      const params: any[] = [];

      if (townId) {
        query += ' WHERE town_id = ?';
        params.push(townId);
      }

      const stations = await dbOperations.getAllAsync(query, params);
      return stations;
    } catch (error) {
      console.error('Error getting stations offline:', error);
      throw error;
    }
  },
};

// Offline User Operations
export const offlineUserAPI = {
  // Get user by username
  getUserByUsername: async (username: string) => {
    try {
      const user = await dbOperations.getFirstAsync(
        'SELECT * FROM users WHERE user_name = ?',
        [username]
      );
      return user;
    } catch (error) {
      console.error('Error getting user offline:', error);
      throw error;
    }
  },

  // Store user data locally
  storeUserData: async (userData: any) => {
    try {
      const existingUser = await dbOperations.getFirstAsync(
        'SELECT * FROM users WHERE user_id = ?',
        [userData.user_id]
      );

      if (existingUser) {
        await dbOperations.update('users', userData, 'user_id = ?', [userData.user_id]);
      } else {
        await dbOperations.insert('users', { ...userData, synced: 1 });
      }

      return { success: true };
    } catch (error) {
      console.error('Error storing user data offline:', error);
      throw error;
    }
  },
};

export default {
  offlineTicketAPI,
  offlineQueueAPI,
  offlineVehicleAPI,
  offlineTariffAPI,
  offlineLocationAPI,
  offlineUserAPI,
};
