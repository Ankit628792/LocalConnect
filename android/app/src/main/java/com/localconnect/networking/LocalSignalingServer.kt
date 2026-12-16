
package com.localconnect.networking

import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.util.UUID
import java.util.concurrent.Executors

data class HostConnectionInfo(
    val ipAddress: String,
    val port: Int,
    val roomId: String
)

class LocalSignalingServer {

    companion object {
        const val DEFAULT_PORT = 8765
    }

    private val executor = Executors.newCachedThreadPool()

    @Volatile
    private var serverSocket: ServerSocket? = null

    @Volatile
    private var clientSocket: Socket? = null

    @Volatile
    private var clientWriter: BufferedWriter? = null

    @Volatile
    private var running = false

    @Volatile
    private var roomId: String? = null

    private val writeLock = Any()

    fun start(
        port: Int = DEFAULT_PORT,
        onEvent: (JSONObject) -> Unit
    ): HostConnectionInfo {

        if (running) {
            throw IllegalStateException("Host server is already running")
        }

        val server = ServerSocket(port)

        serverSocket = server
        running = true

        val generatedRoomId = UUID.randomUUID()
            .toString()
            .replace("-", "")
            .take(8)
            .uppercase()

        roomId = generatedRoomId

        val ipAddress = getLocalIpAddress()

        executor.execute {
            acceptConnections(server, generatedRoomId, onEvent)
        }

        return HostConnectionInfo(
            ipAddress = ipAddress,
            port = server.localPort,
            roomId = generatedRoomId
        )
    }

    private fun acceptConnections(
        server: ServerSocket,
        expectedRoomId: String,
        onEvent: (JSONObject) -> Unit
    ) {
        try {
            while (running && !server.isClosed) {

                val socket = server.accept()

                if (!running) {
                    socket.close()
                    break
                }

                // Support one active client at a time.
                if (clientSocket?.isConnected == true &&
                    clientSocket?.isClosed == false
                ) {
                    socket.close()
                    continue
                }

                clientSocket = socket

                val reader = BufferedReader(
                    InputStreamReader(socket.getInputStream())
                )

                clientWriter = BufferedWriter(
                    OutputStreamWriter(socket.getOutputStream())
                )

                onEvent(
                    JSONObject()
                        .put("type", "client_connected")
                    )

                send(
                    JSONObject()
                        .put("type", "host_ready")
                        .put("roomId", expectedRoomId)
                )

                readMessages(socket, reader, expectedRoomId, onEvent)
            }
        } catch (exception: Exception) {
            if (running) {
                onEvent(
                    JSONObject()
                        .put("type", "server_error")
                        .put("message", exception.message ?: "Server error")
                )
            }
        }
    }

    private fun readMessages(
        socket: Socket,
        reader: BufferedReader,
        expectedRoomId: String,
        onEvent: (JSONObject) -> Unit
    ) {
        try {
            while (running && !socket.isClosed) {

                val line = reader.readLine() ?: break

                val message = JSONObject(line)

                when (message.optString("type")) {

                    "join" -> {
                        val receivedRoomId = message.optString("roomId")

                        if (receivedRoomId == expectedRoomId) {
                            send(
                                JSONObject()
                                    .put("type", "join_accepted")
                                    .put("roomId", expectedRoomId)
                            )

                            onEvent(
                                JSONObject()
                                    .put("type", "client_joined")
                            )
                        } else {
                            send(
                                JSONObject()
                                    .put("type", "join_rejected")
                                    .put("reason", "Invalid room ID")
                            )

                            socket.close()
                            break
                        }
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
            if (running) {
                onEvent(
                    JSONObject()
                        .put("type", "client_error")
                        .put("message", exception.message ?: "Client error")
                )
            }
        } finally {
            if (clientSocket === socket) {
                clientSocket = null
                clientWriter = null
            }

            try {
                socket.close()
            } catch (_: Exception) {
            }

            if (running) {
                onEvent(
                    JSONObject()
                        .put("type", "client_disconnected")
                )
            }
        }
    }

    fun send(message: JSONObject): Boolean {
        return try {
            synchronized(writeLock) {
                val writer = clientWriter ?: return false

                writer.write(message.toString())
                writer.newLine()
                writer.flush()
            }

            true
        } catch (_: Exception) {
            false
        }
    }

    fun isRunning(): Boolean {
        return running && serverSocket?.isClosed == false
    }

    fun stop() {
        running = false

        try {
            clientSocket?.close()
        } catch (_: Exception) {
        }

        try {
            serverSocket?.close()
        } catch (_: Exception) {
        }

        clientSocket = null
        clientWriter = null
        serverSocket = null
        roomId = null
    }

    private fun getLocalIpAddress(): String {

        val interfaces = NetworkInterface.getNetworkInterfaces()
            ?: throw IllegalStateException("No network interfaces found")

        val addresses = mutableListOf<Pair<Int, String>>()

        while (interfaces.hasMoreElements()) {
            val networkInterface = interfaces.nextElement()

            if (!networkInterface.isUp ||
                networkInterface.isLoopback
            ) {
                continue
            }

            val priority = when {
                networkInterface.name.startsWith("wlan") -> 0
                networkInterface.name.startsWith("ap") -> 1
                networkInterface.name.startsWith("eth") -> 2
                else -> 3
            }

            val networkAddresses = networkInterface.inetAddresses

            while (networkAddresses.hasMoreElements()) {
                val address = networkAddresses.nextElement()

                if (address is Inet4Address &&
                    !address.isLoopbackAddress &&
                    !address.isLinkLocalAddress
                ) {
                    addresses.add(priority to address.hostAddress!!)
                }
            }
        }

        return addresses
            .sortedBy { it.first }
            .firstOrNull()
            ?.second
            ?: throw IllegalStateException(
                "Unable to determine local IPv4 address. Connect to Wi-Fi first."
            )
    }
}
