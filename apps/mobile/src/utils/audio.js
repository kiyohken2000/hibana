// 音声の小さな道具: float32 の波形を WAV にして鳴らす、サンプリング周波数を変える。
import * as FileSystem from 'expo-file-system/legacy'
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'

// float32（-1〜1）の波形を 16 bit の WAV（モノラル）のバイト列にする
export function encodeWav(samples, sampleRate) {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const ascii = (at, s) =>
    [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  ascii(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  ascii(8, 'WAVE')
  ascii(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // モノラル
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i += 1) {
    const v = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true)
  }
  return bytes
}

export function toBase64(bytes) {
  let s = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + step))
  }
  return btoa(s)
}

// 線形補間でサンプリング周波数を変える（読み上げの 24k / 44.1k を Whisper の 16k にするなど）
export function resample(samples, from, to) {
  if (from === to) return samples
  const out = new Float32Array(Math.floor((samples.length * to) / from))
  const ratio = from / to
  for (let i = 0; i < out.length; i += 1) {
    const x = i * ratio
    const j = Math.floor(x)
    const f = x - j
    out[i] =
      (samples[j] ?? 0) * (1 - f) + (samples[j + 1] ?? samples[j] ?? 0) * f
  }
  return out
}

let current = null

// 波形を一時ファイルに書いて鳴らす。前の音は止める
// onEnd: 鳴り終わったか止められたときに一度だけ呼ぶ
export async function playSamples(samples, sampleRate, { onEnd } = {}) {
  stopPlayback()
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false })
  const uri = `${FileSystem.cacheDirectory}hibana-tts-${Date.now()}.wav`
  await FileSystem.writeAsStringAsync(
    uri,
    toBase64(encodeWav(samples, sampleRate)),
    {
      encoding: FileSystem.EncodingType.Base64,
    },
  )
  const player = createAudioPlayer({ uri })
  let ended = false
  const end = () => {
    if (ended) return
    ended = true
    onEnd?.()
  }
  current = { player, uri, end }
  if (onEnd)
    player.addListener('playbackStatusUpdate', (st) => {
      // 呼ばれている最中に自分を外さないよう、ひと呼吸おいて片づける
      if (st.didJustFinish)
        setTimeout(() => {
          if (current?.player === player) stopPlayback()
        }, 0)
    })
  player.play()
  return player
}

export function stopPlayback() {
  if (!current) return
  const { player, uri, end } = current
  current = null
  end?.()
  try {
    player.pause()
    player.remove()
  } catch {
    /* もう止まっている */
  }
  FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {})
}
