import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  offlineTicketAPI,
  offlineQueueAPI,
  offlineVehicleAPI,
  offlineTariffAPI,
  offlineLocationAPI,
} from './offlineApi';

// API Configuration
const API_BASE_URL = 'https://station.backend.wingtechai.com'; // Production backend URL

// API endpoints
export const API_ENDPOINTS = {
  LOGIN: '/login',
  LOGOUT: '/logout',
  BOOK_TICKET: '/api/tickets/book',
  GET_TICKETS: '/api/tickets',
  GET_ROUTES: '/api/routes',
  GET_VEHICLES: '/api/vehicles',
  GET_QUEUES: '/api/queue',
  GET_TARIFFS: '/api/tariff',
};

// HTTP methods
type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

interface ApiRequestOptions {
  method?: HttpMethod;
  headers?: Record<string, string>;
  body?: any;
  useOffline?: boolean;
}

// Check if offline mode is enabled
const isOfflineMode = async (): Promise<boolean> => {
  try {
    const mode = await AsyncStorage.getItem('offlineMode');
    return mode === 'true';
  } catch (error) {
    return false;
  }
};

// Generic API request function
export const apiRequest = async <T>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<T> => {
  const { method = 'GET', headers = {}, body } = options;

  const config: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...headers,
    },
  };

  if (body && method !== 'GET') {
    config.body = JSON.stringify(body);
  }

  try {
    console.log(`🌐 API Request: ${method} ${API_BASE_URL}${endpoint}`);
    console.log('Request body:', body);
    
    // Create a timeout promise
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Request timeout after 10 seconds')), 10000)
    );
    
    // Race between fetch and timeout
    const response = await Promise.race([
      fetch(`${API_BASE_URL}${endpoint}`, config),
      timeoutPromise
    ]) as Response;
    
    console.log(`✅ Response status: ${response.status}`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error(`❌ API request failed for ${endpoint}:`, error);
    console.error('Error details:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      name: error instanceof Error ? error.name : 'Error',
      url: `${API_BASE_URL}${endpoint}`
    });
    throw error;
  }
};

// Authentication API
export const authAPI = {
  login: async (email: string, password: string) => {
    // Login always uses online mode for credential validation
    return apiRequest(API_ENDPOINTS.LOGIN, {
      method: 'POST',
      body: { user_name: email, pass: password },
    });
  },

  logout: async (userId: number) => {
    return apiRequest(`${API_ENDPOINTS.LOGOUT}/${userId}`, {
      method: 'PUT',
    });
  },
};

// Ticket API
export const ticketAPI = {
  bookTicket: async (bookingData: any) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineTicketAPI.bookTicket(bookingData);
    }
    
    return apiRequest(API_ENDPOINTS.BOOK_TICKET, {
      method: 'POST',
      body: bookingData,
    });
  },

  getTickets: async (filters?: any) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineTicketAPI.getTickets(filters);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest(API_ENDPOINTS.GET_TICKETS, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  },

  updateTicket: async (ticketId: string, updates: any) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineTicketAPI.updateTicket(ticketId, updates);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest(`${API_ENDPOINTS.GET_TICKETS}/${ticketId}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
      body: updates,
    });
  },

  cancelTicket: async (ticketId: string) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineTicketAPI.cancelTicket(ticketId);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest(`${API_ENDPOINTS.GET_TICKETS}/${ticketId}/cancel`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  },
};

// Queues API
export const queueAPI = {
  getQueues: async (stationId?: number) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineQueueAPI.getQueues(stationId);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    const endpoint = stationId 
      ? `${API_ENDPOINTS.GET_QUEUES}/station/${stationId}`
      : API_ENDPOINTS.GET_QUEUES;
    
    return apiRequest(endpoint, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  },

  getQueueById: async (queueId: string) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineQueueAPI.getQueueById(queueId);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest(`${API_ENDPOINTS.GET_QUEUES}/${queueId}`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  },

  updateQueue: async (queueId: string, updates: any) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineQueueAPI.updateQueue(queueId, updates);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest(`${API_ENDPOINTS.GET_QUEUES}/${queueId}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
      body: updates,
    });
  },

  addQueue: async (queueData: any) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineQueueAPI.addQueue(queueData);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest(API_ENDPOINTS.GET_QUEUES, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
      body: queueData,
    });
  },
};

// Vehicles API
export const vehicleAPI = {
  getVehicles: async (stationId?: number) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineVehicleAPI.getVehicles(stationId);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    const endpoint = stationId 
      ? `${API_ENDPOINTS.GET_VEHICLES}/station/${stationId}`
      : API_ENDPOINTS.GET_VEHICLES;
    
    return apiRequest(endpoint, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  },

  addVehicle: async (vehicleData: any) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineVehicleAPI.addVehicle(vehicleData);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest(API_ENDPOINTS.GET_VEHICLES, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
      body: vehicleData,
    });
  },

  updateVehicle: async (vehicleId: string, updates: any) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineVehicleAPI.updateVehicle(vehicleId, updates);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest(`${API_ENDPOINTS.GET_VEHICLES}/${vehicleId}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
      body: updates,
    });
  },
};

// Tariff API
export const tariffAPI = {
  getTariffs: async () => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineTariffAPI.getTariffs();
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest(API_ENDPOINTS.GET_TARIFFS, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  },

  getTariffByRoute: async (source: string, destination: string, vehicleLevelId: number) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineTariffAPI.getTariffByRoute(source, destination, vehicleLevelId);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest(`${API_ENDPOINTS.GET_TARIFFS}/route`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
      body: { source, destination, vehicle_level_id: vehicleLevelId },
    });
  },
};

// Location API
export const locationAPI = {
  getCountries: async () => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineLocationAPI.getCountries();
    }
    
    const token = await AsyncStorage.getItem('userToken');
    return apiRequest('/api/locations/countries', {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  },

  getStates: async (countryId?: number) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineLocationAPI.getStates(countryId);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    const endpoint = countryId 
      ? `/api/locations/states?country_id=${countryId}`
      : '/api/locations/states';
    
    return apiRequest(endpoint, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  },

  getCities: async (zoneId?: number) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineLocationAPI.getCities(zoneId);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    const endpoint = zoneId 
      ? `/api/locations/cities?zone_id=${zoneId}`
      : '/api/locations/cities';
    
    return apiRequest(endpoint, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  },

  getStations: async (townId?: number) => {
    const offline = await isOfflineMode();
    
    if (offline) {
      return offlineLocationAPI.getStations(townId);
    }
    
    const token = await AsyncStorage.getItem('userToken');
    const endpoint = townId 
      ? `/api/locations/stations?town_id=${townId}`
      : '/api/locations/stations';
    
    return apiRequest(endpoint, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  },
};