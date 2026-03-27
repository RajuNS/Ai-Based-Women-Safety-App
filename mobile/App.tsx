import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar, ActivityIndicator, View } from 'react-native';
import { Dashboard } from './src/screens/Dashboard';
import { ContactsScreen } from './src/screens/ContactsScreen';
import { AlertHistoryScreen } from './src/screens/AlertHistoryScreen';
import { SafeRouteScreen } from './src/screens/SafeRouteScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { sensorService } from './src/services/SensorService';

const Stack = createNativeStackNavigator();

function NavigationWrapper() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0f0c29', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#ff416c" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator 
        screenOptions={{
          headerStyle: { backgroundColor: '#0f0c29' },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: 'bold', fontSize: 18 },
          contentStyle: { backgroundColor: '#0f0c29' },
        }}
      >
        {user ? (
          <>
            <Stack.Screen name="Dashboard" component={Dashboard} options={{ title: '🛡️ Virtual Guardian', headerShown: false }} />
            <Stack.Screen name="Contacts" component={ContactsScreen} options={{ title: '👥 Trusted Contacts' }} />
            <Stack.Screen name="AlertHistory" component={AlertHistoryScreen} options={{ title: '📋 Alert History' }} />
            <Stack.Screen name="SafeRoutes" component={SafeRouteScreen} options={{ title: '🗺️ Safe Routes' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Register" component={RegisterScreen} options={{ title: 'Create Account', headerBackVisible: false }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <AuthProvider>
        <NavigationWrapper />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
