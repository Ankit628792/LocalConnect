
import type { NativeConnectionEvent } from './NativeBridge';

export type SignalingMessage = {
    type: string;
    [key: string]: unknown;
};

export function parseSignalingMessage(
    event: NativeConnectionEvent,
): SignalingMessage | null {
    if (event.type !== 'signaling_message') {
        return null;
    }

    try {
        const wrapper = JSON.parse(event.data) as {
            message?: string;
        };

        if (typeof wrapper.message !== 'string') {
            return null;
        }

        return JSON.parse(wrapper.message) as SignalingMessage;
    } catch (error) {
        console.warn('Failed to parse signaling message:', error);
        return null;
    }
}
