import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { View, ActivityIndicator, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Import screens
import HomeScreen from '../screens/HomeScreen';
import LoginScreen from '../screens/LoginScreen';
import TicketBookingScreen from '../screens/TicketBookingScreen';
import AddVehiclesScreen from '../screens/AddVehiclesScreen';
import VehicleManagementScreen from '../screens/VehicleManagementScreen';
import QueueManagementScreen from '../screens/QueueManagementScreen';
import TariffManagementScreen from '../screens/TariffManagementScreen';
import CasherScreen from '../screens/CasherScreen';
import ActivityLogScreen from '../screens/ActivityLogScreen';

// Import types
import { RootStackParamList, BottomTabParamList } from '../types/navigation';

const Stack = createStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<BottomTabParamList>();

// Bottom Tab Navigator for main app screens
const MainTabNavigator: React.FC<{ userRole: number | null }> = ({ userRole }) => {
  // Helper function to check if user has access to a screen
  const hasAccess = (allowedRoles: number[]): boolean => {
    if (!userRole) return false;
    return allowedRoles.includes(userRole);
  };

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap;

          if (route.name === 'Home') {
            iconName = focused ? 'home' : 'home-outline';
          } else if (route.name === 'Booking') {
            iconName = focused ? 'ticket' : 'ticket-outline';
          } else if (route.name === 'VehicleManagement') {
            iconName = focused ? 'car' : 'car-outline';
          } else if (route.name === 'QueueManagement') {
            iconName = focused ? 'list' : 'list-outline';
          } else if (route.name === 'TariffManagement') {
            iconName = focused ? 'pricetag' : 'pricetag-outline';
          } else if (route.name === 'Casher') {
            iconName = focused ? 'cash' : 'cash-outline';
          } else {
            iconName = 'ellipse-outline';
          }

          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: '#007AFF',
        tabBarInactiveTintColor: '#8E8E93',
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopWidth: 1,
          borderTopColor: '#E5E5EA',
        },
      })}
    >
      {/* Home - Available to all authenticated users */}
      <Tab.Screen 
        name="Home" 
        component={HomeScreen}
        options={{
          title: 'Home',
          headerShown: false,
        }}
      />
      
      {/* Booking - Available to all authenticated users (Role 1-8) */}
      <Tab.Screen 
        name="Booking" 
        component={TicketBookingScreen}
        options={{
          title: 'Book Ticket',
          headerShown: false,
        }}
      />
      
      {/* Vehicle Management - Role 5 (Deputy Manager), 7 (Super User) */}
      {hasAccess([5, 7]) && (
        <Tab.Screen 
          name="VehicleManagement" 
          component={VehicleManagementScreen}
          options={{
            title: 'Vehicles',
            headerShown: false,
          }}
        />
      )}
      
      {/* Queue Management - Role 5 (Deputy Manager), 7 (Super User) */}
      {hasAccess([5, 7]) && (
        <Tab.Screen 
          name="QueueManagement" 
          component={QueueManagementScreen}
          options={{
            title: 'Queues',
            headerShown: false,
          }}
        />
      )}
      
      {/* Tariff Management - Role 5 (Deputy Manager), 7 (Super User) */}
      {hasAccess([5, 7]) && (
        <Tab.Screen 
          name="TariffManagement" 
          component={TariffManagementScreen}
          options={{
            title: 'Tariffs',
            headerShown: false,
          }}
        />
      )}
      
      {/* Casher - Role 3 (Manager), 4 (Casher), 7 (Super User) */}
      {hasAccess([3, 4, 7]) && (
        <Tab.Screen 
          name="Casher" 
          component={CasherScreen}
          options={{
            title: 'Casher',
            headerShown: false,
          }}
        />
      )}
    </Tab.Navigator>
  );
};

// Loading Screen Component
const LoadingScreen: React.FC = () => (
  <View style={{
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F2F2F7'
  }}>
    <ActivityIndicator size="large" color="#007AFF" />
    <Text style={{
      marginTop: 16,
      fontSize: 16,
      color: '#8E8E93'
    }}>
      Loading...
    </Text>
  </View>
);

