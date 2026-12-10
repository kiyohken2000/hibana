// 開発用: EXPO_PUBLIC_LLAMA_SMOKE=1 で Metro を起動したとき、アプリの起動時に
// 小さいモデルで「ダウンロード → 確認 → 読み込み → 生成 → 解放」を通し、結果を Metro のログに出す。
// 画面を操作できない環境（ヘッドレスのシミュレーターなど）での確認用。
//   EXPO_PUBLIC_LLAMA_SMOKE=1 npx expo start --dev-client
import { initLlama } from 'llama.rn'
import {
  SMOKE_TEST_MODEL_ID,
  downloadModel,
  findModel,
  modelPathFor,
  toInitParams,
  toNativePath,
  verifyModelIntegrity,
} from '../ai/llama'

const log = (...args) => console.log('[llama-smoke]', ...args)

export async function runLlamaSmoke() {
  const model = findModel(SMOKE_TEST_MODEL_ID)
  try {
    log('model', model.id, 'path', toNativePath(modelPathFor(model)))
    let lastPct = -10
    const dl = await downloadModel(model, ({ percent }) => {
      const pct = Math.floor(percent * 100)
      if (pct >= lastPct + 10) {
        lastPct = pct
        log(`download ${pct}%`)
      }
    })
    log('download', JSON.stringify({ ok: dl.ok, bytes: dl.bytes, elapsedMs: dl.elapsedMs }))
    const v = await verifyModelIntegrity(model)
    log('verify', v.ok, v.files.map((f) => f.reason).join(', '))

    const t0 = Date.now()
    const ctx = await initLlama(toInitParams(model, { n_ctx: 2048 }))
    log('loaded in', Date.now() - t0, 'ms', 'gpu', ctx.gpu, ctx.reasonNoGPU || '')

    const res = await ctx.completion({
      messages: [{ role: 'user', content: 'Say hello in Japanese and English, one short line each.' }],
      n_predict: 64,
      temperature: 0.7,
      enable_thinking: false,
    })
    const t = res.timings ?? {}
    log('text:', JSON.stringify((res.text ?? '').slice(0, 200)))
    log(
      'timings',
      `prompt ${t.prompt_n} tok @ ${t.prompt_per_second?.toFixed(1)} tok/s,`,
      `gen ${t.predicted_n} tok @ ${t.predicted_per_second?.toFixed(1)} tok/s`,
    )
    await ctx.release()
    log('released. DONE')
  } catch (e) {
    log('FAILED', e?.message ?? String(e))
  }
}

export const shouldRunLlamaSmoke = () => __DEV__ && process.env.EXPO_PUBLIC_LLAMA_SMOKE === '1'
