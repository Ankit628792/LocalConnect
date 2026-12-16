
import React, { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  StatusBar,
} from 'react-native';

import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import HostScreen from './src/screens/HostScreen';
import ClientScreen from './src/screens/ClientScreen';

type Screen = 'home' | 'host' | 'client';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');

  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle="dark-content"
      />

      <SafeAreaView
        style={styles.container}
        edges={['top', 'bottom']}>

        {screen === 'home' ? (
          <View style={styles.home}>
            <Text style={styles.brand}>LOCAL CONNECT</Text>
            <Text style={styles.title}>
              Connect.{"\n"}Face to face.
            </Text>
            <Text style={styles.subtitle}>
              Private video calls over your local network.
              No cloud. No external server.
            </Text>

            <View style={styles.actions}>
              <Pressable
                style={styles.card}
                onPress={() => setScreen('host')}>
                <Text style={styles.cardTitle}>Host a call →</Text>
                <Text style={styles.cardDescription}>
                  Start a room and invite another device.
                </Text>
              </Pressable>

              <Pressable
                style={styles.card}
                onPress={() => setScreen('client')}>
                <Text style={styles.cardTitle}>Join a call →</Text>
                <Text style={styles.cardDescription}>
                  Connect using a Host IP and room ID.
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <>
            <Pressable
              onPress={() => setScreen('home')}
              style={styles.back}>
              <Text style={styles.backText}>← Back to Home</Text>
            </Pressable>

            {screen === 'host' ? <HostScreen /> : <ClientScreen />}
          </>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  home: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 22,
  },
  brand: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 3,
  },
  title: {
    color: '#0F172A',
    fontSize: 48,
    fontWeight: '800',
    letterSpacing: -2,
    lineHeight: 54,
  },
  subtitle: {
    color: '#64748B',
    fontSize: 16,
    lineHeight: 25,
  },
  actions: {
    gap: 14,
    marginTop: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 18,
    padding: 22,
    gap: 10,
  },
  cardTitle: {
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '700',
  },
  cardDescription: {
    color: '#64748B',
    fontSize: 14,
  },
  back: {
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  backText: {
    color: '#2563EB',
    fontWeight: '700',
    fontSize: 15,
  },
});
