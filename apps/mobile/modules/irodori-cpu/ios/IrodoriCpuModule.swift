import ExpoModulesCore

// irodori-cpu の C の入口（IrodoriBridge.h）を JS に出す。重い処理は専用のキューで 1 つずつ動かす。
public class IrodoriCpuModule: Module {
  private var engine: OpaquePointer?
  private let queue = DispatchQueue(label: "net.votepurchase.hibana.irodoricpu")
  private let lock = NSLock()

  public func definition() -> ModuleDefinition {
    Name("IrodoriCpu")

    Function("isAvailable") { true }

    AsyncFunction("open") { (modelPath: String, threads: Int, lowMemory: Bool, promise: Promise) in
      self.queue.async {
        self.closeEngine()
        var error: UnsafeMutablePointer<CChar>?
        guard let opened = irodori_open(Self.plainPath(modelPath), Int32(threads), lowMemory ? 1 : 0, &error) else {
          promise.reject("ERR_IRODORI_OPEN", Self.take(error) ?? "irodori: could not open the model")
          return
        }
        self.lock.lock()
        self.engine = opened
        self.lock.unlock()
        promise.resolve(Self.take(irodori_info(opened)) ?? "{}")
      }
    }

    AsyncFunction("say") { (optionsJson: String, outPath: String, promise: Promise) in
      self.queue.async {
        self.lock.lock()
        let current = self.engine
        self.lock.unlock()
        guard let current else {
          promise.reject("ERR_IRODORI_CLOSED", "irodori: open a model first")
          return
        }
        var error: UnsafeMutablePointer<CChar>?
        guard let result = irodori_say(current, optionsJson, Self.plainPath(outPath), &error) else {
          promise.reject("ERR_IRODORI_SAY", Self.take(error) ?? "irodori: synthesis failed")
          return
        }
        promise.resolve(Self.take(result) ?? "{}")
      }
    }

    // 進んでいる say を止める。say のキューを待たずに呼べるよう、同期の関数にしている
    Function("cancel") {
      self.lock.lock()
      let current = self.engine
      self.lock.unlock()
      if let current { irodori_cancel(current) }
    }

    AsyncFunction("close") { (promise: Promise) in
      self.lock.lock()
      if let current = self.engine { irodori_cancel(current) }
      self.lock.unlock()
      self.queue.async {
        self.closeEngine()
        promise.resolve(nil)
      }
    }

    OnDestroy {
      self.closeEngine()
    }
  }

  private func closeEngine() {
    lock.lock()
    let current = engine
    engine = nil
    lock.unlock()
    if let current { irodori_close(current) }
  }

  // file:// の URI でも、ふつうのパスでも受け付ける
  private static func plainPath(_ path: String) -> String {
    if path.hasPrefix("file://"), let url = URL(string: path) { return url.path }
    return path
  }

  private static func take(_ s: UnsafeMutablePointer<CChar>?) -> String? {
    guard let s else { return nil }
    defer { irodori_free_string(s) }
    return String(cString: s)
  }
}
