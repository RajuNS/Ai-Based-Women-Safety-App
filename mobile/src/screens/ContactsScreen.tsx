import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity,
  Alert, ActivityIndicator, Platform, Vibration
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { getContacts, addContact, deleteContact } from '../services/ApiService';

export function ContactsScreen() {
  const [contacts, setContacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);

  useEffect(() => { fetchContacts(); }, []);

  const fetchContacts = async () => {
    try {
      const data = await getContacts();
      setContacts(data.contacts || []);
    } catch (e) {
      const msg =
        (e as any)?.response?.data?.detail ||
        (e as any)?.message ||
        'Could not load contacts.';
      Alert.alert('Error', msg);
      setContacts([{ id: '1', name: 'Emergency Services', phone: '112', relationship: 'Emergency', is_primary: true }]);
    }
    setLoading(false);
  };

  const handleAdd = async () => {
    if (!name.trim() || !phone.trim()) {
      Alert.alert('Missing Info', 'Please enter both name and phone number.');
      return;
    }
    try {
      await addContact({ name: name.trim(), phone: phone.trim(), relationship: relationship.trim() || 'Other', is_primary: isPrimary });
      Vibration.vibrate(50);
      setName(''); setPhone(''); setRelationship(''); setIsPrimary(false);
      fetchContacts();
    } catch (e) {
      const msg =
        (e as any)?.response?.data?.detail ||
        (e as any)?.message ||
        'Could not add contact.';
      Alert.alert('Error', msg);
    }
  };

  const handleDelete = async (id: string, contactName: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`Remove ${contactName} from trusted contacts?`)) {
        try {
          await deleteContact(id);
          Vibration.vibrate(100);
          fetchContacts();
        } catch (e: any) {
          Alert.alert('Error', `Could not remove ${contactName}.`);
        }
      }
    } else {
      Alert.alert('Remove Contact', `Remove ${contactName} from trusted contacts?`, [
        { text: 'Cancel' },
        {
          text: 'Remove', style: 'destructive', onPress: async () => {
            try {
              await deleteContact(id);
              Vibration.vibrate(100);
              fetchContacts();
            } catch (e: any) {
              Alert.alert('Error', `Could not remove ${contactName}.`);
            }
          }
        },
      ]);
    }
  };

  return (
    <LinearGradient colors={['#0f0c29', '#302b63', '#24243e']} style={styles.container}>
      {/* ─── Add Contact Form ─── */}
      <View style={styles.formCard}>
        <Text style={styles.formTitle}>➕ Add Trusted Contact</Text>
        <TextInput style={styles.input} placeholder="Full Name" placeholderTextColor="rgba(255,255,255,0.4)"
          value={name} onChangeText={setName} />
        <TextInput style={styles.input} placeholder="Phone Number" placeholderTextColor="rgba(255,255,255,0.4)"
          value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <TextInput style={styles.input} placeholder="Relationship (Family, Friend, etc.)" placeholderTextColor="rgba(255,255,255,0.4)"
          value={relationship} onChangeText={setRelationship} />

        <TouchableOpacity style={styles.checkboxRow} onPress={() => setIsPrimary(!isPrimary)}>
          <View style={[styles.checkbox, isPrimary && styles.checkboxChecked]}>
            {isPrimary && <Text style={{ color: '#fff', fontSize: 12 }}>✓</Text>}
          </View>
          <Text style={styles.checkboxLabel}>Set as primary emergency contact</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={handleAdd} activeOpacity={0.7} style={{ borderRadius: 12, overflow: 'hidden' }}>
          <LinearGradient colors={['#11998e', '#38ef7d']} style={styles.addBtn}>
            <Text style={styles.addBtnText}>Add Contact</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* ─── Contacts List ─── */}
      <Text style={styles.listTitle}>Your Trusted Contacts ({contacts.length})</Text>
      {loading ? (
        <ActivityIndicator size="large" color="#38ef7d" style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={contacts}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <View style={styles.contactCard}>
              <View style={styles.contactInfo}>
                <View style={styles.contactLeft}>
                  <View style={[styles.avatar, item.is_primary && styles.avatarPrimary]}>
                    <Text style={styles.avatarText}>{item.name?.charAt(0)?.toUpperCase()}</Text>
                  </View>
                  <View>
                    <Text style={styles.contactName}>
                      {item.name} {item.is_primary ? '⭐' : ''}
                    </Text>
                    <Text style={styles.contactPhone}>{item.phone}</Text>
                    <Text style={styles.contactRelation}>{item.relationship}</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => handleDelete(item.id, item.name)} style={styles.deleteBtn}>
                  <Text style={styles.deleteText}>✕</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No contacts added yet. Add your first trusted contact above.</Text>
          }
        />
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },

  formCard: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16, padding: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginBottom: 24,
  },
  formTitle: { fontSize: 17, fontWeight: '700', color: '#fff', marginBottom: 16 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 14,
    color: '#fff', fontSize: 15, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  checkbox: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center', alignItems: 'center', marginRight: 10,
  },
  checkboxChecked: { backgroundColor: '#38ef7d', borderColor: '#38ef7d' },
  checkboxLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 13 },
  addBtn: { paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  addBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  listTitle: { fontSize: 16, fontWeight: '700', color: 'rgba(255,255,255,0.7)', marginBottom: 12 },

  contactCard: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 16,
    marginBottom: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  contactInfo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  contactLeft: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center', marginRight: 14,
  },
  avatarPrimary: { backgroundColor: 'rgba(56,239,125,0.25)' },
  avatarText: { fontSize: 18, fontWeight: '800', color: '#fff' },
  contactName: { fontSize: 16, fontWeight: '600', color: '#fff' },
  contactPhone: { fontSize: 13, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
  contactRelation: { fontSize: 11, color: 'rgba(255,255,255,0.3)', marginTop: 2, textTransform: 'uppercase', letterSpacing: 1 },
  deleteBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,23,68,0.15)',
    justifyContent: 'center', alignItems: 'center',
  },
  deleteText: { color: '#ff1744', fontSize: 18, fontWeight: '700' },
  emptyText: { color: 'rgba(255,255,255,0.3)', textAlign: 'center', marginTop: 30, fontSize: 14 },
});
