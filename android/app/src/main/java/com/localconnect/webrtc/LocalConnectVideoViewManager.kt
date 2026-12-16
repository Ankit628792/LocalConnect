
package com.localconnect.webrtc

import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class LocalConnectVideoViewManager :
    SimpleViewManager<LocalConnectVideoView>() {

    private val streamTypes = mutableMapOf<Int, String>()

    override fun getName(): String = "LocalConnectVideoView"

    override fun createViewInstance(
        reactContext: ThemedReactContext
    ): LocalConnectVideoView {
        return LocalConnectVideoView(reactContext)
    }

    @ReactProp(name = "streamType")
    fun setStreamType(
        view: LocalConnectVideoView,
        streamType: String?
    ) {
        val type = if (streamType == "remote") "remote" else "local"
        val previous = streamTypes[view.id]

        if (previous != null && previous != type) {
            view.detach(previous)
        }

        streamTypes[view.id] = type
        view.attach(type)
    }

    override fun onDropViewInstance(view: LocalConnectVideoView) {
        streamTypes.remove(view.id)?.let { type ->
            view.detach(type)
        }

        super.onDropViewInstance(view)
    }
}
