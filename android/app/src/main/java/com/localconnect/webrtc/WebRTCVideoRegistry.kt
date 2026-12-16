
package com.localconnect.webrtc

import org.webrtc.EglBase
import org.webrtc.SurfaceViewRenderer
import org.webrtc.VideoTrack
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap

object WebRTCVideoRegistry {

    private val renderers =
        ConcurrentHashMap<String, MutableSet<SurfaceViewRenderer>>()

    private val tracks =
        ConcurrentHashMap<String, VideoTrack>()
    
    private val initializedRenderers =
        Collections.newSetFromMap(
            ConcurrentHashMap<SurfaceViewRenderer, Boolean>()
        )

    @Volatile
    private var eglContext: EglBase.Context? = null

    fun setEglContext(context: EglBase.Context) {
        eglContext = context

        synchronized(this) {
            renderers.values.flatten().forEach { renderer ->
                if (!initializedRenderers.contains(renderer)) {
                    renderer.init(context, null)
                    renderer.setEnableHardwareScaler(true)
                    initializedRenderers.add(renderer)
                }
            }

            tracks.forEach { (type, track) ->
                renderers[type]?.forEach { renderer ->
                    track.addSink(renderer)
                }
            }
        }
    }

    @Synchronized
    fun registerRenderer(
        type: String,
        renderer: SurfaceViewRenderer
    ) {
        val set = renderers.getOrPut(type) {
            Collections.newSetFromMap(
                ConcurrentHashMap<SurfaceViewRenderer, Boolean>()
            )
        }

        if (!set.add(renderer)) return

        val context = eglContext

        if (context != null) {
            renderer.init(context, null)
            renderer.setEnableHardwareScaler(true)
            renderer.setMirror(type == "local")
            initializedRenderers.add(renderer)
        }

        tracks[type]?.addSink(renderer)
    }

    @Synchronized
    fun unregisterRenderer(
        type: String,
        renderer: SurfaceViewRenderer
    ) {
        tracks[type]?.removeSink(renderer)
        renderers[type]?.remove(renderer)

        renderer.release()
        initializedRenderers.remove(renderer)
    }

    @Synchronized
    fun setTrack(type: String, track: VideoTrack?) {
        tracks[type]?.let { oldTrack ->
            renderers[type]?.forEach { renderer ->
                oldTrack.removeSink(renderer)
            }
        }

        if (track == null) {
            tracks.remove(type)
            return
        }

        tracks[type] = track

        renderers[type]?.forEach { renderer ->
            track.addSink(renderer)
        }
    }

    @Synchronized
    fun clear() {
        tracks.forEach { (type, track) ->
            renderers[type]?.forEach { renderer ->
                track.removeSink(renderer)
            }
        }

        tracks.clear()
    }
}
