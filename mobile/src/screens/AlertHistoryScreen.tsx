import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, ActivityIndicator, RefreshControl, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { getAlerts } from '../services/ApiService';

export function AlertHistoryScreen() {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { fetchAlerts(); }, []);

  const fetchAlerts = async () => {
    try {
      const data = await getAlerts();
      setAlerts(data.alerts || []);
    } catch (e) { }
    setLoading(false);
    setRefreshing(false);
  };

  const getLevelStyle = (level: string) => {
    switch (level) {
      case 'CRITICAL': return { bg: 'rgba(255,23,68,0.12)', border: '#ff1744', text: '#ff1744', icon: '🔴' };
      case 'HIGH': return { bg: 'rgba(255,109,0,0.12)', border: '#ff6d00', text: '#ff6d00', icon: '🟠' };
      case 'MEDIUM': return { bg: 'rgba(255,196,0,0.12)', border: '#ffc400', text: '#ffc400', icon: '🟡' };
      default: return { bg: 'rgba(0,230,118,0.12)', border: '#00e676', text: '#00e676', icon: '🟢' };
    }
  };

  const formatTime = (timestamp: string) => {
    try {
      const date = new Date(timestamp);
      return date.toLocaleString();
    } catch { return timestamp; }
  };

  return (
    <LinearGradient colors={['#0f0c29', '#302b63', '#24243e']} style={styles.container}>
      {/* ─── Summary Header ─── */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={[styles.summaryNumber, { color: '#ff1744' }]}>{alerts.filter(a => a.threat_level === 'CRITICAL').length}</Text>
          <Text style={styles.summaryLabel}>Critical</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={[styles.summaryNumber, { color: '#ff6d00' }]}>{alerts.filter(a => a.threat_level === 'HIGH').length}</Text>
          <Text style={styles.summaryLabel}>High</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={[styles.summaryNumber, { color: '#fff' }]}>{alerts.length}</Text>
          <Text style={styles.summaryLabel}>Total</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#667eea" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={alerts}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchAlerts(); }} tintColor="#fff" />}
          renderItem={({ item }) => {
            const level = getLevelStyle(item.threat_level);
            return (
              <View style={[styles.alertCard, { backgroundColor: level.bg, borderLeftColor: level.border }]}>
                <View style={styles.alertHeader}>
                  <Text style={styles.alertIcon}>{level.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.alertLevel, { color: level.text }]}>{item.threat_level} THREAT</Text>
                    <Text style={styles.alertTime}>{formatTime(item.timestamp)}</Text>
                  </View>
                  <View style={[styles.scoreBadge, { borderColor: level.border }]}>
                    <Text style={[styles.scoreText, { color: level.text }]}>{(item.threat_score * 100).toFixed(0)}%</Text>
                  </View>
                </View>

                {/* Details */}
                <View style={styles.detailsRow}>
                  {item.motion_pattern && (
                    <View style={styles.tag}>
                      <Text style={styles.tagText}>📱 {item.motion_pattern}</Text>
                    </View>
                  )}
                  {item.trigger_type && (
                    <View style={styles.tag}>
                      <Text style={styles.tagText}>⚡ {item.trigger_type}</Text>
                    </View>
                  )}
                </View>

                {item.keywords && item.keywords.length > 0 && (
                  <View style={styles.keywordsRow}>
                    <Text style={styles.keywordsLabel}>Keywords: </Text>
                    {item.keywords.map((kw: string, i: number) => (
                      <View key={i} style={styles.keywordChip}>
                        <Text style={styles.keywordText}>"{kw}"</Text>
                      </View>
                    ))}
                  </View>
                )}

                {item.latitude && (
                  <Text style={styles.locationText}>
                    📍 {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                  </Text>
                )}
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>✅</Text>
              <Text style={styles.emptyTitle}>No Alerts Yet</Text>
              <Text style={styles.emptyText}>Your safety history is clean. Alerts will appear here when threats are detected.</Text>
            </View>
          }
        />
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },

  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  summaryCard: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14,
    padding: 16, marginHorizontal: 4, alignItems: 'center',
  },
  summaryNumber: { fontSize: 28, fontWeight: '900' },
  summaryLabel: { fontSize: 11, color: 'rgba(255,255,255,0.4)', marginTop: 4, textTransform: 'uppercase', letterSpacing: 1 },

  alertCard: {
    borderRadius: 14, padding: 16, marginBottom: 12,
    borderLeftWidth: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
  },
  alertHeader: { flexDirection: 'row', alignItems: 'center' },
  alertIcon: { fontSize: 24, marginRight: 12 },
  alertLevel: { fontSize: 15, fontWeight: '800', letterSpacing: 1 },
  alertTime: { fontSize: 11, color: 'rgba(255,255,255,0.4)', marginTop: 2 },
  scoreBadge: {
    borderWidth: 2, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4,
  },
  scoreText: { fontSize: 14, fontWeight: '800' },

  detailsRow: { flexDirection: 'row', marginTop: 12, flexWrap: 'wrap' },
  tag: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, marginRight: 8 },
  tagText: { fontSize: 11, color: 'rgba(255,255,255,0.6)' },

  keywordsRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, alignItems: 'center' },
  keywordsLabel: { fontSize: 11, color: 'rgba(255,255,255,0.4)' },
  keywordChip: { backgroundColor: 'rgba(255,65,108,0.15)', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, marginLeft: 6, marginTop: 4 },
  keywordText: { fontSize: 11, color: '#ff416c', fontWeight: '600' },

  locationText: { fontSize: 11, color: 'rgba(255,255,255,0.35)', marginTop: 8 },

  emptyContainer: { alignItems: 'center', marginTop: 60 },
  emptyIcon: { fontSize: 48 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: '#fff', marginTop: 16 },
  emptyText: { fontSize: 13, color: 'rgba(255,255,255,0.4)', textAlign: 'center', marginTop: 8, maxWidth: 280 },
});
