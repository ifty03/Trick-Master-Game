import ExpoModulesCore
import Foundation
import Network

/// Talks to phones on the same Wi-Fi or hotspot: one phone listens, the others
/// connect, and both sides exchange lines of text. No internet is involved.
///
/// Everything here runs on `queue`, so nothing needs a lock.
public class NearbyLinkModule: Module {
  private let queue = DispatchQueue(label: "nearby.link")
  private var listener: NWListener?
  private var links: [Int: NearbyLinkConnection] = [:]
  private var nextId = 1

  public func definition() -> ModuleDefinition {
    Name("NearbyLink")

    Events("onAccept", "onLine", "onClose")

    AsyncFunction("getAddresses") { () -> [[String: Any]] in
      return NearbyLinkModule.addresses()
    }

    AsyncFunction("listen") { (port: Int, promise: Promise) in
      self.queue.async {
        self.listen(port: port, promise: promise)
      }
    }

    AsyncFunction("connect") { (host: String, port: Int, timeoutMs: Int, promise: Promise) in
      self.queue.async {
        self.open(host: host, port: port, timeoutMs: timeoutMs) { connection in
          guard let connection = connection else {
            promise.reject("ERR_NEARBY_CONNECT", "Could not connect")
            return
          }
          let link = self.adopt(connection)
          promise.resolve(link.id)
          link.receive()
        }
      }
    }

    // Which of these addresses answer on this port.
    AsyncFunction("scan") { (hosts: [String], port: Int, timeoutMs: Int, promise: Promise) in
      self.queue.async {
        var found: [String] = []
        var left = hosts.count
        if left == 0 {
          promise.resolve(found)
          return
        }
        for host in hosts {
          self.open(host: host, port: port, timeoutMs: timeoutMs) { connection in
            if let connection = connection {
              found.append(host)
              connection.stateUpdateHandler = nil
              connection.cancel()
            }
            left -= 1
            if left == 0 {
              promise.resolve(found)
            }
          }
        }
      }
    }

    Function("send") { (id: Int, text: String) in
      self.queue.async {
        self.links[id]?.send(text)
      }
    }

    AsyncFunction("close") { (id: Int) in
      self.queue.async {
        self.links[id]?.close()
      }
    }

    AsyncFunction("stop") {
      self.queue.async {
        self.stopAll()
      }
    }

    OnDestroy {
      self.queue.async {
        self.stopAll()
      }
    }
  }

  private static func parameters() -> NWParameters {
    let tcp = NWProtocolTCP.Options()
    tcp.noDelay = true
    tcp.enableKeepalive = true
    let parameters = NWParameters(tls: nil, tcp: tcp)
    parameters.allowLocalEndpointReuse = true
    parameters.prohibitedInterfaceTypes = [.cellular]
    return parameters
  }

  private func listen(port: Int, promise: Promise) {
    listener?.cancel()
    listener = nil
    guard let endpointPort = NWEndpoint.Port(rawValue: UInt16(clamping: port)) else {
      promise.reject("ERR_NEARBY_LISTEN", "Bad port")
      return
    }
    do {
      let created = try NWListener(using: NearbyLinkModule.parameters(), on: endpointPort)
      var answered = false
      created.stateUpdateHandler = { state in
        switch state {
        case .ready:
          if !answered {
            answered = true
            promise.resolve(port)
          }
        case .failed(let error):
          if !answered {
            answered = true
            promise.reject("ERR_NEARBY_LISTEN", error.localizedDescription)
          }
        default:
          break
        }
      }
      created.newConnectionHandler = { [weak self] connection in
        guard let self = self else {
          connection.cancel()
          return
        }
        connection.start(queue: self.queue)
        let link = self.adopt(connection)
        self.sendEvent("onAccept", ["id": link.id, "address": NearbyLinkModule.text(connection.endpoint)])
        link.receive()
      }
      listener = created
      created.start(queue: queue)
    } catch {
      promise.reject("ERR_NEARBY_LISTEN", error.localizedDescription)
    }
  }

