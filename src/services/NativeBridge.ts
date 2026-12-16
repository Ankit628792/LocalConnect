
import {
  NativeModules,
  NativeEventEmitter,
  Platform,
  EmitterSubscription,
} from 'react-native';

export type DeviceInfo = {
  manufacturer: string;
  model: string;
  androidVersion: string;
  sdkVersion: number;
};

export type HostConnectionInfo = {
  ipAddress: string;
  port: number;
  roomId: string;
};

export type NativeConnectionEvent = {
  type: string;
  data: string;
};

type LocalConnectNativeModule = {
  getDeviceInfo(): Promise<DeviceInfo>;
  startHost(): Promise<HostConnectionInfo>;
  connectToHost(
    host: string,
    port: number,
    roomId: string,
  ): Promise<boolean>;
  sendMessage(message: string): Promise<boolean>;
  isConnected(): Promise<boolean>;
  stopConnection(): Promise<boolean>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
  initializeWebRTC(): Promise<boolean>;
  createPeerConnection(): Promise<boolean>;
  createOffer(): Promise<boolean>;
  setRemoteDescription(type: string, sdp: string): Promise<boolean>;
  createAnswer(): Promise<boolean>;
  addIceCandidate(
    sdp: string,
    sdpMid: string | null,
    sdpMLineIndex: number,
  ): Promise<boolean>;
  closeWebRTC(): Promise<boolean>;
  startLocalMedia(): Promise<boolean>;
  setMicrophoneEnabled(enabled: boolean): Promise<boolean>;
  setCameraEnabled(enabled: boolean): Promise<boolean>;
  switchCamera(): Promise<boolean>;
};

const { LocalConnect } = NativeModules as {
  LocalConnect: LocalConnectNativeModule;
};

if (Platform.OS !== 'android' || !LocalConnect) {
  throw new Error('LocalConnect native module is unavailable.');
}

const emitter = new NativeEventEmitter(LocalConnect);

const NativeBridge = {
  getDeviceInfo(): Promise<DeviceInfo> {
    return LocalConnect.getDeviceInfo();
  },

  startHost(): Promise<HostConnectionInfo> {
    return LocalConnect.startHost();
  },

  connectToHost(
    host: string,
    port: number,
    roomId: string,
  ): Promise<boolean> {
    return LocalConnect.connectToHost(host, port, roomId);
  },

  sendMessage(message: object): Promise<boolean> {
    return LocalConnect.sendMessage(JSON.stringify(message));
  },

  isConnected(): Promise<boolean> {
    return LocalConnect.isConnected();
  },

  stopConnection(): Promise<boolean> {
    return LocalConnect.stopConnection();
  },

  addEventListener(
    callback: (event: NativeConnectionEvent) => void,
  ): EmitterSubscription {
    return emitter.addListener(
      'LocalConnectEvent',
      (event: Object) => {
        callback(event as NativeConnectionEvent);
      },
    );
  },

  initializeWebRTC() {
    return LocalConnect.initializeWebRTC();
  },

  createPeerConnection() {
    return LocalConnect.createPeerConnection();
  },

  createOffer() {
    return LocalConnect.createOffer();
  },

  setRemoteDescription(type: string, sdp: string) {
    return LocalConnect.setRemoteDescription(type, sdp);
  },

  createAnswer() {
    return LocalConnect.createAnswer();
  },

  addIceCandidate(
    sdp: string,
    sdpMid: string | null,
    sdpMLineIndex: number,
  ) {
    return LocalConnect.addIceCandidate(sdp, sdpMid, sdpMLineIndex);
  },

  closeWebRTC() {
    return LocalConnect.closeWebRTC();
  },

  startLocalMedia() {
    return LocalConnect.startLocalMedia();
  },

  setMicrophoneEnabled(enabled: boolean) {
    return LocalConnect.setMicrophoneEnabled(enabled);
  },

  setCameraEnabled(enabled: boolean) {
    return LocalConnect.setCameraEnabled(enabled);
  },

  switchCamera() {
    return LocalConnect.switchCamera();
  },
};

export default NativeBridge;
