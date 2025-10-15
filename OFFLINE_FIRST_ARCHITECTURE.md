# Offline-First Architecture Documentation

## 🎯 Overview

The E-Ticket mobile app implements a **comprehensive offline-first architecture** that allows users to work entirely offline after initial login, then sync their daily activities when they go online.

---

## 📋 Architecture Principles

### **1. Login Online, Work Offline**
- ✅ User logs in using **remote API** (requires internet)
- ✅ After login, **all operations are local** (no internet needed)
- ✅ Data stored in **local SQLite database**
- ✅ User can toggle between **OFFLINE** and **ONLINE** modes
- ✅ When online, user can **sync/migrate** data to remote database

### **2. Data Flow**

```
┌─────────────────────────────────────────────────────────────┐
│                    INITIAL LOGIN (ONLINE)                   │
│  User → Remote API → Authentication → Download Initial Data │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                  OFFLINE MODE (DEFAULT)                     │
│  All Operations → Local SQLite → Sync Queue                │
│  • Add Vehicles                                             │
│  • Create Queues                                            │
│  • Book Tickets                                             │
│  • Manage Tariffs                                           │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              SYNC TO SERVER (USER INITIATED)                │
│  Sync Button → Upload Pending Data → Remote Database       │
│  • Vehicles → POST /api/vehicles                            │
│  • Queues → POST /api/queue                                 │
│  • Tickets → POST /api/tickets                              │
│  • Tariffs → POST /api/tariffs                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 🏗️ Components

### **1. Offline-First API (`offlineFirstApi.ts`)**

Centralized API wrapper that handles all data operations with automatic offline/online detection.

#### **Key Features:**
- ✅ **Automatic mode detection** - Checks if user is in offline mode
- ✅ **Local-first storage** - Always saves to SQLite first
- ✅ **Opportunistic sync** - Tries to sync immediately when online
- ✅ **Fallback to local** - Uses local data if server fails
- ✅ **Sync queue management** - Tracks pending operations

#### **API Methods:**

```typescript
// Vehicles
offlineFirstAPI.vehicles.getAll()      // Get all vehicles
offlineFirstAPI.vehicles.add(data)     // Add vehicle
offlineFirstAPI.vehicles.update(id, data) // Update vehicle

// Queues
offlineFirstAPI.queues.getAll(filters) // Get queues
offlineFirstAPI.queues.add(data)       // Add queue

// Tariffs
offlineFirstAPI.tariffs.getAll(filters) // Get tariffs
offlineFirstAPI.tariffs.add(data)       // Add tariff

// Tickets
offlineFirstAPI.tickets.getAll(filters) // Get tickets
offlineFirstAPI.tickets.book(data)      // Book ticket

// Sync Status
offlineFirstAPI.sync.getPendingCount()  // Get pending items count
offlineFirstAPI.sync.getStats()         // Get detailed sync stats
```

---

### **2. Offline Mode Toggle Component (`OfflineModeToggle.tsx`)**

UI component for managing offline/online mode and syncing data.

#### **Features:**
- ✅ **Mode Toggle** - Switch between OFFLINE/ONLINE
- ✅ **Network Indicator** - Shows WiFi connection status
- ✅ **Sync Button** - Manual sync with pending count badge
- ✅ **Sync Statistics** - Shows breakdown by entity type
- ✅ **Auto-refresh** - Updates status every 5 seconds

#### **Visual Indicators:**

```
┌────────────────────────────────────────┐
│  [OFFLINE 🔴]  [📶]  [🔄 12]          │
│   Mode Toggle   WiFi   Sync Button     │
└────────────────────────────────────────┘

OFFLINE Mode: Orange button
ONLINE Mode: Green button
WiFi Connected: Green indicator
WiFi Disconnected: Red indicator
Pending Items: Badge with count
```

---

### **3. Sync Service (`syncService.ts`)**

Background service for syncing local data to remote server.

#### **Functions:**

```typescript
// Add operation to sync queue
addToSyncQueue(table, recordId, operation, data)

