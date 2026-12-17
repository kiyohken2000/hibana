// 設定の「答え方」。答えの長さ、考えてから答えるか、答え方の傾向、調べものの粘り強さ、
// なんでもで irodori-TTS が読み上げるときの声。
// チャットとなんでもの会話、調べもの（長さとステップ数だけ）、なんでもの読み上げ（声だけ）が読む。
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import { irodoriCaption } from './onnx/irodoriVoices'

const KEY = '@hibana_answer_settings_v1'

export const ANSWER_OPTIONS = {
  length: ['short', 'normal', 'long'],
  thinking: ['off', 'on'],
  style: ['precise', 'normal', 'free'],
  steps: ['quick', 'normal', 'deep'],
}

// 既定は今までと同じ動き。irodoriVoice は IRODORI_VOICES の key か 'custom'（そのときは irodoriCustom の文）
const DEFAULTS = {
  length: 'normal',
  thinking: 'off',
  style: 'normal',
  steps: 'normal',
  irodoriVoice: 'none',
  irodoriCustom: '',
}

let current = { ...DEFAULTS }
let loaded = null
const listeners = new Set()

function load() {
  if (!loaded) {
    loaded = AsyncStorage.getItem(KEY)
      .then((raw) => {
        const saved = JSON.parse(raw ?? '{}') ?? {}
        current = { ...DEFAULTS, ...saved }
      })
      .catch(() => {})
      .then(() => current)
  }
  return loaded
}
load()

// 生成の直前に読む（画面に結びつけずに使える）
export const getAnswerSettings = () => current

export function useAnswerSettings() {
  const [value, setValue] = useState(current)
  useEffect(() => {
    let alive = true
    // 読み込みの結果は起動時のもの。そのあと変えた値もあるので、今の値を使う
    load().then(() => alive && setValue(current))
    listeners.add(setValue)
    return () => {
      alive = false
      listeners.delete(setValue)
    }
  }, [])
  const set = (key, next) => {
    current = { ...current, [key]: next }
    AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => {})
    listeners.forEach((l) => l(current))
  }
  return [value, set]
}

// 小さいモデルは英語の指示のほうが守りやすい
const LENGTH_LINE = {
  short: 'Keep your answer short: 2-3 sentences unless the user asks for more detail.',
  long: 'Give a thorough answer with details and examples.',
}

// 会話のシステムプロンプトに足す 1 行（ふつうなら null）
export const lengthLine = (s = current) => LENGTH_LINE[s.length] ?? null

// 調べものの最後の答えの指示
export const researchAnswerLine = (s = current) =>
  s.length === 'short'
    ? '- When you have what you need, give a short final answer in 1-2 sentences.'
    : s.length === 'long'
    ? '- When you have what you need, give a detailed final answer.'
    : '- When you have what you need, give a short final answer.'

// 「ふつう」はモデルの推奨値のまま
const TEMPERATURE = { precise: 0.2, free: 1.0 }

// 思考は出力の上限を食うので、考えるときは上限を上げる（文脈 4096 に収まる範囲で）
export const THINKING_MAX_NEW_TOKENS = 3072

// 会話の generationConfig。base は画面の既定（maxNewTokens など）
export function chatGeneration(base = {}, s = current) {
  const out = { ...base, enableThinking: s.thinking === 'on' }
  if (TEMPERATURE[s.style] !== undefined) out.temperature = TEMPERATURE[s.style]
  if (out.enableThinking)
    out.maxNewTokens = Math.max(out.maxNewTokens ?? 0, THINKING_MAX_NEW_TOKENS)
  return out
}

export const RESEARCH_STEPS = { quick: 4, normal: 6, deep: 10 }
export const researchSteps = (s = current) => RESEARCH_STEPS[s.steps] ?? RESEARCH_STEPS.normal

// システムプロンプトに長さの 1 行を足す
export const withLength = (system, s = current) =>
  [system, lengthLine(s)].filter(Boolean).join('\n') || null

// なんでもで irodori-TTS が読み上げるときの声の説明（指定なしなら空）。読み上げる画面とは別
export const assistantIrodoriCaption = (s = current) => irodoriCaption(s.irodoriVoice, s.irodoriCustom)
