# Screen Migration Guide - Offline-First API

## 🎯 How to Update Screens to Use Offline-First API

This guide shows you how to migrate existing screens from direct API calls to the offline-first architecture.

---

## 📋 Migration Steps

### **Step 1: Import the Offline-First API**

```typescript
// OLD - Direct API calls
const API_BASE_URL = 'http://192.168.8.121:5000';

// NEW - Import offline-first API
import offlineFirstAPI from '../services/offlineFirstApi';
```

### **Step 2: Replace Fetch Calls**

#### **Example: Get All Vehicles**

**BEFORE:**
```typescript
const fetchVehicles = async () => {
  try {
    const token = await AsyncStorage.getItem('userToken');
    const response = await fetch(`${API_BASE_URL}/api/vehicles`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (response.ok) {
      const data = await response.json();
      setVehicles(data);
    }
  } catch (error) {
    console.error('Error fetching vehicles:', error);
  }
};
```

**AFTER:**
```typescript
const fetchVehicles = async () => {
  try {
    const data = await offlineFirstAPI.vehicles.getAll();
    setVehicles(data);
  } catch (error) {
    console.error('Error fetching vehicles:', error);
  }
};
```

#### **Example: Add Vehicle**

**BEFORE:**
```typescript
const handleAddVehicle = async () => {
  try {
    const token = await AsyncStorage.getItem('userToken');
    const response = await fetch(`${API_BASE_URL}/api/vehicles`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(formData)
    });
    
    if (response.ok) {
      Alert.alert('Success', 'Vehicle added successfully');
      fetchVehicles();
    }
  } catch (error) {
    Alert.alert('Error', 'Failed to add vehicle');
  }
};
```

**AFTER:**
```typescript
const handleAddVehicle = async () => {
  try {
    const result = await offlineFirstAPI.vehicles.add(formData);
    
    if (result.success) {
      Alert.alert('Success', 'Vehicle added successfully');
      fetchVehicles();
    }
  } catch (error) {
    Alert.alert('Error', 'Failed to add vehicle');
  }
};
```

---

## 🚗 VehicleManagementScreen Migration

### **Changes Needed:**

1. **Import offline API**
```typescript
import offlineFirstAPI from '../services/offlineFirstApi';
```

2. **Update fetchVehicles()**
```typescript
const fetchVehicles = async () => {
  setIsLoading(true);
  try {
    const data = await offlineFirstAPI.vehicles.getAll();
    setVehicles(data);
  } catch (error) {
    console.error('Error:', error);
  } finally {
    setIsLoading(false);
  }
};
```

3. **Update handleSubmit()**
```typescript
const handleSubmit = async () => {
  setIsSubmitting(true);
  try {
    const result = await offlineFirstAPI.vehicles.add(formData);
    
    if (result.success) {
      Alert.alert('Success', 'Vehicle added successfully');
      setShowForm(false);
      resetForm();
      fetchVehicles();
    }
  } catch (error) {
    Alert.alert('Error', 'Failed to add vehicle');
  } finally {
    setIsSubmitting(false);
  }
};
```

---

## 📋 QueueManagementScreen Migration

### **Changes Needed:**

1. **Import offline API**
```typescript
import offlineFirstAPI from '../services/offlineFirstApi';
```

2. **Update fetchQueues()**
```typescript
const fetchQueues = async () => {
  setIsLoading(true);
  try {
    const data = await offlineFirstAPI.queues.getAll();
    setQueues(data);
  } catch (error) {
    console.error('Error:', error);
  } finally {
    setIsLoading(false);
  }
};
```

3. **Update fetchVehicles() and fetchTariffs()**
```typescript
const fetchVehicles = async () => {
  try {
    const data = await offlineFirstAPI.vehicles.getAll();
    setVehicles(data);
  } catch (error) {
    console.error('Error:', error);
  }
};

const fetchTariffs = async () => {
  try {
    const data = await offlineFirstAPI.tariffs.getAll();
    setTariffs(data);
  } catch (error) {
    console.error('Error:', error);
  }
};
```