// Get pending items
getPendingSyncItems()

// Sync all pending items
syncAllPendingData()

// Download data from server
downloadDataFromServer(table, endpoint)

// Initial sync after login
initialDataSync(stationId)

// Auto-sync (periodic)
startAutoSync(intervalMinutes)
stopAutoSync()
```

---

## 🔄 Workflow Examples

### **Example 1: User Books a Ticket (Offline)**

```typescript
// 1. User fills booking form
const ticketData = {
  queue_id: 'queue_123',
  passenger_name: 'John Doe',
  seat_number: 'A12',
  price: 150,
};

// 2. Call offline-first API
const result = await offlineFirstAPI.tickets.book(ticketData);

// 3. What happens:
// ✅ Ticket saved to local SQLite database
// ✅ Queue seats updated locally
// ✅ Operation added to sync queue
// ✅ User gets immediate confirmation
// ⏳ Data will sync when user goes online

// 4. Result
console.log(result);
// { success: true, ticket: { id: 'offline_ticket_123', ... } }
```

### **Example 2: User Adds a Vehicle (Offline)**

```typescript
// 1. User fills vehicle form
const vehicleData = {
  plateNo: 'AA-12345',
  plateRegion: 'AA',
  vehicle_level: '3',
  seat_capacity: 45,
  carType: 'Bus',
  carOwner: 'Transport Co.',
};

// 2. Call offline-first API
const result = await offlineFirstAPI.vehicles.add(vehicleData);

// 3. What happens:
// ✅ Vehicle saved to local database with offline ID
// ✅ Added to sync queue
// ✅ User can immediately see it in vehicle list
// ⏳ Will get server ID after sync

// 4. Result
console.log(result);
// { success: true, vehicle: { id: 'offline_vehicle_456', ... } }
```

### **Example 3: User Syncs Data (Online)**

```typescript
// 1. User clicks sync button
const result = await syncAllPendingData();

// 2. What happens:
// ✅ Gets all pending items from sync queue
// ✅ Sends each item to appropriate API endpoint
// ✅ Updates local records with server IDs
// ✅ Marks items as synced
// ✅ Removes from sync queue

// 3. Result
console.log(result);
// {
//   success: true,
//   synced: 15,
//   failed: 0,
// }
```

---

## 📊 Database Schema

### **Sync Queue Table**

```sql
CREATE TABLE sync_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  operation TEXT NOT NULL, -- 'INSERT', 'UPDATE', 'DELETE'
  data TEXT NOT NULL,      -- JSON string
  retry_count INTEGER DEFAULT 0,
  last_error TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
```

### **Entity Tables (with sync flag)**

All entity tables have:
- `synced INTEGER DEFAULT 0` - 0 = not synced, 1 = synced
- `created_at TEXT` - Timestamp
- `updated_at TEXT` - Timestamp

---

## 🎮 User Interface Integration

### **Add to HomeScreen**

```typescript
import OfflineModeToggle from '../components/OfflineModeToggle';

// In HomeScreen header
<View style={styles.header}>
  <Text style={styles.title}>E-Ticket</Text>
  <OfflineModeToggle />
</View>
```

### **Use in Screens**

```typescript
import offlineFirstAPI from '../services/offlineFirstApi';

// Instead of direct fetch calls
const vehicles = await offlineFirstAPI.vehicles.getAll();

// Instead of POST requests
const result = await offlineFirstAPI.vehicles.add(vehicleData);
```

---

## 🔐 Security Considerations

### **1. Authentication**
- ✅ Login requires internet (remote API)
- ✅ Token stored in AsyncStorage
- ✅ Token included in all sync requests
- ✅ Token validated on server

### **2. Data Integrity**
- ✅ Local data validated before sync
- ✅ Server validates all incoming data
- ✅ Conflict resolution (server wins)
- ✅ Failed syncs retried up to 5 times

### **3. Offline IDs**
- ✅ Offline IDs prefixed with `offline_`
- ✅ Replaced with server IDs after sync
- ✅ Foreign key relationships maintained

---

## 📱 Offline Mode States

### **State 1: OFFLINE Mode (Default)**
```
User Preference: OFFLINE
Network: Any
Behavior:
  - All operations save to local DB only
  - No automatic sync attempts
  - Data queued for manual sync
  - User must click sync button
