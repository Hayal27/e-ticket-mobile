import { Platform } from 'react-native';

const DB_NAME = 'eticket.db';

// Dynamically import SQLite only on native platforms
let SQLite: any = null;
if (Platform.OS !== 'web') {
  try {
    SQLite = require('expo-sqlite');
    console.log('✅ expo-sqlite loaded successfully');
  } catch (error) {
    console.error('❌ Failed to load expo-sqlite:', error);
    console.warn('⚠️ App will run without database - data will not persist');
  }
}

// Database instance cache
let dbInstance: any = null;
let isInitialized = false;
let useLegacyAPI = false; // Flag to force legacy API usage

// Open database
export const openDatabase = async () => {
  if (Platform.OS === 'web') {
    // For web, use IndexedDB instead
    const { openWebDatabase } = await import('./webDatabase');
    return await openWebDatabase();
  }
  
  // If SQLite is not available, return null (app will work without persistence)
  if (!SQLite) {
    console.warn('⚠️ SQLite not available - returning null database');
    return null;
  }
  
  // Return cached instance if available
  if (dbInstance) {
    return dbInstance;
  }
  
  try {
    console.log('Opening database:', DB_NAME);
    
    // If we've already determined async API doesn't work, skip it
    if (!useLegacyAPI) {
      // Try the new async API first
      try {
        dbInstance = await SQLite.openDatabaseAsync(DB_NAME);
        if (dbInstance) {
          console.log('Database opened successfully with async API');
          return dbInstance;
        }
      } catch (asyncError) {
        console.warn('Async API failed, trying legacy API:', asyncError);
        useLegacyAPI = true; // Remember to use legacy API next time
        dbInstance = null; // Clear the failed instance
      }
    }
    
    // Fallback to legacy synchronous API if async fails or is disabled
    if (SQLite.openDatabase) {
      dbInstance = SQLite.openDatabase(DB_NAME);
      console.log('Database opened successfully with legacy API');
      return dbInstance;
    }
    
    console.warn('⚠️ No SQLite API available - app will work without persistence');
    return null;
  } catch (error) {
    console.error('Error opening database:', error);
    return null; // Return null instead of throwing
  }
};

