import axios from 'axios';
import { Platform } from 'react-native';
import { auth } from '../config/firebase';

// Prefer a configurable API base URL for real devices.
// For Expo: set `EXPO_PUBLIC_API_BASE_URL=http://<PC_LAN_IP>:8000` before running `expo start`.
const EXPO_PUBLIC_API_BASE_URL =
  (globalThis as any)?.process?.env?.EXPO_PUBLIC_API_BASE_URL;

const BASE_URL =
  EXPO_PUBLIC_API_BASE_URL ??
  `http://${Platform.OS === 'android' ? '10.0.2.2' : '10.115.210.70'}:8070`;

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 8000,
  headers: { 'Content-Type': 'application/json' },
  // @ts-ignore
  retry: 3,
  retryDelay: 1500,
});

api.interceptors.request.use(async (config) => {
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ─── Automated Retries for Intermittent Mobile Connections ─────────
api.interceptors.response.use(undefined, async (err) => {
  const { config, message } = err;
  if (!config || !config.retry) return Promise.reject(err);
  
  if (message.includes('Network Error')) {
    config.__retryCount = config.__retryCount || 0;
    if (config.__retryCount < config.retry) {
      config.__retryCount += 1;
      console.log(`🔄 Retrying [${config.url}] - Attempt ${config.__retryCount}`);
      const delay = new Promise((resolve) => setTimeout(resolve, config.retryDelay || 1000));
      await delay;
      return api(config);
    }
  }
  return Promise.reject(err);
});

// ─── Threat Evaluation ──────────────────────────────
export async function evaluateThreat(sensorData: {
  x: number; y: number; z: number;
  timestamp: number; audio_text?: string;
  latitude?: number; longitude?: number;
}) {
  const res = await api.post('/api/threat-eval', sensorData);
  return res.data;
}

// ─── SOS Trigger ────────────────────────────────────
export async function triggerSOS(data: {
  latitude: number; longitude: number;
  trigger_type: string; threat_score?: number;
  audio_text?: string;
}) {
  const res = await api.post('/api/sos/trigger', data);
  return res.data;
}

// ─── Contacts ───────────────────────────────────────
export async function getContacts() {
  const res = await api.get('/api/contacts');
  return res.data;
}

export async function addContact(contact: {
  name: string; phone: string;
  relationship: string; is_primary: boolean;
}) {
  const res = await api.post('/api/contacts', contact);
  return res.data;
}

export async function deleteContact(id: string) {
  const res = await api.delete(`/api/contacts/${id}`);
  return res.data;
}

// ─── Alerts ─────────────────────────────────────────
export async function getAlerts() {
  const res = await api.get('/api/alerts');
  return res.data;
}

// ─── Evidence ───────────────────────────────────────
export async function storeEvidence(evidence: {
  type: string; data: string;
  latitude?: number; longitude?: number;
}) {
  const res = await api.post('/api/evidence', evidence);
  return res.data;
}

export async function getEvidence() {
  const res = await api.get('/api/evidence');
  return res.data;
}

// ─── Safe Routes ────────────────────────────────────
export async function getSafeRoutes(start: string, end: string) {
  const res = await api.post('/api/safe-routes', { start_location: start, end_location: end });
  return res.data;
}

// ─── Dashboard Stats ────────────────────────────────
export async function getStats() {
  const res = await api.get('/api/stats');
  return res.data;
}
