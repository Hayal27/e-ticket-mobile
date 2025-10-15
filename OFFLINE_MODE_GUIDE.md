# E-Ticket Mobile - Offline Mode Implementation Guide

## Overview

The E-Ticket mobile application now supports **Online/Offline Mode** functionality, allowing users to work without an internet connection and automatically sync data when connectivity is restored.

## Features

### 1. **Mode Selection on Login**
- Users can toggle between Online and Offline mode on the login screen
- **Online Mode**: Real-time synchronization with the backend server
- **Offline Mode**: All operations stored locally in SQLite, synced automatically when online

### 2. **SQLite Local Database**
- Complete database schema mirroring the backend MySQL structure
- Tables include: users, tickets, queue, vehicles, tariffs, locations, and more
- All offline data marked with `synced` flag for tracking

### 3. **Automatic Data Synchronization**
- **Initial Sync**: On login with offline mode, downloads essential data from server
- **Auto-Sync**: In online mode, syncs pending changes every 5 minutes
- **Sync Queue**: Failed operations are queued and retried automatically
- **Conflict Resolution**: Server data takes precedence

### 4. **Offline Operations**
All major operations work offline:
- ✅ Ticket booking
- ✅ Queue management
- ✅ Vehicle management
- ✅ Tariff lookup
- ✅ Location data access

## Architecture

### Core Components

#### 1. **Database Service** (`src/services/database.ts`)
- SQLite database initialization
- CRUD operations
- Schema management
- Sync status tracking

#### 2. **Offline API** (`src/services/offlineApi.ts`)
- Offline implementations of all API operations
- Local data manipulation
- Automatic sync queue population

#### 3. **Sync Service** (`src/services/syncService.ts`)
- Manages data synchronization between local and server
- Handles sync queue processing
- Downloads data from server
- Auto-sync scheduler

#### 4. **Offline Mode Context** (`src/contexts/OfflineModeContext.tsx`)
- Global state management for offline mode
- Network connectivity detection
- Mode persistence

#### 5. **Updated API Service** (`src/services/api.ts`)
- Intelligent routing between online and offline operations
- Transparent to consuming components

## How It Works

### Login Flow

```
1. User opens app
2. Database initializes
3. User selects Online/Offline mode
4. User enters credentials
5. Login validates against server (always online)
6. If Offline Mode selected:
   - Download reference data (roles, departments, locations)
   - Download operational data (queues, vehicles, tariffs)
   - Store in local SQLite database
7. Navigate to main app
```

### Offline Operation Flow

```
1. User performs action (e.g., book ticket)
2. API service checks offline mode status
3. If offline:
   - Save to local SQLite database
   - Add to sync queue
   - Return success immediately
4. If online:
   - Send to server
   - Update local database
   - Return server response
```

### Sync Flow

```
1. Auto-sync runs every 5 minutes (online mode only)
2. Fetch all items from sync queue
3. For each item:
   - Send to appropriate API endpoint
   - If successful: Mark as synced, remove from queue
   - If failed: Increment retry count, log error
4. Items with 5+ failed attempts are skipped
```

## Database Schema

### Key Tables

**Users**
- Stores authenticated user data locally
- Used for offline validation

**Tickets**
- All ticket bookings
- Includes `synced` flag and `local_id` for offline-created tickets

**Queue**
- Vehicle queue information
- Real-time seat availability tracking

**Vehicles**
- Vehicle master data
- Station assignments

**Tariff**
- Pricing information by route and vehicle level

**Sync Queue**
- Tracks pending synchronization operations
- Stores operation type (INSERT, UPDATE, DELETE)
- Retry count and error logging

## Usage Examples

### Booking a Ticket Offline

```typescript
import { ticketAPI } from '../services/api';

// This automatically routes to offline or online based on mode
const result = await ticketAPI.bookTicket({
  queue_id: 'queue_123',
  passenger_name: 'John Doe',
  passenger_phone: '+251912345678',
  seat_number: 5,
  price: 150.00,
  payment_status: 'paid',
  payment_method: 'cash',
  travel_date: '2024-10-15',
});

// In offline mode: Saved to SQLite, added to sync queue
// In online mode: Sent to server immediately
```

### Checking Offline Mode Status

```typescript
import { useOfflineMode } from '../contexts/OfflineModeContext';

function MyComponent() {
  const { isOfflineMode, isConnected, toggleOfflineMode } = useOfflineMode();

  return (
    <View>
      <Text>Mode: {isOfflineMode ? 'Offline' : 'Online'}</Text>
      <Text>Connected: {isConnected ? 'Yes' : 'No'}</Text>
      <Button title="Toggle Mode" onPress={toggleOfflineMode} />
    </View>
  );
}
```

