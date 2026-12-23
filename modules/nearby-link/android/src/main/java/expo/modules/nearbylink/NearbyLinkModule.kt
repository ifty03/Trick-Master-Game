package expo.modules.nearbylink

import android.content.Context
import android.net.ConnectivityManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * Talks to phones on the same Wi-Fi or hotspot: one phone listens, the others
 * connect, and both sides exchange lines of text. No internet is involved.
 */
class NearbyLinkModule : Module() {
  private val nextId = AtomicInteger(1)
  private val links = ConcurrentHashMap<Int, Link>()
  private var server: ServerSocket? = null
  private val workers: ExecutorService = Executors.newCachedThreadPool()

  private inner class Link(val id: Int, val socket: Socket) {
    private val writer = Executors.newSingleThreadExecutor()
    private val closed = AtomicBoolean(false)

    fun start() {
      workers.execute {
        try {
          val reader = BufferedReader(InputStreamReader(socket.getInputStream(), Charsets.UTF_8))
          val line = StringBuilder()
          while (true) {
            val c = reader.read()
            if (c < 0) break
            if (c == '\n'.code) {
              sendEvent("onLine", mapOf("id" to id, "text" to line.toString()))
              line.setLength(0)
            } else {
              line.append(c.toChar())
              if (line.length > MAX_LINE) break // not one of ours
            }
          }
        } catch (_: Exception) {
          // the connection dropped: reported by close()
        }
        close()
      }
    }

    fun send(text: String) {
      if (closed.get()) return
      try {
        writer.execute {
          try {
            val out = socket.getOutputStream()
            out.write((text + "\n").toByteArray(Charsets.UTF_8))
            out.flush()
          } catch (_: Exception) {
            close()
          }
        }
      } catch (_: Exception) {
        // closed at the same moment
      }
    }

    fun close() {
      if (!closed.compareAndSet(false, true)) return
      links.remove(id)
      writer.shutdown()
      try {
        socket.close()
      } catch (_: Exception) {
      }
      sendEvent("onClose", mapOf("id" to id))
    }
  }

  /** Not started yet: the caller announces the link first, so no line arrives before it. */
  private fun adopt(socket: Socket): Link {
    socket.tcpNoDelay = true
    socket.keepAlive = true
    val link = Link(nextId.getAndIncrement(), socket)
    links[link.id] = link
    return link
  }

  /** Every IPv4 address this phone has, its own hotspot included. */
  private fun addresses(): List<Map<String, Any>> =
    Collections.list(NetworkInterface.getNetworkInterfaces() ?: Collections.emptyEnumeration())
      .filter { runCatching { it.isUp && !it.isLoopback }.getOrDefault(false) }
      .flatMap { nic ->
        nic.interfaceAddresses
          .filter { it.address is Inet4Address }
          .map { mapOf("name" to nic.name, "address" to (it.address.hostAddress ?: ""), "prefix" to it.networkPrefixLength.toInt()) }
      }

  /**
   * A socket that uses the Wi-Fi the other phone is on. Without this, Android
   * sends everything over mobile data when the Wi-Fi has no internet. Only this
   * socket is tied to the Wi-Fi: the rest of the app keeps its normal connection.
   */
  private fun socketTo(target: InetAddress): Socket {
    val socket = Socket()
    try {
      val cm = appContext.reactContext?.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
      @Suppress("DEPRECATION")
      cm?.allNetworks?.firstOrNull { network ->
        cm.getLinkProperties(network)?.linkAddresses?.any {
          it.address is Inet4Address && it.prefixLength in 8..31 && sameSubnet(it.address, target, it.prefixLength)
        } ?: false
      }?.bindSocket(socket)
    } catch (_: Exception) {
      // use the default route
    }
    return socket
  }

  private fun sameSubnet(a: InetAddress, b: InetAddress, prefix: Int): Boolean {
    val mask = -1 shl (32 - prefix)
    return (toInt(a) and mask) == (toInt(b) and mask)
  }

  private fun toInt(a: InetAddress) = a.address.fold(0) { acc, b -> (acc shl 8) or (b.toInt() and 0xff) }

  private fun open(host: String, port: Int, timeoutMs: Int): Socket {
    val target = InetAddress.getByName(host)
    val socket = socketTo(target)
    try {
      socket.connect(InetSocketAddress(target, port), timeoutMs)
    } catch (e: Exception) {
      socket.close()
      throw e
    }
    return socket
  }

  private fun stopServer() {
    try {
      server?.close()
    } catch (_: Exception) {
    }
    server = null
  }

  override fun definition() = ModuleDefinition {
    Name("NearbyLink")

    Events("onAccept", "onLine", "onClose")

    AsyncFunction("getAddresses") { addresses() }

    AsyncFunction("listen") { port: Int ->
      stopServer()
      val s = ServerSocket()
      s.reuseAddress = true
      s.bind(InetSocketAddress(port))
      server = s
      workers.execute {
        while (!s.isClosed) {
          try {
            val link = adopt(s.accept())
            sendEvent("onAccept", mapOf("id" to link.id, "address" to (link.socket.inetAddress?.hostAddress ?: "")))
            link.start()
          } catch (_: Exception) {
            if (!s.isClosed) Thread.sleep(50)
          }
        }
      }
      s.localPort
    }

    AsyncFunction("connect") { host: String, port: Int, timeoutMs: Int, promise: Promise ->
      workers.execute {
        try {
          val link = adopt(open(host, port, timeoutMs))
          promise.resolve(link.id)
          link.start()
        } catch (e: Exception) {
          promise.reject("ERR_NEARBY_CONNECT", e.message ?: "Could not connect", e)
        }
      }
    }

    /** Which of these addresses answer on this port. */
    AsyncFunction("scan") { hosts: List<String>, port: Int, timeoutMs: Int, promise: Promise ->
      workers.execute {
        val pool = Executors.newFixedThreadPool(SCAN_THREADS)
        val found = Collections.synchronizedList(mutableListOf<String>())
        val left = CountDownLatch(hosts.size)
        for (h in hosts) {
          pool.execute {
            try {
              open(h, port, timeoutMs).close()
              found.add(h)
            } catch (_: Exception) {
            } finally {
              left.countDown()
            }
          }
        }
        left.await(30, TimeUnit.SECONDS)
        pool.shutdownNow()
        promise.resolve(found.toList())
      }
    }

    Function("send") { id: Int, text: String -> links[id]?.send(text) ?: Unit }

    AsyncFunction("close") { id: Int -> links[id]?.close() ?: Unit }

    AsyncFunction("stop") {
      stopServer()
      links.values.toList().forEach { it.close() }
    }

    OnDestroy {
      stopServer()
      links.values.toList().forEach { it.close() }
      workers.shutdown()
    }
  }

  companion object {
    private const val MAX_LINE = 1_000_000
    private const val SCAN_THREADS = 64
  }
}
