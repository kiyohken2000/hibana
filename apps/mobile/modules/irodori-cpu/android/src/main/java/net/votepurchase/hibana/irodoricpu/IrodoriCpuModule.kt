package net.votepurchase.hibana.irodoricpu

import android.net.Uri
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

// irodori-cpu の C の入口（cpp/bridge.h）を JS に出す。重い処理は専用のスレッドで 1 つずつ動かす。
class IrodoriCpuModule : Module() {
  private val worker = Executors.newSingleThreadExecutor()
  private val lock = Any()
  private var engine = 0L

  override fun definition() = ModuleDefinition {
    Name("IrodoriCpu")

    Function("isAvailable") { IrodoriNative.available }

    AsyncFunction("open") { modelPath: String, threads: Int, lowMemory: Boolean, promise: Promise ->
      worker.execute {
        try {
          check(IrodoriNative.available) { "irodori: this CPU is not supported (arm64 only)" }
          closeEngine()
          val opened = IrodoriNative.open(pathOf(modelPath), threads, lowMemory)
          synchronized(lock) { engine = opened }
          promise.resolve(IrodoriNative.info(opened))
        } catch (e: Throwable) {
          promise.reject("ERR_IRODORI_OPEN", e.message ?: "irodori: could not open the model", e)
        }
      }
    }

    AsyncFunction("say") { optionsJson: String, outPath: String, promise: Promise ->
      worker.execute {
        val current = synchronized(lock) { engine }
        if (current == 0L) {
          promise.reject("ERR_IRODORI_CLOSED", "irodori: open a model first", null)
          return@execute
        }
        try {
          promise.resolve(IrodoriNative.say(current, optionsJson, pathOf(outPath)))
        } catch (e: Throwable) {
          promise.reject("ERR_IRODORI_SAY", e.message ?: "irodori: synthesis failed", e)
        }
      }
    }

    Function("cancel") {
      val current = synchronized(lock) { engine }
      if (current != 0L) IrodoriNative.cancel(current)
    }

    AsyncFunction("close") { promise: Promise ->
      synchronized(lock) { if (engine != 0L) IrodoriNative.cancel(engine) }
      worker.execute {
        closeEngine()
        promise.resolve(null)
      }
    }

    OnDestroy {
      worker.execute { closeEngine() }
      worker.shutdown()
    }
  }

  private fun closeEngine() {
    val current = synchronized(lock) {
      val c = engine
      engine = 0L
      c
    }
    if (current != 0L) IrodoriNative.close(current)
  }

  // file:// の URI でも、ふつうのパスでも受け付ける
  private fun pathOf(uri: String): String = if (uri.startsWith("file://")) Uri.parse(uri).path ?: uri else uri
}
