// TEMPORARY MOCK DATABASE - Use until native rebuild completes
// This allows the app to run without SQLite errors

export const openDatabase = async () => {
  console.log('⚠️ Using MOCK database - data will not persist');
  return null;
};

export const initDatabase = async () => {
  console.log('⚠️ MOCK database initialized - no actual database');
  return true;
};

// Mock database operations
export const dbOperations = {
  insert: async (table: string, data: Record<string, any>) => {
    console.log(`⚠️ MOCK INSERT into ${table}:`, data);
    return { insertId: Date.now() };
  },

  update: async (table: string, data: Record<string, any>, where: Record<string, any>) => {
    console.log(`⚠️ MOCK UPDATE ${table}:`, data, where);
    return { changes: 1 };
  },

  delete: async (table: string, where: Record<string, any>) => {
    console.log(`⚠️ MOCK DELETE from ${table}:`, where);
    return { changes: 1 };
  },

  deleteAll: async (table: string) => {
    console.log(`⚠️ MOCK DELETE ALL from ${table}`);
    return { changes: 0 };
  },

  markAsSynced: async (table: string, id: any, idColumn: string = 'id') => {
    console.log(`⚠️ MOCK MARK SYNCED ${table}:`, id);
  },

  getFirstAsync: async (table: string, where?: Record<string, any>) => {
    console.log(`⚠️ MOCK GET FIRST from ${table}:`, where);
    return null;
  },

  getAllAsync: async (table: string, where?: Record<string, any>) => {
    console.log(`⚠️ MOCK GET ALL from ${table}:`, where);
    return [];
  },

  getUnsyncedRecords: async (table: string) => {
    console.log(`⚠️ MOCK GET UNSYNCED from ${table}`);
    return [];
  },

  clearAllData: async () => {
    console.log('⚠️ MOCK CLEAR ALL DATA');
  },
};

export default { openDatabase, initDatabase, dbOperations };
