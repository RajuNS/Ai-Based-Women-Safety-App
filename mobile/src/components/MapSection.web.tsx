import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface MapSectionProps {
  startCoords: { lat: number; lng: number };
  endCoords: { lat: number; lng: number };
}

export function MapSection({ startCoords, endCoords }: MapSectionProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>🗺️ Map is only available on mobile devices</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 200, width: '100%', borderRadius: 16, overflow: 'hidden', marginBottom: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)'
  },
  text: { color: 'rgba(255,255,255,0.5)', fontSize: 14 }
});
