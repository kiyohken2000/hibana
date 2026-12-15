// llama.rn（GGUF）のモデルを読み込んで生成するフック。
// FeedOwn（kiyohken2000/feedown、MIT）の apps/mobile/src/ai/llama/useLlamaRnLLM.js から持ってきたもの。
// Hibana 向けに、mmproj（VLM）と読み込みの設定（mmap、n_cpu_moe など）を渡せるようにした。
//
// - preventLoad が false になると読み込む。GGUF がなければ先にダウンロードする。
// - preventLoad = true でコンテキストを解放する。
// - generate() は毎回 1 回きり。呼ぶ側がメッセージの列を丸ごと渡す。
//   generate(messages, { tools, full: true }) で道具を渡せる。full なら
//   { text, content, toolCalls, interrupted } を返す（道具の呼び出しは llama.cpp がテンプレートに合わせて解析する）。

import { useCallback, useEffect, useRef, useState } from 'react'
import { initLlama } from 'llama.rn'
import * as Device from 'expo-device'
import {
  downloadModel,
  getModelStatus,
  mmprojPathFor,
  modelPathFor,
  toNativePath,
} from './download'
import { largeMoeParams, npuDevices } from './accelerator'
import i18n from '../../i18n'

const DEFAULT_N_CTX = 4096
// ループに入ったモデルが止まらないときの上限
const DEFAULT_MAX_NEW_TOKENS = 2048
// 直前に使っていたエンジンが Metal のメモリを返すのを待つ
const SETTLE_MS = 400
export const STOP_WORDS = [
  '</s>',
  '<|endoftext|>',
  '<|im_end|>',
  '<end_of_turn>',
  '<|eos|>',
]

// シミュレーターの Metal では mmproj を GPU に載せると落ちる（MTLSimDevice の newBuffer で止まる）。CPU で読む。
export const MMPROJ_USE_GPU = Device.isDevice !== false

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// モデルの推奨値。考えるときは、思考用の推奨値（thinkingSampling）を上に重ねる
// （Qwen3.5 は考えるときに presence_penalty を入れないと、同じ思考をくり返しやすい）
export const samplingFor = (model, generationConfig = {}) =>
  generationConfig.enableThinking && model?.thinkingSampling
    ? { ...(model.sampling ?? {}), ...model.thinkingSampling }
    : model?.sampling

// executorch 風の generationConfig の名前 → llama.rn の completion の引数。
// 呼ぶ側が指定しなかったものは、モデルの推奨値を使う。
export function toCompletionParams(generationConfig = {}, modelSampling = {}) {
  const g = generationConfig
  const params = { ...modelSampling }
  if (g.temperature !== undefined) params.temperature = g.temperature
  if (g.topP !== undefined) params.top_p = g.topP
  if (g.minP !== undefined) params.min_p = g.minP
  if (g.topK !== undefined) params.top_k = g.topK
  if (g.repetitionPenalty !== undefined)
    params.penalty_repeat = g.repetitionPenalty
  params.enable_thinking = !!g.enableThinking
  // 考えるときは、思考と答えを llama.cpp に分けてもらう（モデルごとに書き方が違うため）
  if (g.enableThinking) params.reasoning_format = 'auto'
  params.n_predict = g.maxNewTokens ?? DEFAULT_MAX_NEW_TOKENS
  return params
}

// initLlama の引数。loadOptions で n_ctx、n_gpu_layers、use_mmap、n_cpu_moe などを上書きできる。
export function toInitParams(model, loadOptions = {}) {
  return {
    model: toNativePath(modelPathFor(model)),
    n_ctx: model.nCtx ?? DEFAULT_N_CTX,
    n_gpu_layers: 99,
    use_mmap: true,
    ...npuDevices(),
    ...largeMoeParams(model),
    ...loadOptions,
  }
}

