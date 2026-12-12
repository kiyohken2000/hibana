// __DEV__ のときだけ開ける検証用の画面（企画書「次の一手と未確定事項」の検証 1、2）。
// 作りは FeedOwn（kiyohken2000/feedown、MIT）の src/scenes/profile/BenchmarkLab.js を下敷きにした。
// 開発者向けなので、文言は辞書に入れず英語で書いている。
//
// - モデルを選ぶ → ダウンロード（中断と再開）→ 確認 → 読み込みの設定（n_ctx、n_gpu_layers、mmap、n_cpu_moe、mmproj）
// - 測る: 読み込み、短いプロンプト、約 1500 トークン、5 分の連続生成、画像の説明（VLM）、画像の分類（d1-omni）
// - 結果は端末に残し、企画書に貼れる表の形でコピーする

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import * as Clipboard from 'expo-clipboard'
import * as ImagePicker from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { useKeepAwake } from 'expo-keep-awake'
import ScreenTemplate from '../../../components/ScreenTemplate'
import { colors, themed } from '../../../theme'
import {
  LLAMA_MODELS,
  canRunOnDevice,
  deleteModel,
  downloadModel,
  getModelStatus,
  hasMmproj,
  totalBytes,
  verifyModelIntegrity,
} from '../../../ai/llama'
import {
  deviceInfo,
  loadModel,
  readModelShape,
  readStats,
  releaseModel,
  runDecide,
  runLong,
  runShort,
  runSustained,
  runVlm,
} from '../../../bench/runner'
import {
  addLabResult,
  clearLabResults,
  loadLabResults,
} from '../../../dev/lab/storage'