// Main App Navigator
const AppNavigator: React.FC = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userRole, setUserRole] = useState<number | null>(null);

  useEffect(() => {
    console.log('=== APP NAVIGATOR MOUNTED ===');
    checkAuthStatus();
    
    // Set up a simple interval to check for logout
    const authCheckInterval = setInterval(() => {
      checkAuthStatusSilently();
    }, 2000); // Check every 2 seconds
    
    return () => {
      clearInterval(authCheckInterval);
    };
  }, []);

  const checkAuthStatusSilently = async () => {
    try {
      const userToken = await AsyncStorage.getItem('userToken');
      const userData = await AsyncStorage.getItem('userData');
      
      // Check if user should be logged in
      const shouldBeLoggedIn = !!(userToken && userData);
      
      // Use functional setState to get the latest state
      setIsLoggedIn((currentIsLoggedIn) => {
        // Only update if there's a change
        if (shouldBeLoggedIn !== currentIsLoggedIn) {
          if (shouldBeLoggedIn) {
            try {
              const parsedUser = JSON.parse(userData!);
              setUserRole(parsedUser.role_id || null);
              return true;
            } catch (parseError) {
              AsyncStorage.multiRemove(['userToken', 'userData', 'userStationId']);
              setUserRole(null);
              return false;
            }
          } else {
            console.log('=== SILENT CHECK: USER LOGGED OUT ===');
            setUserRole(null);
            return false;
          }
        }
        return currentIsLoggedIn;
      });
    } catch (error) {
      console.error('Silent auth check error:', error);
      setUserRole(null);
      setIsLoggedIn(false);
    }
  };

  const checkAuthStatus = async () => {
    try {
      console.log('=== CHECKING AUTH STATUS ===');
      const userToken = await AsyncStorage.getItem('userToken');
      const userData = await AsyncStorage.getItem('userData');
      
      console.log('Token exists:', !!userToken);
      console.log('UserData exists:', !!userData);
      
      // Check if both token and user data exist
      if (userToken && userData) {
        try {
          // Validate that userData is valid JSON
          const parsedUser = JSON.parse(userData);
          console.log('=== USER IS LOGGED IN ===');
          console.log('User Role ID:', parsedUser.role_id);
          setUserRole(parsedUser.role_id || null);
          setIsLoggedIn(true);
        } catch (parseError) {
          console.error('Invalid user data, clearing storage:', parseError);
          await AsyncStorage.multiRemove(['userToken', 'userData', 'userStationId']);
          console.log('=== USER IS LOGGED OUT (invalid data) ===');
          setUserRole(null);
          setIsLoggedIn(false);
        }
      } else {
        console.log('=== USER IS LOGGED OUT (no data) ===');
        setUserRole(null);
        setIsLoggedIn(false);
      }
    } catch (error) {
      console.error('Error checking auth status:', error);
      console.log('=== USER IS LOGGED OUT (error) ===');
      setUserRole(null);
      setIsLoggedIn(false);
    } finally {
      console.log('=== SETTING LOADING TO FALSE ===');
      setIsLoading(false);
    }
  };

  console.log('=== APP NAVIGATOR RENDER ===');
  console.log('isLoading:', isLoading);
  console.log('isLoggedIn:', isLoggedIn);

  if (isLoading) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: {
            backgroundColor: '#007AFF',
          },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: 'bold',
          },
        }}
      >
        {isLoggedIn ? (
          <>
            <Stack.Screen 
              name="MainApp" 
              options={{ headerShown: false }}
            >
              {() => <MainTabNavigator userRole={userRole} />}
            </Stack.Screen>
            <Stack.Screen 
              name="ActivityLog" 
              component={ActivityLogScreen}
              options={{ 
                headerShown: false,
              }}
            />
          </>
        ) : (
          <Stack.Screen 
            name="Login" 
            component={LoginScreen}
            options={{ 
              title: 'Sign In',
              headerShown: false,
            }}
          />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default AppNavigator;