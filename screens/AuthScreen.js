import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';

const ERRORS = {
  'auth/user-not-found':      'No account found with this email.',
  'auth/wrong-password':      'Incorrect password.',
  'auth/email-already-in-use':'An account already exists with this email.',
  'auth/invalid-email':       'Invalid email address.',
  'auth/too-many-requests':   'Too many attempts. Try again later.',
  'auth/invalid-credential':  'Invalid email or password.',
};

export default function AuthScreen() {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const isSignup = mode === 'signup';

  async function handleSubmit() {
    if (!email || !password) { Alert.alert('Error', 'Email and password are required.'); return; }
    if (password.length < 6) { Alert.alert('Error', 'Password must be at least 6 characters.'); return; }
    setLoading(true);
    try {
      if (isSignup) await signup(email.trim(), password, name.trim() || undefined);
      else           await login(email.trim(), password);
    } catch (err) {
      Alert.alert('Error', ERRORS[err.code] || err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <View style={styles.logoBox}>
          <Text style={styles.logoIcon}>📐</Text>
          <Text style={styles.logoTitle}>CFT Calculator</Text>
          <Text style={styles.logoSub}>Professional Billing App</Text>
        </View>

        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, !isSignup && styles.tabActive]}
            onPress={() => setMode('login')}
          >
            <Text style={[styles.tabText, !isSignup && styles.tabTextActive]}>Login</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, isSignup && styles.tabActive]}
            onPress={() => setMode('signup')}
          >
            <Text style={[styles.tabText, isSignup && styles.tabTextActive]}>Sign Up</Text>
          </TouchableOpacity>
        </View>

        {isSignup && (
          <View style={styles.field}>
            <Text style={styles.label}>Name (optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="Your name or company"
              placeholderTextColor="#C0C0B5"
              value={name}
              onChangeText={setName}
            />
          </View>
        )}

        <View style={styles.field}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            placeholder="you@example.com"
            placeholderTextColor="#C0C0B5"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordWrap}>
            <TextInput
              style={styles.passwordInput}
              placeholder={isSignup ? 'At least 6 characters' : '••••••••'}
              placeholderTextColor="#C0C0B5"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              onPress={() => setShowPassword(v => !v)}
              style={styles.eyeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.eyeIcon}>{showPassword ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.submitBtn, loading && styles.submitDisabled]}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color="#1E5C0A" />
            : <Text style={styles.submitText}>{isSignup ? 'Create Account' : 'Login'}</Text>
          }
        </TouchableOpacity>

        <View style={styles.switchRow}>
          <Text style={styles.switchText}>
            {isSignup ? 'Already have an account? ' : "Don't have an account? "}
          </Text>
          <TouchableOpacity onPress={() => setMode(isSignup ? 'login' : 'signup')}>
            <Text style={styles.switchLink}>{isSignup ? 'Login' : 'Sign Up'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', backgroundColor: '#FFF9FA', padding: 20 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 28, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 4 },
  logoBox: { alignItems: 'center', marginBottom: 28 },
  logoIcon: { fontSize: 40, marginBottom: 8 },
  logoTitle: { fontSize: 22, fontWeight: '800', color: '#1E5C0A', marginBottom: 4 },
  logoSub: { fontSize: 12, color: '#999', letterSpacing: 0.5 },
  tabs: { flexDirection: 'row', backgroundColor: '#F5F5F0', borderRadius: 10, padding: 4, marginBottom: 22 },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center' },
  tabActive: { backgroundColor: '#DCF0C3' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#888' },
  tabTextActive: { color: '#1E5C0A' },
  field: { marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '600', color: '#666', marginBottom: 5 },
  input: { borderWidth: 1, borderColor: '#E0E0D8', borderRadius: 8, padding: 12, fontSize: 14, color: '#333', backgroundColor: '#FAFAF8' },
  passwordWrap: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: '#E0E0D8', borderRadius: 8,
    backgroundColor: '#FAFAF8',
  },
  passwordInput: { flex: 1, padding: 12, fontSize: 14, color: '#333' },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  eyeIcon: { fontSize: 18 },
  submitBtn: { backgroundColor: '#DCF0C3', borderWidth: 1.5, borderColor: '#A8D080', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 6 },
  submitDisabled: { opacity: 0.6 },
  submitText: { fontSize: 14, fontWeight: '700', color: '#1E5C0A' },
  switchRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 18, flexWrap: 'wrap' },
  switchText: { fontSize: 13, color: '#888' },
  switchLink: { fontSize: 13, color: '#1E5C0A', fontWeight: '700', textDecorationLine: 'underline' },
});
