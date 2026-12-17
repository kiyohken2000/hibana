// 「なんでも」画面のエンジン置き場。振り分け役（d1）は読み込んだままにし、
// 仕事をするモデル（文章、画像を読む、描く、読み上げ、文字起こし）は 1 つだけ載せて入れ替える。
// スマホのメモリに全部を同時に載せることはできないため。
import { initLlama } from 'llama.rn'
import {
  createQwen3AsrSpeechToText,
  createSdxsTextToImage,
  createSupertonicTextToSpeech,
  createKokoroTextToSpeech,
  createWhisperSpeechToText,
} from 'react-native-executorch'
import { mmprojPathFor, toNativePath, filePathFor } from '../llama/download'
import {
  MMPROJ_USE_GPU,
  STOP_WORDS,
  continuedPrompt,
  samplingFor,
  toCompletionParams,
  toInitParams,
} from '../llama/useLlamaRnLLM'
import { DECIDE_LOAD_OPTIONS } from '../llama/zeroShot'
import {
  isIrodori,
  loadIrodoriEngine,
  isWhisper,
  sttConfigFor,
  ttsConfigFor,
} from '../executorch/speech'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 生成中に release すると llama.rn が落ちる（画面を離れたときなど）。
// 走っている呼び出しを数えておき、外す前に止めて終わるのを待つ。
const RUNNING_CALLS = ['completion', 'decide', 'rerank', 'embedding']
const tracked = (raw) => {
  const running = new Set()
  const ctx = new Proxy(raw, {
    get(target, key) {
      const value = target[key]
      if (typeof value !== 'function') return value
      if (!RUNNING_CALLS.includes(key)) return value.bind(target)
      return (...args) => {
        const p = value.apply(target, args)
        running.add(p)
        p.catch(() => {}).finally(() => running.delete(p))
        return p
      }
    },
  })
  const release = async () => {
    if (running.size) {
      await raw.stopCompletion?.().catch(() => {})
      await Promise.allSettled([...running])
    }
    await raw.release()
  }
  return { ctx, release }
}
const pathOf = (model, role) =>
  toNativePath(
    filePathFor(
      model,
      model.files.find((f) => f.role === role),
    ),
  )

// 種類ごとの読み込みと解放
const LOADERS = {
  async llm(model) {
    const raw = await initLlama(toInitParams(model))
    const mmproj = mmprojPathFor(model)
    if (mmproj)
      await raw.initMultimodal({
        path: toNativePath(mmproj),
        use_gpu: MMPROJ_USE_GPU,
      })
    return tracked(raw)
  },
  async stt(model) {
    const config = sttConfigFor(model)
    const engine = isWhisper(model)
      ? await createWhisperSpeechToText(config)
      : await createQwen3AsrSpeechToText(config)
    return { engine, release: async () => engine.dispose() }
  },
  async tts(model) {
    if (isIrodori(model)) {
      const engine = await loadIrodoriEngine(model)
      return { engine, release: () => engine.release() }
    }
    const config = ttsConfigFor(model)
    const engine =
      config.name === 'kokoro'
        ? await createKokoroTextToSpeech(config)
        : await createSupertonicTextToSpeech(config)
    return { engine, release: async () => engine.dispose() }
  },
  async draw(model) {
    const engine = await createSdxsTextToImage({
      modelPath: pathOf(model, 'model'),
      tokenizerPath: pathOf(model, 'tokenizer'),
    })
    return { engine, release: async () => engine.dispose() }
  },
}

let router = null // { model, ctx }
let worker = null // { kind, model, ...loaded }
let queue = Promise.resolve()

// 読み込みと解放が重ならないよう、1 本の列で順に行う
const serial = (fn) => {
  const run = queue.then(fn, fn)
  queue = run.catch(() => {})
  return run
}

