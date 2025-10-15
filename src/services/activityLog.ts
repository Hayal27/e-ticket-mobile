import { dbOperations } from './database';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface ActivityLog {
  id?: string;
  user_id: number;
  user_name: string;
  action_type: 'CREATE' | 'UPDATE' | 'DELETE' | 'SYNC' | 'LOGIN' | 'LOGOUT';
  entity_type: 'vehicle' | 'queue' | 'ticket' | 'tariff' | 'user' | 'system';
  entity_id?: string;
  entity_name?: string;
  description: string;
  details?: any;
  timestamp: string;
  synced: number; // 0 = not synced, 1 = synced
  sync_timestamp?: string;
  status: 'pending' | 'synced' | 'failed';
}

// Generate unique ID for activity logs
const generateActivityId = () => {
  return `activity_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

// Get current user info
const getCurrentUser = async () => {
  try {
    const userData = await AsyncStorage.getItem('userData');
    if (userData) {
      const user = JSON.parse(userData);
      return {
        user_id: user.user_id || user.id,
        user_name: user.username || user.name || 'Unknown User',
      };
    }
  } catch (error) {
    console.error('Error getting current user:', error);
  }
  return { user_id: 0, user_name: 'Unknown User' };
};

// Activity Log Operations
export const activityLogService = {
  // Log an activity
  logActivity: async (activity: Omit<ActivityLog, 'id' | 'user_id' | 'user_name' | 'timestamp' | 'synced' | 'status'>) => {
    try {
      const user = await getCurrentUser();
      const activityId = generateActivityId();
      
      const activityLog: ActivityLog = {
        id: activityId,
        user_id: user.user_id,
        user_name: user.user_name,
        action_type: activity.action_type,
        entity_type: activity.entity_type,
        entity_id: activity.entity_id,
        entity_name: activity.entity_name,
        description: activity.description,
        details: activity.details ? JSON.stringify(activity.details) : null,
        timestamp: new Date().toISOString(),
        synced: 0,
        status: 'pending',
      };

      // Save to database
      await dbOperations.insert('activity_log', activityLog);
      console.log('Activity logged:', activity.description);
      
      return activityLog;
    } catch (error) {
      console.error('Error logging activity:', error);
      throw error;
    }
  },

  // Get all activity logs
  getAllLogs: async (filters?: {
    user_id?: number;
    action_type?: string;
    entity_type?: string;
    status?: string;
    start_date?: string;
    end_date?: string;
  }) => {
    try {
      let query = 'SELECT * FROM activity_log WHERE 1=1';
      const params: any[] = [];

      if (filters?.user_id) {
        query += ' AND user_id = ?';
        params.push(filters.user_id);
      }

      if (filters?.action_type) {
        query += ' AND action_type = ?';
        params.push(filters.action_type);
      }

      if (filters?.entity_type) {
        query += ' AND entity_type = ?';
        params.push(filters.entity_type);
      }

      if (filters?.status) {
        query += ' AND status = ?';
        params.push(filters.status);
      }

      if (filters?.start_date) {
        query += ' AND timestamp >= ?';
        params.push(filters.start_date);
      }

      if (filters?.end_date) {
        query += ' AND timestamp <= ?';
        params.push(filters.end_date);
      }

      query += ' ORDER BY timestamp DESC';

      const logs = await dbOperations.getAllAsync('activity_log');
      
      // Parse details JSON
      return logs.map((log: any) => ({
        ...log,
        details: log.details ? JSON.parse(log.details) : null,
      }));
    } catch (error) {
      console.error('Error getting activity logs:', error);
      return [];
    }
  },

  // Get pending (unsynced) logs
  getPendingLogs: async () => {
    try {
      const logs = await dbOperations.getAllAsync('activity_log', { synced: 0 });
      return logs.map((log: any) => ({
        ...log,
        details: log.details ? JSON.parse(log.details) : null,
      }));
    } catch (error) {
      console.error('Error getting pending logs:', error);
      return [];
    }
  },

  // Get logs for today
  getTodayLogs: async () => {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayStr = today.toISOString();

      const logs = await dbOperations.getAllAsync('activity_log');
      const todayLogs = logs.filter((log: any) => log.timestamp >= todayStr);
      
      return todayLogs.map((log: any) => ({
        ...log,
        details: log.details ? JSON.parse(log.details) : null,
      }));
    } catch (error) {
      console.error('Error getting today logs:', error);
      return [];
    }
  },

  // Get activity statistics
  getStatistics: async () => {
    try {
      const logs = await dbOperations.getAllAsync('activity_log');
      
      const stats = {
        total: logs.length,
        pending: logs.filter((log: any) => log.synced === 0).length,
        synced: logs.filter((log: any) => log.synced === 1).length,
        today: 0,
        byAction: {} as Record<string, number>,
        byEntity: {} as Record<string, number>,
      };

      // Today's count
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayStr = today.toISOString();
      stats.today = logs.filter((log: any) => log.timestamp >= todayStr).length;

      // Count by action type
      logs.forEach((log: any) => {
        stats.byAction[log.action_type] = (stats.byAction[log.action_type] || 0) + 1;
        stats.byEntity[log.entity_type] = (stats.byEntity[log.entity_type] || 0) + 1;
      });

      return stats;
    } catch (error) {
      console.error('Error getting activity statistics:', error);
      return {
        total: 0,
        pending: 0,
        synced: 0,
        today: 0,
        byAction: {},
        byEntity: {},
      };
    }
  },

  // Mark log as synced
  markAsSynced: async (logId: string) => {
    try {
      await dbOperations.update(
        'activity_log',
        {
          synced: 1,
          status: 'synced',
          sync_timestamp: new Date().toISOString(),
        },
        { id: logId }
      );
      console.log('Activity log marked as synced:', logId);
    } catch (error) {
      console.error('Error marking log as synced:', error);
      throw error;
    }
  },

  // Submit logs to server
  submitLogsToServer: async (apiBaseUrl: string) => {
    try {
      const pendingLogs = await activityLogService.getPendingLogs();
      
      if (pendingLogs.length === 0) {
        return {
          success: true,
          submitted: 0,
          failed: 0,
          message: 'No pending activities to submit',
        };
      }

      const token = await AsyncStorage.getItem('userToken');
      if (!token) {
        throw new Error('No authentication token found');
      }

      let successCount = 0;
      let failedCount = 0;

      // Submit logs in batches
      for (const log of pendingLogs) {
        try {
          const response = await fetch(`${apiBaseUrl}/api/activity-logs`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({
              user_id: log.user_id,
              action_type: log.action_type,
              entity_type: log.entity_type,
              entity_id: log.entity_id,
              entity_name: log.entity_name,
              description: log.description,
              details: log.details,
              timestamp: log.timestamp,
            }),
          });

          if (response.ok) {
            await activityLogService.markAsSynced(log.id!);
            successCount++;
          } else {
            console.error('Failed to submit log:', log.id, response.statusText);
            failedCount++;
          }
        } catch (error) {
          console.error('Error submitting log:', log.id, error);
          failedCount++;
        }
      }

      return {
        success: successCount > 0,
        submitted: successCount,
        failed: failedCount,
        message: `Submitted ${successCount} activities, ${failedCount} failed`,
      };
    } catch (error: any) {
      console.error('Error submitting logs to server:', error);
      return {
        success: false,
        submitted: 0,
        failed: 0,
        message: error.message || 'Failed to submit activities',
      };
    }
  },

  // Clear old synced logs (older than 30 days)
  clearOldLogs: async (daysToKeep: number = 30) => {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
      const cutoffStr = cutoffDate.toISOString();

      // Delete old synced logs
      const logs = await dbOperations.getAllAsync('activity_log', { synced: 1 });
      const oldLogs = logs.filter((log: any) => log.timestamp < cutoffStr);
      
      for (const log of oldLogs) {
        await dbOperations.delete('activity_log', { id: log.id });
      }
      
      console.log(`Cleared activity logs older than ${daysToKeep} days`);
    } catch (error) {
      console.error('Error clearing old logs:', error);
      throw error;
    }
  },

  // Delete a specific log
  deleteLog: async (logId: string) => {
    try {
      await dbOperations.delete('activity_log', { id: logId });
      console.log('Activity log deleted:', logId);
    } catch (error) {
      console.error('Error deleting log:', error);
      throw error;
    }
  },
};

// Helper function to log common activities
export const logActivity = {
  // Vehicle activities
  vehicleCreated: async (vehicleId: string, vehicleName: string, details?: any) => {
    return activityLogService.logActivity({
      action_type: 'CREATE',
      entity_type: 'vehicle',
      entity_id: vehicleId,
      entity_name: vehicleName,
      description: `Created vehicle: ${vehicleName}`,
      details,
    });
  },

  vehicleUpdated: async (vehicleId: string, vehicleName: string, details?: any) => {
    return activityLogService.logActivity({
      action_type: 'UPDATE',
      entity_type: 'vehicle',
      entity_id: vehicleId,
      entity_name: vehicleName,
      description: `Updated vehicle: ${vehicleName}`,
      details,
    });
  },

  vehicleDeleted: async (vehicleId: string, vehicleName: string) => {
    return activityLogService.logActivity({
      action_type: 'DELETE',
      entity_type: 'vehicle',
      entity_id: vehicleId,
      entity_name: vehicleName,
      description: `Deleted vehicle: ${vehicleName}`,
    });
  },

  // Queue activities
  queueCreated: async (queueId: string, queueName: string, details?: any) => {
    return activityLogService.logActivity({
      action_type: 'CREATE',
      entity_type: 'queue',
      entity_id: queueId,
      entity_name: queueName,
      description: `Created queue: ${queueName}`,
      details,
    });
  },

  queueUpdated: async (queueId: string, queueName: string, details?: any) => {
    return activityLogService.logActivity({
      action_type: 'UPDATE',
      entity_type: 'queue',
      entity_id: queueId,
      entity_name: queueName,
      description: `Updated queue: ${queueName}`,
      details,
    });
  },

  // Ticket activities
  ticketBooked: async (ticketId: string, passengerName: string, details?: any) => {
    return activityLogService.logActivity({
      action_type: 'CREATE',
      entity_type: 'ticket',
      entity_id: ticketId,
      entity_name: passengerName,
      description: `Booked ticket for: ${passengerName}`,
      details,
    });
  },

  ticketCancelled: async (ticketId: string, passengerName: string) => {
    return activityLogService.logActivity({
      action_type: 'UPDATE',
      entity_type: 'ticket',
      entity_id: ticketId,
      entity_name: passengerName,
      description: `Cancelled ticket for: ${passengerName}`,
    });
  },

  // Tariff activities
  tariffCreated: async (tariffId: string, tariffName: string, details?: any) => {
    return activityLogService.logActivity({
      action_type: 'CREATE',
      entity_type: 'tariff',
      entity_id: tariffId,
      entity_name: tariffName,
      description: `Created tariff: ${tariffName}`,
      details,
    });
  },

  // Sync activities
  syncCompleted: async (itemsSynced: number, details?: any) => {
    return activityLogService.logActivity({
      action_type: 'SYNC',
      entity_type: 'system',
      description: `Synced ${itemsSynced} items to server`,
      details,
    });
  },

  // User activities
  userLoggedIn: async () => {
    return activityLogService.logActivity({
      action_type: 'LOGIN',
      entity_type: 'user',
      description: 'User logged in',
    });
  },

  userLoggedOut: async () => {
    return activityLogService.logActivity({
      action_type: 'LOGOUT',
      entity_type: 'user',
      description: 'User logged out',
    });
  },
};

export default activityLogService;
