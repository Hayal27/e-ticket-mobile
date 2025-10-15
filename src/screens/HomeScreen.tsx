import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  StatusBar,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import OfflineModeToggle from '../components/OfflineModeToggle';
import offlineFirstAPI from '../services/offlineFirstApi';
import { logActivity } from '../services/activityLog';

interface User {
  id: string;
  user_name: string;
  role_id: number;
  first_name?: string;
  last_name?: string;
}

const HomeScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [syncStats, setSyncStats] = useState({
    totalPending: 0,
    vehicles: 0,
    queues: 0,
    tickets: 0,
    tariffs: 0,
  });

  useEffect(() => {
    console.log('=== HOMESCREEN MOUNTED ===');
    loadUserData();
    loadSyncStats();
    
    // Update time every minute
    const timeInterval = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);
    
    // Update sync stats every 10 seconds
    const syncInterval = setInterval(() => {
      loadSyncStats();
    }, 10000);

    return () => {
      clearInterval(timeInterval);
      clearInterval(syncInterval);
    };
  }, []);

  const loadUserData = async () => {
    try {
      const userData = await AsyncStorage.getItem('userData');
      console.log('Raw userData from storage:', userData);
      
      if (userData) {
        const parsedUser = JSON.parse(userData);
        console.log('Parsed user data:', parsedUser);
        setUser(parsedUser);
      } else {
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadSyncStats = async () => {
    try {
      const stats = await offlineFirstAPI.sync.getStats();
      setSyncStats(stats);
    } catch (error) {
      console.error('Error loading sync stats:', error);
    }
  };

  const handleLogout = async () => {
    
    try {
      // Log logout activity before clearing data
      try {
        await logActivity.userLoggedOut();
      } catch (logError) {
        console.error('Error logging logout activity:', logError);
      }
      
      // Clear all stored authentication data
      await AsyncStorage.multiRemove([
        'userToken', 
        'userData', 
        'userStationId',
        'login_attempt_count',
        'last_login_attempt'
      ]);
      
      
      // Verify storage was cleared
      const tokenAfter = await AsyncStorage.getItem('userToken');
      const userDataAfter = await AsyncStorage.getItem('userData');
      console.log('Verification - Token:', tokenAfter, 'UserData:', userDataAfter);
      
      // Since navigation reset is complex with conditional rendering,
      // let's use a simple and reliable approach: force app reload
      console.log('=== FORCING APP RELOAD FOR LOGOUT ===');
      
      if (typeof window !== 'undefined' && window.location) {
        // Web environment - reload the page
        console.log('=== RELOADING WEB PAGE ===');
        window.location.reload();
      } else {
        // Mobile environment - the AppNavigator polling will detect the cleared storage
        console.log('=== MOBILE ENVIRONMENT - WAITING FOR APP NAVIGATOR TO DETECT LOGOUT ===');
        console.log('AppNavigator should detect cleared storage within 2 seconds...');
        
        // Optional: Show a brief loading state to user
        setTimeout(() => {
          console.log('=== LOGOUT DETECTION TIMEOUT - CHECKING MANUALLY ===');
          // The AppNavigator polling should have detected the change by now
        }, 3000);
      }
      
    } catch (error: any) {
      console.error('=== LOGOUT ERROR ===');
      console.error('Error details:', error);
      console.error('Error type:', typeof error);
      console.error('Error message:', error?.message);
      console.error('Error stack:', error?.stack);
    }
  };

  const getRoleName = (roleId: number) => {
    const roles: { [key: number]: string } = {
      1: 'Admin',
      2: 'Transport Office',
      3: 'Manager',
      4: 'Casher',
      5: 'Deputy Manager',
      6: 'Agent',
      7: 'Super User',
      8: 'User',
    };
    return roles[roleId] || 'Unknown Role';
  };

  const getQuickActions = (roleId: number) => {
    const actions = [
      {
        id: 'booking',
        title: 'Book Ticket',
        icon: 'ticket',
        color: '#007AFF',
      },
      {
        id: 'activityLog',
        title: 'Activity Log',
        icon: 'document-text',
        color: '#5856D6',
      },
    ];

    // Role-specific actions
    if ([1, 5, 7].includes(roleId)) {
      actions.push({
        id: 'addVehicles',
        title: 'Add Vehicles',
        icon: 'bus',
        color: '#34C759',
      });
    }

    if ([3, 4, 7].includes(roleId)) {
      actions.push({
        id: 'casher',
        title: 'Casher Dashboard',
        icon: 'cash',
        color: '#FF9500',
      });
    }

    return actions;
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1a1a2e" />
      
      {/* Enterprise Header - Compatible Version */}
      <View style={styles.header}>
        {/* Top Bar */}
        <View style={styles.headerTopBar}>
          <View style={styles.companyBranding}>
            <View style={styles.logoContainer}>
              <Ionicons name="business" size={24} color="#00d4ff" />
            </View>
            <View>
              <Text style={styles.companyName}>LONCHINA</Text>
              <Text style={styles.companyTagline}>Enterprise Transport</Text>
            </View>
          </View>
          
          <View style={styles.headerActions}>
            {/* Offline Mode Toggle */}
            <OfflineModeToggle />
            
            <TouchableOpacity style={styles.notificationButton}>
              <Ionicons name="notifications-outline" size={20} color="#ffffff" />
              <View style={styles.notificationBadge}>
                <Text style={styles.badgeText}>3</Text>
              </View>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.settingsButton}>
              <Ionicons name="settings-outline" size={20} color="#ffffff" />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* User Info Section */}
        <View style={styles.userInfoSection}>
          <View style={styles.userAvatarContainer}>
            <View style={styles.userAvatar}>
              <Text style={styles.userInitials}>
                {user?.first_name ? user.first_name.charAt(0) : 'U'}
                {user?.last_name ? user.last_name.charAt(0) : ''}
              </Text>
            </View>
            <View style={styles.statusIndicator}>
              <View style={styles.onlineStatus} />
            </View>
          </View>
          
          <View style={styles.userDetails}>
            <Text style={styles.welcomeText}>Welcome back,</Text>
            <Text style={styles.userName}>
              {user?.first_name && user?.last_name 
                ? `${user.first_name} ${user.last_name}`
                : user?.user_name || 'User'
              }
            </Text>
            <View style={styles.roleContainer}>
              <View style={styles.roleBadge}>
                <Ionicons name="shield-checkmark" size={12} color="#00d4ff" />
                <Text style={styles.userRole}>{user ? getRoleName(user.role_id) : 'User'}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Quick Stats */}
        <View style={styles.quickStats}>
          <View style={styles.statItem}>
            <Ionicons name="time-outline" size={16} color="#00d4ff" />
            <Text style={styles.statLabel}>Last Login</Text>
            <Text style={styles.statValue}>
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
          
          <View style={styles.statDivider} />
          
          <View style={styles.statItem}>
            <Ionicons name="calendar-outline" size={16} color="#00d4ff" />
            <Text style={styles.statLabel}>Today</Text>
            <Text style={styles.statValue}>
              {currentTime.toLocaleDateString([], { month: 'short', day: 'numeric' })}
            </Text>
          </View>
          
          <View style={styles.statDivider} />
          
          <View style={styles.statItem}>
            <Ionicons name="pulse-outline" size={16} color="#34c759" />
            <Text style={styles.statLabel}>System</Text>
            <Text style={styles.statValue}>Online</Text>
          </View>
        </View>
      </View>

      <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsGrid}>
            {getQuickActions(user?.role_id || 8).map((action) => (
              <TouchableOpacity
                key={action.id}
                style={[styles.actionCard, { borderLeftColor: action.color }]}
                onPress={() => {
                  console.log('Action pressed:', action.id);
                  if (action.id === 'booking' && navigation) {
                    navigation.navigate('Booking');
                  } else if (action.id === 'activityLog' && navigation) {
                    navigation.navigate('ActivityLog');
                  } else if (action.id === 'addVehicles' && navigation) {
                    navigation.navigate('VehicleManagement');
                  } else if (action.id === 'casher' && navigation) {
                    navigation.navigate('Casher');
                  }
                }}
              >
                <View style={[styles.actionIcon, { backgroundColor: action.color }]}>
                  <Ionicons name={action.icon as any} size={24} color="#FFFFFF" />
                </View>
                <Text style={styles.actionTitle}>{action.title}</Text>
                <Ionicons name="chevron-forward" size={16} color="#8E8E93" />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Sync Status */}
        {syncStats.totalPending > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Pending Sync</Text>
            <View style={styles.syncStatusCard}>
              <View style={styles.syncHeader}>
                <View style={styles.syncTitleContainer}>
                  <Ionicons name="cloud-upload-outline" size={24} color="#FF9500" />
                  <Text style={styles.syncTitle}>{syncStats.totalPending} Items Pending</Text>
                </View>
                <Text style={styles.syncSubtitle}>Tap sync button to upload</Text>
              </View>
              
              <View style={styles.syncBreakdown}>
                {syncStats.vehicles > 0 && (
                  <View style={styles.syncItem}>
                    <Ionicons name="car-outline" size={18} color="#007AFF" />
                    <Text style={styles.syncItemText}>Vehicles: {syncStats.vehicles}</Text>
                  </View>
                )}
                {syncStats.queues > 0 && (
                  <View style={styles.syncItem}>
                    <Ionicons name="list-outline" size={18} color="#34C759" />
                    <Text style={styles.syncItemText}>Queues: {syncStats.queues}</Text>
                  </View>
                )}
                {syncStats.tickets > 0 && (
                  <View style={styles.syncItem}>
                    <Ionicons name="ticket-outline" size={18} color="#FF9500" />
                    <Text style={styles.syncItemText}>Tickets: {syncStats.tickets}</Text>
                  </View>
                )}
                {syncStats.tariffs > 0 && (
                  <View style={styles.syncItem}>
                    <Ionicons name="pricetag-outline" size={18} color="#FF3B30" />
                    <Text style={styles.syncItemText}>Tariffs: {syncStats.tariffs}</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        )}

        {/* System Status */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>System Status</Text>
          <View style={styles.statusCard}>
            <View style={styles.statusItem}>
              <View style={styles.statusItemIndicator}>
                <View style={[styles.statusDot, { backgroundColor: '#34C759' }]} />
                <Text style={styles.statusLabel}>System Online</Text>
              </View>
              <Text style={styles.statusValue}>99.9%</Text>
            </View>
            <View style={styles.statusItem}>
              <View style={styles.statusItemIndicator}>
                <View style={[styles.statusDot, { backgroundColor: '#007AFF' }]} />
                <Text style={styles.statusLabel}>Response Time</Text>
              </View>
              <Text style={styles.statusValue}>12ms</Text>
            </View>
            <View style={styles.statusItem}>
              <View style={styles.statusItemIndicator}>
                <View style={[styles.statusDot, { backgroundColor: '#FF9500' }]} />
                <Text style={styles.statusLabel}>Active Users</Text>
              </View>
              <Text style={styles.statusValue}>2,847</Text>
            </View>
          </View>
        </View>

        {/* Recent Activity */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <View style={styles.activityCard}>
            <View style={styles.activityItem}>
              <View style={styles.activityIcon}>
                <Ionicons name="checkmark-circle" size={20} color="#34C759" />
              </View>
              <View style={styles.activityContent}>
                <Text style={styles.activityTitle}>Login Successful</Text>
                <Text style={styles.activityTime}>Just now</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>© 2024 Lonchina Enterprise Transport System</Text>
          <Text style={styles.footerText}>Powered by Hayal Tamrat</Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#8E8E93',
  },
  
  // Compatible Header Styles
  header: {
    backgroundColor: '#1a1a2e',
    paddingTop: Platform.OS === 'ios' ? 50 : StatusBar.currentHeight ? StatusBar.currentHeight + 10 : 35,
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  headerTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 25,
    flexWrap: 'nowrap',
  },
  companyBranding: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  logoContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 212, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.3)',
  },
  companyName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ffffff',
    letterSpacing: 1,
  },
  companyTagline: {
    fontSize: 12,
    color: '#b3d9ff',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  notificationButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  notificationBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#ff3b30',
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeText: {
    fontSize: 10,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  settingsButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 59, 48, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.3)',
  },
  userInfoSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  userAvatarContainer: {
    position: 'relative',
    marginRight: 16,
  },
  userAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#00d4ff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  userInitials: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  statusIndicator: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#1a1a2e',
    justifyContent: 'center',
    alignItems: 'center',
  },
  onlineStatus: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#34c759',
  },
  userDetails: {
    flex: 1,
  },
  welcomeText: {
    fontSize: 14,
    color: '#b3d9ff',
    marginBottom: 4,
  },
  userName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 6,
  },
  roleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 212, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 212, 255, 0.3)',
  },
  userRole: {
    fontSize: 12,
    color: '#00d4ff',
    marginLeft: 4,
    fontWeight: '600',
  },
  quickStats: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 16,
    padding: 16,
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statLabel: {
    fontSize: 11,
    color: '#b3d9ff',
    marginTop: 4,
    marginBottom: 2,
  },
  statValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    marginHorizontal: 8,
  },
  scrollContent: {
    flex: 1,
  },
  section: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginBottom: 16,
  },
  actionsGrid: {
    // Remove gap property for older Android compatibility
  },
  actionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 4,
    marginBottom: 12,
    // Platform-specific shadows
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: {
          width: 0,
          height: 2,
        },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  actionTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  syncStatusCard: {
    backgroundColor: '#FFF9E6',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#FF9500',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: {
          width: 0,
          height: 2,
        },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  syncHeader: {
    marginBottom: 12,
  },
  syncTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  syncTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  syncSubtitle: {
    fontSize: 13,
    color: '#8E8E93',
  },
  syncBreakdown: {
    gap: 8,
  },
  syncItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  syncItemText: {
    fontSize: 14,
    color: '#1C1C1E',
    fontWeight: '500',
  },
  statusCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: {
          width: 0,
          height: 2,
        },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  statusItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusItemIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusLabel: {
    fontSize: 14,
    color: '#8E8E93',
  },
  statusValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  activityCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: {
          width: 0,
          height: 2,
        },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  activityIcon: {
    marginRight: 12,
  },
  activityContent: {
    flex: 1,
  },
  activityTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  activityTime: {
    fontSize: 12,
    color: '#8E8E93',
    marginTop: 2,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  footerText: {
    color: '#8E8E93',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 4,
  },
});

export default HomeScreen;