// 振り分け役。返り値の loadMs は今回読み込んだときだけ入る
export const getRouter = (model) =>
  serial(async () => {
    if (router?.model.id === model.id) return { ctx: router.ctx, loadMs: null }
    if (router) await router.release().catch(() => {})
    router = null
    const t0 = Date.now()
    const loaded = tracked(
      await initLlama(toInitParams(model, DECIDE_LOAD_OPTIONS)),
    )
    router = { model, ...loaded }
    return { ctx: loaded.ctx, loadMs: Date.now() - t0 }
  })

// 仕事をするモデル。違うものが載っていれば先に外す
export const getWorker = (kind, model) =>
  serial(async () => {
    if (worker?.kind === kind && worker.model.id === model.id)
      return { ...worker, loadMs: null }
    if (worker) {
      await worker
        .release()
        .catch((e) =>
          console.warn('[assistant] release failed:', e?.message ?? e),
        )
      worker = null
      // Metal のメモリが戻るのを待つ
      await sleep(300)
    }
    const t0 = Date.now()
    const loaded = await LOADERS[kind](model)
    worker = { kind, model, ...loaded }
    return { ...worker, loadMs: Date.now() - t0 }
  })

export const loadedWorker = () =>
  worker ? { kind: worker.kind, id: worker.model.id } : null

export const releaseAll = () =>
  serial(async () => {
    if (worker) await worker.release().catch(() => {})
    if (router) await router.release().catch(() => {})
    worker = null
    router = null
  })

// llama.rn の 1 回の生成。onToken に積み上がった文を渡す
export async function complete(
  ctx,
  model,
  messages,
  { onToken, maxNewTokens = 1024, tools, responseFormat, generation, continueFrom, chatTemplateKwargs } = {},
) {
  // generation: 答え方の設定（temperature、enableThinking など。answerSettings の chatGeneration）
  const thinking = !!generation?.enableThinking
  let text = ''
  let content = ''
  let reasoning = ''
  const t0 = Date.now()
  let firstMs = null
  const res = await ctx.completion(
    {
      // 切れた返事のすぐ後ろから書き続ける（useLlamaRnLLM の continuedPrompt）
      ...(continueFrom
        ? { prompt: await continuedPrompt(ctx, messages, { tools, thinking, text: continueFrom }) }
        : { messages }),
      ...toCompletionParams(
        { maxNewTokens, ...generation },
        samplingFor(model, generation),
      ),
      ...(tools?.length && !continueFrom
        ? { tools, tool_choice: 'auto', parallel_tool_calls: false }
        : {}),
      ...(responseFormat ? { response_format: responseFormat } : {}),
      // PLaMo 3 Translate の訳す先など（src/ai/translate.js）
      ...(chatTemplateKwargs && !continueFrom ? { chat_template_kwargs: chatTemplateKwargs } : {}),
      stop: STOP_WORDS,
    },
    (data) => {
      if (!data?.token) return
      if (firstMs == null) firstMs = Date.now() - t0
      text += data.token
      if (thinking && (data.content != null || data.reasoning_content != null)) {
        content = data.content ?? ''
        reasoning = data.reasoning_content ?? ''
        onToken?.(content, reasoning)
      } else onToken?.(text)
    },
  )
  return {
    // 考えたときは答えの部分だけ（上限まで考えて答えが無ければ空）
    text: String(
      (thinking
        ? res?.content ?? (res?.reasoning_content || reasoning ? content : res?.text)
        : res?.text) ?? text,
    ),
    reasoning: res?.reasoning_content ?? reasoning,
    content: res?.content ?? null,
    toolCalls: res?.tool_calls ?? [],
    // 長さの上限で切れたか
    cut: !!res?.stopped_limit,
    interrupted: !!res?.interrupted,
    firstMs,
    ms: Date.now() - t0,
    tokPerSec: res?.timings?.predicted_per_second ?? null,
    timings: res?.timings ?? null,
  }
}

export const stopWorker = () => {
  if (worker?.kind === 'llm') worker.ctx.stopCompletion().catch(() => {})
  if (worker?.kind === 'tts') worker.engine.synthesizeStop?.()
  if (worker?.kind === 'stt') worker.engine.transcribeStop?.()
}
