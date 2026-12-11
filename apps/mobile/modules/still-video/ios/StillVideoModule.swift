import AVFoundation
import ExpoModulesCore
import UIKit

// 静止画 1 枚と WAV から mp4（H.264 + AAC）を作る。
// 映像は 1 秒ごとに同じ絵を置く。映像と音はそれぞれ別の列で、書けるようになった分だけ書く。
public class StillVideoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StillVideo")

    AsyncFunction("make") { (imageUri: String, audioUri: String, outUri: String, size: Int, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          try StillVideoWriter.make(
            image: fileURL(imageUri), audio: fileURL(audioUri), out: fileURL(outUri),
            size: max(16, size - size % 2))
          promise.resolve(outUri)
        } catch {
          promise.reject("ERR_STILL_VIDEO", error.localizedDescription)
        }
      }
    }
  }
}

private func fileURL(_ s: String) -> URL {
  if let url = URL(string: s), url.isFileURL { return url }
  return URL(fileURLWithPath: s)
}

private struct StillVideoError: LocalizedError {
  let errorDescription: String?
  init(_ message: String) { errorDescription = message }
}

private enum StillVideoWriter {
  static func make(image: URL, audio: URL, out: URL, size: Int) throws {
    guard let picture = UIImage(contentsOfFile: image.path)?.cgImage else {
      throw StillVideoError("Could not read the image")
    }
    try? FileManager.default.removeItem(at: out)

    let asset = AVURLAsset(url: audio)
    guard let track = asset.tracks(withMediaType: .audio).first else {
      throw StillVideoError("The audio has no track")
    }
    let duration = asset.duration
    var sampleRate = 48000.0
    var channels = 1
    if let desc = track.formatDescriptions.first,
      let basic = CMAudioFormatDescriptionGetStreamBasicDescription(desc as! CMAudioFormatDescription)
    {
      sampleRate = basic.pointee.mSampleRate
      channels = Int(basic.pointee.mChannelsPerFrame)
    }

    let reader = try AVAssetReader(asset: asset)
    let readerOutput = AVAssetReaderTrackOutput(
      track: track, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM])
    reader.add(readerOutput)

    let writer = try AVAssetWriter(outputURL: out, fileType: .mp4)
    let videoInput = AVAssetWriterInput(
      mediaType: .video,
      outputSettings: [
        AVVideoCodecKey: AVVideoCodecType.h264,
        AVVideoWidthKey: size,
        AVVideoHeightKey: size,
      ])
    videoInput.expectsMediaDataInRealTime = false
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(
      assetWriterInput: videoInput,
      sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB,
        kCVPixelBufferWidthKey as String: size,
        kCVPixelBufferHeightKey as String: size,
      ])
    let audioInput = AVAssetWriterInput(
      mediaType: .audio,
      outputSettings: [
        AVFormatIDKey: kAudioFormatMPEG4AAC,
        AVSampleRateKey: sampleRate,
        AVNumberOfChannelsKey: channels,
        AVEncoderBitRateKey: 96000,
      ])
    audioInput.expectsMediaDataInRealTime = false
    writer.add(videoInput)
    writer.add(audioInput)

    let frame = try pixelBuffer(picture, size: size)
    guard writer.startWriting() else {
      throw StillVideoError(writer.error?.localizedDescription ?? "Could not start writing")
    }
    writer.startSession(atSourceTime: .zero)
    guard reader.startReading() else {
      writer.cancelWriting()
      throw StillVideoError(reader.error?.localizedDescription ?? "Could not read the audio")
    }

    // 映像と音を、それぞれ書ける分だけ書く（AVAssetWriter が両方を交互に並べる）
    let timescale: CMTimeScale = 600
    let end = duration.seconds
    var frameTimes: [Double] = Array(stride(from: 0.0, to: end, by: 1.0))
    if (frameTimes.last ?? -1) < end - 0.05 { frameTimes.append(end) }
    var failure: String?
    let group = DispatchGroup()

    group.enter()
    var nextFrame = 0
    videoInput.requestMediaDataWhenReady(on: DispatchQueue(label: "still-video.video")) {
      while videoInput.isReadyForMoreMediaData {
        if nextFrame >= frameTimes.count || failure != nil {
          videoInput.markAsFinished()
          group.leave()
          return
        }
        let at = CMTime(seconds: frameTimes[nextFrame], preferredTimescale: timescale)
        if !adaptor.append(frame, withPresentationTime: at) {
          failure = writer.error?.localizedDescription ?? "Could not write a frame"
        }
        nextFrame += 1
      }
    }

    group.enter()
    audioInput.requestMediaDataWhenReady(on: DispatchQueue(label: "still-video.audio")) {
      while audioInput.isReadyForMoreMediaData {
        guard failure == nil, let sample = readerOutput.copyNextSampleBuffer() else {
          audioInput.markAsFinished()
          group.leave()
          return
        }
        if !audioInput.append(sample) {
          failure = writer.error?.localizedDescription ?? "Could not write the audio"
        }
      }
    }

    if group.wait(timeout: .now() + 60) == .timedOut {
      writer.cancelWriting()
      throw StillVideoError("Timed out while writing the video")
    }
    if let failure {
      writer.cancelWriting()
      throw StillVideoError(failure)
    }

    // 最後の絵の長さを音の終わりで切る
    writer.endSession(atSourceTime: duration)
    let done = DispatchSemaphore(value: 0)
    writer.finishWriting { done.signal() }
    done.wait()
    if writer.status != .completed {
      throw StillVideoError(writer.error?.localizedDescription ?? "Could not finish the video")
    }
  }

  // 白地の真ん中に、縦横比を保って絵を置く
  static func pixelBuffer(_ image: CGImage, size: Int) throws -> CVPixelBuffer {
    var buffer: CVPixelBuffer?
    let attrs: [String: Any] = [
      kCVPixelBufferCGImageCompatibilityKey as String: true,
      kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
    ]
    CVPixelBufferCreate(
      kCFAllocatorDefault, size, size, kCVPixelFormatType_32ARGB, attrs as CFDictionary, &buffer)
    guard let pb = buffer else { throw StillVideoError("Could not make a frame") }
    CVPixelBufferLockBaseAddress(pb, [])
    defer { CVPixelBufferUnlockBaseAddress(pb, []) }
    guard
      let ctx = CGContext(
        data: CVPixelBufferGetBaseAddress(pb), width: size, height: size, bitsPerComponent: 8,
        bytesPerRow: CVPixelBufferGetBytesPerRow(pb), space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)
    else { throw StillVideoError("Could not draw a frame") }
    ctx.setFillColor(UIColor.white.cgColor)
    ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))
    let scale = min(Double(size) / Double(image.width), Double(size) / Double(image.height))
    let w = Double(image.width) * scale
    let h = Double(image.height) * scale
    ctx.draw(image, in: CGRect(x: (Double(size) - w) / 2, y: (Double(size) - h) / 2, width: w, height: h))
    return pb
  }
}
