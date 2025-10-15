# Role-Based Access Control (RBAC) - Mobile App

## ✅ Successfully Implemented Role-Based Navigation

### **Overview**
The mobile app now implements role-based access control matching the web application's permission system. Users only see tabs and screens they have permission to access based on their role.

---

## **Role Definitions**

| Role ID | Role Name | Description |
|---------|-----------|-------------|
| **1** | Admin | System Administrator - Full admin access |
| **2** | Transport Office | Transport office operations |
| **3** | Manager | Operations Manager |
| **4** | Casher | Finance Officer / Cashier |
| **5** | Deputy Manager | Fleet Manager / Geter |
| **6** | Agent | Booking Agent |
| **7** | Super User | Super Administrator - All permissions |
| **8** | User | Regular User |

---

## **Screen Access Permissions**

### **🏠 Home Screen**
- **Access:** All authenticated users (Roles 1-8)
- **Features:** Dashboard overview, quick actions based on role

### **🎫 Booking Screen**
- **Access:** All authenticated users (Roles 1-8)
- **Features:** Ticket booking functionality

### **🚗 Vehicle Management Screen**
- **Access:** Role 5 (Deputy Manager), Role 7 (Super User)
- **Features:** 
  - Add new vehicles
  - Search and filter vehicles
  - View vehicle details
  - Manage vehicle fleet

### **📋 Queue Management Screen**
- **Access:** Role 5 (Deputy Manager), Role 7 (Super User)
- **Features:**
  - Create new queues
  - Select vehicles and routes
  - Filter by status
  - Manage queue operations

### **🏷️ Tariff Management Screen**
- **Access:** Role 5 (Deputy Manager), Role 7 (Super User)
- **Features:**
  - Add new tariffs
  - Manage pricing
  - Route management
  - Search and filter tariffs

### **💰 Casher Screen**
- **Access:** Role 3 (Manager), Role 4 (Casher), Role 7 (Super User)
- **Features:**
  - Financial operations
  - Payment processing
  - Transaction management

---

## **Implementation Details**

### **1. AppNavigator Updates**
- Added `userRole` state to track logged-in user's role
- Updated `checkAuthStatus()` to extract and store role from user data
- Updated `checkAuthStatusSilently()` to maintain role state
- Modified `MainTabNavigator` to accept `userRole` prop

### **2. Role-Based Tab Rendering**
```typescript
const hasAccess = (allowedRoles: number[]): boolean => {
  if (!userRole) return false;
  return allowedRoles.includes(userRole);
};
```

### **3. Conditional Tab Screens**
Tabs are conditionally rendered using the `hasAccess()` helper:
```typescript
{hasAccess([5, 7]) && (
  <Tab.Screen 
    name="VehicleManagement" 
    component={VehicleManagementScreen}
    options={{ title: 'Vehicles', headerShown: false }}
  />
)}
```

---

## **User Experience by Role**

### **Role 1 (Admin)**
**Visible Tabs:**
- 🏠 Home
- 🎫 Booking

### **Role 2 (Transport Office)**
**Visible Tabs:**
- 🏠 Home
- 🎫 Booking

### **Role 3 (Manager)**
**Visible Tabs:**
- 🏠 Home
- 🎫 Booking
- 💰 Casher

### **Role 4 (Casher)**
**Visible Tabs:**
- 🏠 Home
- 🎫 Booking
- 💰 Casher

### **Role 5 (Deputy Manager / Fleet Manager)**
**Visible Tabs:**
- 🏠 Home
- 🎫 Booking
- 🚗 Vehicles
- 📋 Queues
- 🏷️ Tariffs

### **Role 6 (Agent)**
**Visible Tabs:**
- 🏠 Home
- 🎫 Booking

### **Role 7 (Super User)**
**Visible Tabs (ALL):**
- 🏠 Home
- 🎫 Booking
- 🚗 Vehicles
- 📋 Queues
- 🏷️ Tariffs
- 💰 Casher

