import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, initializeAuth, Auth, getReactNativePersistence } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const firebaseConfig = {
  apiKey: "AIzaSyDISDgNpaw7euFNrVAltMu8y9-0ErH6OnU",
  authDomain: "virtual-guide-247cf.firebaseapp.com",
  projectId: "virtual-guide-247cf",
  storageBucket: "virtual-guide-247cf.firebasestorage.app",
  messagingSenderId: "901361944720",
  appId: "1:901361944720:web:4ee0a64db3a7942fe77015",
  measurementId: "G-537KQ5W8CZ"
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

let auth: Auth;

if (Platform.OS === 'web') {
  auth = getAuth(app);
} else {
  try {
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage as any)
    });
  } catch (error) {
    auth = getAuth(app);
  }
}

export { app, auth };