const GB = 1024 ** 3
const MB = 1024 ** 2
const fmtGB = (b) => (b > 0 ? `${(b / GB).toFixed(2)} GB` : '—')
const fmtMB = (b) => (b > 0 ? `${Math.round(b / MB)} MB` : '—')
const fmtMs = (ms) =>
  !Number.isFinite(ms) ? '—' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`
const fmtBattery = (l) => (l >= 0 ? `${Math.round(l * 100)}%` : '—')

function statsLine(s) {
  if (!s) return 'stats: n/a'
  return `app ${fmtMB(s.appMemoryBytes)} · avail ${fmtMB(s.availableMemoryBytes)} · battery ${fmtBattery(
    s.batteryLevel,
  )}${s.charging ? ' (charging)' : ''} · thermal ${s.thermalState}`
}

function optionsLabel(o) {
  return `ctx ${o.nCtx}, gpu ${o.nGpuLayers}, mmap ${o.useMmap ? 'on' : 'off'}, cpu_moe ${o.nCpuMoe}${
    o.useMmproj ? ', mmproj' : ''
  }`
}

// 企画書に貼る表の 1 行
function resultRow(r) {
  const date = new Date(r.at).toISOString().slice(0, 10)
  const dev = `${r.device.modelName ?? '?'} (${r.device.osName} ${r.device.osVersion})`
  const m = r.metrics ?? {}
  let detail = ''
  if (r.kind === 'load') {
    detail = `load ${fmtMs(m.loadMs)}${m.mmproj ? `, mmproj ${fmtMs(m.mmproj.loadMs)}` : ''}, gpu ${m.gpu ? 'yes' : `no (${m.reasonNoGPU ?? ''})`}, app ${fmtMB(m.memory?.afterModel?.appMemoryBytes)}`
  } else if (r.kind === 'short' || r.kind === 'long' || r.kind === 'vlm') {
    detail = `TTFT ${fmtMs(m.ttftMs)}, pp ${m.promptTokens} tok @ ${m.promptPerSec} tok/s, tg ${m.predictedTokens} tok @ ${m.predictedPerSec} tok/s, app ${fmtMB(m.memory?.appMemoryBytes)}`
  } else if (r.kind === 'sustained') {
    detail = `${Math.round(m.durationMs / 1000)} s, avg ${m.avgTokPerSec} tok/s, per min [${m.minutes
      .map((x) => x.tokPerSec)
      .join(', ')}], battery ${fmtBattery(m.batteryStart)}→${fmtBattery(m.batteryEnd)}, thermal ${
      m.minutes[m.minutes.length - 1]?.stats?.thermalState ?? '?'
    }`
  } else if (r.kind === 'decide') {
    detail = `${fmtMs(m.ms)}, ${m.choice} (${m.confidence}), text ${m.hasText}`
  } else if (r.kind === 'release') {
    detail = `app ${fmtMB(m.before?.appMemoryBytes)} → ${fmtMB(m.after?.appMemoryBytes)}`
  }
  if (r.error) detail = `ERROR ${r.error}`
  return `| ${date} | ${dev} | ${r.modelId} | ${r.kind} | ${r.options ? optionsLabel(r.options) : ''} | ${detail} |`
}

// 検証画面で扱うモデル（生成するものと decide）を、ジャンルごとにまとめる
const GENRE_LABELS = {
  text: 'Text',
  vlm: 'Vision (VLM)',
  ocr: 'OCR',
  translate: 'Translation',
  decide: 'Decision',
  svg: 'SVG',
  guard: 'Guard',
  function: 'Function calling',
}
// カタログは起動時に入れ替わることがあるので、使うときに絞る
const labModels = () => LLAMA_MODELS.filter((m) => m.runtime === 'completion' || m.runtime === 'decide')
const labGenres = (models) => Object.keys(GENRE_LABELS).filter((g) => models.some((m) => m.genre === g))

// ファイル名から量子化の種類（Q4_K_M、Q8_0、F16 など）を拾う
function quantOf(model) {
  const name = model.files.find((f) => f.role === 'model')?.name ?? ''
  const m = name.match(/(UD-)?(IQ\d\w*|Q\d(?:_[A-Z0-9]+)*|BF16|F16|f16|F32)/)
  return m ? m[0].toUpperCase() : ''
}

function modelLabel(m) {
  return [m.displayName, quantOf(m), fmtGB(totalBytes(m))].filter(Boolean).join(' · ')
}

function Button({ label, onPress, disabled, danger }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, danger && styles.danger, disabled && styles.disabled]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  )
}

function NumberField({ label, value, onChange }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        testID={`field-${label}`}
        keyboardType="number-pad"
        value={String(value)}
        onChangeText={(t) => onChange(Number(t.replace(/[^0-9]/g, '')) || 0)}
      />
    </View>
  )
}

export default function VerifyLab() {
  useKeepAwake()
  const device = useMemo(() => deviceInfo(), [])
  const [stats, setStats] = useState(readStats())
  const LAB_MODELS = useMemo(labModels, [])
  const GENRES = useMemo(() => labGenres(LAB_MODELS), [LAB_MODELS])
  const [genre, setGenre] = useState(GENRES[0])
  const [modelId, setModelId] = useState(LAB_MODELS[0]?.id)
  const model = useMemo(() => LAB_MODELS.find((m) => m.id === modelId), [modelId, LAB_MODELS])
  const [status, setStatus] = useState(null)
  const [shape, setShape] = useState(null)
  const [download, setDownload] = useState(null) // { percent, fileName, handle }
  const [options, setOptions] = useState({
    nCtx: 4096,
    nGpuLayers: 99,
    useMmap: true,
    nCpuMoe: 0,
    useMmproj: false,
  })
  const [loaded, setLoaded] = useState(null) // { ctx, modelId, options }
  const [busy, setBusy] = useState('')
  const [image, setImage] = useState(null)
  const [sustainMin, setSustainMin] = useState(5)
  const [log, setLog] = useState([])
  const [results, setResults] = useState([])
  const stopRef = useRef(false)

  const add = useCallback((line) => {
    console.log(`[lab] ${line}`)
    setLog((prev) => [`${new Date().toLocaleTimeString()} ${line}`, ...prev].slice(0, 80))
  }, [])

  useEffect(() => {
    const id = setInterval(() => setStats(readStats()), 2000)
    loadLabResults().then(setResults)
    return () => clearInterval(id)
  }, [])

  const refreshStatus = useCallback(async () => {
    if (!model) return
    const s = await getModelStatus(model)
    setStatus(s)
    setShape(s.downloaded ? await readModelShape(model) : null)
  }, [model])

  useEffect(() => {
    setStatus(null)
    setShape(null)
    setOptions((o) => ({ ...o, useMmproj: model ? hasMmproj(model) : false, nCpuMoe: model?.moe ? o.nCpuMoe : 0 }))
    refreshStatus()
  }, [model, refreshStatus])

  const record = useCallback(
    async (kind, metrics, error) => {
      const entry = {
        at: Date.now(),
        device,
        modelId: model?.id,
        revision: model?.revision,
        kind,
        options: kind === 'release' ? null : loaded?.options ?? options,
        metrics,
        error,
      }
      const next = await addLabResult(entry)
      setResults(next)
      add(resultRow(entry))
    },
    [add, device, loaded, model, options],
  )

  // 失敗しても画面が止まらないように、測るものは全部ここを通す
  const run = useCallback(
    async (label, fn) => {
      setBusy(label)
      stopRef.current = false
      try {
        await fn()
      } catch (e) {
        add(`${label} failed: ${e?.message ?? e}`)
      } finally {
        setBusy('')
      }
    },
    [add],
  )

  // ---- ダウンロード ----
  const onDownload = () =>
    run('download', async () => {
      add(`download ${model.id} (${fmtGB(totalBytes(model))})`)
      const t0 = Date.now()
      const res = await downloadModel(
        model,
        (p) => setDownload((d) => ({ ...d, percent: p.percent, fileName: p.fileName })),
        { onStart: (handle) => setDownload({ percent: 0, handle }) },
      )
      setDownload(null)
      add(res.ok ? `downloaded in ${fmtMs(Date.now() - t0)}` : 'download paused')
      await refreshStatus()
    })

  const onPause = () => download?.handle?.cancel()

  const onVerify = () =>
    run('verify', async () => {
      const t0 = Date.now()
      const r = await verifyModelIntegrity(model)
      add(`verify ${r.ok ? 'OK' : 'NG'} in ${fmtMs(Date.now() - t0)}: ${r.files.map((f) => `${f.name} ${f.reason}`).join(', ')}`)
    })

  const onDelete = () =>
    run('delete', async () => {
      if (loaded) return add('release the model first')
      await deleteModel(model)
      add(`deleted ${model.id}`)
      await refreshStatus()
    })

  // ---- 読み込み ----
  const onLoad = () =>
    run('load', async () => {
      if (loaded) {
        await releaseModel(loaded.ctx)
        setLoaded(null)
      }
      const opts = { ...options }
      add(`load ${model.id}: ${optionsLabel(opts)}`)
      try {
        const res = await loadModel(model, opts, (p) => setBusy(p))
        setLoaded({ ctx: res.ctx, modelId: model.id, options: opts })
        const { ctx, ...metrics } = res
        await record('load', metrics)
      } catch (e) {
        await record('load', null, e?.message ?? String(e))
      }
    })

  const onRelease = () =>
    run('release', async () => {
      if (!loaded) return
      const r = await releaseModel(loaded.ctx)
      setLoaded(null)
      await record('release', r)
    })

  const measure = (kind, fn) =>
    run(kind, async () => {
      if (!loaded) return add('load a model first')
      try {
        await record(kind, await fn(loaded.ctx))
      } catch (e) {
        await record(kind, null, e?.message ?? String(e))
      }
    })

  const onSustained = () =>
    measure('sustained', (ctx) =>
      runSustained(ctx, {
        durationMs: sustainMin * 60 * 1000,
        shouldStop: () => stopRef.current,
        onMinute: (m) => add(`minute ${m.minute}: ${m.tokPerSec} tok/s · ${statsLine(m.stats)}`),
        onTick: ({ elapsedMs, totalTokens }) =>
          setBusy(`sustained ${Math.round(elapsedMs / 1000)} s · ${totalTokens} tok`),
      }),
    )

  const onStop = () => {
    stopRef.current = true
    Promise.resolve().then(() => loaded?.ctx.stopCompletion()).catch(() => {})
  }

  // ---- 画像 ----
  // HEIC は llama.cpp で読めないので、長辺 1024 の JPEG にしてから渡す（端末どうしで条件をそろえる意味もある）
  const onPickImage = () =>
    run('pick image', async () => {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
      if (picked.canceled) return
      const asset = picked.assets[0]
      const resize = asset.width >= asset.height ? { width: 1024 } : { height: 1024 }
      const ref = await ImageManipulator.manipulate(asset.uri).resize(resize).renderAsync()
      const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 })
      setImage({ uri: saved.uri, name: asset.fileName ?? 'image' })
      add(`image ${asset.fileName ?? ''} → ${saved.width}x${saved.height}`)
    })

  const multimodalReady = loaded?.options.useMmproj
  const isDecision = model?.runtime === 'decide'
  const check = model ? canRunOnDevice(model) : { ok: true }

  const onCopy = async () => {
    const header = '| date | device | model | test | options | result |\n|---|---|---|---|---|---|'
    await Clipboard.setStringAsync([header, ...results.slice().reverse().map(resultRow)].join('\n'))
    add(`copied ${results.length} results`)
  }

  const onClear = async () => {
    await clearLabResults()
    setResults([])
  }

  // 最新のログ 1 行を、ボタンの近くにも出す（スクロールしなくても結果が見えるように）
  const lastLine = log[0] ? <Text style={styles.last}>{log[0]}</Text> : null

  return (
    <ScreenTemplate edges={['right', 'left']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.h}>Device</Text>
        <Text style={styles.mono}>
          {device.modelName} ({device.modelId}) · {device.osName} {device.osVersion} · RAM {fmtGB(device.totalMemory)}
          {device.isDevice ? '' : ' · simulator'}
        </Text>
        <Text style={styles.mono}>{statsLine(stats)}</Text>
        <Text style={styles.mono}>llama.rn {device.llamaRn}</Text>

        <Text style={styles.h}>Model</Text>
        <View style={styles.chips}>
          {GENRES.map((g) => (
            <TouchableOpacity
              key={g}
              onPress={() => setGenre(g)}
              style={[styles.genre, g === genre && styles.genreOn]}
            >
              <Text style={[styles.genreText, g === genre && styles.chipTextOn]}>{GENRE_LABELS[g]}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.chips}>
          {LAB_MODELS.filter((m) => m.genre === genre).map((m) => (
            <TouchableOpacity
              key={m.id}
              onPress={() => setModelId(m.id)}
              disabled={!!loaded || !!busy}
              style={[styles.chip, m.id === modelId && styles.chipOn]}
            >
              <Text style={[styles.chipText, m.id === modelId && styles.chipTextOn]}>
                {modelLabel(m)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {model && (
          <>
            <Text style={styles.mono}>
              {model.id} · {model.runtime}
              {model.moe ? ' · MoE' : ''} · {model.license} · rev {String(model.revision).slice(0, 7)}
            </Text>
            {model.requiresPatch && (
              <Text style={styles.warn}>Needs a patched llama.cpp ({model.requiresPatch}). Loading will fail on llama.rn as is.</Text>
            )}
            {!check.ok && <Text style={styles.warn}>Needs about {model.minRamGB} GB RAM. Loading may be killed.</Text>}
            <Text style={styles.mono}>
              {status
                ? `${status.downloaded ? 'downloaded' : 'not downloaded'} · ${fmtGB(status.downloadedBytes)} / ${fmtGB(
                    status.expectedBytes,
                  )}`
                : '…'}
            </Text>
            {shape && !shape.error && (
              <Text style={styles.mono}>
                {shape.arch} · {shape.blockCount} layers
                {shape.expertCount ? ` · ${shape.expertCount} experts (${shape.expertUsedCount} used)` : ''} · ctx{' '}
                {shape.contextLength}
              </Text>
            )}
            {download && (
              <Text style={styles.mono}>
                {Math.round((download.percent ?? 0) * 1000) / 10}% {download.fileName ?? ''}
              </Text>
            )}
            <View style={styles.row}>
              {download ? (
                <Button label="Pause" onPress={onPause} />
              ) : (
                <Button label="Download" onPress={onDownload} disabled={!!busy || status?.downloaded} />
              )}
              <Button label="Verify" onPress={onVerify} disabled={!!busy || !status?.downloaded} />
              <Button label="Delete" onPress={onDelete} disabled={!!busy || !!loaded} danger />
            </View>
            {lastLine}
          </>
        )}

        <Text style={styles.h}>Load options</Text>
        <View style={styles.row}>
          <NumberField label="n_ctx" value={options.nCtx} onChange={(v) => setOptions({ ...options, nCtx: v })} />
          <NumberField
            label="n_gpu_layers"
            value={options.nGpuLayers}
            onChange={(v) => setOptions({ ...options, nGpuLayers: v })}
          />
          <NumberField label="n_cpu_moe" value={options.nCpuMoe} onChange={(v) => setOptions({ ...options, nCpuMoe: v })} />
        </View>
        <View style={styles.row}>
          {shape?.blockCount ? (
            <Button
              label={`cpu_moe = all (${shape.blockCount})`}
              onPress={() => setOptions({ ...options, nCpuMoe: shape.blockCount })}
            />
          ) : null}
          <Text style={styles.label}>mmap</Text>
          <Switch value={options.useMmap} onValueChange={(v) => setOptions({ ...options, useMmap: v })} />
          {model && hasMmproj(model) && (
            <>
              <Text style={styles.label}>mmproj</Text>
              <Switch value={options.useMmproj} onValueChange={(v) => setOptions({ ...options, useMmproj: v })} />
            </>
          )}
        </View>
        <View style={styles.row}>
          <Button label={loaded ? 'Reload' : 'Load'} onPress={onLoad} disabled={!!busy || !status?.downloaded} />
          <Button label="Release" onPress={onRelease} disabled={!!busy || !loaded} />
        </View>
        {loaded && <Text style={styles.mono}>loaded: {loaded.modelId} · {optionsLabel(loaded.options)}</Text>}
        {lastLine}

        <Text style={styles.h}>Measure</Text>
        {busy ? <Text style={styles.busy}>{busy}…</Text> : null}
        <View style={styles.row}>
          <Button label="Short" onPress={() => measure('short', runShort)} disabled={!!busy || !loaded || isDecision} />
          <Button label="~1500 tok" onPress={() => measure('long', runLong)} disabled={!!busy || !loaded || isDecision} />
          <Button label="Stop" onPress={onStop} disabled={!busy} danger />
        </View>
        <View style={styles.row}>
          <NumberField label="minutes" value={sustainMin} onChange={(v) => setSustainMin(Math.max(1, v))} />
          <Button label="Sustained" onPress={onSustained} disabled={!!busy || !loaded || isDecision} />
        </View>
        <View style={styles.row}>
          <Button label="Pick image" onPress={onPickImage} disabled={!!busy} />
          <Button
            label="Describe (VLM)"
            onPress={() => measure('vlm', (ctx) => runVlm(ctx, image.uri))}
            disabled={!!busy || !loaded || !image || !multimodalReady || isDecision}
          />
          <Button
            label="Decide"
            onPress={() => measure('decide', (ctx) => runDecide(ctx, image.uri))}
            disabled={!!busy || !loaded || !image || !multimodalReady || !isDecision}
          />
        </View>
        {image && <Text style={styles.mono}>image: {image.name}</Text>}
        {lastLine}

        <Text style={styles.h}>Results ({results.length})</Text>
        <View style={styles.row}>
          <Button label="Copy as table" onPress={onCopy} disabled={results.length === 0} />
          <Button label="Clear" onPress={onClear} disabled={results.length === 0} danger />
        </View>
        {log.map((line, i) => (
          <Text key={`${i}-${line}`} style={styles.log}>
            {line}
          </Text>
        ))}
      </ScrollView>
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 48 },
  h: { fontSize: 16, fontWeight: '700', marginTop: 18, marginBottom: 6 },
  mono: { fontFamily: 'Menlo', fontSize: 11, color: colors.grayPrimary, marginBottom: 4 },
  log: { fontFamily: 'Menlo', fontSize: 10, color: colors.black, marginBottom: 3 },
  last: { fontFamily: 'Menlo', fontSize: 10, color: colors.accentText, marginBottom: 6 },
  warn: { color: colors.redSecondary, marginBottom: 4 },
  busy: { color: colors.purple, marginBottom: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: { borderWidth: 1, borderColor: colors.grayFourth, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  chipOn: { backgroundColor: colors.darkPurple, borderColor: colors.darkPurple },
  chipText: { fontSize: 11, color: colors.black },
  chipTextOn: { color: colors.white },
  genre: { borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: colors.graySixth },
  genreOn: { backgroundColor: colors.bluePrimary },
  genreText: { fontSize: 12, fontWeight: '600', color: colors.black },
  button: { backgroundColor: colors.bluePrimary, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8 },
  danger: { backgroundColor: colors.redSecondary },
  disabled: { opacity: 0.35 },
  buttonText: { color: colors.white, fontWeight: '600' },
  field: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { fontSize: 12, color: colors.grayPrimary },
  input: {
    borderWidth: 1,
    borderColor: colors.grayFourth,
    borderRadius: 4,
    minWidth: 56,
    paddingHorizontal: 6,
    paddingVertical: 4,
    fontFamily: 'Menlo',
  },
}))
