
package com.localconnect.bridge

import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.localconnect.networking.LocalSignalingClient
import com.localconnect.networking.LocalSignalingServer
import org.json.JSONObject
import com.localconnect.webrtc.WebRTCManager

class LocalConnectModule(
    private val context: ReactApplicationContext
) : ReactContextBaseJavaModule(context) {

    private var server: LocalSignalingServer? = null
    private var client: LocalSignalingClient? = null
    private var webRTCManager: WebRTCManager? = null

    @Volatile
    private var activeMode: String? = null

    override fun getName(): String = "LocalConnect"

    // -------------------------------------------------
    // Device information
    // -------------------------------------------------

    @ReactMethod
    fun getDeviceInfo(promise: Promise) {
        try {
            val info = Arguments.createMap().apply {
                putString("manufacturer", Build.MANUFACTURER)
                putString("model", Build.MODEL)
                putString("androidVersion", Build.VERSION.RELEASE)
                putInt("sdkVersion", Build.VERSION.SDK_INT)
            }

            promise.resolve(info)
        } catch (exception: Exception) {
            promise.reject(
                "DEVICE_INFO_ERROR",
                exception.message,
                exception
            )
        }
    }

    // -------------------------------------------------
    // Host server
    // -------------------------------------------------

    @ReactMethod
    fun startHost(promise: Promise) {
        try {
            stopCurrentConnection()

            val signalingServer = LocalSignalingServer()

            val connectionInfo = signalingServer.start { event ->
                emitEvent(event)
            }

            server = signalingServer
            activeMode = "host"

            val result = Arguments.createMap().apply {
                putString("ipAddress", connectionInfo.ipAddress)
                putInt("port", connectionInfo.port)
                putString("roomId", connectionInfo.roomId)
            }

            promise.resolve(result)

        } catch (exception: Exception) {
            promise.reject(
                "HOST_START_ERROR",
                exception.message,
                exception
            )
        }
    }

    // -------------------------------------------------
    // Client connection
    // -------------------------------------------------

    @ReactMethod
    fun connectToHost(
        host: String,
        port: Int,
        roomId: String,
        promise: Promise
    ) {
        try {
            stopCurrentConnection()

            val signalingClient = LocalSignalingClient()

            client = signalingClient
            activeMode = "client"

            signalingClient.connect(
                host,
                port,
                roomId
            ) { event ->
                emitEvent(event)
            }

            promise.resolve(true)

        } catch (exception: Exception) {
            promise.reject(
                "CLIENT_CONNECT_ERROR",
                exception.message,
                exception
            )
        }
    }

    // -------------------------------------------------
    // Send signaling message
    // -------------------------------------------------

    @ReactMethod
    fun sendMessage(message: String, promise: Promise) {
        try {
            val json = JSONObject(message)

            val sent = when (activeMode) {
                "host" -> server?.send(json) ?: false
                "client" -> client?.send(json) ?: false
                else -> false
            }

            promise.resolve(sent)

        } catch (exception: Exception) {
            promise.reject(
                "SEND_MESSAGE_ERROR",
                exception.message,
                exception
            )
        }
    }

    // -------------------------------------------------
    // Connection status
    // -------------------------------------------------

    @ReactMethod
    fun isConnected(promise: Promise) {
        val connected = when (activeMode) {
            "host" -> server?.isRunning() == true
            "client" -> client?.isConnected() == true
            else -> false
        }

        promise.resolve(connected)
    }

    // -------------------------------------------------
    // Stop connection
    // -------------------------------------------------

    @ReactMethod
    fun stopConnection(promise: Promise) {
        stopCurrentConnection()
        promise.resolve(true)
    }

    private fun stopCurrentConnection() {
        server?.stop()
        client?.disconnect()
        webRTCManager?.close()


        server = null
        client = null
        webRTCManager = null
        activeMode = null
    }

    // -------------------------------------------------
    // React Native event emitter
    // -------------------------------------------------

    private fun emitEvent(event: JSONObject) {
        if (!context.hasActiveReactInstance()) {
            return
        }

        context
            .getJSModule(
                DeviceEventManagerModule.RCTDeviceEventEmitter::class.java
            )
            .emit(
                "LocalConnectEvent",
                Arguments.createMap().apply {
                    putString("type", event.optString("type"))
                    putString("data", event.toString())
                }
            )
    }

    @ReactMethod
    fun initializeWebRTC(promise: Promise) {
        try {
            if (webRTCManager == null) {
                webRTCManager = WebRTCManager { event ->
                    emitEvent(event)
                }
            }

            webRTCManager?.initialize(context)
            promise.resolve(true)
        } catch (exception: Exception) {
            promise.reject("WEBRTC_INIT_ERROR", exception.message, exception)
        }
    }

    @ReactMethod
    fun createPeerConnection(promise: Promise) {
        try {
            val created = webRTCManager?.createPeerConnection() ?: false
            promise.resolve(created)
        } catch (exception: Exception) {
            promise.reject("PEER_CONNECTION_ERROR", exception.message, exception)
        }
    }

    @ReactMethod
    fun createOffer(promise: Promise) {
        try {
            val manager = webRTCManager
                ?: throw IllegalStateException("WebRTC is not initialized")

            manager.createOffer()
            promise.resolve(true)
        } catch (exception: Exception) {
            promise.reject("CREATE_OFFER_ERROR", exception.message, exception)
        }
    }

    @ReactMethod
    fun setRemoteDescription(type: String, sdp: String, promise: Promise) {
        try {
            val manager = webRTCManager
                ?: throw IllegalStateException("WebRTC is not initialized")

            manager.setRemoteDescription(type, sdp)
            promise.resolve(true)
        } catch (exception: Exception) {
            promise.reject("REMOTE_SDP_ERROR", exception.message, exception)
        }
    }

    @ReactMethod
    fun createAnswer(promise: Promise) {
        try {
            val manager = webRTCManager
                ?: throw IllegalStateException("WebRTC is not initialized")

            manager.createAnswer()
            promise.resolve(true)
        } catch (exception: Exception) {
            promise.reject("CREATE_ANSWER_ERROR", exception.message, exception)
        }
    }

    @ReactMethod
    fun addIceCandidate(
        sdp: String,
        sdpMid: String?,
        sdpMLineIndex: Int,
        promise: Promise
    ) {
        try {
            val manager = webRTCManager
                ?: throw IllegalStateException("WebRTC is not initialized")

            manager.addIceCandidate(sdp, sdpMid, sdpMLineIndex)
            promise.resolve(true)
        } catch (exception: Exception) {
            promise.reject("ADD_ICE_ERROR", exception.message, exception)
        }
    }

    @ReactMethod
    fun closeWebRTC(promise: Promise) {
        try {
            webRTCManager?.close()
            webRTCManager = null
            promise.resolve(true)
        } catch (exception: Exception) {
            promise.reject("WEBRTC_CLOSE_ERROR", exception.message, exception)
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required by React Native NativeEventEmitter.
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required by React Native NativeEventEmitter.
    }

    @ReactMethod
    fun startLocalMedia(promise: Promise) {
        try {
            val manager = webRTCManager
                ?: throw IllegalStateException("WebRTC is not initialized")

            val started = manager.startLocalMedia(context)
            promise.resolve(started)
        } catch (exception: Exception) {
            promise.reject("LOCAL_MEDIA_ERROR", exception.message, exception)
        }
    }


    @ReactMethod
    fun setMicrophoneEnabled(enabled: Boolean, promise: Promise) {
        promise.resolve(webRTCManager?.setMicrophoneEnabled(enabled) ?: false)
    }

    @ReactMethod
    fun setCameraEnabled(enabled: Boolean, promise: Promise) {
        promise.resolve(webRTCManager?.setCameraEnabled(enabled) ?: false)
    }

    @ReactMethod
    fun switchCamera(promise: Promise) {
        try {
            webRTCManager?.switchCamera()
            promise.resolve(true)
        } catch (exception: Exception) {
            promise.reject("CAMERA_SWITCH_ERROR", exception.message, exception)
        }
    }

}
