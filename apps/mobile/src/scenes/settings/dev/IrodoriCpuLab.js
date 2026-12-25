// __DEV__ のときだけ開ける、irodori-cpu（expo-irodori-cpu）の検証用の画面。
// モデルを取得 → 開く → 見本の文を読み上げる → 速さとメモリを見る。開発者向けなので文言は英語。
import React, { useCallback, useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import * as FileSystem from 'expo-file-system/legacy'
import * as Clipboard from 'expo-clipboard'
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'
import { useKeepAwake } from 'expo-keep-awake'
import ScreenTemplate from '../../../components/ScreenTemplate'
import { themed } from '../../../theme'
import { getDeviceStats } from '../../../../modules/device-stats'
import {
  cancel as cancelIrodori,
  closeModel as closeIrodori,
  isAvailable as isIrodoriCpuAvailable,
  openModel as openIrodori,
  say as sayIrodori,
} from 'expo-irodori-cpu'

// irodori-cpu の tools/models.cpp と同じリビジョンとファイル
const MODEL = {
  name: 'Irodori-TTS v5 Small PDD 4-step (Q8_0)',
  url: 'https://huggingface.co/sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF/resolve/555e378bc9b97d75ea17888bfc2c03dcd256d479/Irodori-TTS-1.3B-PDD-4step-v5-Q8_0.gguf',
  bytes: 1759757216,
}
const DIR = `${FileSystem.documentDirectory}irodori-cpu/`
const MODEL_PATH = `${DIR}Irodori-TTS-1.3B-PDD-4step-v5-Q8_0.gguf`

const TEXTS = [
  'こんにちは。Hibanaは、オープンなAIモデルを自分のスマホで試せるアプリです。',
  '明日の東京は晴れ、最高気温は十八度の予想です。',
  '[笑い]えっ、本当に？それはすごいですね！',
]
const CAPTIONS = ['', '落ち着いた低い男性の声', '明るく元気な若い女性の声']
const THREADS = [0, 2, 4]

const MB = 1024 ** 2
const fmtMB = (b) => (b > 0 ? `${Math.round(b / MB)} MB` : '—')
const fmtS = (s) => (Number.isFinite(s) ? `${s.toFixed(2)} s` : '—')

let player = null
async function play(uri) {
  try {
    player?.remove()
  } catch {
    /* もう止まっている */
  }
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false })
  player = createAudioPlayer({ uri })
  player.play()
}

