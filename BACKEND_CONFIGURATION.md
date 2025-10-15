# Backend Configuration - Production Deployment

## Overview
The mobile app has been configured to use the production backend deployed at:
**https://station.backend.wingtechai.com**

## Configuration Changes

### 1. API Base URL Updates
Updated all API service files and screens to use the production backend URL:

**Service Files:**
- ✅ `src/services/api.ts` - Main API configuration
- ✅ `src/services/offlineFirstApi.ts` - Offline-first API wrapper
- ✅ `src/services/syncService.ts` - Data synchronization service
- ✅ `src/services/activitySyncService.ts` - Activity log sync service

**Screen Files:**
- ✅ `src/screens/LoginScreen.tsx` - Login authentication
- ✅ `src/screens/ActivityLogScreen.tsx` - Activity logging
- ✅ `src/screens/AddVehiclesScreen.tsx` - Vehicle management
- ✅ `src/screens/CasherScreen.tsx` - Cashier operations
- ✅ `src/screens/ManagerScreen.tsx` - Manager dashboard
- ✅ `src/screens/QueueManagementScreen.tsx` - Queue operations
- ✅ `src/screens/TariffManagementScreen.tsx` - Tariff management
- ✅ `src/screens/TicketBookingScreen.tsx` - Ticket booking
- ✅ `src/screens/VehicleManagementScreen.tsx` - Vehicle operations
- ✅ `src/screens/reserve.tsx` - Reservation system

### 2. Online/Offline Mode Architecture

#### **Online Mode** (Default)
When online mode is active:
- All API requests go to: `https://station.backend.wingtechai.com`
- Data is fetched directly from the production server
- Changes are immediately synced to the server
- Local SQLite database is used as a cache

#### **Offline Mode**
When offline mode is enabled:
- All operations use local SQLite database
- No network requests are made
- Changes are queued for synchronization
- Activity logs are stored locally

### 3. How It Works

#### Mode Detection
```typescript
// Check if offline mode is enabled
const isOfflineMode = async (): Promise<boolean> => {
  const mode = await AsyncStorage.getItem('offlineMode');
  return mode === 'true';
};
```

#### API Request Flow
1. **Online Mode**: 
   - Request → Production Backend → Response
   - Data cached locally for offline access

2. **Offline Mode**:
   - Request → Local SQLite Database → Response
   - Changes queued in `sync_queue` table

#### Synchronization
When switching from offline to online:
- Pending changes are automatically synced to the server
- Activity logs are submitted to their respective endpoints
- Local cache is updated with server data

### 4. Key Features

#### Automatic Sync
- Auto-sync runs every 5 minutes when online
- Manual sync available through UI
- Failed syncs are retried (max 5 attempts)

#### Network Detection
- Automatically detects network connectivity
- Switches behavior based on connection status
- Queue operations when offline

#### Data Persistence
All data is stored locally in SQLite:
- Users, roles, departments
- Vehicles, queues, tariffs
- Tickets and bookings
- Activity logs
- Sync queue

### 5. API Endpoints

All endpoints are now prefixed with the production URL:

```
https://station.backend.wingtechai.com/login
https://station.backend.wingtechai.com/api/tickets
https://station.backend.wingtechai.com/api/vehicles
https://station.backend.wingtechai.com/api/queue
https://station.backend.wingtechai.com/api/tariff
... and more
```

### 6. Testing the Configuration

#### Test Online Mode
1. Ensure device has internet connection
2. Login to the app
3. Perform operations (book ticket, add vehicle, etc.)
4. Verify data appears on server

#### Test Offline Mode
1. Enable offline mode in settings
2. Perform operations
3. Check sync queue for pending items
4. Disable offline mode
5. Verify automatic sync occurs

#### Test Sync
1. Work offline for a period
2. Create multiple records
3. Go back online
4. Check sync status - should show synced items

### 7. Environment Variables

Currently using hardcoded production URL. For future flexibility, consider:

```typescript
// Future enhancement - use environment variables
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://station.backend.wingtechai.com';
```

### 8. Security Considerations

- ✅ HTTPS enabled for all production requests
- ✅ JWT tokens stored securely in AsyncStorage
- ✅ Authorization headers included in all authenticated requests
- ✅ Sensitive data encrypted in local database

### 9. Troubleshooting

#### Connection Issues
- Verify backend is accessible: `curl https://station.backend.wingtechai.com`
- Check device internet connection
- Verify JWT token is valid

#### Sync Issues
- Check `sync_queue` table for pending items
- Review error logs in activity log
- Verify API endpoints match backend routes

#### Data Inconsistency
- Clear local cache and re-sync
- Use `initialDataSync()` to download fresh data
- Check for conflicting records

### 10. Next Steps

1. **Test Production Backend**
   - Verify all endpoints are working
   - Test authentication flow
   - Validate data operations

2. **Build APK**
   - Run: `eas build --platform android --profile production`
   - Test on physical device
   - Verify network requests

3. **Monitor Performance**
   - Track API response times
   - Monitor sync success rate
   - Review error logs

## Summary

The app is now configured to use the production backend at `https://station.backend.wingtechai.com` for online operations, while maintaining full offline capability with local SQLite database. The offline-first architecture ensures the app works seamlessly in both connected and disconnected states.
