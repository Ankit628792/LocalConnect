export type SignalingMessage =
    | {
        type: 'call_request';
    }
    | {
        type: 'call_response';
        accepted: boolean;
    }
    | {
        type: 'offer';
        sdp: string;
    }
    | {
        type: 'answer';
        sdp: string;
    }
    | {
        type: 'ice_candidate';
        candidate: string;
        sdpMid: string | null;
        sdpMLineIndex: number | null;
    }
    | {
        type: 'call_ended';
    };

export type CallStatus =
    | 'idle'
    | 'requesting'
    | 'ringing'
    | 'connecting'
    | 'connected'
    | 'ended';