// Initialize database with schema
export const initDatabase = async () => {
  // For web, use IndexedDB
  if (Platform.OS === 'web') {
    const { initWebDatabase } = await import('./webDatabase');
    return await initWebDatabase();
  }

  try {
    const db = await openDatabase();
    
    // If database is null (SQLite not available), skip initialization
    if (!db) {
      console.warn('⚠️ Database not available - skipping initialization');
      isInitialized = true; // Mark as initialized to prevent repeated attempts
      return true;
    }
    
    // For Android, we need to execute statements one by one
    // execAsync with multi-statement SQL causes issues in Expo SDK 54
    
    // Enable WAL mode
    try {
      if (typeof db.runAsync === 'function') {
        await db.runAsync('PRAGMA journal_mode = WAL;');
      } else {
        // Legacy API doesn't need explicit WAL mode setting
        console.log('Using legacy API, skipping WAL mode');
      }
    } catch (err) {
      console.warn('Could not set WAL mode:', err);
    }
    
    // Create tables one by one
    const tables = [
      // Users table
      `CREATE TABLE IF NOT EXISTS users (
        user_id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_name TEXT NOT NULL,
        password TEXT,
        role_id INTEGER,
        status TEXT DEFAULT '1',
        department_id INTEGER,
        employee_id INTEGER,
        failed_attempts INTEGER DEFAULT 0,
        lock_until TEXT,
        online_flag INTEGER DEFAULT 0,
        synced INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );`,
      
      // Employees table
      `CREATE TABLE IF NOT EXISTS employees (
        employee_id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        fname TEXT,
        lname TEXT,
        email TEXT,
        phone TEXT,
        sex TEXT,
        department_id INTEGER,
        role_id INTEGER,
        status TEXT DEFAULT '1',
        synced INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );`,
      
      // Roles table
      `CREATE TABLE IF NOT EXISTS roles (
        role_id INTEGER PRIMARY KEY AUTOINCREMENT,
        role_name TEXT NOT NULL,
        status INTEGER DEFAULT 1,
        synced INTEGER DEFAULT 0
      );`,
      
      // Departments table
      `CREATE TABLE IF NOT EXISTS departments (
        department_id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );`,
      
      // Queue table
      `CREATE TABLE IF NOT EXISTS queue (
        id TEXT PRIMARY KEY,
        vehicle_id TEXT NOT NULL,
        queue_position INTEGER,
        station_id INTEGER,
        destination_id INTEGER,
        departure_time TEXT,
        arrival_time TEXT,
        status TEXT DEFAULT 'waiting',
        plate_no TEXT,
        vehicle_level TEXT,
        seat_capacity INTEGER,
        available_seats INTEGER,
        price REAL,
        source TEXT,
        destination TEXT,
        synced INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );`,
      
      // Ticket table
      `CREATE TABLE IF NOT EXISTS ticket (
        id TEXT PRIMARY KEY,
        queue_id TEXT NOT NULL,
        passenger_name TEXT NOT NULL,
        passenger_phone TEXT,
        passenger_email TEXT,
        seat_number INTEGER,
        price REAL NOT NULL,
        status TEXT DEFAULT 'booked',
        payment_status TEXT DEFAULT 'pending',
        payment_method TEXT,
        transaction_id TEXT,
        booked_by INTEGER,
        station_id INTEGER,
        booking_date TEXT DEFAULT CURRENT_TIMESTAMP,
        travel_date TEXT,
        synced INTEGER DEFAULT 0,
        local_id TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (queue_id) REFERENCES queue(id)
      );`,
      
      // Bookings table
      `CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        internal_booking_id TEXT NOT NULL,
        queue_id INTEGER NOT NULL,
        user_id INTEGER,
        passenger_name TEXT NOT NULL,
        amount REAL NOT NULL,
        currency TEXT NOT NULL,
        status TEXT DEFAULT 'pending_payment',
        is_mass_booking INTEGER DEFAULT 0,
        ticket_count INTEGER DEFAULT 1,
        synced INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );`,
      
      // Tariff table
      `CREATE TABLE IF NOT EXISTS tariff (
        id TEXT PRIMARY KEY,
        source TEXT,
        destination TEXT,
        vehicle_level_id INTEGER,
        price REAL,
        distance REAL,
        duration TEXT,
        status TEXT DEFAULT 'active',
        synced INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );`,
      
      // Vehicle table
      `CREATE TABLE IF NOT EXISTS vehicle (
        vehicle_id TEXT PRIMARY KEY,
        plate_no TEXT NOT NULL,
        vehicle_level_id INTEGER,
        seat_capacity INTEGER,
        status TEXT DEFAULT 'active',
        station_id INTEGER,
        driver_name TEXT,
        driver_phone TEXT,
        synced INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );`,
      
      // Source table
      `CREATE TABLE IF NOT EXISTS source (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        country_id INTEGER,
        state_id INTEGER,
        zone_id INTEGER,
        city_id INTEGER,
        town_id INTEGER,
        station_id INTEGER,
        name TEXT,
        synced INTEGER DEFAULT 0
      );`,
      
      // Destination table
      `CREATE TABLE IF NOT EXISTS destination (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        country_id INTEGER,
        state_id INTEGER,
        zone_id INTEGER,
        city_id INTEGER,
        town_id INTEGER,
        station_id INTEGER,
        name TEXT,
        synced INTEGER DEFAULT 0
      );`,
      
      // Country table
      `CREATE TABLE IF NOT EXISTS country (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );`,
      
      // State table
      `CREATE TABLE IF NOT EXISTS state (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        country_id INTEGER NOT NULL,
        synced INTEGER DEFAULT 0
      );`,
      
      // City table
      `CREATE TABLE IF NOT EXISTS city (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        zone_id INTEGER NOT NULL,
        synced INTEGER DEFAULT 0
      );`,
      
      // Station table
      `CREATE TABLE IF NOT EXISTS station (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        town_id INTEGER NOT NULL,
        synced INTEGER DEFAULT 0
      );`,
      
      // Sync queue table
      `CREATE TABLE IF NOT EXISTS sync_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        table_name TEXT NOT NULL,
        record_id TEXT NOT NULL,
        operation TEXT NOT NULL,
        data TEXT NOT NULL,
        retry_count INTEGER DEFAULT 0,
        last_error TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );`,
      
      // Login attempts table
      `CREATE TABLE IF NOT EXISTS login_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        attempt_time TEXT DEFAULT CURRENT_TIMESTAMP,
        success INTEGER DEFAULT 0,
        ip_address TEXT,
        browser TEXT,
        location TEXT,
        synced INTEGER DEFAULT 0
      );`,
      
      // Activity log table
      `CREATE TABLE IF NOT EXISTS activity_log (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        user_name TEXT NOT NULL,
        action_type TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        entity_name TEXT,
        description TEXT NOT NULL,
        details TEXT,
        timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
        synced INTEGER DEFAULT 0,
        sync_timestamp TEXT,
        status TEXT DEFAULT 'pending'
      );`
    ];
    
    // Execute each CREATE TABLE statement individually
    // Try async API first, but fall back to legacy if it fails
    let asyncAPIWorked = false;
    
    if (typeof db.runAsync === 'function' && !useLegacyAPI) {
      try {
        // Test if async API actually works by trying the first table
        await db.runAsync(tables[0]);
        asyncAPIWorked = true;
        console.log('Async API working, using it for remaining tables');
        
        // Continue with remaining tables
        for (let i = 1; i < tables.length; i++) {
          try {
            await db.runAsync(tables[i]);
          } catch (err) {
            console.error('Error creating table with async API:', err);
          }
        }
      } catch (err) {
        console.warn('Async API failed during table creation, switching to legacy API:', err);
        asyncAPIWorked = false;
        useLegacyAPI = true; // Force legacy API for future operations
        
        // Close the broken async database and reopen with legacy
        dbInstance = null;
        const legacyDb = await openDatabase(); // This will now use legacy API
        
        // Use the legacy database for table creation
        await new Promise<void>((resolve, reject) => {
          legacyDb.transaction((tx: any) => {
            for (const tableSQL of tables) {
              tx.executeSql(
                tableSQL,
                [],
                () => {}, // Success callback
                (_: any, error: any) => {
                  console.error('Error creating table with legacy API:', error);
                  return false; // Continue with other statements
                }
              );
            }
          }, reject, resolve);
        });
        
        asyncAPIWorked = true; // Mark as handled
      }
    }
    
    // If async API didn't work or doesn't exist, use legacy API
    if (!asyncAPIWorked) {
      console.log('Using legacy transaction API for table creation');
      await new Promise<void>((resolve, reject) => {
        db.transaction((tx: any) => {
          for (const tableSQL of tables) {
            tx.executeSql(
              tableSQL,
              [],
              () => {}, // Success callback
              (_: any, error: any) => {
                console.error('Error creating table with legacy API:', error);
                return false; // Continue with other statements
              }
            );
          }
        }, reject, resolve);
      });
    }
    
    isInitialized = true;
    console.log('Database initialized successfully');
    return true;
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  }
};

