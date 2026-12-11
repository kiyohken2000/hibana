// 道具を呼んでループを続けられるモデル（調べものに使えるもの）。
// 1B 前後以下（Qwen3 0.6B、Qwen3.5 0.8B、LFM2.5 1.2B など）は、道具を呼ばずに作り話をしたり、
// 1 回呼んだだけで答えを決めつけたりして、調べものにならなかった。Gemma 3 は道具の書式を持たない。
export const AGENT_MODEL_IDS = [
  'lfm3-1.7b-q4km',
  'qwen3.5-2b-q4km',
  'qwen3.5-4b-q4km',
  'qwen3.5-9b-q4km',
  'gemma4-e2b-it-q4km',
  'gemma4-e4b-it-q4km',
  'qwen3.5-35b-a3b-q4km',
  'qwen4-35b-a3b-ud-q4km',
]

export const canResearch = (model) => !!model && AGENT_MODEL_IDS.includes(model.id)
