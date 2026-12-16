
import NativeBridge from './NativeBridge';
import { requestMediaPermissions } from './MediaPermissions';

export async function prepareWebRTC(): Promise<void> {
    const permissionsGranted = await requestMediaPermissions();

    if (!permissionsGranted) {
        throw new Error('Camera and microphone permissions are required.');
    }

    const initialized = await NativeBridge.initializeWebRTC();

    if (!initialized) {
        throw new Error('Could not initialize WebRTC.');
    }

    const peerCreated = await NativeBridge.createPeerConnection();

    if (!peerCreated) {
        throw new Error('Could not create PeerConnection.');
    }

    const mediaStarted = await NativeBridge.startLocalMedia();

    if (!mediaStarted) {
        throw new Error('Could not start camera and microphone.');
    }
}

export async function closeCall(): Promise<void> {
    try {
        await NativeBridge.closeWebRTC();
    } catch (error) {
        console.warn('WebRTC cleanup failed:', error);
    }
}
