import { LLAMA_MODELS } from '../llama/models'

// 道具を呼んでループを続けられるモデル（調べものに使えるもの）は、カタログで agent: true にする。
// 1B 前後以下（Qwen3 0.6B、Qwen3.5 0.8B、LFM2.5 1.2B など）は、道具を呼ばずに作り話をしたり、
// 1 回呼んだだけで答えを決めつけたりして、調べものにならなかった。Gemma 3 は道具の書式を持たない。
// カタログは起動時に入れ替わることがあるので、使うときに作る。
export const agentModelIds = () => LLAMA_MODELS.filter((m) => m.agent).map((m) => m.id)

export const canResearch = (model) => !!model?.agent
