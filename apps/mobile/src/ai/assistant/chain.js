// 機能をつなぐ（なんでも）。「〜を英語で教えて」「〜をまとめて読み上げて」のように、
// 本題のあとに「訳す」「読み上げる」が付いた頼みを、本題と後ろの手順に分ける。
// 手順の順番は小さいモデルに考えさせず、言葉からアプリが決める（本題 → 訳す → 読み上げる）。
import { TARGETS } from '../translate'

const LANG_JA = TARGETS.flatMap((x) => x.ja).join('|')

// 文の最後の「読み上げて」
const SPEAK_JA = /[、,\s]*(?:それを|最後に)?\s*(?:読み上げて|声に出して(?:読んで)?|音声で(?:聞かせて|教えて)|しゃべって)(?:ください|下さい|ね|ほしい)?[。.!！]*\s*$/
const SPEAK_EN = /[,\s]*(?:and\s+)?(?:then\s+)?(?:read\s+(?:it|that|this)\s+(?:out\s+loud|aloud|out)|say\s+it\s+(?:out\s+loud|aloud))[.!]*\s*$/i

// 「英語で教えて」「英語で説明して」のように、言語のあとに答え方の言葉が続くもの（「英語にして」「英語で訳して」は翻訳そのもの）
const ANSWER_VERBS = '教えて|説明して|書いて|答えて|まとめて|紹介して|話して|言って|返して'
const TRANSLATE_JA = new RegExp(`[、,\\s]*(${LANG_JA})\\s*で\\s*(${ANSWER_VERBS})`)
const TRANSLATE_EN = /[,.\s]+(?:(?:answer|reply|respond|write it)\s+)?in\s+(english|japanese|chinese|korean|french|spanish|german)\b/i

// 本題として何かを頼んでいる言葉（これが無ければ、訳す／読み上げるだけの頼み）
const TASK_WORDS =
  /説明|要約|まとめ|教えて|調べ|答え|書いて|作って|紹介|天気|予報|近く|何|どこ|いつ|誰|いくら|describe|summar|explain|tell me|write|what|where|when|who|how/i
// 直前の返事を指すだけの言葉
const POINTS_BACK = /^(それ|これ|今の|いまの|さっきの|その|この)?(答え|返事|回答|文|説明|内容)?(を|は)?$/

const verbFor = (verb) => (verb === '教えて' || verb === '言って' || verb === '返して' ? '教えて' : verb)

// { core, translateTo, speak } / null（つなぐ頼みでなければ）
// hasImage / hasUrl: 写真や URL があれば、それを読むのが本題
export function splitChain(text, { hasImage = false, hasUrl = false } = {}) {
  // URL は外して最後に戻す（「…読み上げて。https://…」のように URL が文の最後に来るため）
  const urls = String(text ?? '').match(/https?:\/\/\S+/g) ?? []
  let core = urls.reduce((s, u) => s.replace(u, ' '), String(text ?? '')).trim()
  if (!core && !urls.length) return null
  let speak = false
  let translateTo = null
  if (SPEAK_JA.test(core) || SPEAK_EN.test(core)) {
    speak = true
    core = core.replace(SPEAK_JA, '').replace(SPEAK_EN, '').trim()
    // 「まとめて読み上げて」→「まとめて」。て形で切れたものはそのまま本題に使える
  }
  const ja = core.match(TRANSLATE_JA)
  if (ja) {
    translateTo = TARGETS.find((x) => x.ja.includes(ja[1])) ?? null
    core = core.replace(TRANSLATE_JA, verbFor(ja[2])).trim()
  } else {
    const en = core.match(TRANSLATE_EN)
    if (en) {
      translateTo = TARGETS.find((x) => x.name.toLowerCase() === en[1].toLowerCase()) ?? null
      core = core.replace(TRANSLATE_EN, '').trim()
    }
  }
  if (!speak && !translateTo) return null
  // 本題がないもの（「それを英語で教えて」「『こんにちは』と読み上げて」）は、ふつうの翻訳・読み上げに任せる
  const bare = core.replace(/[。.!！?？、,\s]+$/g, '').replace(/(教えて|説明して)$/, '').trim()
  if (!hasImage && !hasUrl && (POINTS_BACK.test(bare) || !TASK_WORDS.test(core))) return null
  // 写真や URL があって本題の言葉が残らないとき（「英語で説明して読み上げて」）
  if (!core.replace(/[。.!！?？、,\s]/g, '')) core = hasImage ? '説明して' : '要約して'
  if (urls.length) core = `${core} ${urls.join(' ')}`
  return { core, translateTo, speak }
}

// 訳す必要があるか（答えがすでにその言語なら訳さない）
export function needsTranslation(reply, target) {
  const s = String(reply ?? '')
  if (!target || !s.trim()) return false
  const kana = /[\u3040-\u30ff]/.test(s)
  if (target.code === 'ja') return !kana
  if (target.code === 'en') return kana || /[\u4e00-\u9fff\uac00-\ud7af]/.test(s)
  return true
}
