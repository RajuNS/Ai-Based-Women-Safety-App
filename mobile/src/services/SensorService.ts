import { Accelerometer } from 'expo-sensors';
import { Platform } from 'react-native';
import axios from 'axios';

const EXPO_PUBLIC_API_BASE_URL =
  (globalThis as any)?.process?.env?.EXPO_PUBLIC_API_BASE_URL;

const API_URL =
  `${EXPO_PUBLIC_API_BASE_URL ?? `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8000`}/api/threat-eval`;

export class SensorService {
  private subscription: any;
  private isListening = false;
  private currentAudioText = "";

  setAudioText(text: string) {
    this.currentAudioText = text;
  }

  startListening(onThreatDetected: (score: any) => void) {
    if (this.isListening) return;

    if (Platform.OS === 'web') {
      this.isListening = true;
      return;
    }

    Accelerometer.setUpdateInterval(500);

    this.subscription = Accelerometer.addListener(async (accelerometerData) => {
      try {
        const payload = {
            x: accelerometerData.x * 9.8,
            y: accelerometerData.y * 9.8,
            z: accelerometerData.z * 9.8,
            timestamp: Date.now(),
            audio_text: this.currentAudioText
        };
        
        const response = await axios.post(API_URL, payload, { timeout: 2000 });
        
        if (response.data && response.data.alert_triggered) {
            onThreatDetected(response.data);
        }
      } catch (error) {}
    });
    this.isListening = true;
  }

  stopListening() {
    if (this.subscription) {
      this.subscription.remove();
      this.subscription = null;
    }
    this.isListening = false;
    this.currentAudioText = "";
  }
}

export const sensorService = new SensorService();
