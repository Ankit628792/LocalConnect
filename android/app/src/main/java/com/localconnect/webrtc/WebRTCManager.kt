
package com.localconnect.webrtc

import org.json.JSONObject
import org.webrtc.*
import android.content.Context
import org.webrtc.Camera2Enumerator
import org.webrtc.CameraVideoCapturer
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.VideoSource
import org.webrtc.VideoTrack
import org.webrtc.SurfaceTextureHelper

class WebRTCManager(
    private val onEvent: (JSONObject) -> Unit
) {
    private var factory: PeerConnectionFactory? = null
    private var peerConnection: PeerConnection? = null
    private var eglBase: EglBase? = null
    private var surfaceTextureHelper: SurfaceTextureHelper? = null
    private var cameraCapturer: CameraVideoCapturer? = null

    private var audioSource: AudioSource? = null
    private var audioTrack: AudioTrack? = null

    private var videoSource: VideoSource? = null
    private var videoTrack: VideoTrack? = null

    private val streamId = "local-stream"

    private val pendingIceCandidates =
    mutableListOf<IceCandidate>()

    private var remoteDescriptionSet = false

    private val iceCandidateLock = Any()

    fun initialize(context: android.content.Context) {
        if (factory != null) return

        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions
                .builder(context.applicationContext)
                .createInitializationOptions()
        )

        eglBase = EglBase.create()
        WebRTCVideoRegistry.setEglContext(eglBase!!.eglBaseContext)

        val encoderFactory = DefaultVideoEncoderFactory(
            eglBase!!.eglBaseContext,
            true,
            true
        )

        val decoderFactory = DefaultVideoDecoderFactory(
            eglBase!!.eglBaseContext
        )

        factory = PeerConnectionFactory.builder()
            .setVideoEncoderFactory(encoderFactory)
            .setVideoDecoderFactory(decoderFactory)
            .createPeerConnectionFactory()

        emit("webrtc_initialized")
    }

    fun createPeerConnection(): Boolean {
        synchronized(iceCandidateLock) {
            remoteDescriptionSet = false
            pendingIceCandidates.clear()
        }
        val currentFactory = factory ?: return false

        val configuration = PeerConnection.RTCConfiguration(emptyList())

        peerConnection = currentFactory.createPeerConnection(
            configuration,
            object : PeerConnection.Observer {

                override fun onSignalingChange(
                    state: PeerConnection.SignalingState
                ) {}

                override fun onIceConnectionChange(
                    state: PeerConnection.IceConnectionState
                ) {
                    emit("ice_connection_state", state.name)
                }

                override fun onIceConnectionReceivingChange(receiving: Boolean) {}

                override fun onIceGatheringChange(
                    state: PeerConnection.IceGatheringState
                ) {}

                override fun onIceCandidate(candidate: IceCandidate) {
                    emit(
                        "ice_candidate",
                        JSONObject().apply {
                            put("sdp", candidate.sdp)
                            put("sdpMid", candidate.sdpMid)
                            put("sdpMLineIndex", candidate.sdpMLineIndex)
                        }
                    )
                }

                override fun onIceCandidatesRemoved(
                    candidates: Array<out IceCandidate>
                ) {}

                override fun onAddStream(stream: MediaStream) {}

                override fun onRemoveStream(stream: MediaStream) {}

                override fun onDataChannel(channel: DataChannel) {}

                override fun onRenegotiationNeeded() {}

                override fun onAddTrack(
                    receiver: RtpReceiver,
                    mediaStreams: Array<out MediaStream>
                ) {}

                override fun onTrack(transceiver: RtpTransceiver) {
                    val remoteTrack = transceiver.receiver.track() as? VideoTrack
                    remoteTrack?.let {
                        WebRTCVideoRegistry.setTrack("remote", it)
                        emit("remote_video_track_received")
                    }
                }
            }
        )

        val created = peerConnection != null

        if (created) {
            emit("peer_connection_created")
        } else {
            emit("peer_connection_error", "Could not create PeerConnection")
        }

        return created
    }

    fun createOffer() {
        val connection = peerConnection ?: return

        connection.createOffer(
            object : SdpObserver {
                override fun onCreateSuccess(description: SessionDescription) {
                    connection.setLocalDescription(
                        object : SdpObserver {
                            override fun onSetSuccess() {
                                emit("offer_created", description.description)
                            }

                            override fun onSetFailure(error: String) {
                                emit("webrtc_error", error)
                            }

                            override fun onCreateSuccess(sdp: SessionDescription) {}
                            override fun onCreateFailure(error: String) {}
                        },
                        description
                    )
                }

                override fun onCreateFailure(error: String) {
                    emit("webrtc_error", error)
                }

                override fun onSetSuccess() {}
                override fun onSetFailure(error: String) {}
            },
            MediaConstraints()
        )
    }

    
    fun setRemoteDescription(type: String, sdp: String) {
        val connection = peerConnection ?: run {
            emit("webrtc_error", "Peer connection is not initialized")
            return
        }

        val descriptionType = when (type.lowercase()) {
            "offer" -> SessionDescription.Type.OFFER
            "answer" -> SessionDescription.Type.ANSWER
            else -> {
                emit("webrtc_error", "Invalid SDP type: $type")
                return
            }
        }

        connection.setRemoteDescription(
            object : SdpObserver {

                override fun onSetSuccess() {
                    val candidatesToAdd = synchronized(iceCandidateLock) {
                        remoteDescriptionSet = true

                        pendingIceCandidates.toList().also {
                            pendingIceCandidates.clear()
                        }
                    }

                    candidatesToAdd.forEach { candidate ->
                        val added = connection.addIceCandidate(candidate)

                        if (!added) {
                            emit(
                                "webrtc_error",
                                "Could not add queued ICE candidate"
                            )
                        }
                    }

                    emit("remote_description_set", type)
                }

                override fun onSetFailure(error: String) {
                    emit("webrtc_error", error)
                }

                override fun onCreateSuccess(sdp: SessionDescription) {}
                override fun onCreateFailure(error: String) {}
            },
            SessionDescription(descriptionType, sdp)
        )
    }


    fun createAnswer() {
        val connection = peerConnection ?: return

        connection.createAnswer(
            object : SdpObserver {
                override fun onCreateSuccess(description: SessionDescription) {
                    connection.setLocalDescription(
                        object : SdpObserver {
                            override fun onSetSuccess() {
                                emit("answer_created", description.description)
                            }

                            override fun onSetFailure(error: String) {
                                emit("webrtc_error", error)
                            }

                            override fun onCreateSuccess(sdp: SessionDescription) {}
                            override fun onCreateFailure(error: String) {}
                        },
                        description
                    )
                }

                override fun onCreateFailure(error: String) {
                    emit("webrtc_error", error)
                }

                override fun onSetSuccess() {}
                override fun onSetFailure(error: String) {}
            },
            MediaConstraints()
        )
    }

    
    fun addIceCandidate(
        sdp: String,
        sdpMid: String?,
        sdpMLineIndex: Int
    ) {
        val candidate = IceCandidate(sdpMid, sdpMLineIndex, sdp)

        val shouldQueue = synchronized(iceCandidateLock) {
            if (!remoteDescriptionSet) {
                pendingIceCandidates.add(candidate)
                true
            } else {
                false
            }
        }

        if (shouldQueue) {
            return
        }

        val added = peerConnection?.addIceCandidate(candidate) ?: false

        if (!added) {
            emit("webrtc_error", "Could not add ICE candidate")
        }
    }

    fun close() {
        // Stop and detach video renderers first.
        WebRTCVideoRegistry.clear()

        // Close the peer connection.
        peerConnection?.close()
        peerConnection?.dispose()
        peerConnection = null

        // Stop and release local camera/audio/video resources.
        stopLocalMedia()

        // Reset ICE state for the next call.
        synchronized(iceCandidateLock) {
            pendingIceCandidates.clear()
            remoteDescriptionSet = false
        }

        // Release the factory after peer and media resources.
        factory?.dispose()
        factory = null

        // Release EGL last.
        eglBase?.release()
        eglBase = null

        emit("webrtc_closed")
    }

    private fun emit(type: String, data: Any? = null) {
        onEvent(JSONObject().apply {
            put("type", type)
            if (data != null) {
                put("data", data)
            }
        })
    }

    
    fun startLocalMedia(context: Context): Boolean {
        val currentFactory = factory ?: return false
        val connection = peerConnection ?: return false
        val currentEglContext = eglBase?.eglBaseContext ?: return false

        if (audioTrack != null && videoTrack != null) {
            return true
        }

        try {
            // 1. Create microphone audio source and track
            val createdAudioSource =
                currentFactory.createAudioSource(MediaConstraints())

            audioSource = createdAudioSource

            val createdAudioTrack = currentFactory.createAudioTrack(
                "LOCAL_AUDIO",
                createdAudioSource
            )

            audioTrack = createdAudioTrack

            // 2. Find an available camera
            val enumerator = Camera2Enumerator(context)

            val cameraName = enumerator.deviceNames.firstOrNull {
                enumerator.isFrontFacing(it)
            } ?: enumerator.deviceNames.firstOrNull {
                enumerator.isBackFacing(it)
            } ?: throw IllegalStateException("No camera found")

            val capturer = enumerator.createCapturer(cameraName, null)
                as? CameraVideoCapturer
                ?: throw IllegalStateException("Could not create camera capturer")

            cameraCapturer = capturer

            // 3. Create video source
            val createdVideoSource = currentFactory.createVideoSource(false)
            videoSource = createdVideoSource

            // 4. Initialize camera capture
            val helper = SurfaceTextureHelper.create(
                "LocalConnectCapture",
                currentEglContext
            )

            surfaceTextureHelper = helper

            capturer.initialize(
                helper,
                context.applicationContext,
                createdVideoSource.capturerObserver
            )

            // 5. Start camera capture
            capturer.startCapture(640, 480, 30)

            // 6. Create local video track
            val createdVideoTrack = currentFactory.createVideoTrack(
                "LOCAL_VIDEO",
                createdVideoSource
            )

            videoTrack = createdVideoTrack
            WebRTCVideoRegistry.setTrack("local", createdVideoTrack)

            // 7. Attach tracks to peer connection
            connection.addTrack(createdAudioTrack, listOf(streamId))
            connection.addTrack(createdVideoTrack, listOf(streamId))

            emit("local_media_started")

            return true

        } catch (exception: Exception) {
            emit(
                "webrtc_error",
                exception.message ?: "Local media initialization failed"
            )

            stopLocalMedia()
            return false
        }
    }


    private fun stopLocalMedia() {
        try {
            cameraCapturer?.stopCapture()
        } catch (_: Exception) {
            // Camera may already be stopped.
        } finally {
            try {
                cameraCapturer?.dispose()
            } catch (_: Exception) {}
            cameraCapturer = null
        }

        try {
            surfaceTextureHelper?.dispose()
        } catch (_: Exception) {}
        surfaceTextureHelper = null

        try {
            videoTrack?.dispose()
        } catch (_: Exception) {}
        videoTrack = null

        try {
            videoSource?.dispose()
        } catch (_: Exception) {}
        videoSource = null

        try {
            audioTrack?.dispose()
        } catch (_: Exception) {}
        audioTrack = null

        try {
            audioSource?.dispose()
        } catch (_: Exception) {}
        audioSource = null
    }

    fun setMicrophoneEnabled(enabled: Boolean): Boolean {
        val track = audioTrack ?: return false
        track.setEnabled(enabled)
        emit("microphone_state", enabled)
        return true
    }

    fun setCameraEnabled(enabled: Boolean): Boolean {
        val track = videoTrack ?: return false
        track.setEnabled(enabled)
        emit("camera_state", enabled)
        return true
    }

    fun switchCamera() {
        val capturer = cameraCapturer ?: return

        capturer.switchCamera(
            object : CameraVideoCapturer.CameraSwitchHandler {
                override fun onCameraSwitchDone(isFrontCamera: Boolean) {
                    emit("camera_switched", isFrontCamera)
                }

                override fun onCameraSwitchError(error: String) {
                    emit("webrtc_error", error)
                }
            }
        )
    }

}
