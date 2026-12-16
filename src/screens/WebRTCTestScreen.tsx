
import React, { useState } from 'react';
import {
    View,
    Text,
    Button,
    StyleSheet,
    Alert,
} from 'react-native';

import NativeBridge from '../services/NativeBridge';
import { requestMediaPermissions } from '../services/MediaPermissions';
import LocalConnectVideoView from '../components/LocalConnectVideoView';

export default function WebRTCTestScreen() {
    const [status, setStatus] = useState('Not initialized');
    const [started, setStarted] = useState(false);

    const startTest = async () => {
        try {
            setStatus('Requesting permissions...');

            const granted = await requestMediaPermissions();

            if (!granted) {
                Alert.alert('Permissions required', 'Camera and microphone access are required.');
                setStatus('Permissions denied');
                return;
            }

            setStatus('Initializing WebRTC...');

            await NativeBridge.initializeWebRTC();

            setStatus('Creating peer connection...');

            const created = await NativeBridge.createPeerConnection();

            if (!created) {
                throw new Error('Could not create peer connection');
            }

            setStatus('Starting camera and microphone...');

            const mediaStarted = await NativeBridge.startLocalMedia();

            if (!mediaStarted) {
                throw new Error('Could not start local media');
            }

            setStarted(true);
            setStatus('Local media running');
        } catch (error) {
            console.error('WebRTC test error:', error);
            setStatus('Error: ' + String(error));
        }
    };

    const stopTest = async () => {
        try {
            await NativeBridge.closeWebRTC();
            setStarted(false);
            setStatus('WebRTC stopped');
        } catch (error) {
            setStatus('Stop error: ' + String(error));
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>WebRTC Camera Test</Text>

            <Text style={styles.status}>{status}</Text>

            {started && (
                <LocalConnectVideoView
                    streamType="local"
                    style={styles.video}
                />
            )}

            <View style={styles.controls}>
                {!started ? (
                    <Button title="Start Camera Test" onPress={startTest} />
                ) : (
                    <>
                        <Button
                            title="Switch Camera"
                            onPress={() => NativeBridge.switchCamera()}
                        />
                        <Button
                            title="Mute / Unmute Mic"
                            onPress={() => NativeBridge.setMicrophoneEnabled(false)}
                        />
                        <Button
                            title="Stop Test"
                            onPress={stopTest}
                            color="red"
                        />
                    </>
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 20,
        backgroundColor: '#101114',
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        color: 'white',
        marginBottom: 16,
    },
    status: {
        color: '#b8c0cc',
        marginBottom: 20,
    },
    video: {
        width: '100%',
        height: 360,
        backgroundColor: '#252830',
        borderRadius: 12,
    },
    controls: {
        gap: 16,
        marginTop: 24,
    },
});