export function useLlamaRnLLM({
  model,
  preventLoad = false,
  loadOptions,
  useMultimodal = true,
}) {
  const [isReady, setIsReady] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [response, setResponse] = useState('')
  // 考えてから答えるときの思考の部分（生成中も伸びる）
  const [reasoning, setReasoning] = useState('')
  const [error, setError] = useState(null)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [multimodal, setMultimodal] = useState(null)
  const [loadMs, setLoadMs] = useState(null)

  const ctxRef = useRef(null)
  const generationRef = useRef(null)
  // 裏で作っているもの（入力候補など）。画面の返事とは別に、1 つだけ
  const asideRef = useRef(null)
  const genConfigRef = useRef({})
  const lastTimingsRef = useRef(null)
  // 直前の生成の数値（最初のトークンまでの時間、速さ）
  const [lastStats, setLastStats] = useState(null)
  const loadKey = JSON.stringify(loadOptions ?? {})

  useEffect(() => {
    setError(null)
    setDownloadProgress(0)
    setMultimodal(null)
    setLoadMs(null)
    if (preventLoad || !model) return undefined

    let unloaded = false
    let ctx = null
    let download = null

    ;(async () => {
      try {
        await sleep(SETTLE_MS)
        if (unloaded) return
        const status = await getModelStatus(model)
        if (!status.downloaded) {
          const res = await downloadModel(
            model,
            ({ percent }) => {
              if (!unloaded) setDownloadProgress(percent)
            },
            {
              onStart: (h) => {
                download = h
              },
            },
          )
          if (!res.ok) return
        }
        if (unloaded) return
        setDownloadProgress(1)
        const startedAt = Date.now()
        ctx = await initLlama(toInitParams(model, loadOptions))
        const mmprojPath = mmprojPathFor(model)
        if (useMultimodal && mmprojPath) {
          await ctx.initMultimodal({
            path: toNativePath(mmprojPath),
            use_gpu: MMPROJ_USE_GPU,
          })
          const support = await ctx.getMultimodalSupport()
          if (!unloaded) setMultimodal(support)
        }
        if (unloaded) {
          ctx.release().catch(() => {})
          return
        }
        setLoadMs(Date.now() - startedAt)
        ctxRef.current = ctx
        setIsReady(true)
      } catch (e) {
        if (unloaded) return
        console.warn('[llama.rn] load failed:', e?.message ?? e)
        setError(e)
      }
    })()

    return () => {
      unloaded = true
      // 切り替えや取り消しのときは、途中のダウンロードも止める（続きは次回）
      download?.cancel().catch(() => {})
      ctxRef.current = null
      setIsReady(false)
      if (!ctx) return
      const release = () =>
        ctx.release().catch((e) => {
          console.warn('[llama.rn] release failed:', e?.message ?? e)
        })
      // 生成の途中で解放すると、使っている最中のモデルを消してしまう。先に止める。
      const inFlight = [generationRef.current, asideRef.current].filter(Boolean)
      if (inFlight.length) {
        Promise.resolve()
          .then(() => ctx.stopCompletion())
          .catch(() => {})
        Promise.allSettled(inFlight).then(release)
      } else {
        release()
      }
    }
  }, [model?.id, preventLoad, loadKey, useMultimodal]) // eslint-disable-line react-hooks/exhaustive-deps

  const configure = useCallback(({ generationConfig } = {}) => {
    genConfigRef.current = { ...(generationConfig ?? {}) }
  }, [])

  const generate = useCallback(
    // responseFormat: llama.rn の response_format（json_schema で出力の形を文法で縛る）
    async (messages, { tools, full = false, responseFormat } = {}) => {
      const ctx = ctxRef.current
      if (!ctx) throw new Error('Model is not loaded')
      if (generationRef.current) throw new Error('Model is already generating')
      // 裏で作っているものがあれば止めて、終わるのを待つ（同じモデルで 2 つは同時に動かせない）
      if (asideRef.current) {
        await Promise.resolve()
          .then(() => ctx.stopCompletion())
          .catch(() => {})
        await asideRef.current.catch(() => {})
      }

      setResponse('')
      setReasoning('')
      setIsGenerating(true)
      const thinking = !!genConfigRef.current.enableThinking
      lastTimingsRef.current = null
      const startedAt = Date.now()
      let firstTokenAt = null
      const run = (async () => {
        const res = await ctx.completion(
          {
            messages,
            ...toCompletionParams(
              genConfigRef.current,
              samplingFor(model, genConfigRef.current),
            ),
            ...(tools?.length
              ? { tools, tool_choice: 'auto', parallel_tool_calls: false }
              : {}),
            ...(responseFormat ? { response_format: responseFormat } : {}),
            stop: STOP_WORDS,
          },
          (data) => {
            if (!data?.token) return
            if (firstTokenAt == null) firstTokenAt = Date.now()
            // 考えている間は content が無く、reasoning_content だけが届く
            if (
              thinking &&
              (data.content != null || data.reasoning_content != null)
            ) {
              setResponse(data.content ?? '')
              setReasoning(data.reasoning_content ?? '')
            } else setResponse((prev) => prev + data.token)
          },
        )
        const timings = res?.timings ?? null
        lastTimingsRef.current = timings
        setLastStats({
          ttftMs: firstTokenAt != null ? firstTokenAt - startedAt : null,
          promptTokens: timings?.prompt_n ?? null,
          promptPerSec: timings?.prompt_per_second ?? null,
          predictedTokens: timings?.predicted_n ?? null,
          predictedPerSec: timings?.predicted_per_second ?? null,
          totalMs: Date.now() - startedAt,
        })
        return res
      })()
      generationRef.current = run
      try {
        const res = await run
        // 考えたときは答えの部分だけ。考えるうちに上限に達すると答えは空になる
        const raw = thinking
          ? res?.content ?? (res?.reasoning_content ? '' : res?.text)
          : res?.text ?? res?.content
        const text = (raw ?? '').toString()
        // GPU の計算が失敗すると、llama.rn はエラーにせず 1 トークンも作らずに終わる（大きすぎるモデルなど）
        const produced = res?.timings?.predicted_n > 0 || text || res?.reasoning_content || res?.tool_calls?.length
        if (!res?.interrupted && !produced) {
          throw new Error(i18n.t('thinking.noOutput'))
        }
        setResponse(text)
        setReasoning(res?.reasoning_content ?? '')
        if (!full) return text
        return {
          text,
          reasoning: res?.reasoning_content ?? '',
          content: res?.content ?? null,
          toolCalls: res?.tool_calls ?? [],
          interrupted: !!res?.interrupted,
          timings: res?.timings ?? null,
        }
      } finally {
        generationRef.current = null
        setIsGenerating(false)
      }
    },
    [model],
  )

  const interrupt = useCallback(() => {
    Promise.resolve()
      .then(() => ctxRef.current?.stopCompletion())
      .catch(() => {})
  }, [])

  // 直前の生成の timings（prompt_n、prompt_per_second、predicted_n、predicted_per_second など）
  const getLastTimings = useCallback(() => lastTimingsRef.current, [])
  const getGeneratedTokenCount = useCallback(
    () => lastTimingsRef.current?.predicted_n ?? 0,
    [],
  )
  const getPromptTokenCount = useCallback(
    () => lastTimingsRef.current?.prompt_n ?? 0,
    [],
  )
  // decide() など、フックが包んでいない API を直接使うため
  const getContext = useCallback(() => ctxRef.current, [])

  // 画面の返事（response や lastStats）を変えずに、裏で 1 回作る。generate を呼ぶと止まる。
  // 止められたときや作れなかったときは null を返す
  const generateAside = useCallback(
    async (messages, { maxNewTokens = 128 } = {}) => {
      const ctx = ctxRef.current
      if (!ctx || generationRef.current || asideRef.current) return null
      const run = ctx.completion({
        messages,
        ...toCompletionParams(
          // 入力候補は短いので考えさせない
          { ...genConfigRef.current, maxNewTokens, enableThinking: false },
          samplingFor(model, { ...genConfigRef.current, enableThinking: false }),
        ),
        stop: STOP_WORDS,
      })
      asideRef.current = run
      try {
        const res = await run
        if (res?.interrupted) return null
        return (res?.text ?? res?.content ?? '').toString()
      } catch (e) {
        console.warn('[llama.rn] aside failed:', e?.message ?? e)
        return null
      } finally {
        asideRef.current = null
      }
    },
    [model],
  )

  return {
    isReady,
    isGenerating,
    response,
    reasoning,
    error,
    downloadProgress,
    multimodal,
    loadMs,
    lastStats,
    configure,
    generate,
    interrupt,
    getLastTimings,
    getGeneratedTokenCount,
    getPromptTokenCount,
    getContext,
    generateAside,
  }
}
