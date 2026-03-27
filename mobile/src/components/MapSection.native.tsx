import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

interface MapSectionProps {
  startCoords: { lat: number; lng: number };
  endCoords: { lat: number; lng: number };
}

export function MapSection({ startCoords, endCoords }: MapSectionProps) {
  return (
    <View style={styles.mapContainer}>
      <MapView
        style={styles.map}
        toolbarEnabled={false}
        initialRegion={{
          latitude: (startCoords.lat + endCoords.lat) / 2,
          longitude: (startCoords.lng + endCoords.lng) / 2,
          latitudeDelta: Math.abs(startCoords.lat - endCoords.lat) * 1.5 + 0.05,
          longitudeDelta: Math.abs(startCoords.lng - endCoords.lng) * 1.5 + 0.05,
        }}
      >
        <Marker coordinate={{ latitude: startCoords.lat, longitude: startCoords.lng }} title="Start" pinColor="blue" />
        <Marker coordinate={{ latitude: endCoords.lat, longitude: endCoords.lng }} title="End" pinColor="red" />
        <Polyline
          coordinates={[
            { latitude: startCoords.lat, longitude: startCoords.lng },
            { latitude: endCoords.lat, longitude: endCoords.lng }
          ]}
          strokeColor="#38ef7d"
          strokeWidth={4}
        />
      </MapView>
      
      <TouchableOpacity 
        style={styles.mapNavigateButton} 
        onPress={() => {
          const url = `https://www.google.com/maps/dir/?api=1&origin=${startCoords.lat},${startCoords.lng}&destination=${endCoords.lat},${endCoords.lng}&travelmode=driving`;
          Linking.openURL(url);
        }}
      >
        <Text style={styles.mapNavigateText}>Navigate on Google Maps 🧭</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  mapContainer: {
    height: 300, width: '100%', borderRadius: 16, overflow: 'hidden', marginBottom: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', position: 'relative'
  },
  map: { width: '100%', height: '100%' },
  mapNavigateButton: {
    position: 'absolute', bottom: 12, left: 16, right: 16,
    backgroundColor: '#fff', paddingVertical: 12, borderRadius: 8,
    alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2}, shadowOpacity: 0.3, elevation: 5
  },
  mapNavigateText: { color: '#000', fontWeight: '800', fontSize: 14 }
});
