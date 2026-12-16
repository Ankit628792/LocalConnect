
import type { NativeConnectionEvent } from './NativeBridge';

export type ParsedNativeEvent = {
    type: string;
    data?: unknown;
    message?: string;
};

export type SignalingMessage = {
    type: string;
    [key: string]: unknown;
};

export function parseNativeEvent(
    event: NativeConnectionEvent,
): ParsedNativeEvent | null {
    try {
        return JSON.parse(event.data) as ParsedNativeEvent;
    } catch (error) {
        console.warn('Failed to parse native event:', error);
        return null;
    }
}

export function parseSignalingMessage(
    event: ParsedNativeEvent,
): SignalingMessage | null {
    if (event.type !== 'signaling_message' ||
        typeof event.message !== 'string') {
        return null;
    }

    try {
        return JSON.parse(event.message) as SignalingMessage;
    } catch (error) {
        console.warn('Failed to parse signaling message:', error);
        return null;
    }
}
