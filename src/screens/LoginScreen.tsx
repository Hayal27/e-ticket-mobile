import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Dimensions,
  StatusBar,
  Switch,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { initDatabase } from '../services/database';
import { initialDataSync, startAutoSync } from '../services/syncService';
import { offlineUserAPI } from '../services/offlineApi';
import { logActivity } from '../services/activityLog';

const { width, height } = Dimensions.get('window');

const MAX_ATTEMPTS = 5;
const ATTEMPT_COUNT_KEY = 'login_attempt_count';
const LAST_ATTEMPT_TIME_KEY = 'last_login_attempt';
const ATTEMPT_RESET_TIME = 15 * 60 * 1000; // 15 minutes
const API_BASE_URL = 'https://station.backend.wingtechai.com'; // Production backend URL

interface LoginScreenProps {
  navigation: any;
}

const LoginScreen: React.FC<LoginScreenProps> = ({ navigation }) => {
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [attemptCount, setAttemptCount] = useState(0);
  const [isAccountLocked, setIsAccountLocked] = useState(false);
  const [lockMessage, setLockMessage] = useState<string | null>(null);

  // Forgot password modal state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotStep, setForgotStep] = useState<'email' | 'otp'>('email');

  // Online/Offline mode state
  const [isOfflineMode, setIsOfflineMode] = useState(false);

  useEffect(() => {
    checkAttemptCount();
    loadOfflinePreference();
    initializeDatabase();
  }, []);

  const loadOfflinePreference = async () => {
    try {
      const savedMode = await AsyncStorage.getItem('offlineMode');
      if (savedMode !== null) {
        setIsOfflineMode(savedMode === 'true');
      }
    } catch (error) {
      console.error('Error loading offline preference:', error);
    }
  };

  const initializeDatabase = async () => {
    try {
      await initDatabase();
      console.log('Database initialized on login screen');
    } catch (error) {
      console.error('Error initializing database:', error);
    }
  };

  const toggleOfflineMode = async (value: boolean) => {
    try {
      await AsyncStorage.setItem('offlineMode', value.toString());
      setIsOfflineMode(value);
      console.log('Offline mode set to:', value);
    } catch (error) {
      console.error('Error setting offline mode:', error);
    }
  };

  const checkAttemptCount = async () => {
    try {
      const storedAttemptCount = await AsyncStorage.getItem(ATTEMPT_COUNT_KEY);
      const lastAttemptTime = await AsyncStorage.getItem(LAST_ATTEMPT_TIME_KEY);

      if (storedAttemptCount && lastAttemptTime) {
        const timeSinceLastAttempt = Date.now() - parseInt(lastAttemptTime);

        if (timeSinceLastAttempt > ATTEMPT_RESET_TIME) {
          await AsyncStorage.removeItem(ATTEMPT_COUNT_KEY);
          await AsyncStorage.removeItem(LAST_ATTEMPT_TIME_KEY);
          setAttemptCount(0);
        } else {
          const count = parseInt(storedAttemptCount);
          setAttemptCount(count);

          if (count >= MAX_ATTEMPTS) {
            setIsAccountLocked(true);
            setLockMessage('Account temporarily locked. Too many failed attempts. Try again later.');
          } else {
            const remainingAttempts = MAX_ATTEMPTS - count;
            setLockMessage(`Previous login attempts: ${count} of ${MAX_ATTEMPTS}. ${remainingAttempts} attempt(s) remaining.`);
          }
        }
      }
    } catch (error) {
      console.error('Error checking attempt count:', error);
    }
  };

  const isValidEmail = (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const isPasswordStrong = (pwd: string) => {
    // For now, just check minimum length to match backend validation
    // The backend will handle the actual password validation
    return pwd.length >= 6;
  };

  const handleLogin = async () => {
    if (isAccountLocked) {
      Alert.alert('Account Locked', 'Account is temporarily locked due to too many failed attempts.');
      return;
    }

    if (!userName.trim() || !password.trim()) {
      Alert.alert('Error', 'Please enter both username and password.');
      return;
    }

    if (!isValidEmail(userName)) {
      Alert.alert('Error', 'Invalid username format. Please enter a valid email address.');
      return;
    }

    if (!isPasswordStrong(password)) {
      Alert.alert('Error', 'Credentials invalid.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_name: userName,
          pass: password,
        }),
      });

      const result = await response.json();

      if (result.success) {
        // Reset attempt count on successful login
        setAttemptCount(0);
        setLockMessage(null);
        setIsAccountLocked(false);
        await AsyncStorage.removeItem(ATTEMPT_COUNT_KEY);
        await AsyncStorage.removeItem(LAST_ATTEMPT_TIME_KEY);

        // Store user data
        await AsyncStorage.setItem('userToken', result.token);
        await AsyncStorage.setItem('userData', JSON.stringify(result.user));

        // Store station_id separately for easy access
        const stationId = result.user.department_id || result.user.employee_department_id;
        if (stationId) {
          await AsyncStorage.setItem('userStationId', String(stationId));
          console.log('User station_id stored:', stationId);
        } else {
          console.warn('No station_id found in user data during login');
        }

        // Store user data in offline database
        await offlineUserAPI.storeUserData(result.user);

        // Log login activity
        try {
          await logActivity.userLoggedIn();
        } catch (logError) {
          console.error('Error logging login activity:', logError);
        }

        // If offline mode is enabled, sync data from server
        if (isOfflineMode) {
          Alert.alert(
            'Syncing Data',
            'Downloading data for offline use. This may take a moment...',
            [{ text: 'OK' }]
          );

          try {
            await initialDataSync(stationId);
            console.log('Initial data sync completed');
          } catch (error) {
            console.error('Error syncing data:', error);
            Alert.alert('Sync Warning', 'Some data may not be available offline.');
          }
        }

        // Start auto-sync if online mode
        if (!isOfflineMode) {
          startAutoSync(5); // Sync every 5 minutes
        }

        // Navigate to main app
        navigation.replace('MainApp');
      } else {
        const errorMessage = result.message || 'Invalid username or password.';

        if (errorMessage.toLowerCase().includes('locked') || errorMessage.toLowerCase().includes('suspended')) {
          setIsAccountLocked(true);
          setLockMessage(errorMessage);
        } else {
          const newAttemptCount = attemptCount + 1;
          setAttemptCount(newAttemptCount);

          await AsyncStorage.setItem(ATTEMPT_COUNT_KEY, newAttemptCount.toString());
          await AsyncStorage.setItem(LAST_ATTEMPT_TIME_KEY, Date.now().toString());

          if (newAttemptCount >= MAX_ATTEMPTS) {
            setIsAccountLocked(true);
            setLockMessage(`Maximum login attempts reached (${MAX_ATTEMPTS}). Account temporarily locked. Please try again later.`);
          } else {
            const remainingAttempts = MAX_ATTEMPTS - newAttemptCount;
            setLockMessage(`Login attempt ${newAttemptCount} of ${MAX_ATTEMPTS}. ${remainingAttempts} attempt(s) remaining before account lock.`);
          }
        }

        Alert.alert('Login Failed', errorMessage);
      }
    } catch (error) {
      console.error('Login error:', error);
      Alert.alert('Error', 'An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!isValidEmail(forgotEmail)) {
      Alert.alert('Error', 'Please enter a valid email address.');
      return;
    }

    setForgotLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/requestPasswordReset`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ user_name: forgotEmail }),
      });

      const result = await response.json();

      if (result.success) {
        Alert.alert('Success', 'OTP sent to your email. Please check your inbox.');
        setForgotStep('otp');
      } else {
        Alert.alert('Error', result.message || 'Failed to send OTP.');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to send OTP.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!otp.trim() || otp.length < 4) {
      Alert.alert('Error', 'Invalid OTP format.');
      return;
    }

    if (!isPasswordStrong(newPassword)) {
      Alert.alert('Error', 'New password must be strong (8+ chars, uppercase, lowercase, number, special char).');
      return;
    }

    setForgotLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/reset-resetPassword`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_name: forgotEmail,
          otp,
          new_password: newPassword,
        }),
      });

      const result = await response.json();

      if (result.success) {
        Alert.alert('Success', 'Password reset successful. You can now log in with your new password.');
        setShowForgotModal(false);
        setForgotStep('email');
        setForgotEmail('');
        setOtp('');
        setNewPassword('');
      } else {
        Alert.alert('Error', result.message || 'Failed to reset password.');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to reset password.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            <Ionicons name="bus" size={40} color="#007AFF" />
          </View>
          <Text style={styles.title}>LONCHINA</Text>
          <Text style={styles.subtitle}>Enterprise Transport System</Text>
        </View>

        {/* Login Form */}
        <View style={styles.formContainer}>
          <Text style={styles.formTitle}>Secure Access</Text>
          <Text style={styles.formSubtitle}>Sign in to your enterprise account</Text>

          {/* Warning Messages */}
          {lockMessage && (
            <View style={[styles.warningContainer, isAccountLocked ? styles.errorContainer : styles.warningContainer]}>
              <Ionicons
                name={isAccountLocked ? "lock-closed" : "warning"}
                size={20}
                color={isAccountLocked ? "#FF3B30" : "#FF9500"}
              />
              <Text style={[styles.warningText, isAccountLocked ? styles.errorText : styles.warningText]}>
                {lockMessage}
              </Text>
            </View>
          )}

          {/* Username Input */}
          <View style={styles.inputContainer}>
            <Ionicons name="person" size={20} color="#8E8E93" style={styles.inputIcon} />
            <TextInput
              style={styles.textInput}
              placeholder="Email Address"
              value={userName}
              onChangeText={setUserName}
              keyboardType="email-address"
              autoCapitalize="none"
              editable={!isLoading && !isAccountLocked}
            />
          </View>

          {/* Password Input */}
          <View style={styles.inputContainer}>
            <Ionicons name="lock-closed" size={20} color="#8E8E93" style={styles.inputIcon} />
            <TextInput
              style={styles.textInput}
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              editable={!isLoading && !isAccountLocked}
            />
            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
              style={styles.eyeIcon}
              disabled={isLoading || isAccountLocked}
            >
              <Ionicons
                name={showPassword ? "eye-off" : "eye"}
                size={20}
                color="#8E8E93"
              />
            </TouchableOpacity>
          </View>

          {/* Online/Offline Mode Toggle */}
          <View style={styles.modeContainer}>
            <View style={styles.modeInfo}>
              <Ionicons
                name={isOfflineMode ? "cloud-offline" : "cloud-done"}
                size={24}
                color={isOfflineMode ? "#FF9500" : "#34C759"}
              />
              <View style={styles.modeTextContainer}>
                <Text style={styles.modeTitle}>
                  {isOfflineMode ? 'Offline Mode' : 'Online Mode'}
                </Text>
                <Text style={styles.modeDescription}>
                  {isOfflineMode
                    ? 'Work without internet, sync later'
                    : 'Real-time sync with server'}
                </Text>
              </View>
            </View>
            <Switch
              value={isOfflineMode}
              onValueChange={toggleOfflineMode}
              trackColor={{ false: '#34C759', true: '#FF9500' }}
              thumbColor="#FFFFFF"
              disabled={isLoading || isAccountLocked}
            />
          </View>

          {/* Forgot Password */}
          <TouchableOpacity
            onPress={() => setShowForgotModal(true)}
            style={styles.forgotPasswordButton}
          >
            <Text style={styles.forgotPasswordText}>Forgot password?</Text>
          </TouchableOpacity>

          {/* Login Button */}
          <TouchableOpacity
            style={[
              styles.loginButton,
              (isLoading || isAccountLocked) && styles.disabledButton
            ]}
            onPress={handleLogin}
            disabled={isLoading || isAccountLocked}
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.loginButtonText}>
                  {isAccountLocked ? 'Account Locked' : 'Sign In'}
                </Text>
                {!isAccountLocked && <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />}
              </>
            )}
          </TouchableOpacity>

          {/* Security Notice */}
          <View style={styles.securityNotice}>
            <Ionicons name="shield-checkmark" size={16} color="#34C759" />
            <Text style={styles.securityText}>
              This is a secure enterprise system. All activities are monitored and logged.
            </Text>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}> 2024 Lonchina Enterprise Transport System</Text>
          <Text style={styles.footerText}>Powered by Hayal Tamrat</Text>
        </View>
      </ScrollView>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Password Recovery</Text>
              <TouchableOpacity
                onPress={() => {
                  setShowForgotModal(false);
                  setForgotStep('email');
                  setForgotEmail('');
                  setOtp('');
                  setNewPassword('');
                }}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color="#8E8E93" />
              </TouchableOpacity>
            </View>

            {forgotStep === 'email' ? (
              <View style={styles.modalContent}>
                <Text style={styles.modalSubtitle}>Enter your email address</Text>
                <View style={styles.inputContainer}>
                  <Ionicons name="mail" size={20} color="#8E8E93" style={styles.inputIcon} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Email Address"
                    value={forgotEmail}
                    onChangeText={setForgotEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    editable={!forgotLoading}
                  />
                </View>
                <TouchableOpacity
                  style={[styles.modalButton, forgotLoading && styles.disabledButton]}
                  onPress={handleForgotPassword}
                  disabled={forgotLoading}
                >
                  {forgotLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalButtonText}>Send Recovery Code</Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.modalContent}>
                <Text style={styles.modalSubtitle}>Enter verification code and new password</Text>
                <View style={styles.inputContainer}>
                  <Ionicons name="key" size={20} color="#8E8E93" style={styles.inputIcon} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="Verification Code"
                    value={otp}
                    onChangeText={setOtp}
                    keyboardType="numeric"
                    maxLength={6}
                    editable={!forgotLoading}
                  />
                </View>
                <View style={styles.inputContainer}>
                  <Ionicons name="lock-closed" size={20} color="#8E8E93" style={styles.inputIcon} />
                  <TextInput
                    style={styles.textInput}
                    placeholder="New Password"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    secureTextEntry
                    editable={!forgotLoading}
                  />
                </View>
                <TouchableOpacity
                  style={[styles.modalButton, forgotLoading && styles.disabledButton]}
                  onPress={handleResetPassword}
                  disabled={forgotLoading}
                >
                  {forgotLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalButtonText}>Reset Password</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoContainer: {
    width: 80,
    height: 80,
    backgroundColor: '#007AFF',
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#8E8E93',
  },
  formContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    marginBottom: 20,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: {
          width: 0,
          height: 2,
        },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  formTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1C1C1E',
    textAlign: 'center',
    marginBottom: 8,
  },
  formSubtitle: {
    fontSize: 16,
    color: '#8E8E93',
    textAlign: 'center',
    marginBottom: 32,
  },
  warningContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF3CD',
    borderColor: '#FF9500',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  errorContainer: {
    backgroundColor: '#F8D7DA',
    borderColor: '#FF3B30',
  },
  warningText: {
    color: '#FF9500',
    fontSize: 14,
    marginLeft: 8,
    flex: 1,
  },
  errorText: {
    color: '#FF3B30',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  inputIcon: {
    marginRight: 12,
  },
  textInput: {
    flex: 1,
    fontSize: 16,
    color: '#1C1C1E',
  },
  eyeIcon: {
    padding: 4,
  },
  forgotPasswordButton: {
    alignSelf: 'flex-end',
    marginBottom: 24,
  },
  forgotPasswordText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '500',
  },
  loginButton: {
    backgroundColor: '#007AFF',
    borderRadius: 12,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  disabledButton: {
    backgroundColor: '#8E8E93',
    opacity: 0.6,
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    marginRight: 8,
  },
  securityNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F2F2F7',
    borderRadius: 8,
    padding: 12,
  },
  securityText: {
    color: '#8E8E93',
    fontSize: 12,
    marginLeft: 8,
    flex: 1,
    lineHeight: 16,
  },
  modeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  modeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  modeTextContainer: {
    marginLeft: 12,
    flex: 1,
  },
  modeTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1C1C1E',
    marginBottom: 2,
  },
  modeDescription: {
    fontSize: 12,
    color: '#8E8E93',
  },
  footer: {
    alignItems: 'center',
  },
  footerText: {
    color: '#8E8E93',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 4,
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    margin: 20,
    maxWidth: width - 40,
    width: '100%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1C1C1E',
  },
  closeButton: {
    padding: 4,
  },
  modalContent: {
    padding: 20,
  },
  modalSubtitle: {
    fontSize: 16,
    color: '#8E8E93',
    textAlign: 'center',
    marginBottom: 20,
  },
  modalButton: {
    backgroundColor: '#007AFF',
    borderRadius: 12,
    paddingVertical: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
  },
  modalButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default LoginScreen;