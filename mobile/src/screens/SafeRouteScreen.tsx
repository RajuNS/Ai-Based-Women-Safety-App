import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ActivityIndicator, FlatList, TextInput, TouchableOpacity
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { getSafeRoutes } from '../services/ApiService';
import { MapSection } from '../components/MapSection';

export function SafeRouteScreen() {
  const [routes, setRoutes] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [startLocation, setStartLocation] = useState('');
  const [endLocation, setEndLocation] = useState('');
  const [startCoords, setStartCoords] = useState<{ lat: number, lng: number } | null>(null);
  const [endCoords, setEndCoords] = useState<{ lat: number, lng: number } | null>(null);

  const fetchRoutes = async () => {
    if (!startLocation || !endLocation) return;
    setLoading(true);
    try {
      const data = await getSafeRoutes(startLocation, endLocation);
      setRoutes(data.routes || []);
      setStartCoords(data.start_coords || null);
      setEndCoords(data.end_coords || null);
    } catch (e) {
      console.error("Failed to fetch routes", e);
      setRoutes([]);
      setStartCoords(null);
      setEndCoords(null);
    }
    setLoading(false);
  };

  const getScoreColor = (score: number): [string, string] => {
    if (score >= 80) return ['#11998e', '#38ef7d'];
    if (score >= 60) return ['#F2994A', '#f7b733'];
    return ['#ff416c', '#ff4b2b'];
  };

  const getScoreLabel = (score: number) => {
    if (score >= 80) return 'SAFE';
    if (score >= 60) return 'MODERATE';
    return 'RISKY';
  };

  const getCrowdIcon = (density: string) => {
    switch (density) {
      case 'high': return '👥👥👥';
      case 'medium': return '👥👥';
      case 'low': return '👤';
      default: return '—';
    }
  };

  const getFeatureIcon = (feature: string) => {
    const icons: { [key: string]: string } = {
      street_lights: '💡', cctv_cameras: '📹', police_station_nearby: '🚔',
      shops_open: '🏪', busy_area: '🏙️', residential_area: '🏠', partial_lighting: '🔦',
    };
    return icons[feature] || '📍';
  };

  return (
    <LinearGradient colors={['#0f0c29', '#302b63', '#24243e']} style={styles.container}>
      {/* ─── Header Info ─── */}
      <View style={styles.headerCard}>
        <Text style={styles.headerIcon}>🗺️</Text>
        <Text style={styles.headerTitle}>Safe Route Navigator</Text>

        <TextInput
          style={styles.input}
          placeholder="Starting Location (e.g. Current Location)"
          placeholderTextColor="rgba(255,255,255,0.4)"
          value={startLocation}
          onChangeText={setStartLocation}
        />
        <TextInput
          style={styles.input}
          placeholder="Ending Location (e.g. Downtown)"
          placeholderTextColor="rgba(255,255,255,0.4)"
          value={endLocation}
          onChangeText={setEndLocation}
        />

        <TouchableOpacity style={styles.findButton} onPress={fetchRoutes}>
          <LinearGradient colors={['#4facfe', '#00f2fe']} style={styles.findGradient}>
            <Text style={styles.findButtonText}>Find Safe Routes</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {startCoords && endCoords && !loading && (
        <MapSection startCoords={startCoords} endCoords={endCoords} />
      )}

      {loading ? (
        <ActivityIndicator size="large" color="#4facfe" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={routes}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => {
            const colors = getScoreColor(item.safety_score);
            return (
              <View style={styles.routeCard}>
                {/* Rank Badge */}
                <View style={styles.rankBadge}>
                  <LinearGradient colors={colors} style={styles.rankGradient}>
                    <Text style={styles.rankText}>#{index + 1}</Text>
                  </LinearGradient>
                </View>

                <View style={styles.routeContent}>
                  {/* Route Name & Score */}
                  <View style={styles.routeHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.routeName}>{item.name}</Text>
                      <Text style={styles.routeMeta}>
                        {item.distance_km} km • {item.estimated_time_min} min walk
                      </Text>
                    </View>
                    <View style={styles.scoreCircle}>
                      <LinearGradient colors={colors} style={styles.scoreGradient}>
                        <Text style={styles.routeScore}>{item.safety_score}</Text>
                        <Text style={styles.scoreUnit}>{getScoreLabel(item.safety_score)}</Text>
                      </LinearGradient>
                    </View>
                  </View>

                  {/* Safety Features */}
                  <View style={styles.featuresRow}>
                    {item.features?.map((f: string, i: number) => (
                      <View key={i} style={styles.featureChip}>
                        <Text style={styles.featureText}>{getFeatureIcon(f)} {f.replace(/_/g, ' ')}</Text>
                      </View>
                    ))}
                  </View>

                  {/* Crowd Density */}
                  <View style={styles.crowdRow}>
                    <Text style={styles.crowdLabel}>Crowd Density:</Text>
                    <Text style={styles.crowdValue}>{getCrowdIcon(item.crowd_density)} {item.crowd_density}</Text>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },

  headerCard: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginBottom: 20, alignItems: 'center',
  },
  headerIcon: { fontSize: 36 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#fff', marginTop: 10, marginBottom: 16 },

  input: {
    width: '100%', backgroundColor: 'rgba(0,0,0,0.3)', color: '#fff',
    borderRadius: 8, paddingHorizontal: 16, paddingVertical: 12,
    marginBottom: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)'
  },
  findButton: { width: '100%', marginTop: 8, borderRadius: 8, overflow: 'hidden' },
  findGradient: { paddingVertical: 14, alignItems: 'center' },
  findButtonText: { color: '#fff', fontWeight: '700', fontSize: 16 },

  routeCard: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16,
    marginBottom: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    flexDirection: 'row', overflow: 'hidden',
  },
  rankBadge: { width: 48 },
  rankGradient: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  rankText: { color: '#fff', fontWeight: '900', fontSize: 16 },
  routeContent: { flex: 1, padding: 16 },

  routeHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  routeName: { fontSize: 16, fontWeight: '700', color: '#fff' },
  routeMeta: { fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 4 },

  scoreCircle: { width: 60, height: 60, borderRadius: 30, overflow: 'hidden' },
  scoreGradient: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  routeScore: { fontSize: 20, fontWeight: '900', color: '#fff' },
  scoreUnit: { fontSize: 7, fontWeight: '700', color: 'rgba(255,255,255,0.8)', letterSpacing: 1 },

  featuresRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 },
  featureChip: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 5, marginRight: 6, marginBottom: 6,
  },
  featureText: { fontSize: 11, color: 'rgba(255,255,255,0.6)', textTransform: 'capitalize' },

  crowdRow: { flexDirection: 'row', alignItems: 'center' },
  crowdLabel: { fontSize: 12, color: 'rgba(255,255,255,0.4)' },
  crowdValue: { fontSize: 12, color: 'rgba(255,255,255,0.7)', fontWeight: '600', marginLeft: 8, textTransform: 'capitalize' },
});