  /// Opens a connection and answers exactly once: the connection, or nil if nobody is there.
  private func open(host: String, port: Int, timeoutMs: Int, done: @escaping (NWConnection?) -> Void) {
    guard let endpointPort = NWEndpoint.Port(rawValue: UInt16(clamping: port)) else {
      done(nil)
      return
    }
    let connection = NWConnection(host: NWEndpoint.Host(host), port: endpointPort, using: NearbyLinkModule.parameters())
    var answered = false
    let finish: (Bool) -> Void = { ok in
      if answered {
        return
      }
      answered = true
      if ok {
        done(connection)
      } else {
        connection.stateUpdateHandler = nil
        connection.cancel()
        done(nil)
      }
    }
    connection.stateUpdateHandler = { state in
      switch state {
      case .ready:
        finish(true)
      case .failed, .cancelled:
        finish(false)
      default:
        // .waiting also covers "the player hasn't allowed local network access
        // yet", so give it until the timeout.
        break
      }
    }
    connection.start(queue: queue)
    queue.asyncAfter(deadline: .now() + .milliseconds(timeoutMs)) {
      finish(false)
    }
  }

  private func adopt(_ connection: NWConnection) -> NearbyLinkConnection {
    let id = nextId
    nextId += 1
    let link = NearbyLinkConnection(id: id, connection: connection)
    link.onLine = { [weak self] text in
      self?.sendEvent("onLine", ["id": id, "text": text])
    }
    link.onClose = { [weak self] in
      self?.links[id] = nil
      self?.sendEvent("onClose", ["id": id])
    }
    links[id] = link
    return link
  }

  private func stopAll() {
    listener?.cancel()
    listener = nil
    for link in Array(links.values) {
      link.close()
    }
  }

  private static func text(_ endpoint: NWEndpoint) -> String {
    if case .hostPort(let host, _) = endpoint {
      return "\(host)"
    }
    return ""
  }

  /// Every IPv4 address this phone has, its own hotspot included.
  private static func addresses() -> [[String: Any]] {
    var result: [[String: Any]] = []
    var first: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&first) == 0 else {
      return result
    }
    defer { freeifaddrs(first) }
    var next = first
    while let item = next {
      next = item.pointee.ifa_next
      let flags = Int32(item.pointee.ifa_flags)
      guard let address = item.pointee.ifa_addr, let mask = item.pointee.ifa_netmask,
        address.pointee.sa_family == UInt8(AF_INET),
        flags & IFF_UP != 0, flags & IFF_LOOPBACK == 0
      else {
        continue
      }
      var text = [CChar](repeating: 0, count: Int(NI_MAXHOST))
      let failed = getnameinfo(
        address, socklen_t(address.pointee.sa_len), &text, socklen_t(text.count), nil, 0, NI_NUMERICHOST)
      if failed != 0 {
        continue
      }
      let bits = mask.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { $0.pointee.sin_addr.s_addr }
      result.append([
        "name": String(cString: item.pointee.ifa_name),
        "address": String(cString: text),
        "prefix": bits.nonzeroBitCount
      ])
    }
    return result
  }
}

/// One connection: whole lines out, whole lines in.
final class NearbyLinkConnection {
  let id: Int
  var onLine: ((String) -> Void)?
  var onClose: (() -> Void)?
  private let connection: NWConnection
  private var buffer = Data()
  private var closed = false
  private static let maxLine = 1_000_000

  init(id: Int, connection: NWConnection) {
    self.id = id
    self.connection = connection
    connection.stateUpdateHandler = { [weak self] state in
      switch state {
      case .failed, .cancelled:
        self?.close()
      default:
        break
      }
    }
  }

  func receive() {
    connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
      guard let self = self, !self.closed else {
        return
      }
      if let data = data, !data.isEmpty {
        self.buffer.append(data)
        while let end = self.buffer.firstIndex(of: 10) {
          let line = Data(self.buffer[self.buffer.startIndex..<end])
          self.buffer = Data(self.buffer[self.buffer.index(after: end)...])
          if let text = String(data: line, encoding: .utf8) {
            self.onLine?(text)
          }
        }
      }
      if isComplete || error != nil || self.buffer.count > NearbyLinkConnection.maxLine {
        self.close()
        return
      }
      self.receive()
    }
  }

  func send(_ text: String) {
    if closed {
      return
    }
    connection.send(content: Data((text + "\n").utf8), completion: .contentProcessed { [weak self] error in
      if error != nil {
        self?.close()
      }
    })
  }

  func close() {
    if closed {
      return
    }
    closed = true
    connection.stateUpdateHandler = nil
    connection.cancel()
    onClose?()
  }
}