4. **Update handleCreateQueue()**
```typescript
const handleCreateQueue = async () => {
  if (!selectedVehicle || !selectedTariff) {
    Alert.alert('Error', 'Please select both vehicle and tariff');
    return;
  }

  setIsSubmitting(true);
  try {
    const queueData = {
      vehicle_id: selectedVehicle.id,
      plate_no: selectedVehicle.plateNo,
      vehicle_level: selectedVehicle.vehicle_level,
      seat_capacity: selectedVehicle.seatCapacity,
      available_seats: selectedVehicle.seatCapacity,
      source: selectedTariff.source,
      destination: selectedTariff.destination,
      price: selectedTariff.price,
      status: 'waiting',
    };

    const result = await offlineFirstAPI.queues.add(queueData);
    
    if (result.success) {
      Alert.alert('Success', 'Queue created successfully');
      setShowAddForm(false);
      setSelectedVehicle(null);
      setSelectedTariff(null);
      fetchQueues();
    }
  } catch (error) {
    Alert.alert('Error', 'Failed to create queue');
  } finally {
    setIsSubmitting(false);
  }
};
```

---

## 🏷️ TariffManagementScreen Migration

### **Changes Needed:**

1. **Import offline API**
```typescript
import offlineFirstAPI from '../services/offlineFirstApi';
```

2. **Update fetchTariffs()**
```typescript
const fetchTariffs = async () => {
  setIsLoading(true);
  try {
    const data = await offlineFirstAPI.tariffs.getAll();
    setTariffs(data);
  } catch (error) {
    console.error('Error:', error);
  } finally {
    setIsLoading(false);
  }
};
```

3. **Update handleSubmit()**
```typescript
const handleSubmit = async () => {
  setIsSubmitting(true);
  try {
    const tariffData = {
      source: formData.source,
      destination: formData.destination,
      price: parseFloat(formData.price),
      vehicle_level: formData.vehicle_level,
      distance: parseFloat(formData.distance || '0'),
      service_charge: parseFloat(formData.service_charge || '0'),
    };

    const result = await offlineFirstAPI.tariffs.add(tariffData);
    
    if (result.success) {
      Alert.alert('Success', 'Tariff added successfully');
      setShowForm(false);
      resetForm();
      fetchTariffs();
    }
  } catch (error) {
    Alert.alert('Error', 'Failed to add tariff');
  } finally {
    setIsSubmitting(false);
  }
};
```

---

## 🎫 TicketBookingScreen Migration

### **Changes Needed:**

1. **Import offline API**
```typescript
import offlineFirstAPI from '../services/offlineFirstApi';
```

2. **Update fetchQueues()**
```typescript
const fetchQueues = async () => {
  setIsLoading(true);
  try {
    const data = await offlineFirstAPI.queues.getAll();
    setQueues(data.filter((q: any) => q.status === 'waiting'));
  } catch (error) {
    console.error('Error:', error);
  } finally {
    setIsLoading(false);
  }
};
```

3. **Update handleBookTicket()**
```typescript
const handleBookTicket = async () => {
  if (!selectedQueue) {
    Alert.alert('Error', 'Please select a queue');
    return;
  }

  setIsSubmitting(true);
  try {
    const ticketData = {
      queue_id: selectedQueue.id,
      passenger_name: formData.passenger_name,
      passenger_phone: formData.passenger_phone,
      passenger_email: formData.passenger_email,
      seat_number: formData.seat_number,
      price: selectedQueue.price,
      payment_status: 'pending',
      travel_date: new Date().toISOString(),
    };

    const result = await offlineFirstAPI.tickets.book(ticketData);
    
    if (result.success) {
      Alert.alert('Success', 'Ticket booked successfully');
      resetForm();
      fetchQueues();
    }
  } catch (error) {
    Alert.alert('Error', 'Failed to book ticket');
  } finally {
    setIsSubmitting(false);
  }
};
```

---

## 🏠 HomeScreen Integration

### **Add Offline Mode Toggle to Header**