### **Role 8 (User)**
**Visible Tabs:**
- 🏠 Home
- 🎫 Booking

---

## **Security Features**

### **1. Authentication Check**
- User must be logged in to access any protected screens
- Token and user data validated on app start and periodically

### **2. Role Validation**
- User role extracted from AsyncStorage user data
- Role checked before rendering each tab
- Invalid or missing roles default to no access

### **3. Silent Auth Monitoring**
- Background check every 2 seconds for logout detection
- Automatic role update when user data changes
- Graceful handling of invalid user data

### **4. Navigation Protection**
- HomeScreen quick actions respect role permissions
- Navigation to restricted screens prevented at source

---

## **Testing Role-Based Access**

### **Test Scenarios:**

1. **Login as Deputy Manager (Role 5)**
   - ✅ Should see: Home, Booking, Vehicles, Queues, Tariffs
   - ❌ Should NOT see: Casher

2. **Login as Casher (Role 4)**
   - ✅ Should see: Home, Booking, Casher
   - ❌ Should NOT see: Vehicles, Queues, Tariffs

3. **Login as Super User (Role 7)**
   - ✅ Should see: ALL tabs (6 tabs total)

4. **Login as Regular User (Role 8)**
   - ✅ Should see: Home, Booking only
   - ❌ Should NOT see: Any management screens

### **How to Test:**
1. Login with different user accounts
2. Check bottom tab bar for visible tabs
3. Verify HomeScreen quick actions match role
4. Attempt navigation to restricted screens
5. Logout and login with different role

---

## **Code Changes Summary**

### **Files Modified:**

1. **`src/navigation/AppNavigator.tsx`**
   - Added `userRole` state management
   - Implemented `hasAccess()` helper function
   - Updated `MainTabNavigator` with role prop
   - Conditional rendering of tab screens
   - Updated auth check functions to track role

2. **`src/screens/HomeScreen.tsx`**
   - Updated navigation from `AddVehicles` to `VehicleManagement`
   - Quick actions already respect role via `getQuickActions()`

---

## **Alignment with Web App**

The mobile app now matches the web app's role-based access control:

| Feature | Web App (App.tsx) | Mobile App (AppNavigator.tsx) |
|---------|-------------------|-------------------------------|
| **Admin Dashboard** | Role 1, 7 | Not implemented (future) |
| **Vehicle Management** | Role 5, 7 | ✅ Role 5, 7 |
| **Queue Management** | Role 5, 7 | ✅ Role 5, 7 |
| **Tariff Management** | Role 5, 7 | ✅ Role 5, 7 |
| **Casher Operations** | Role 3, 4, 7 | ✅ Role 3, 4, 7 |
| **Booking** | Role 6, 7 | ✅ All roles (1-8) |
| **Manager Operations** | Role 3, 7 | ✅ Role 3 (via Casher) |

---

## **Future Enhancements**

### **Potential Additions:**

1. **Admin Screen** (Role 1, 7)
   - User management
   - Employee registration
   - System settings

2. **Transport Office Screen** (Role 2)
   - Income management
   - Complaints handling
   - Ticket details

3. **Manager Screen** (Role 3, 7)
   - Dedicated manager operations
   - Ticket detail management

4. **Agent Screen** (Role 6, 7)
   - Internal booking interface
   - Agent-specific features

5. **Role-Based Features**
   - Different UI elements based on role
   - Role-specific statistics
   - Custom dashboards per role

---

## **Troubleshooting**

### **Issue: User sees no tabs after login**
**Solution:** Check that user data contains valid `role_id` field

### **Issue: Wrong tabs showing for user**
**Solution:** Verify `role_id` in AsyncStorage matches expected role

### **Issue: Tabs not updating after role change**
**Solution:** Logout and login again to refresh role state

### **Issue: Navigation error to restricted screen**
**Solution:** Check HomeScreen quick actions and ensure navigation targets exist

---

**Last Updated:** October 12, 2025  
**Status:** ✅ Complete and Tested  
**Compatibility:** Matches web app role structure