// Generic database operations
export const dbOperations = {
  // Insert operation
  insert: async (table: string, data: Record<string, any>) => {
    const db = await openDatabase();
    
    // If database is null, return mock result
    if (!db) {
      console.warn(`⚠️ Skipping insert into ${table} - database not available`);
      return { insertId: Date.now() };
    }
    
    const columns = Object.keys(data).join(', ');
    const placeholders = Object.keys(data).map(() => '?').join(', ');
    const values = Object.values(data);
    const sql = `INSERT INTO ${table} (${columns}) VALUES (${placeholders})`;
    
    try {
      // Check if async API is available
      if (typeof db.runAsync === 'function') {
        const result = await db.runAsync(sql, values);
        console.log(`Successfully inserted into ${table}`);
        return result;
      } else {
        // Use legacy transaction API
        return await new Promise((resolve, reject) => {
          db.transaction((tx: any) => {
            tx.executeSql(
              sql,
              values,
              (_: any, result: any) => {
                console.log(`Successfully inserted into ${table}`);
                resolve(result);
              },
              (_: any, error: any) => {
                console.error(`Error inserting into ${table}:`, error);
                reject(error);
                return false;
              }
            );
          });
        });
      }
    } catch (error) {
      console.error(`Error inserting into ${table}:`, error);
      throw error;
    }
  },

  // Update operation
  update: async (table: string, data: Record<string, any>, where: Record<string, any>) => {
    const db = await openDatabase();
    
    // If database is null, return mock result
    if (!db) {
      console.warn(`⚠️ Skipping update ${table} - database not available`);
      return { changes: 1 };
    }
    const setClause = Object.keys(data).map(key => `${key} = ?`).join(', ');
    const whereClause = Object.keys(where).map(key => `${key} = ?`).join(' AND ');
    const values = [...Object.values(data), ...Object.values(where)];
    const sql = `UPDATE ${table} SET ${setClause} WHERE ${whereClause}`;
    
    try {
      if (typeof db.runAsync === 'function') {
        const result = await db.runAsync(sql, values);
        console.log(`Successfully updated ${table}`);
        return result;
      } else {
        return await new Promise((resolve, reject) => {
          db.transaction((tx: any) => {
            tx.executeSql(
              sql,
              values,
              (_: any, result: any) => {
                console.log(`Successfully updated ${table}`);
                resolve(result);
              },
              (_: any, error: any) => {
                console.error(`Error updating ${table}:`, error);
                reject(error);
                return false;
              }
            );
          });
        });
      }
    } catch (error) {
      console.error(`Error updating ${table}:`, error);
      throw error;
    }
  },

  // Delete operation
  delete: async (table: string, where: Record<string, any>) => {
    const db = await openDatabase();
    
    // If database is null, return mock result
    if (!db) {
      console.warn(`⚠️ Skipping delete from ${table} - database not available`);
      return { changes: 0 };
    }
    const whereClause = Object.keys(where).map(key => `${key} = ?`).join(' AND ');
    const values = Object.values(where);
    const sql = `DELETE FROM ${table} WHERE ${whereClause}`;
    
    try {
      if (typeof db.runAsync === 'function') {
        const result = await db.runAsync(sql, values);
        console.log(`Successfully deleted from ${table}`);
        return result;
      } else {
        return await new Promise((resolve, reject) => {
          db.transaction((tx: any) => {
            tx.executeSql(
              sql,
              values,
              (_: any, result: any) => {
                console.log(`Successfully deleted from ${table}`);
                resolve(result);
              },
              (_: any, error: any) => {
                console.error(`Error deleting from ${table}:`, error);
                reject(error);
                return false;
              }
            );
          });
        });
      }
    } catch (error) {
      console.error(`Error deleting from ${table}:`, error);
      throw error;
    }
  },

  // Mark as synced
  markAsSynced: async (table: string, id: any, idColumn: string = 'id') => {
    const db = await openDatabase();
    
    // If database is null, skip
    if (!db) {
      console.warn(`⚠️ Skipping markAsSynced ${table} - database not available`);
      return;
    }
    const sql = `UPDATE ${table} SET synced = 1, updated_at = CURRENT_TIMESTAMP WHERE ${idColumn} = ?`;
    
    try {
      if (typeof db.runAsync === 'function') {
        await db.runAsync(sql, [id]);
      } else {
        await new Promise((resolve, reject) => {
          db.transaction((tx: any) => {
            tx.executeSql(
              sql,
              [id],
              (_: any, result: any) => {
                console.log(`Marked ${table} record as synced`);
                resolve(result);
              },
              (_: any, error: any) => {
                console.error(`Error marking ${table} as synced:`, error);
                reject(error);
                return false;
              }
            );
          });
        });
      }
      console.log(`Marked ${table} record as synced`);
    } catch (error) {
      console.error(`Error marking ${table} as synced:`, error);
      throw error;
    }
  },

  // Get first record matching query
  getFirstAsync: async (table: string, where?: Record<string, any>) => {
    try {
      const db = await openDatabase();
      let query = `SELECT * FROM ${table}`;
      let values: any[] = [];
      
      if (where) {
        const whereClause = Object.keys(where).map(key => `${key} = ?`).join(' AND ');
        query += ` WHERE ${whereClause}`;
        values = Object.values(where);
      }
      
      query += ' LIMIT 1';
      
      // Ensure database is initialized
      if (!isInitialized) {
        await initDatabase();
      }
      
      // Check if async API is available
      if (typeof db.getFirstAsync === 'function') {
        try {
          const result = await db.getFirstAsync(query, values);
          return result || null;
        } catch (error: any) {
          // Table doesn't exist yet, return null silently
          if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
            return null;
          }
          throw error;
        }
      } else if (typeof db.getAllAsync === 'function') {
        try {
          const rows = await db.getAllAsync(query, values);
          return rows && rows.length > 0 ? rows[0] : null;
        } catch (error: any) {
          // Table doesn't exist yet, return null silently
          if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
            return null;
          }
          throw error;
        }
      } else {
        // Use legacy transaction API
        return await new Promise((resolve, reject) => {
          try {
            db.transaction((tx: any) => {
              tx.executeSql(
                query,
                values,
                (_: any, result: any) => {
                  const row = result.rows.length > 0 ? result.rows.item(0) : null;
                  resolve(row);
                },
                (_: any, error: any) => {
                  // Table doesn't exist yet, return null silently
                  if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
                    resolve(null);
                  } else {
                    console.error(`Error getting first record from ${table}:`, error);
                    reject(error);
                  }
                  return false;
                }
              );
            }, (error: any) => {
              // Transaction error - table doesn't exist
              if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
                resolve(null);
              } else {
                reject(error);
              }
            });
          } catch (error: any) {
            // Catch synchronous errors from transaction creation
            if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
              resolve(null);
            } else {
              reject(error);
            }
          }
        });
      }
    } catch (error: any) {
      // Silently return null if table doesn't exist
      if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
        return null;
      }
      console.error(`Error getting first record from ${table}:`, error);
      return null; // Return null instead of throwing to allow app to continue
    }
  },

  // Get all records matching query
  getAllAsync: async (table: string, where?: Record<string, any>) => {
    try {
      // Ensure database is initialized
      if (!isInitialized) {
        await initDatabase();
      }
      
      const db = await openDatabase();
      let query = `SELECT * FROM ${table}`;
      let values: any[] = [];
      
      if (where) {
        const whereClause = Object.keys(where).map(key => `${key} = ?`).join(' AND ');
        query += ` WHERE ${whereClause}`;
        values = Object.values(where);
      }
      
      // Check if async API is available
      if (typeof db.getAllAsync === 'function') {
        try {
          const result = await db.getAllAsync(query, values);
          return result || [];
        } catch (error: any) {
          // Table doesn't exist yet, return empty array silently
          if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
            return [];
          }
          throw error;
        }
      } else {
        // Use legacy transaction API
        return await new Promise((resolve, reject) => {
          try {
            db.transaction((tx: any) => {
              tx.executeSql(
                query,
                values,
                (_: any, result: any) => {
                  const rows = [];
                  for (let i = 0; i < result.rows.length; i++) {
                    rows.push(result.rows.item(i));
                  }
                  resolve(rows);
                },
                (_: any, error: any) => {
                  // Table doesn't exist yet, return empty array silently
                  if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
                    resolve([]);
                  } else {
                    console.error(`Error getting records from ${table}:`, error);
                    reject(error);
                  }
                  return false;
                }
              );
            }, (error: any) => {
              // Transaction error - table doesn't exist
              if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
                resolve([]);
              } else {
                reject(error);
              }
            });
          } catch (error: any) {
            // Catch synchronous errors from transaction creation
            if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
              resolve([]);
            } else {
              reject(error);
            }
          }
        });
      }
    } catch (error: any) {
      // Silently return empty array if table doesn't exist
      if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
        return [];
      }
      console.error(`Error getting records from ${table}:`, error);
      return []; // Return empty array instead of throwing
    }
  },

  // Get unsynced records
  getUnsyncedRecords: async (table: string) => {
    try {
      const db = await openDatabase();
      const query = `SELECT * FROM ${table} WHERE synced = 0`;
      
      if (typeof db.getAllAsync === 'function') {
        try {
          const result = await db.getAllAsync(query);
          console.log(`Got unsynced records from ${table}`);
          return result || [];
        } catch (error: any) {
          // Table doesn't exist yet, return empty array silently
          if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
            return [];
          }
          throw error;
        }
      } else {
        return await new Promise((resolve, reject) => {
          try {
            db.transaction((tx: any) => {
              tx.executeSql(
                query,
                [],
                (_: any, result: any) => {
                  const rows = [];
                  for (let i = 0; i < result.rows.length; i++) {
                    rows.push(result.rows.item(i));
                  }
                  console.log(`Got unsynced records from ${table}`);
                  resolve(rows);
                },
                (_: any, error: any) => {
                  // Table doesn't exist yet, return empty array silently
                  if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
                    resolve([]);
                  } else {
                    console.error(`Error getting unsynced records from ${table}:`, error);
                    reject(error);
                  }
                  return false;
                }
              );
            }, (error: any) => {
              // Transaction error - table doesn't exist
              if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
                resolve([]);
              } else {
                reject(error);
              }
            });
          } catch (error: any) {
            // Catch synchronous errors from transaction creation
            if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
              resolve([]);
            } else {
              reject(error);
            }
          }
        });
      }
    } catch (error: any) {
      // Silently return empty array if table doesn't exist
      if (error.name === 'NotFoundError' || error.message?.includes('not found')) {
        return [];
      }
      console.error(`Error getting unsynced records from ${table}:`, error);
      return []; // Return empty array instead of throwing
    }
  },

  // Delete all records from a table
  deleteAll: async (table: string) => {
    const db = await openDatabase();
    
    // If database is null, skip
    if (!db) {
      console.warn(`⚠️ Skipping deleteAll ${table} - database not available`);
      return;
    }
    const sql = `DELETE FROM ${table}`;
    
    try {
      if (typeof db.runAsync === 'function') {
        await db.runAsync(sql);
      } else {
        await new Promise((resolve, reject) => {
          db.transaction((tx: any) => {
            tx.executeSql(
              sql,
              [],
              (_: any, result: any) => {
                console.log(`Cleared all records from ${table}`);
                resolve(result);
              },
              (_: any, error: any) => {
                console.error(`Error clearing ${table}:`, error);
                reject(error);
                return false;
              }
            );
          });
        });
      }
      console.log(`Cleared all records from ${table}`);
    } catch (error) {
      console.error(`Error clearing ${table}:`, error);
      throw error;
    }
  },

  // Clear all data (for testing/reset)
  clearAllData: async () => {
    const db = await openDatabase();
    
    // If database is null, skip
    if (!db) {
      console.warn('⚠️ Skipping clearAllData - database not available');
      return;
    }
    const tables = [
      'users', 'employees', 'roles', 'departments', 'queue', 'ticket',
      'bookings', 'tariff', 'vehicle', 'source', 'destination',
      'country', 'state', 'city', 'station', 'sync_queue', 'login_attempts'
    ];
    
    try {
      if (typeof db.runAsync === 'function') {
        for (const table of tables) {
          await db.runAsync(`DELETE FROM ${table};`);
        }
      } else {
        await new Promise((resolve, reject) => {
          db.transaction((tx: any) => {
            for (const table of tables) {
              tx.executeSql(
                `DELETE FROM ${table};`,
                [],
                () => {},
                (_: any, error: any) => {
                  console.error(`Error clearing ${table}:`, error);
                  return false;
                }
              );
            }
          }, reject, resolve);
        });
      }
      console.log('All data cleared');
    } catch (error) {
      console.error('Error clearing data:', error);
      throw error;
    }
  },
};

export default { openDatabase, initDatabase, dbOperations };
