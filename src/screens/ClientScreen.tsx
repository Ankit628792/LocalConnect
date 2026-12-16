
import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    Button,
    StyleSheet,
    ActivityIndicator,
    ScrollView
} from 'react-native';

import NativeBridge from '../services/NativeBridge';
import {
    parseNativeEvent,
    parseSignalingMessage,
} from '../services/NativeEventParser';
import { prepareWebRTC, closeCall } from '../services/CallService';
import LocalConnectVideoView from '../components/LocalConnectVideoView';

export default function ClientScreen() {
    const [hostIp, setHostIp] = useState('');
    const [roomId, setRoomId] = useState('');
    const [status, setStatus] = useState('Not connected');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [joined, setJoined] = useState(false);
    const [callRequested, setCallRequested] = useState(false);
    const [inCall, setInCall] = useState(false);
    const [micEnabled, setMicEnabled] = useState(true);
    const [cameraEnabled, setCameraEnabled] = useState(true);

    useEffect(() => {
        const subscription = NativeBridge.addEventListener(event => {
            const nativeEvent = parseNativeEvent(event);

            if (!nativeEvent) {
                return;
            }

            switch (nativeEvent.type) {
                case 'connected':
                    setStatus('Connected to Host. Joining room...');
                    break;

                case 'joined':
                    setJoined(true);
                    setLoading(false);
                    setStatus('Successfully joined. Ready to call.');
                    break;

                case 'join_rejected':
                    setLoading(false);
                    setJoined(false);
                    setStatus('Room rejected');
                    setError('Invalid room ID');
                    break;

                case 'connection_error':
                    setLoading(false);
                    setStatus('Connection failed');
                    setError(String(nativeEvent.data ?? 'Connection failed'));
                    break;

                case 'disconnected':
                    setLoading(false);
                    setJoined(false);
                    setCallRequested(false);
                    setInCall(false);
                    setStatus('Disconnected');
                    break;

                case 'signaling_message': {
                    const message = parseSignalingMessage(nativeEvent);

                    if (!message) {
                        return;
                    }

                    if (message.type === 'call_response') {
                        if (message.accepted === true) {
                            setStatus('Call accepted. Preparing WebRTC...');

                            (async () => {
                                try {
                                    await prepareWebRTC();
                                    await NativeBridge.createOffer();
                                    setStatus('Creating call offer...');
                                } catch (e) {
                                    setError(String(e));
                                    setStatus('Could not start call');
                                    setCallRequested(false);
                                    await closeCall();
                                }
                            })();
                        } else {
                            setCallRequested(false);
                            setStatus('Host rejected the call');
                        }
                    }

                    if (
                        message.type === 'answer' &&
                        typeof message.sdp === 'string'
                    ) {
                        NativeBridge.setRemoteDescription(
                            'answer',
                            message.sdp,
                        );
                        setStatus('Applying Host answer...');
                    }

                    if (
                        message.type === 'ice_candidate' &&
                        typeof message.sdp === 'string'
                    ) {
                        NativeBridge.addIceCandidate(
                            message.sdp,
                            typeof message.sdpMid === 'string'
                                ? message.sdpMid
                                : null,
                            typeof message.sdpMLineIndex === 'number'
                                ? message.sdpMLineIndex
                                : 0,
                        );
                    }

                    if (message.type === 'call_ended') {
                        closeCall();
                        setInCall(false);
                        setCallRequested(false);
                        setStatus('Call ended by Host');
                    }

                    break;
                }

                case 'offer_created':
                    if (typeof nativeEvent.data === 'string') {
                        NativeBridge.sendMessage({
                            type: 'offer',
                            sdp: nativeEvent.data,
                        });
                        setInCall(true);
                        setStatus('Offer sent. Waiting for Host answer...');
                    }
                    break;

                case 'remote_description_set':
                    if (nativeEvent.data === 'answer') {
                        setStatus('Answer received. Connecting...');
                    }
                    break;

                case 'ice_candidate': {
                    const candidate = nativeEvent.data as {
                        sdp?: string;
                        sdpMid?: string | null;
                        sdpMLineIndex?: number;
                    };

                    if (candidate?.sdp) {
                        NativeBridge.sendMessage({
                            type: 'ice_candidate',
                            sdp: candidate.sdp,
                            sdpMid: candidate.sdpMid ?? null,
                            sdpMLineIndex: candidate.sdpMLineIndex ?? 0,
                        });
                    }
                    break;
                }

                case 'ice_connection_state':
                    if (nativeEvent.data === 'CONNECTED') {
                        setStatus('Call connected');
                    } else if (
                        nativeEvent.data === 'DISCONNECTED' ||
                        nativeEvent.data === 'FAILED'
                    ) {
                        setStatus('Call connection interrupted');
                    }
                    break;

                case 'remote_video_track_received':
                    setStatus('Remote video received');
                    break;

                case 'webrtc_error':
                    setError(String(nativeEvent.data ?? 'WebRTC error'));
                    break;
            }
        });

        return () => {
            subscription.remove();
            NativeBridge.stopConnection().catch(() => { });
        };
    }, []);

    const connect = async () => {
        if (!hostIp.trim() || !roomId.trim()) {
            setError('Enter the Host IP and room ID.');
            return;
        }

        try {
            setLoading(true);
            setError('');
            setJoined(false);
            setStatus('Connecting to Host...');

            await NativeBridge.connectToHost(
                hostIp.trim(),
                8765,
                roomId.trim().toUpperCase(),
            );
        } catch (e) {
            setLoading(false);
            setStatus('Connection failed');
            setError(String(e));
        }
    };

    const requestCall = async () => {
        try {
            setLoading(true);
            setError('');

            const sent = await NativeBridge.sendMessage({
                type: 'call_request',
            });

            if (!sent) {
                throw new Error('Could not send call request.');
            }

            setCallRequested(true);
            setStatus('Call request sent. Waiting for Host...');
        } catch (e) {
            setError(String(e));
            setStatus('Unable to request call');
        } finally {
            setLoading(false);
        }
    };

    const endCall = async () => {
        await NativeBridge.sendMessage({
            type: 'call_ended',
        });

        await closeCall();

        setInCall(false);
        setCallRequested(false);
        setStatus('Call ended');
    };

    const disconnect = async () => {
        await closeCall();
        await NativeBridge.stopConnection();

        setJoined(false);
        setCallRequested(false);
        setInCall(false);
        setLoading(false);
        setStatus('Disconnected');
    };

    const toggleMic = async () => {
        const next = !micEnabled;
        await NativeBridge.setMicrophoneEnabled(next);
        setMicEnabled(next);
    };

    const toggleCamera = async () => {
        const next = !cameraEnabled;
        await NativeBridge.setCameraEnabled(next);
        setCameraEnabled(next);
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled">
            <View style={styles.container}>
                <Text style={styles.title}>Join a call</Text>

                <Text style={styles.subtitle}>
                    Enter the Host's local IP address and room ID.
                </Text>

                {!joined && (
                    <>
                        <Text style={styles.label}>HOST IP ADDRESS</Text>
                        <TextInput
                            value={hostIp}
                            onChangeText={setHostIp}
                            placeholder="192.168.1.10"
                            keyboardType="decimal-pad"
                            autoCapitalize="none"
                            style={styles.input}
                        />

                        <Text style={styles.label}>ROOM ID</Text>
                        <TextInput
                            value={roomId}
                            onChangeText={setRoomId}
                            placeholder="AB12CD34"
                            autoCapitalize="characters"
                            style={styles.input}
                        />
                    </>
                )}

                <View style={styles.statusBox}>
                    <Text style={styles.label}>STATUS</Text>
                    <Text style={styles.status}>{status}</Text>
                    {loading && <ActivityIndicator />}
                </View>

                {error ? <Text style={styles.error}>{error}</Text> : null}

                {inCall && (
                    <View style={styles.videoContainer}>
                        <Text style={styles.label}>REMOTE VIDEO</Text>
                        <LocalConnectVideoView
                            streamType="remote"
                            style={styles.remoteVideo}
                        />

                        <Text style={styles.label}>YOUR VIDEO</Text>
                        <LocalConnectVideoView
                            streamType="local"
                            style={styles.localVideo}
                        />

                        <View style={styles.controls}>
                            <Button
                                title={micEnabled ? 'Mute Mic' : 'Unmute Mic'}
                                onPress={toggleMic}
                            />

                            <Button
                                title={cameraEnabled ? 'Turn Camera Off' : 'Turn Camera On'}
                                onPress={toggleCamera}
                            />

                            <Button
                                title="Switch Camera"
                                onPress={() => NativeBridge.switchCamera()}
                            />

                            <Button
                                title="End Call"
                                color="red"
                                onPress={endCall}
                            />
                        </View>
                    </View>
                )}

                {!joined ? (
                    <Button
                        title="Connect to Host"
                        onPress={connect}
                        disabled={loading}
                    />
                ) : (
                    <>
                        {!callRequested && !inCall && (
                            <Button
                                title="Request Call"
                                onPress={requestCall}
                                disabled={loading}
                            />
                        )}

                        <Button
                            title="Disconnect"
                            onPress={disconnect}
                            color="red"
                        />
                    </>
                )}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    content: {
        flexGrow: 1,
        paddingHorizontal: 20,
        paddingBottom: 36,
    },
    title: {
        fontSize: 30,
        fontWeight: '800',
        color: '#0F172A',
    },
    subtitle: {
        color: '#64748B',
        fontSize: 15,
        marginBottom: 12,
    },
    label: {
        color: '#64748B',
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1,
    },
    input: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        padding: 14,
        fontSize: 16,
        color: '#0F172A',
    },
    statusBox: {
        backgroundColor: '#E2E8F0',
        padding: 16,
        borderRadius: 12,
        gap: 8,
    },
    status: {
        fontSize: 16,
        color: '#0F172A',
    },
    error: {
        color: '#DC2626',
    },
    videoContainer: {
        gap: 12,
    },
    remoteVideo: {
        width: '100%',
        aspectRatio: 16 / 9,
        backgroundColor: '#252830',
        borderRadius: 12,
        overflow: 'hidden',
    },
    localVideo: {
        width: '100%',
        aspectRatio: 16 / 9,
        backgroundColor: '#252830',
        borderRadius: 12,
        overflow: 'hidden',
    },
    controls: {
        gap: 12,
    },
});