```typescript
import OfflineModeToggle from '../components/OfflineModeToggle';

// In the header section
<View style={styles.headerTopBar}>
  <View style={styles.companyBranding}>
    {/* ... existing branding ... */}
  </View>
  
  <View style={styles.headerActions}>
    {/* Add offline mode toggle */}
    <OfflineModeToggle />
    
    {/* ... existing notification and settings buttons ... */}
  </View>
</View>
```

### **Add Sync Status Display**

```typescript
import { useState, useEffect } from 'react';
import offlineFirstAPI from '../services/offlineFirstApi';

const [syncStats, setSyncStats] = useState({
  totalPending: 0,
  vehicles: 0,
  queues: 0,
  tickets: 0,
  tariffs: 0,
});

useEffect(() => {
  loadSyncStats();
  const interval = setInterval(loadSyncStats, 10000); // Every 10 seconds
  return () => clearInterval(interval);
}, []);

const loadSyncStats = async () => {
  const stats = await offlineFirstAPI.sync.getStats();
  setSyncStats(stats);
};

// Display in dashboard
<View style={styles.syncStatusCard}>
  <Text style={styles.cardTitle}>Pending Sync</Text>
  <Text style={styles.pendingCount}>{syncStats.totalPending}</Text>
  <View style={styles.breakdown}>
    <Text>Vehicles: {syncStats.vehicles}</Text>
    <Text>Queues: {syncStats.queues}</Text>
    <Text>Tickets: {syncStats.tickets}</Text>
    <Text>Tariffs: {syncStats.tariffs}</Text>
  </View>
</View>
```

---

## ✅ Migration Checklist

### **For Each Screen:**

- [ ] Import `offlineFirstAPI`
- [ ] Remove `API_BASE_URL` constant
- [ ] Remove `AsyncStorage.getItem('userToken')` calls
- [ ] Replace `fetch()` calls with `offlineFirstAPI` methods
- [ ] Remove manual error handling for network issues
- [ ] Test offline functionality
- [ ] Test sync functionality
- [ ] Update loading states
- [ ] Update error messages

---

## 🧪 Testing Guide

### **Test Scenarios:**

1. **Offline Creation**
   - Turn on OFFLINE mode
   - Create a vehicle/queue/tariff/ticket
   - Verify it appears in the list
   - Check sync queue has pending item

2. **Offline to Online Sync**
   - Create items in OFFLINE mode
   - Switch to ONLINE mode
   - Click sync button
   - Verify items synced to server
   - Check sync queue is empty

3. **Online Mode**
   - Turn on ONLINE mode
   - Create an item
   - Verify immediate sync attempt
   - Check item has server ID

4. **Network Interruption**
   - Start in ONLINE mode
   - Disable WiFi
   - Create an item
   - Verify it saves locally
   - Re-enable WiFi
   - Verify auto-sync works

---

## 🎨 UI Improvements

### **Add Sync Indicators**

```typescript
// Show sync status on items
const renderVehicleItem = ({ item }: { item: Vehicle }) => (
  <View style={styles.vehicleCard}>
    <Text>{item.plateNo}</Text>
    
    {/* Sync indicator */}
    {item.synced === 0 && (
      <View style={styles.unsyncedBadge}>
        <Ionicons name="cloud-upload-outline" size={16} color="#FF9500" />
        <Text style={styles.unsyncedText}>Pending Sync</Text>
      </View>
    )}
  </View>
);
```

---

## 📝 Summary

### **Benefits of Migration:**

✅ **Offline Capability** - App works without internet  
✅ **Better UX** - Instant feedback, no waiting for server  
✅ **Data Safety** - Everything saved locally first  
✅ **Controlled Sync** - User decides when to sync  
✅ **Reduced Code** - Less boilerplate, simpler logic  
✅ **Consistent API** - Same interface for all entities  

### **Migration Effort:**

- **Per Screen:** ~30 minutes
- **Total Screens:** 4 main screens
- **Total Time:** ~2 hours
- **Testing:** ~1 hour

---

**Ready to migrate?** Start with one screen (VehicleManagementScreen) and test thoroughly before moving to the next!
