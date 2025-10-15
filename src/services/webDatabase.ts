// Web-compatible database using IndexedDB
// This is a fallback for web browsers since SQLite doesn't work on web

const DB_NAME = 'eticket_web_db';
const DB_VERSION = 2; // Incremented to add activity_log table

let db: IDBDatabase | null = null;

// Open IndexedDB
export const openWebDatabase = async (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (db) {
      resolve(db);
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(new Error('Failed to open IndexedDB'));
    };

    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onupgradeneeded = (event: any) => {
      const database = event.target.result;

      // Create object stores (tables)
      const stores = [
        'users', 'employees', 'roles', 'departments', 'queue', 
        'ticket', 'bookings', 'tariff', 'vehicle', 'source', 
        'destination', 'country', 'state', 'city', 'station', 
        'sync_queue', 'login_attempts', 'activity_log'
      ];

      stores.forEach(storeName => {
        if (!database.objectStoreNames.contains(storeName)) {
          database.createObjectStore(storeName, { keyPath: 'id', autoIncrement: true });
        }
      });
    };
  });
};

// Initialize web database
export const initWebDatabase = async () => {
  try {
    await openWebDatabase();
    console.log('IndexedDB initialized successfully');
    return true;
  } catch (error) {
    console.error('Error initializing IndexedDB:', error);
    throw error;
  }
};

// Generic operations for IndexedDB
export const webDbOperations = {
  // Get all records from a store
  getAllAsync: async (storeName: string): Promise<any[]> => {
    const database = await openWebDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  // Get single record by ID
  getFirstAsync: async (storeName: string, id: any): Promise<any> => {
    const database = await openWebDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  // Insert record
  insert: async (storeName: string, data: any): Promise<any> => {
    const database = await openWebDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.add(data);

      request.onsuccess = () => resolve({ lastInsertRowid: request.result });
      request.onerror = () => reject(request.error);
    });
  },

  // Update record
  update: async (storeName: string, data: any): Promise<any> => {
    const database = await openWebDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.put(data);

      request.onsuccess = () => resolve({ changes: 1 });
      request.onerror = () => reject(request.error);
    });
  },

  // Delete record
  delete: async (storeName: string, id: any): Promise<any> => {
    const database = await openWebDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.delete(id);

      request.onsuccess = () => resolve({ changes: 1 });
      request.onerror = () => reject(request.error);
    });
  },

  // Clear all data from a store
  clear: async (storeName: string): Promise<void> => {
    const database = await openWebDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },
};

// Clear all data
export const clearWebDatabase = async () => {
  const stores = [
    'users', 'employees', 'roles', 'departments', 'queue', 
    'ticket', 'bookings', 'tariff', 'vehicle', 'source', 
    'destination', 'country', 'state', 'city', 'station', 
    'sync_queue', 'login_attempts'
  ];

  for (const store of stores) {
    try {
      await webDbOperations.clear(store);
    } catch (error) {
      console.error(`Error clearing ${store}:`, error);
    }
  }

  console.log('IndexedDB cleared successfully');
};

export default {
  openWebDatabase,
  initWebDatabase,
  webDbOperations,
  clearWebDatabase,
};
