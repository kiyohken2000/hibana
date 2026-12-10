// __DEV__ のときだけ出す、llama.rn の動作確認。
// 小さいモデル（Qwen3 0.6B、約 400MB）を落として読み込み、短い文を生成して速さを出す。
// 本格的な検証用の画面は手順 6 で作る。
import React, { useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import {
  SMOKE_TEST_MODEL_ID,
  findModel,
  deleteModel,
  useLlamaRnLLM,
  verifyModelIntegrity,
} from '../../../ai/llama'
import { colors } from '../../../theme'

const MODEL = findModel(SMOKE_TEST_MODEL_ID)
const PROMPT = [
  {
    role: 'user',
    content: 'Say hello in Japanese and English, one short line each.',
  },
]

export default function LlamaSmokeTest() {
  const [load, setLoad] = useState(false)
  const [log, setLog] = useState([])
  const llm = useLlamaRnLLM({
    model: MODEL,
    preventLoad: !load,
    useMultimodal: false,
  })
  const add = (line) => setLog((prev) => [...prev, line])

  const onGenerate = async () => {
    try {
      await llm.generate(PROMPT)
      const t = llm.getLastTimings()
      add(
        `prompt ${t?.prompt_n} tok @ ${t?.prompt_per_second?.toFixed(
          1,
        )} tok/s, gen ${
          t?.predicted_n
        } tok @ ${t?.predicted_per_second?.toFixed(1)} tok/s`,
      )
    } catch (e) {
      add(`generate failed: ${e?.message ?? e}`)
    }
  }

  const onVerify = async () => {
    const r = await verifyModelIntegrity(MODEL)
    add(
      `verify: ${r.ok ? 'OK' : 'NG'} ${r.files
        .map((f) => f.reason)
        .join(', ')}`,
    )
  }

  const onDelete = async () => {
    setLoad(false)
    const r = await deleteModel(MODEL)
    add(`delete: ${r.deleted}`)
  }

  let status = 'idle'
  if (llm.error) status = `error: ${llm.error?.message ?? llm.error}`
  else if (llm.isReady) status = `ready (load ${llm.loadMs} ms)`
  else if (load)
    status = `downloading / loading ${(llm.downloadProgress * 100).toFixed(1)}%`

  return (
    <View style={styles.box}>
      <Text style={styles.heading}>[DEV] llama.rn smoke test</Text>
      <Text style={styles.line}>{MODEL.displayName}</Text>
      <Text style={styles.line}>{status}</Text>
      <View style={styles.row}>
        <Btn
          label={load ? 'Unload' : 'Load'}
          onPress={() => setLoad((v) => !v)}
        />
        <Btn
          label="Generate"
          onPress={onGenerate}
          disabled={!llm.isReady || llm.isGenerating}
        />
        <Btn label="Verify" onPress={onVerify} />
        <Btn label="Delete" onPress={onDelete} />
      </View>
      {!!llm.response && <Text style={styles.response}>{llm.response}</Text>}
      {log.map((line, i) => (
        // eslint-disable-next-line react/no-array-index-key
        <Text key={i} style={styles.log}>
          {line}
        </Text>
      ))}
    </View>
  )
}

function Btn({ label, onPress, disabled }) {
  return (
    <TouchableOpacity
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={[styles.btn, disabled && styles.btnDisabled]}
    >
      <Text style={styles.btnLabel}>{label}</Text>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  box: {
    margin: 16,
    padding: 12,
    borderRadius: 8,
    backgroundColor: colors.graySixth,
  },
  heading: { fontWeight: '700', marginBottom: 4 },
  line: { marginBottom: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginVertical: 8 },
  btn: {
    backgroundColor: colors.darkPurple,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    marginRight: 8,
    marginBottom: 8,
  },
  btnDisabled: { opacity: 0.4 },
  btnLabel: { color: colors.white },
  response: { marginTop: 4, fontSize: 13 },
  log: { marginTop: 4, fontSize: 12, color: colors.grayPrimary },
})
