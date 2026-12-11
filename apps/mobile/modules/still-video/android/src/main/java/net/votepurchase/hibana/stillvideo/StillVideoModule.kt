package net.votepurchase.hibana.stillvideo

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.ceil
import kotlin.math.min

// 静止画 1 枚と WAV から mp4（H.264 + AAC）を作る。
// 映像は 1 秒に 1 枚、同じ絵をエンコーダーの Surface に描く。音は WAV の PCM を AAC にする。
// どちらも出来上がりをいったんメモリに持ち、最後に MediaMuxer で 1 つにまとめる（声は短いので小さい）。
class StillVideoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StillVideo")

    AsyncFunction("make") { imageUri: String, audioUri: String, outUri: String, size: Int ->
      try {
        val even = maxOf(16, size - size % 2)
        val bitmap = loadBitmap(pathOf(imageUri), even)
        val wav = readWav(File(pathOf(audioUri)).readBytes())
        val video = encodeVideo(bitmap, even, wav.seconds)
        val audio = encodeAudio(wav)
        mux(pathOf(outUri), video, audio)
        outUri
      } catch (e: CodedException) {
        throw e
      } catch (e: Exception) {
        throw CodedException("ERR_STILL_VIDEO", e.message ?: e.toString(), e)
      }
    }
  }

  private fun pathOf(uri: String): String =
    if (uri.startsWith("file:")) Uri.parse(uri).path ?: uri else uri

  // 読めなければアプリのアイコンを使う（リリースでは画像が file にないことがある）
  private fun loadBitmap(path: String, size: Int): Bitmap {
    val context = appContext.reactContext ?: throw IllegalStateException("No context")
    val source = BitmapFactory.decodeFile(path) ?: run {
      val icon = context.packageManager.getApplicationIcon(context.packageName)
      Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888).also {
        icon.setBounds(0, 0, size, size)
        icon.draw(Canvas(it))
      }
    }
    val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    canvas.drawColor(Color.WHITE)
    val scale = min(size.toFloat() / source.width, size.toFloat() / source.height)
    val w = source.width * scale
    val h = source.height * scale
    val left = (size - w) / 2
    val top = (size - h) / 2
    canvas.drawBitmap(source, null, RectF(left, top, left + w, top + h), Paint(Paint.FILTER_BITMAP_FLAG))
    return out
  }

  private class Wav(val pcm: ByteArray, val sampleRate: Int, val channels: Int) {
    val seconds: Double get() = pcm.size / 2.0 / channels / sampleRate
  }

  // 16 bit PCM の WAV だけ読む（Hibana が書いたもの）
  private fun readWav(bytes: ByteArray): Wav {
    val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    if (bytes.size < 12 || String(bytes, 0, 4) != "RIFF" || String(bytes, 8, 4) != "WAVE") {
      throw IllegalArgumentException("Not a WAV file")
    }
    var at = 12
    var rate = 0
    var channels = 1
    var bits = 16
    while (at + 8 <= bytes.size) {
      val id = String(bytes, at, 4)
      val len = buf.getInt(at + 4)
      val body = at + 8
      when (id) {
        "fmt " -> {
          channels = buf.getShort(body + 2).toInt()
          rate = buf.getInt(body + 4)
          bits = buf.getShort(body + 14).toInt()
        }
        "data" -> {
          if (bits != 16 || rate <= 0) throw IllegalArgumentException("Only 16-bit PCM WAV is supported")
          val end = min(bytes.size, body + len)
          return Wav(bytes.copyOfRange(body, end), rate, channels)
        }
      }
      at = body + len + (len and 1)
    }
    throw IllegalArgumentException("The WAV has no data")
  }

  private class Encoded(val format: MediaFormat, val samples: List<Pair<ByteArray, MediaCodec.BufferInfo>>)

  // 出てきたものを取り出す。ptsOf で時刻を付け直せる（Surface の時刻は端末の時計なので使わない）
  private fun drain(
    codec: MediaCodec,
    out: MutableList<Pair<ByteArray, MediaCodec.BufferInfo>>,
    untilEos: Boolean,
    ptsOf: ((Int, Long) -> Long)?,
  ): MediaFormat? {
    var format: MediaFormat? = null
    val info = MediaCodec.BufferInfo()
    var idle = 0
    while (true) {
      val index = codec.dequeueOutputBuffer(info, 10_000)
      when {
        index == MediaCodec.INFO_TRY_AGAIN_LATER -> {
          if (!untilEos) return format
          if (++idle > 1000) throw IllegalStateException("The encoder stopped responding")
        }
        index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> format = codec.outputFormat
        index >= 0 -> {
          idle = 0
          val buffer = codec.getOutputBuffer(index)!!
          if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0 && info.size > 0) {
            val data = ByteArray(info.size)
            buffer.position(info.offset)
            buffer.get(data)
            val copy = MediaCodec.BufferInfo()
            val pts = ptsOf?.invoke(out.size, info.presentationTimeUs) ?: info.presentationTimeUs
            copy.set(0, info.size, pts, info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM.inv())
            out.add(data to copy)
          }
          codec.releaseOutputBuffer(index, false)
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return format
        }
      }
    }
  }

  private fun encodeVideo(bitmap: Bitmap, size: Int, seconds: Double): Encoded {
    val format = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, size, size).apply {
      setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
      setInteger(MediaFormat.KEY_BIT_RATE, 1_000_000)
      setInteger(MediaFormat.KEY_FRAME_RATE, 1)
      setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1)
    }
    val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)
    val samples = mutableListOf<Pair<ByteArray, MediaCodec.BufferInfo>>()
    var outFormat: MediaFormat? = null
    try {
      codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      val surface = codec.createInputSurface()
      codec.start()
      // 1 秒に 1 枚、音の終わりまで。最後の 1 枚は音の終わりの時刻にする
      val frames = ceil(seconds).toInt() + 1
      val endUs = (seconds * 1_000_000).toLong()
      val ptsOf = { i: Int, _: Long -> min(i * 1_000_000L, endUs) }
      for (i in 0 until frames) {
        val canvas = surface.lockHardwareCanvas()
        canvas.drawBitmap(bitmap, 0f, 0f, null)
        surface.unlockCanvasAndPost(canvas)
        drain(codec, samples, false, ptsOf)?.let { outFormat = it }
      }
      codec.signalEndOfInputStream()
      drain(codec, samples, true, ptsOf)?.let { outFormat = it }
      surface.release()
    } finally {
      codec.stop()
      codec.release()
    }
    return Encoded(outFormat ?: throw IllegalStateException("The video encoder gave no format"), samples)
  }

  private fun encodeAudio(wav: Wav): Encoded {
    val format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, wav.sampleRate, wav.channels).apply {
      setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
      setInteger(MediaFormat.KEY_BIT_RATE, 96_000)
      setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16_384)
    }
    val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
    val samples = mutableListOf<Pair<ByteArray, MediaCodec.BufferInfo>>()
    var outFormat: MediaFormat? = null
    try {
      codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      codec.start()
      val bytesPerFrame = 2 * wav.channels
      var fed = 0
      var ended = false
      while (!ended) {
        val index = codec.dequeueInputBuffer(10_000)
        if (index >= 0) {
          val input = codec.getInputBuffer(index)!!
          input.clear()
          val n = min(input.remaining() - input.remaining() % bytesPerFrame, wav.pcm.size - fed)
          val pts = fed.toLong() / bytesPerFrame * 1_000_000L / wav.sampleRate
          if (n <= 0) {
            codec.queueInputBuffer(index, 0, 0, pts, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            ended = true
          } else {
            input.put(wav.pcm, fed, n)
            codec.queueInputBuffer(index, 0, n, pts, 0)
            fed += n
          }
        }
        drain(codec, samples, false, null)?.let { outFormat = it }
      }
      drain(codec, samples, true, null)?.let { outFormat = it }
    } finally {
      codec.stop()
      codec.release()
    }
    return Encoded(outFormat ?: throw IllegalStateException("The audio encoder gave no format"), samples)
  }

  private fun mux(path: String, video: Encoded, audio: Encoded) {
    File(path).delete()
    val muxer = MediaMuxer(path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    try {
      val v = muxer.addTrack(video.format)
      val a = muxer.addTrack(audio.format)
      muxer.start()
      for ((data, info) in video.samples) muxer.writeSampleData(v, ByteBuffer.wrap(data), info)
      for ((data, info) in audio.samples) muxer.writeSampleData(a, ByteBuffer.wrap(data), info)
      muxer.stop()
    } finally {
      muxer.release()
    }
  }
}
