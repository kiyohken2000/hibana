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

// prewarm で、user の文の場所を見つけるための印
const WARM_MARK = 'HIBANA_WARM_MARK'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 解放の途中のモデル（どの画面のものでも）。画像を読んでいる最中は止められず、解放まで時間がかかることがある。
// 次のモデルは解放が済んでから読み込む。重ねて載せるとメモリが足りなくなるため
const releasing = new Set()
// 解放が終わらなくても、ずっとは待たない
const RELEASE_WAIT_MS = 120000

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

// 長さの上限で切れた返事（text）の、すぐ後ろから書き続けさせるための入力。
// 「続けて」と新しく頼むと会話の頭から読み直しになる（シミュレーターで 40〜50 秒）ので、同じ入力に、書けた分を足して渡す
export async function continuedPrompt(ctx, messages, { tools, thinking, text }) {
  const formatted = await ctx.getFormattedChat(messages, null, {
    ...(tools?.length ? { tools, tool_choice: 'auto', parallel_tool_calls: false } : {}),
    enable_thinking: !!thinking,
  })
  return `${formatted?.prompt ?? ''}${text}`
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
  // フックの外で動かしているもの（decide など）。track で登録する
  const trackedRef = useRef(new Set())
  // 先に読み込んである出だし（prewarm）
  const warmRef = useRef(null)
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
        if (releasing.size) {
          await Promise.race([
            Promise.allSettled([...releasing]),
            sleep(RELEASE_WAIT_MS),
          ])
          if (unloaded) return
        }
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
      warmRef.current = null
      setIsReady(false)
      if (!ctx) return
      const release = () =>
        ctx.release().catch((e) => {
          console.warn('[llama.rn] release failed:', e?.message ?? e)
        })
      // 生成の途中で解放すると、使っている最中のモデルを消してしまう。先に止める。
      const inFlight = [
        generationRef.current,
        asideRef.current,
        ...trackedRef.current,
      ].filter(Boolean)
      if (inFlight.length) {
        Promise.resolve()
          .then(() => ctx.stopCompletion())
          .catch(() => {})
      }
      const done = (
        inFlight.length ? Promise.allSettled(inFlight).then(release) : release()
      ).finally(() => releasing.delete(done))
      releasing.add(done)
    }
  }, [model?.id, preventLoad, loadKey, useMultimodal]) // eslint-disable-line react-hooks/exhaustive-deps

  const configure = useCallback(({ generationConfig } = {}) => {
    genConfigRef.current = { ...(generationConfig ?? {}) }
  }, [])

  const generate = useCallback(
    // responseFormat: llama.rn の response_format（json_schema で出力の形を文法で縛る）
    // continueFrom: 切れた返事の文。そのすぐ後ろから書き続ける。maxNewTokens はこの回だけの上限
    // chatTemplateKwargs: チャットテンプレートに渡す値（PLaMo 翻訳の target_lang など）
    async (messages, { tools, full = false, responseFormat, continueFrom, maxNewTokens, chatTemplateKwargs } = {}) => {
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

      warmRef.current = null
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
            ...(continueFrom
              ? { prompt: await continuedPrompt(ctx, messages, { tools, thinking, text: continueFrom }) }
              : { messages }),
            ...toCompletionParams(
              maxNewTokens ? { ...genConfigRef.current, maxNewTokens } : genConfigRef.current,
              samplingFor(model, genConfigRef.current),
            ),
            ...(tools?.length && !continueFrom
              ? { tools, tool_choice: 'auto', parallel_tool_calls: false }
              : {}),
            ...(responseFormat ? { response_format: responseFormat } : {}),
            ...(chatTemplateKwargs && !continueFrom ? { chat_template_kwargs: chatTemplateKwargs } : {}),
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
          // 長さの上限で切れたか
          cut: !!res?.stopped_limit,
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
  // getContext で直接動かすものは、これで包む。終わるまでモデルの解放を待つ
  // （使っている最中に解放すると、アプリごと落ちる）
  const track = useCallback((promise) => {
    const set = trackedRef.current
    const done = Promise.resolve(promise).finally(() => set.delete(done))
    set.add(done)
    return done
  }, [])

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

  // 最後の user の文より前（システムの指示と道具の一覧）だけを、裏で先に読み込んでおく。何も作らない。
  // 続けて同じ出だしで generate を呼ぶと、そのぶんを読まずに済む。途中で止めても、読んだところまでは残る。
  // OpenClaw の prompt-cache-keep-warm の考え方
  const prewarm = useCallback(async (messages, { tools } = {}) => {
    const ctx = ctxRef.current
    if (!ctx || generationRef.current) return false
    const formatted = await ctx.getFormattedChat(
      [...messages.slice(0, -1), { role: 'user', content: WARM_MARK }],
      null,
      {
        ...(tools?.length ? { tools, tool_choice: 'auto', parallel_tool_calls: false } : {}),
        enable_thinking: !!genConfigRef.current.enableThinking,
      },
    )
    const before = String(formatted?.prompt ?? '').split(WARM_MARK)[0]
    // user の印（<|im_start|>user など）の手前で切る。文の途中で切ると、トークンの切れ目がずれて使い回せない
    const cut = before.lastIndexOf('<')
    if (cut <= 0 || before.length - cut > 60) return false
    const prompt = before.slice(0, cut)
    if (warmRef.current === prompt) return true
    if (ctxRef.current !== ctx || generationRef.current) return false
    if (asideRef.current) {
      await Promise.resolve()
        .then(() => ctx.stopCompletion())
        .catch(() => {})
      await asideRef.current.catch(() => {})
    }
    if (ctxRef.current !== ctx || generationRef.current || asideRef.current) return false
    warmRef.current = prompt
    const run = ctx.completion({ prompt, n_predict: 0 })
    asideRef.current = run
    try {
      const res = await run
      return !res?.interrupted
    } catch (e) {
      warmRef.current = null
      console.warn('[llama.rn] prewarm failed:', e?.message ?? e)
      return false
    } finally {
      asideRef.current = null
    }
  }, [])

  return {
    prewarm,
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
    track,
    generateAside,
  }
}
