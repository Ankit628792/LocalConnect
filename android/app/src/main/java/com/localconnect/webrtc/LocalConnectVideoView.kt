
package com.localconnect.webrtc

import android.content.Context
import android.widget.FrameLayout
import org.webrtc.SurfaceViewRenderer

class LocalConnectVideoView(
    context: Context
) : FrameLayout(context) {

    val renderer = SurfaceViewRenderer(context)

    init {
        addView(
            renderer,
            LayoutParams(
                LayoutParams.MATCH_PARENT,
                LayoutParams.MATCH_PARENT
            )
        )
    }

    fun attach(type: String) {
        WebRTCVideoRegistry.registerRenderer(type, renderer)
    }

    fun detach(type: String) {
        WebRTCVideoRegistry.unregisterRenderer(type, renderer)
    }
}
