package net.votepurchase.hibana.irodoricpu

// cpp/jni.cpp の関数。arm64 以外では libirodori_bridge.so がないので available が false になる
object IrodoriNative {
  val available: Boolean = try {
    System.loadLibrary("irodori_bridge")
    true
  } catch (e: UnsatisfiedLinkError) {
    false
  }

  @JvmStatic external fun open(path: String, threads: Int, lowMemory: Boolean): Long
  @JvmStatic external fun info(engine: Long): String
  @JvmStatic external fun say(engine: Long, optionsJson: String, outPath: String): String
  @JvmStatic external fun cancel(engine: Long)
  @JvmStatic external fun close(engine: Long)
}