### Manual Sync Trigger

```typescript
import { syncAllPendingItems } from '../services/syncService';

const handleManualSync = async () => {
  const result = await syncAllPendingItems();
  console.log(`Synced: ${result.success} success, ${result.failed} failed`);
};
```

## Installation

### Dependencies

The following packages are required (already added to package.json):

```json
{
  "expo-sqlite": "~15.0.3",
  "@react-native-community/netinfo": "11.5.1"
}
```

### Install Dependencies

```bash
npm install
```

or

```bash
npx expo install expo-sqlite @react-native-community/netinfo
```

## Configuration

### API Base URL

Update the API base URL in `src/services/api.ts` and `src/services/syncService.ts`:

```typescript
const API_BASE_URL = 'http://your-server-ip:5000';
```

### Sync Interval

Adjust auto-sync frequency in `LoginScreen.tsx`:

```typescript
startAutoSync(5); // Sync every 5 minutes
```

## Backend Requirements

### API Endpoints

The backend must support the following endpoints for sync to work:

- `POST /login` - User authentication
- `GET /api/queue/station/:id` - Get queues by station
- `GET /api/vehicles/station/:id` - Get vehicles by station
- `GET /api/tariff` - Get all tariffs
- `GET /api/locations/countries` - Get countries
- `GET /api/locations/states` - Get states
- `GET /api/locations/cities` - Get cities
- `GET /api/locations/stations` - Get stations
- `POST /api/tickets` - Create ticket
- `PUT /api/tickets/:id` - Update ticket
- `POST /api/queue` - Create queue
- `PUT /api/queue/:id` - Update queue
- `POST /api/vehicles` - Create vehicle
- `PUT /api/vehicles/:id` - Update vehicle

### CORS Configuration

Ensure backend allows mobile app origin:

```javascript
const allowedOrigins = [
  'http://localhost:8081',
  'http://localhost:8082',
  'http://your-mobile-ip:8081'
];
```

## Testing

### Test Offline Mode

1. **Enable Offline Mode**
   - Open app
   - Toggle "Offline Mode" switch on login screen
   - Login with valid credentials

2. **Perform Operations**
   - Book tickets
   - Update queue
   - Add vehicles

3. **Verify Local Storage**
   - Check SQLite database for records
   - Verify sync queue has pending items

4. **Test Sync**
   - Toggle back to Online Mode
   - Wait for auto-sync or trigger manual sync
   - Verify data appears on server

### Test Network Interruption

1. Login in Online Mode
2. Disable device network
3. Perform operations (should fail gracefully)
4. Re-enable network
5. Operations should sync automatically

## Troubleshooting

### Common Issues

**1. Database Not Initializing**
- Check console for initialization errors
- Verify expo-sqlite is installed correctly
- Clear app data and reinstall

**2. Sync Not Working**
- Verify network connectivity
- Check API base URL configuration
- Review sync queue for error messages
- Ensure backend endpoints are accessible

**3. Data Not Persisting**
- Check if `synced` flag is being set correctly
- Verify database write permissions
- Review console logs for SQLite errors

**4. Duplicate Records**
- Ensure unique IDs are generated for offline records
- Check sync logic for proper conflict resolution
- Verify server-side duplicate prevention

## Best Practices

1. **Always Login Online First**
   - Credential validation requires server connection
   - Initial data sync needs network

2. **Monitor Sync Queue**
   - Regularly check for failed sync items
   - Investigate persistent failures

3. **Handle Conflicts**
   - Server data takes precedence
   - Inform users of sync conflicts

4. **Limit Offline Duration**
   - Encourage users to sync regularly
   - Warn when sync queue grows large

5. **Data Validation**
   - Validate data before saving offline
   - Prevent invalid data from reaching server

## Future Enhancements

- [ ] Conflict resolution UI
- [ ] Manual sync button in app
- [ ] Sync progress indicator
- [ ] Offline data expiration
- [ ] Selective sync by table
- [ ] Background sync
- [ ] Sync notifications
- [ ] Data compression for large syncs

## Support

For issues or questions:
- Check console logs for detailed error messages
- Review sync queue table for failed operations
- Contact: Hayal Tamrat

---

**Version**: 1.0.0  
**Last Updated**: October 2024  
**Compatibility**: Expo SDK 54, React Native 0.81.4