```

### **State 2: ONLINE Mode**
```
User Preference: ONLINE
Network: Connected
Behavior:
  - Operations save to local DB first
  - Immediate sync attempt to server
  - Falls back to queue if sync fails
  - Auto-sync enabled (optional)
```

### **State 3: ONLINE Mode (No Network)**
```
User Preference: ONLINE
Network: Disconnected
Behavior:
  - Same as OFFLINE mode
  - Shows "No Connection" warning
  - Sync button disabled
  - Auto-switches to local-only
```

---

## 🚀 Implementation Checklist

### **Phase 1: Core Infrastructure** ✅
- [x] Create `offlineFirstApi.ts`
- [x] Create `OfflineModeToggle.tsx`
- [x] Enhance `syncService.ts`
- [x] Add sync queue table
- [x] Add synced flags to tables

### **Phase 2: Screen Integration** 🔄
- [ ] Update `VehicleManagementScreen` to use offline API
- [ ] Update `QueueManagementScreen` to use offline API
- [ ] Update `TariffManagementScreen` to use offline API
- [ ] Update `TicketBookingScreen` to use offline API
- [ ] Add `OfflineModeToggle` to HomeScreen

### **Phase 3: Testing** 📝
- [ ] Test offline vehicle creation
- [ ] Test offline queue creation
- [ ] Test offline ticket booking
- [ ] Test sync functionality
- [ ] Test conflict resolution
- [ ] Test network interruption handling

### **Phase 4: Polish** ✨
- [ ] Add sync progress indicator
- [ ] Add sync history log
- [ ] Add conflict resolution UI
- [ ] Add data export/import
- [ ] Add offline analytics

---

## 🎯 Benefits

### **For Users:**
- ✅ **Work anywhere** - No internet required after login
- ✅ **Fast operations** - Instant local saves
- ✅ **No data loss** - Everything saved locally
- ✅ **Control sync** - User decides when to sync
- ✅ **See pending items** - Know what needs syncing

### **For Business:**
- ✅ **Reduced server load** - Less real-time API calls
- ✅ **Better reliability** - Works in poor network areas
- ✅ **Data resilience** - Local backup of all operations
- ✅ **Batch processing** - Efficient server updates
- ✅ **Audit trail** - Complete sync history

---

## 📖 API Endpoint Mapping

| Entity | Local Table | Remote Endpoint | Method |
|--------|-------------|-----------------|--------|
| **Vehicles** | `vehicle` | `/api/vehicles` | POST |
| **Queues** | `queue` | `/api/queue` | POST |
| **Tariffs** | `tariff` | `/api/tariffs` | POST |
| **Tickets** | `ticket` | `/api/tickets` | POST |
| **Updates** | Any | `/{endpoint}/{id}` | PUT |
| **Deletes** | Any | `/{endpoint}/{id}` | DELETE |

---

## 🔧 Configuration

### **Sync Settings**

```typescript
// Auto-sync interval (minutes)
const SYNC_INTERVAL = 5;

// Max retry attempts
const MAX_RETRY_COUNT = 5;

// Sync batch size
const SYNC_BATCH_SIZE = 50;

// API timeout
const API_TIMEOUT = 30000; // 30 seconds
```

---

## 📚 Next Steps

1. **Integrate offline API** into all screens
2. **Add OfflineModeToggle** to HomeScreen header
3. **Test thoroughly** with different network conditions
4. **Monitor sync performance** and optimize
5. **Add user documentation** for offline mode

---

**Last Updated:** October 12, 2025  
**Status:** ✅ Core Infrastructure Complete  
**Next:** Screen Integration Phase
