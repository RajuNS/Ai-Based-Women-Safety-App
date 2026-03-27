import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Animated, Dimensions, Alert, Platform, TextInput, Linking, Vibration
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { triggerSOS, getStats, evaluateThreat, getContacts } from '../services/ApiService';
import { voiceDetectionService } from '../services/VoiceDetectionService';
import { sensorService } from '../services/SensorService';
import { useAuth } from '../context/AuthContext';

const { width } = Dimensions.get('window');

const PANIC_KEYWORDS = [
  "help", "stop", "save", "please", "somebody", "no",
  "leave me alone", "get off", "bachao", "police",
  "fire", "assault", "attack", "don't touch", "let go",
  "save me", "help me", "scream"
];

function detectKeywords(text: string): string[] {
  const lower = text.toLowerCase();
  return PANIC_KEYWORDS.filter(kw => lower.includes(kw));
}

function sendDesktopNotification(title: string, body: string) {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') {
      new Notification(title, { body, icon: '🚨' });
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then(p => {
        if (p === 'granted') new Notification(title, { body, icon: '🚨' });
      });
    }
  }
}

function autoDialPhone(phoneNumber: string) {
  const telUrl = `tel:${phoneNumber}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(telUrl, '_self');
  } else {
    Linking.openURL(telUrl).catch(() => {});
  }
}

export function Dashboard() {
  const navigation = useNavigation<any>();
  const { isMonitoring, setIsMonitoring, user, logout } = useAuth();
  const [isGuardianActive, setIsGuardianActive] = useState(false);
  const [threatLevel, setThreatLevel] = useState<string>('SAFE');
  const [threatScore, setThreatScore] = useState(0);
  const [stats, setStats] = useState({ total_alerts: 0, critical_alerts: 0, evidence_collected: 0, trusted_contacts: 0 });
  const [statsLoading, setStatsLoading] = useState(true);
  const [lastAnalysis, setLastAnalysis] = useState<any>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [detectedKeywords, setDetectedKeywords] = useState<string[]>([]);
  const [micStatus, setMicStatus] = useState<'off' | 'listening' | 'alert'>('off');
  const [autoSOSCount, setAutoSOSCount] = useState(0);
  const [manualInput, setManualInput] = useState('');
  const [sosLog, setSOSLog] = useState<string[]>([]);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0.3)).current;
  const shieldScale = useRef(new Animated.Value(0.8)).current;
  const micPulse = useRef(new Animated.Value(1)).current;
  const pollingRef = useRef<any>(null);
  const sosCooldownRef = useRef(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1.15, duration: 800, useNativeDriver: true }),
      Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, []);

  useEffect(() => {
    const glow = Animated.loop(Animated.sequence([
      Animated.timing(glowAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
      Animated.timing(glowAnim, { toValue: 0.3, duration: 1500, useNativeDriver: true }),
    ]));
    glow.start();
    return () => glow.stop();
  }, []);

  useEffect(() => {
    if (micStatus === 'listening' || micStatus === 'alert') {
      const mp = Animated.loop(Animated.sequence([
        Animated.timing(micPulse, { toValue: 1.3, duration: 600, useNativeDriver: true }),
        Animated.timing(micPulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]));
      mp.start();
      return () => mp.stop();
    }
  }, [micStatus]);

  useEffect(() => {
    Animated.spring(shieldScale, { toValue: 1, friction: 3, tension: 40, useNativeDriver: true }).start();
  }, []);


  useEffect(() => {
    if (isGuardianActive) {
      setMicStatus('listening');
      setLiveTranscript('');
      setDetectedKeywords([]);
      
      voiceDetectionService.start(
        async (transcript: string, keywords: string[]) => {
          await handlePanicDetected(transcript, keywords);
        },
        (text: string) => { setLiveTranscript(text); }
      );

      sensorService.startListening(async (result) => {
        if (result?.analysis) {
          setLastAnalysis(result.analysis);
          setThreatScore(Math.round(result.analysis.threat.score * 100));
          setThreatLevel(result.analysis.threat.level);
          
          if (result.analysis.threat.is_critical && !sosCooldownRef.current) {
            sosCooldownRef.current = true;
            const { status } = await Location.getForegroundPermissionsAsync();
            let lat = 0, lng = 0;
            if (status === 'granted') {
              const loc = await Location.getLastKnownPositionAsync();
              if (loc) { lat = loc.coords.latitude; lng = loc.coords.longitude; }
            }
            await executeFullSOS("Violent Shaking Detected", ["shaking"], lat, lng);
            setTimeout(() => { sosCooldownRef.current = false; }, 15000);
          }
        }
      });
    } else {
      voiceDetectionService.stop();
      sensorService.stopListening();
      setMicStatus('off');
      setThreatLevel('SAFE');
      setThreatScore(0);
      setLastAnalysis(null);
      setLiveTranscript('');
      setDetectedKeywords([]);
    }
    return () => {
      voiceDetectionService.stop();
      sensorService.stopListening();
    };
  }, [isGuardianActive]);

  const fetchStats = async () => {
    try { 
      const data = await getStats(); 
      setStats(data);
      setIsOnline(true);
    } catch (e) {
      setIsOnline(false);
    } finally {
      setStatsLoading(false);
    }
  };

  useEffect(() => { 
    fetchStats();
    const interval = setInterval(fetchStats, 10000);
    return () => clearInterval(interval);
  }, []);
  const handlePanicDetected = async (transcript: string, keywords: string[]) => {
    Vibration.vibrate([0, 100, 50, 100]); // Alarm pattern
    setDetectedKeywords(keywords);
    setMicStatus('alert');
    setLiveTranscript(transcript);
    sensorService.setAudioText(transcript);
    
    let lat = 28.6139, lng = 77.2090; 
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = loc.coords.latitude;
        lng = loc.coords.longitude;
      }
    } catch (e) {}

    try {
      const result = await evaluateThreat({
        x: 5.0, y: 9.8, z: 3.0, timestamp: Date.now(),
        audio_text: transcript, latitude: lat, longitude: lng,
      });
      if (result?.analysis) {
        setLastAnalysis(result.analysis);
        setThreatScore(Math.round(result.analysis.threat.score * 100));
        setThreatLevel(result.analysis.threat.level);
        if (result.analysis.threat.is_critical && !sosCooldownRef.current) {
          sosCooldownRef.current = true;
          await executeFullSOS(transcript, keywords, lat, lng);
          setTimeout(() => { sosCooldownRef.current = false; }, 15000);
        }
      }
    } catch (e) {
      if (!sosCooldownRef.current) {
        sosCooldownRef.current = true;
        await executeFullSOS(transcript, keywords, lat, lng);
        setTimeout(() => { sosCooldownRef.current = false; }, 15000);
      }
    }
    setTimeout(() => {
      setMicStatus('listening');
      sensorService.setAudioText(""); // Reset sync
    }, 5000);
  };

  const executeFullSOS = async (transcript: string, keywords: string[], lat: number = 28.6139, lng: number = 77.2090) => {
    setAutoSOSCount(prev => prev + 1);
    const ts = new Date().toLocaleTimeString();
    let contactsNotified = 0;
    try {
      const result = await triggerSOS({
        latitude: lat, longitude: lng,
        trigger_type: 'auto_voice', threat_score: 1.0, audio_text: transcript,
      });
      contactsNotified = result.contacts_notified || 0;
    } catch (e) { }

    try {
      const contactsData = await getContacts();
      const contacts = contactsData.contacts || [];
      const primaryContact = contacts.find((c: any) => c.is_primary) || contacts[0];
      if (primaryContact?.phone) {
        addSOSLog(`📞 Backend Dispatching Call to ${primaryContact.name} (${primaryContact.phone})...`);
      }
      contacts.forEach((c: any) => {
        addSOSLog(`📱 Backend Dispatching SMS to ${c.name} (${c.phone})`);
      });
    } catch (e) {
      addSOSLog(`📱 Local alert fallback displayed`);
    }

    sendDesktopNotification('🚨 EMERGENCY SOS', `Panic: "${keywords.join(', ')}"\nCalls and SMS dispatched.`);
    addSOSLog(`🚨 [${ts}] AUTO-SOS — keywords: ${keywords.join(', ')}`);

    Alert.alert(
      '🚨 EMERGENCY SOS ACTIVATED!',
      `🎤 Voice: "${transcript}"\n⚠️ Keywords: ${keywords.join(', ')}\n📞 Backend is calling your primary contact\n📱 SMS with GPS sent to all trusted contacts\n📍 ${lat.toFixed(4)}°N, ${lat.toFixed(4)}°E\nContacts Notified: ${contactsNotified}`,
      [{ text: 'I AM SAFE - CANCEL ALERT', style: 'cancel' }]
    );
    fetchStats();
  };

  const addSOSLog = (msg: string) => {
    setSOSLog(prev => [msg, ...prev].slice(0, 20));
  };

  const handleManualVoiceSubmit = () => {
    if (!manualInput.trim()) return;
    const text = manualInput.trim();
    const keywords = detectKeywords(text);
    if (keywords.length > 0) {
      handlePanicDetected(text, keywords);
    } else {
      setLiveTranscript(text);
      Alert.alert('No Threat', `No panic keywords in: "${text}"\n\nTry: "help me", "save me", "stop", "bachao"`);
    }
    setManualInput('');
  };

  const handleSOS = async () => {
    Vibration.vibrate(200);
    let lat = 28.6139, lng = 77.2090;
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = loc.coords.latitude;
        lng = loc.coords.longitude;
      }
    } catch (e) {}
    await executeFullSOS('Manual SOS button pressed', ['manual_sos'], lat, lng);
  };

  const simulateThreat = async () => {
    await handlePanicDetected("help me please stop leave me alone", ["help", "please", "stop", "leave me alone"]);
  };

  const getThreatColor = () => {
    if (!isGuardianActive) return '#555';
    switch (threatLevel) {
      case 'CRITICAL': return '#ff1744';
      case 'HIGH': return '#ff6d00';
      case 'MEDIUM': return '#ffc400';
      default: return '#00e676';
    }
  };

  const getMicColor = () => {
    switch (micStatus) {
      case 'alert': return '#ff1744';
      case 'listening': return '#00e676';
      default: return '#555';
    }
  };

  return (
    <LinearGradient colors={['#0f0c29', '#302b63', '#24243e']} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.topBar}>
          <View style={styles.profileBadge}>
            <Text style={styles.profileIcon}>👤</Text>
            <Text style={styles.profileName} numberOfLines={1}>
              {user?.displayName || user?.email?.split('@')[0] || 'Guardian'}
            </Text>
          </View>
          <TouchableOpacity onPress={logout} style={styles.logoutBtn} activeOpacity={0.7}>
            <Text style={styles.logoutText}>Log Out & Reset 🚪</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.connectionStatus}>
          <View style={[styles.statusDot, { backgroundColor: isOnline ? '#00e676' : '#ff1744' }]} />
          <Text style={styles.statusText}>{isOnline ? 'Connected to Guardian AI' : 'OFFLINE - Check PC Connection'}</Text>
          {!isOnline && (
            <TouchableOpacity onPress={fetchStats} style={styles.retryMiniBtn}>
              <Text style={styles.retryMiniText}>RETRY</Text>
            </TouchableOpacity>
          )}
        </View>

        <Animated.View style={[styles.headerContainer, { transform: [{ scale: shieldScale }] }]}>
          <Text style={styles.shieldIcon}>🛡️</Text>
          <Text style={styles.headerTitle}>Virtual Guardian</Text>
          <Text style={styles.headerSubtitle}>AI-Powered Safety System</Text>
        </Animated.View>

        <View style={styles.threatContainer}>
          <Animated.View style={[styles.threatRing, { borderColor: getThreatColor(), opacity: isGuardianActive ? glowAnim : 0.3, shadowColor: getThreatColor() }]}>
            <View style={[styles.threatInner, { backgroundColor: getThreatColor() + '20' }]}>
              <Text style={[styles.threatScore, { color: getThreatColor() }]}>{isGuardianActive ? `${threatScore}%` : 'OFF'}</Text>
              <Text style={[styles.threatLabel, { color: getThreatColor() }]}>{isGuardianActive ? threatLevel : 'INACTIVE'}</Text>
            </View>
          </Animated.View>
        </View>

        {isGuardianActive && (
          <View style={styles.voicePanel}>
            <View style={styles.voiceHeader}>
              <Animated.View style={[styles.micDot, { backgroundColor: getMicColor(), transform: [{ scale: micPulse }], shadowColor: getMicColor() }]} />
              <Text style={styles.voiceTitle}>{micStatus === 'alert' ? '🚨 PANIC DETECTED!' : '🎤 Voice Monitoring Active'}</Text>
            </View>
            {!voiceDetectionService.isSupported() && (
              <View style={styles.unsupportedVoice}>
                <Text style={styles.unsupportedText}>⚠️ Live voice recognition is limited on some mobile browsers. Use the test field below to verify the AI logic.</Text>
              </View>
            )}
            <View style={styles.transcriptBox}>
              <Text style={styles.transcriptLabel}>Live Transcript:</Text>
              <Text style={[styles.transcriptText, micStatus === 'alert' && { color: '#ff1744' }]}>{liveTranscript || (voiceDetectionService.isSupported() ? '(listening for speech...)' : '(Voice unavailable on this device)')}</Text>
            </View>
            <View style={styles.manualInputContainer}>
              <Text style={styles.manualInputLabel}>💬 Type to test (if mic unavailable):</Text>
              <View style={styles.manualInputRow}>
                <TextInput style={styles.manualInput} placeholder='Type "help me" or "save me"...' placeholderTextColor="rgba(255,255,255,0.3)" value={manualInput} onChangeText={setManualInput} onSubmitEditing={handleManualVoiceSubmit} returnKeyType="send" />
                <TouchableOpacity style={styles.manualSendBtn} onPress={handleManualVoiceSubmit}>
                  <Text style={styles.manualSendText}>SEND</Text>
                </TouchableOpacity>
              </View>
            </View>
            {detectedKeywords.length > 0 && (
              <View style={styles.keywordsSection}>
                <Text style={styles.keywordsTitle}>⚠️ Keywords Detected:</Text>
                <View style={styles.keywordsRow}>
                  {detectedKeywords.map((kw, i) => (
                    <View key={i} style={styles.keywordBadge}><Text style={styles.keywordBadgeText}>"{kw}"</Text></View>
                  ))}
                </View>
              </View>
            )}
            {autoSOSCount > 0 && <Text style={styles.autoSOSCounter}>🚨 Auto-SOS triggered {autoSOSCount} time(s) this session</Text>}
          </View>
        )}

        {sosLog.length > 0 && (
          <View style={styles.sosLogPanel}>
            <Text style={styles.sosLogTitle}>📡 SOS Activity Log</Text>
            {sosLog.slice(0, 5).map((log, i) => <Text key={i} style={styles.sosLogItem}>{log}</Text>)}
          </View>
        )}

        <TouchableOpacity style={[styles.toggleBtn, isGuardianActive ? styles.toggleActive : styles.toggleInactive]} onPress={() => setIsGuardianActive(!isGuardianActive)} activeOpacity={0.8}>
          <Text style={styles.toggleIcon}>{isGuardianActive ? '🟢' : '⚪'}</Text>
          <View>
            <Text style={styles.toggleText}>{isGuardianActive ? 'Guardian Active — Monitoring' : 'Tap to Activate Guardian'}</Text>
            <Text style={styles.toggleSubtext}>{isGuardianActive ? 'Voice + AI Threat detection running' : 'Enables automatic voice & live threat detection'}</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.toggleBtn, isMonitoring ? styles.toggleActive : styles.toggleInactive, { borderColor: isMonitoring ? '#38ef7d' : 'rgba(255,255,255,0.15)' }]} 
          onPress={() => setIsMonitoring(!isMonitoring)} activeOpacity={0.8}
        >
          <Text style={styles.toggleIcon}>{isMonitoring ? '📳' : '🔕'}</Text>
          <View>
            <Text style={styles.toggleText}>{isMonitoring ? 'Shake SOS is ON' : 'Shake SOS is Disabled'}</Text>
            <Text style={styles.toggleSubtext}>{isMonitoring ? 'Violent phone shakes trigger instant alerts' : 'Tap to enable background shake protection'}</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.sosContainer}>
          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
            <TouchableOpacity style={styles.sosButton} onPress={handleSOS} activeOpacity={0.7}>
              <LinearGradient colors={['#ff416c', '#ff4b2b']} style={styles.sosGradient}>
                <Text style={styles.sosIcon}>🚨</Text>
                <Text style={styles.sosText}>SOS</Text>
                <Text style={styles.sosSubtext}>Hold for Emergency</Text>
              </LinearGradient>
            </TouchableOpacity>
          </Animated.View>
        </View>

        <TouchableOpacity style={styles.simulateBtn} onPress={simulateThreat} activeOpacity={0.7}>
          <LinearGradient colors={['#667eea', '#764ba2']} style={styles.simulateGradient}>
            <Text style={styles.simulateBtnText}>⚡ Simulate Threat Attack</Text>
            <Text style={styles.simulateSubtext}>Tests full SOS pipeline with auto-call</Text>
          </LinearGradient>
        </TouchableOpacity>

        <View style={styles.statsRow}>
          <View style={[styles.statCard, { borderLeftColor: '#ff416c' }]}><Text style={styles.statNumber}>{stats.total_alerts}</Text><Text style={styles.statLabel}>Total Alerts</Text></View>
          <View style={[styles.statCard, { borderLeftColor: '#00e676' }]}><Text style={styles.statNumber}>{stats.trusted_contacts}</Text><Text style={styles.statLabel}>Contacts</Text></View>
          <View style={[styles.statCard, { borderLeftColor: '#ffc400' }]}><Text style={styles.statNumber}>{stats.evidence_collected}</Text><Text style={styles.statLabel}>Evidence</Text></View>
        </View>

        {lastAnalysis && (
          <View style={styles.analysisCard}>
            <Text style={styles.analysisTitle}>📊 Last AI Analysis</Text>
            <View style={styles.analysisRow}><Text style={styles.analysisLabel}>Motion</Text><Text style={[styles.analysisValue, { color: lastAnalysis.motion.score > 0.3 ? '#ff6d00' : '#00e676' }]}>{lastAnalysis.motion.pattern} ({(lastAnalysis.motion.score * 100).toFixed(0)}%)</Text></View>
            <View style={styles.analysisRow}><Text style={styles.analysisLabel}>Voice NLP</Text><Text style={[styles.analysisValue, { color: lastAnalysis.voice.score > 0.3 ? '#ff6d00' : '#00e676' }]}>{lastAnalysis.voice.keyword_count} keywords ({(lastAnalysis.voice.score * 100).toFixed(0)}%)</Text></View>
            {lastAnalysis.voice.keywords_detected?.length > 0 && (
              <View style={styles.analysisRow}><Text style={styles.analysisLabel}>Detected</Text><Text style={[styles.analysisValue, { color: '#ff416c' }]}>{lastAnalysis.voice.keywords_detected.join(', ')}</Text></View>
            )}
            <View style={[styles.analysisRow, { borderBottomWidth: 0 }]}><Text style={styles.analysisLabel}>Overall</Text><Text style={[styles.analysisValue, { color: lastAnalysis.threat.is_critical ? '#ff1744' : '#00e676', fontWeight: '900', fontSize: 16 }]}>{(lastAnalysis.threat.score * 100).toFixed(0)}% — {lastAnalysis.threat.level}</Text></View>
          </View>
        )}

        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.navGrid}>
          <TouchableOpacity style={styles.navCard} onPress={() => navigation.navigate('Contacts')} activeOpacity={0.7}><LinearGradient colors={['#11998e', '#38ef7d']} style={styles.navGradient}><Text style={styles.navIcon}>👥</Text><Text style={styles.navLabel}>Trusted Contacts</Text></LinearGradient></TouchableOpacity>
          <TouchableOpacity style={styles.navCard} onPress={() => navigation.navigate('AlertHistory')} activeOpacity={0.7}><LinearGradient colors={['#fc4a1a', '#f7b733']} style={styles.navGradient}><Text style={styles.navIcon}>📋</Text><Text style={styles.navLabel}>Alert History</Text></LinearGradient></TouchableOpacity>
          <TouchableOpacity style={styles.navCard} onPress={() => navigation.navigate('SafeRoutes')} activeOpacity={0.7}><LinearGradient colors={['#4facfe', '#00f2fe']} style={styles.navGradient}><Text style={styles.navIcon}>🗺️</Text><Text style={styles.navLabel}>Safe Routes</Text></LinearGradient></TouchableOpacity>
          <TouchableOpacity style={styles.navCard} onPress={simulateThreat} activeOpacity={0.7}><LinearGradient colors={['#a18cd1', '#fbc2eb']} style={styles.navGradient}><Text style={styles.navIcon}>🧪</Text><Text style={styles.navLabel}>Test AI Engine</Text></LinearGradient></TouchableOpacity>
        </View>
        <View style={{ height: 40 }} />
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: Platform.OS === 'web' ? 40 : 60 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  profileBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 },
  profileIcon: { fontSize: 16, marginRight: 8 },
  profileName: { color: '#fff', fontSize: 14, fontWeight: '700', maxWidth: 150 },
  logoutBtn: { backgroundColor: 'rgba(255,23,68,0.25)', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,23,68,0.5)' },
  logoutText: { color: '#ff1744', fontSize: 13, fontWeight: '800' },
  connectionStatus: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, marginBottom: 15, alignSelf: 'center' },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  statusText: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '600' },
  retryMiniBtn: { marginLeft: 10, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: 'rgba(255,23,68,0.2)', borderRadius: 4 },
  retryMiniText: { color: '#ff1744', fontSize: 10, fontWeight: '900' },
  headerContainer: { alignItems: 'center', marginBottom: 10 },
  shieldIcon: { fontSize: 48 },
  headerTitle: { fontSize: 28, fontWeight: '900', color: '#fff', letterSpacing: 1.5, marginTop: 8 },
  headerSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.5)', letterSpacing: 3, textTransform: 'uppercase', marginTop: 4 },
  threatContainer: { alignItems: 'center', marginVertical: 20 },
  threatRing: { width: 160, height: 160, borderRadius: 80, borderWidth: 4, justifyContent: 'center', alignItems: 'center', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.8, shadowRadius: 20, elevation: 10 },
  threatInner: { width: 140, height: 140, borderRadius: 70, justifyContent: 'center', alignItems: 'center' },
  threatScore: { fontSize: 36, fontWeight: '900' },
  threatLabel: { fontSize: 14, fontWeight: '700', letterSpacing: 2, marginTop: 4 },
  voicePanel: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(0,230,118,0.2)' },
  voiceHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  micDot: { width: 14, height: 14, borderRadius: 7, marginRight: 10, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.8, shadowRadius: 8, elevation: 5 },
  voiceTitle: { fontSize: 14, fontWeight: '700', color: '#fff' },
  transcriptBox: { backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 10, padding: 12, marginBottom: 8 },
  transcriptLabel: { fontSize: 10, color: 'rgba(255,255,255,0.4)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 },
  transcriptText: { fontSize: 14, color: 'rgba(255,255,255,0.8)', fontStyle: 'italic' },
  manualInputContainer: { marginTop: 8, marginBottom: 8 },
  manualInputLabel: { fontSize: 11, color: 'rgba(255,255,255,0.5)', marginBottom: 6 },
  manualInputRow: { flexDirection: 'row', alignItems: 'center' },
  manualInput: { flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 10, padding: 12, color: '#fff', fontSize: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  manualSendBtn: { backgroundColor: '#ff416c', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, marginLeft: 8 },
  manualSendText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  keywordsSection: { marginTop: 8 },
  keywordsTitle: { fontSize: 12, color: '#ff1744', fontWeight: '700', marginBottom: 6 },
  keywordsRow: { flexDirection: 'row', flexWrap: 'wrap' },
  keywordBadge: { backgroundColor: 'rgba(255,23,68,0.2)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, marginRight: 6, marginBottom: 4, borderWidth: 1, borderColor: 'rgba(255,23,68,0.4)' },
  keywordBadgeText: { fontSize: 12, color: '#ff1744', fontWeight: '600' },
  unsupportedVoice: { backgroundColor: 'rgba(255,109,0,0.1)', padding: 10, borderRadius: 8, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(255,109,0,0.3)' },
  unsupportedText: { color: '#ff6d00', fontSize: 11, textAlign: 'center', fontWeight: 'bold' },
  autoSOSCounter: { fontSize: 11, color: '#ff6d00', marginTop: 8, fontWeight: '600' },
  sosLogPanel: { backgroundColor: 'rgba(255,23,68,0.08)', borderRadius: 14, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,23,68,0.2)' },
  sosLogTitle: { fontSize: 14, fontWeight: '700', color: '#ff416c', marginBottom: 10 },
  sosLogItem: { fontSize: 11, color: 'rgba(255,255,255,0.6)', marginBottom: 6, lineHeight: 16 },
  toggleBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, marginBottom: 20 },
  toggleActive: { backgroundColor: 'rgba(0,230,118,0.15)', borderWidth: 1, borderColor: 'rgba(0,230,118,0.4)' },
  toggleInactive: { backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  toggleIcon: { fontSize: 18, marginRight: 12 },
  toggleText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  toggleSubtext: { color: 'rgba(255,255,255,0.4)', fontSize: 11, marginTop: 2 },
  sosContainer: { alignItems: 'center', marginBottom: 20 },
  sosButton: { width: 160, height: 160, borderRadius: 80, overflow: 'hidden' },
  sosGradient: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  sosIcon: { fontSize: 32 },
  sosText: { fontSize: 32, fontWeight: '900', color: '#fff', marginTop: 4 },
  sosSubtext: { fontSize: 10, color: 'rgba(255,255,255,0.7)', marginTop: 4 },
  simulateBtn: { marginBottom: 20, borderRadius: 16, overflow: 'hidden' },
  simulateGradient: { paddingVertical: 16, paddingHorizontal: 24, alignItems: 'center' },
  simulateBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  simulateSubtext: { color: 'rgba(255,255,255,0.6)', fontSize: 11, marginTop: 4 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  statCard: { flex: 1, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 16, marginHorizontal: 4, borderLeftWidth: 3, alignItems: 'center' },
  statNumber: { fontSize: 26, fontWeight: '900', color: '#fff' },
  statLabel: { fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 4, textTransform: 'uppercase', letterSpacing: 1 },
  analysisCard: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 20, marginBottom: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  analysisTitle: { fontSize: 16, fontWeight: '700', color: '#fff', marginBottom: 14 },
  analysisRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  analysisLabel: { fontSize: 13, color: 'rgba(255,255,255,0.5)' },
  analysisValue: { fontSize: 13, fontWeight: '600', color: '#fff' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#fff', marginBottom: 14 },
  navGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  navCard: { width: (width - 52) / 2, borderRadius: 16, overflow: 'hidden', marginBottom: 12 },
  navGradient: { paddingVertical: 28, paddingHorizontal: 18, alignItems: 'center' },
  navIcon: { fontSize: 32 },
  navLabel: { color: '#fff', fontSize: 13, fontWeight: '700', marginTop: 10, textAlign: 'center' },
});
