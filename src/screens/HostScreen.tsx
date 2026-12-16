
import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    Button,
    StyleSheet,
    ActivityIndicator,
    ScrollView
} from 'react-native';

import NativeBridge, {
    HostConnectionInfo,
} from '../services/NativeBridge';

import {
    parseNativeEvent,
    parseSignalingMessage,
} from '../services/NativeEventParser';

import { prepareWebRTC, closeCall } from '../services/CallService';
import LocalConnectVideoView from '../components/LocalConnectVideoView';

export default function HostScreen() {
    const [hostInfo, setHostInfo] =
        useState<HostConnectionInfo | null>(null);

    const [status, setStatus] = useState('Not started');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [incomingCall, setIncomingCall] = useState(false);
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
                case 'client_connected':
                    setStatus('Client connected. Validating room...');
                    break;

                case 'client_joined':
                    setStatus('Client joined the room. Waiting for call request...');
                    break;

                case 'client_disconnected':
                    setStatus('Client disconnected');
                    setIncomingCall(false);
                    setInCall(false);
                    closeCall();
                    break;

                case 'signaling_message': {
                    const message = parseSignalingMessage(nativeEvent);

                    if (!message) {
                        return;
                    }

                    if (message.type === 'call_request') {
                        setIncomingCall(true);
                        setStatus('Incoming call request');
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

                    if (message.type === 'offer' && typeof message.sdp === 'string') {
                        NativeBridge.setRemoteDescription('offer', message.sdp);
                        setStatus('Receiving call offer...');
                    }

                    if (message.type === 'call_ended') {
                        closeCall();
                        setInCall(false);
                        setIncomingCall(false);
                        setStatus('Call ended by Client');
                    }

                    break;
                }

                case 'remote_description_set':
                    if (nativeEvent.data === 'offer') {
                        NativeBridge.createAnswer();
                        setStatus('Creating call answer...');
                    }
                    break;

                case 'answer_created':
                    if (typeof nativeEvent.data === 'string') {
                        NativeBridge.sendMessage({
                            type: 'answer',
                            sdp: nativeEvent.data,
                        });
                        setStatus('Answer sent. Connecting...');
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

    const startHost = async () => {
        try {
            setLoading(true);
            setError('');
            setStatus('Starting local server...');

            const result = await NativeBridge.startHost();

            setHostInfo(result);
            setStatus('Waiting for a Client...');
        } catch (e) {
            setError(String(e));
            setStatus('Unable to start Host');
        } finally {
            setLoading(false);
        }
    };

    const acceptCall = async () => {
        try {
            setLoading(true);
            setError('');
            setStatus('Preparing camera and microphone...');

            await prepareWebRTC();

            const sent = await NativeBridge.sendMessage({
                type: 'call_response',
                accepted: true,
            });

            if (!sent) {
                throw new Error('Could not send call acceptance.');
            }

            setIncomingCall(false);
            setInCall(true);
            setStatus('Call accepted. Waiting for Client offer...');
        } catch (e) {
            setError(String(e));
            setStatus('Unable to accept call');

            await closeCall();
        } finally {
            setLoading(false);
        }
    };

    const rejectCall = async () => {
        await NativeBridge.sendMessage({
            type: 'call_response',
            accepted: false,
        });

        setIncomingCall(false);
        setStatus('Call rejected');
    };

    const endCall = async () => {
        await NativeBridge.sendMessage({
            type: 'call_ended',
        });

        await closeCall();

        setInCall(false);
        setIncomingCall(false);
        setStatus('Call ended');
    };

    const stopHost = async () => {
        try {
            await NativeBridge.stopConnection();

            setHostInfo(null);
            setIncomingCall(false);
            setInCall(false);
            setStatus('Host stopped');
        } catch (e) {
            setError(String(e));
        }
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
                <Text style={styles.title}>Host a call</Text>

                <Text style={styles.subtitle}>
                    Start a local room and invite another device.
                </Text>

                <View style={styles.statusBox}>
                    <Text style={styles.label}>STATUS</Text>
                    <Text style={styles.status}>{status}</Text>
                    {loading && <ActivityIndicator />}
                </View>

                {hostInfo && (
                    <View style={styles.infoBox}>
                        <Text style={styles.label}>HOST IP ADDRESS</Text>
                        <Text selectable style={styles.value}>
                            {hostInfo.ipAddress}
                        </Text>

                        <Text style={styles.label}>PORT</Text>
                        <Text selectable style={styles.value}>
                            {hostInfo.port}
                        </Text>

                        <Text style={styles.label}>ROOM ID</Text>
                        <Text selectable style={styles.roomId}>
                            {hostInfo.roomId}
                        </Text>
                    </View>
                )}

                {incomingCall && (
                    <View style={styles.callBox}>
                        <Text style={styles.callTitle}>Incoming call</Text>
                        <Button
                            title="Accept"
                            onPress={acceptCall}
                            disabled={loading}
                        />
                        <Button
                            title="Reject"
                            color="red"
                            onPress={rejectCall}
                            disabled={loading}
                        />
                    </View>
                )}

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

                {error ? <Text style={styles.error}>{error}</Text> : null}

                {!hostInfo ? (
                    <Button
                        title="Start Hosting"
                        onPress={startHost}
                        disabled={loading}
                    />
                ) : (
                    <Button
                        title="Stop Hosting"
                        onPress={stopHost}
                        color="red"
                    />
                )}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8FAFC'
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
    },
    statusBox: {
        backgroundColor: '#E2E8F0',
        padding: 16,
        borderRadius: 12,
        gap: 8,
    },
    label: {
        fontSize: 11,
        fontWeight: '800',
        color: '#64748B',
        letterSpacing: 1,
    },
    status: {
        fontSize: 16,
        color: '#0F172A',
    },
    infoBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 18,
        gap: 8,
    },
    value: {
        color: '#0F172A',
        fontSize: 18,
        fontWeight: '600',
        marginBottom: 12,
    },
    roomId: {
        color: '#2563EB',
        fontSize: 27,
        fontWeight: '800',
        letterSpacing: 3,
    },
    callBox: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 18,
        gap: 12,
    },
    callTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#0F172A',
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
    error: {
        color: '#DC2626',
    },
});
