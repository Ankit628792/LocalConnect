
package com.localconnect.networking

import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.Executors

class LocalSignalingClient {

    private val executor = Executors.newCachedThreadPool()
    private val writeLock = Any()

    @Volatile
    private var socket: Socket? = null

    @Volatile
    private var writer: BufferedWriter? = null

    @Volatile
    private var connected = false

    @Volatile
    private var connecting = false

    fun connect(
        host: String,
        port: Int,
        roomId: String,
        onEvent: (JSONObject) -> Unit
    ) {
        if (connected || connecting) {
            onEvent(
                JSONObject()
                    .put("type", "client_error")
                    .put("message", "Already connected or connecting")
            )
            return
        }

        connecting = true

        executor.execute {
            var activeSocket: Socket? = null

            try {
                activeSocket = Socket()
                activeSocket.connect(
                    InetSocketAddress(host, port),
                    10000
                )

                activeSocket.tcpNoDelay = true

                val input = BufferedReader(
                    InputStreamReader(activeSocket.getInputStream())
                )

                val output = BufferedWriter(
                    OutputStreamWriter(activeSocket.getOutputStream())
                )

                socket = activeSocket
                writer = output
                connected = true
                connecting = false

                onEvent(
                    JSONObject()
                        .put("type", "connected")
                        .put("host", host)
                        .put("port", port)
                )

                send(
                    JSONObject()
                        .put("type", "join")
                        .put("roomId", roomId)
                )

                while (connected && !activeSocket.isClosed) {
                    val line = input.readLine() ?: break

                    val message = JSONObject(line)

                    when (message.optString("type")) {
                        "join_accepted" -> {
                            onEvent(
                                JSONObject()
                                    .put("type", "joined")
                                    .put("roomId", message.optString("roomId"))
                            )
                        }

                        "join_rejected" -> {
                            onEvent(
                                JSONObject()
                                    .put("type", "join_rejected")
                                    .put("reason", message.optString("reason"))
                            )
                            break
                        }

                        else -> {
                            onEvent(
                                JSONObject()
                                    .put("type", "signaling_message")
                                    .put("message", message.toString())
                            )
                        }
                    }
                }

            } catch (exception: Exception) {
                if (connected || connecting) {
                    onEvent(
                        JSONObject()
                            .put("type", "connection_error")
                            .put(
                                "message",
                                exception.message ?: "Connection failed"
                            )
                    )
                }
            } finally {
                connecting = false
                connected = false

                if (socket === activeSocket) {
                    socket = null
                    writer = null
                }

                try {
                    activeSocket?.close()
                } catch (_: Exception) {
                }

                onEvent(
                    JSONObject()
                        .put("type", "disconnected")
                )
            }
        }
    }

    fun send(message: JSONObject): Boolean {
        return try {
            synchronized(writeLock) {
                val output = writer ?: return false

                if (!connected) {
                    return false
                }

                output.write(message.toString())
                output.newLine()
                output.flush()
            }

            true
        } catch (_: Exception) {
            false
        }
    }

    fun isConnected(): Boolean {
        return connected && socket?.isConnected == true &&
            socket?.isClosed == false
    }

    fun disconnect() {
        connected = false
        connecting = false

        try {
            socket?.close()
        } catch (_: Exception) {
        }

        socket = null
        writer = null
    }
}