export default function IrodoriCpuLab() {
  useKeepAwake()
  const [hasModel, setHasModel] = useState(null)
  const [progress, setProgress] = useState(null)
  const [threads, setThreads] = useState(0)
  const [info, setInfo] = useState(null)
  const [text, setText] = useState(TEXTS[0])
  const [caption, setCaption] = useState(CAPTIONS[0])
  const [lightDecoder, setLightDecoder] = useState(false)
  const [busy, setBusy] = useState(null)
  const [results, setResults] = useState([])
  const [error, setError] = useState(null)

  const checkModel = useCallback(async () => {
    const f = await FileSystem.getInfoAsync(MODEL_PATH)
    setHasModel(f.exists && f.size === MODEL.bytes)
  }, [])

  useEffect(() => {
    checkModel()
    return () => {
      closeIrodori().catch(() => {})
    }
  }, [checkModel])

  const run = async (label, fn) => {
    setBusy(label)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(String(e?.message ?? e))
    } finally {
      setBusy(null)
    }
  }

  const download = () =>
    run('downloading', async () => {
      await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {})
      const task = FileSystem.createDownloadResumable(MODEL.url, MODEL_PATH, {}, (p) =>
        setProgress(p.totalBytesWritten / (p.totalBytesExpectedToWrite || MODEL.bytes)),
      )
      await task.downloadAsync()
      setProgress(null)
      await checkModel()
    })

  const open = () =>
    run('opening', async () => {
      const started = Date.now()
      const opened = await openIrodori(MODEL_PATH, { threads })
      const stats = getDeviceStats?.()
      setInfo({ ...opened, openSeconds: (Date.now() - started) / 1000, appMemoryBytes: stats?.appMemoryBytes })
    })

  const say = () =>
    run('speaking', async () => {
      const out = `${FileSystem.cacheDirectory}irodori-cpu-${Date.now()}.wav`
      const r = await sayIrodori(text, out, {
        voiceCaption: caption,
        seed: 1,
        codecDecoder: lightDecoder ? 'w384-48k' : undefined,
      })
      const stats = getDeviceStats?.()
      setResults((prev) => [
        { ...r, text, caption, lightDecoder, threads: info?.threads, appMemoryBytes: stats?.appMemoryBytes, uri: out },
        ...prev,
      ])
      await play(out)
    })

  const copy = () => {
    const lines = results.map(
      (r) =>
        `${r.audioSeconds.toFixed(2)} s audio in ${r.wallSeconds.toFixed(2)} s (x${r.rtfx.toFixed(2)}), first audio ${fmtS(
          r.firstAudioSeconds,
        )}, ${r.threads} threads, ${r.lightDecoder ? 'w384' : 'original'} decoder, peak ${fmtMB(r.peakBytes)}, app ${fmtMB(r.appMemoryBytes)}`,
    )
    Clipboard.setStringAsync([`kernels ${info?.kernels}`, ...lines].join('\n'))
  }

  const available = isIrodoriCpuAvailable()

  return (
    <ScreenTemplate>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.h1}>irodori-cpu Lab</Text>
        <Text style={styles.p}>Native module: {available ? 'available' : 'not available'}</Text>
        {error && <Text style={styles.error}>{error}</Text>}

        <Text style={styles.h2}>1. Model</Text>
        <Text style={styles.p}>
          {MODEL.name}, {fmtMB(MODEL.bytes)}: {hasModel == null ? '…' : hasModel ? 'downloaded' : 'not downloaded'}
          {progress != null ? ` (${Math.round(progress * 100)}%)` : ''}
        </Text>
        {!hasModel && (
          <Button testID="irodori-download" label="Download" onPress={download} disabled={!!busy} />
        )}

        <Text style={styles.h2}>2. Open</Text>
        <Row>
          {THREADS.map((n) => (
            <Chip key={n} label={n === 0 ? 'auto' : `${n} threads`} on={threads === n} onPress={() => setThreads(n)} />
          ))}
        </Row>
        <Button testID="irodori-open" label="Open model" onPress={open} disabled={!!busy || !hasModel || !available} />
        {info && (
          <Text style={styles.p} testID="irodori-info">
            kernels {info.kernels} ({info.kernelsWhy}) · {info.threads} threads ({info.threadsWhy}) · opened in{' '}
            {fmtS(info.openSeconds)} · peak {fmtMB(info.peakBytes)} · app {fmtMB(info.appMemoryBytes)}
          </Text>
        )}

        <Text style={styles.h2}>3. Speak</Text>
        {TEXTS.map((t, i) => (
          <Chip key={t} testID={`irodori-text-${i}`} label={t} on={text === t} onPress={() => setText(t)} />
        ))}
        <Row>
          {CAPTIONS.map((c) => (
            <Chip key={c || 'none'} label={c || 'voice: model picks'} on={caption === c} onPress={() => setCaption(c)} />
          ))}
        </Row>
        <Row>
          <Chip label="decoder: original" on={!lightDecoder} onPress={() => setLightDecoder(false)} />
          <Chip label="decoder: w384 (fast)" on={lightDecoder} onPress={() => setLightDecoder(true)} />
        </Row>
        <Row>
          <Button testID="irodori-say" label={busy === 'speaking' ? 'Speaking…' : 'Speak'} onPress={say} disabled={!!busy || !info} />
          {busy === 'speaking' && <Button label="Cancel" onPress={cancelIrodori} />}
        </Row>

        <Text style={styles.h2}>Results</Text>
        {results.length > 0 && <Button label="Copy results" onPress={copy} />}
        {results.map((r) => (
          <TouchableOpacity key={r.uri} style={styles.result} onPress={() => play(r.uri)}>
            <Text style={styles.p} testID="irodori-result">
              {r.audioSeconds.toFixed(2)} s audio in {r.wallSeconds.toFixed(2)} s (x{r.rtfx.toFixed(2)}) · first audio{' '}
              {fmtS(r.firstAudioSeconds)} · text {fmtS(r.textSeconds)}, sampling {fmtS(r.samplingSeconds)}, codec{' '}
              {fmtS(r.codecSeconds)} · peak {fmtMB(r.peakBytes)} · app {fmtMB(r.appMemoryBytes)}
            </Text>
            <Text style={styles.small}>
              {r.caption || 'model picks'} · {r.lightDecoder ? 'w384' : 'original'} · {r.text} (tap to replay)
            </Text>
          </TouchableOpacity>
        ))}
        {busy && busy !== 'speaking' && <Text style={styles.p}>{busy}…</Text>}
      </ScrollView>
    </ScreenTemplate>
  )
}

function Row({ children }) {
  return <View style={styles.row}>{children}</View>
}

function Chip({ label, on, onPress, testID }) {
  return (
    <TouchableOpacity testID={testID} style={[styles.chip, on && styles.chipOn]} onPress={onPress}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  )
}

function Button({ label, onPress, disabled, testID }) {
  return (
    <TouchableOpacity testID={testID} style={[styles.button, disabled && styles.disabled]} onPress={onPress} disabled={disabled}>
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  )
}

const styles = themed((colors) =>
  StyleSheet.create({
    scroll: { padding: 16, paddingBottom: 48, gap: 8 },
    h1: { fontSize: 28, fontWeight: '700', color: colors.black },
    h2: { fontSize: 18, fontWeight: '600', color: colors.black, marginTop: 16 },
    p: { fontSize: 14, color: colors.black },
    small: { fontSize: 12, color: colors.grayPrimary },
    error: { fontSize: 14, color: colors.pink },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.fill },
    chipOn: { backgroundColor: colors.bluePrimary },
    chipText: { fontSize: 13, color: colors.black },
    chipTextOn: { color: colors.white },
    button: { alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 18, borderRadius: 20, backgroundColor: colors.bluePrimary },
    buttonText: { fontSize: 15, fontWeight: '600', color: colors.white },
    disabled: { opacity: 0.4 },
    result: { padding: 12, borderRadius: 12, backgroundColor: colors.surface, gap: 4 },
  }),
)
