// 訳す先の言語。プロンプトには英語の名前を入れる（Hy-MT の推奨の書き方）。
// ja: 頼みの文に出てくる言い方（「なんでも」画面で訳す先を読み取るのに使う）
export const TARGETS = [
  { code: 'ja', name: 'Japanese', ja: ['日本語'] },
  { code: 'en', name: 'English', ja: ['英語'] },
  { code: 'zh', name: 'Chinese', ja: ['中国語', '中文'] },
  { code: 'ko', name: 'Korean', ja: ['韓国語', 'ハングル'] },
  { code: 'fr', name: 'French', ja: ['フランス語'] },
  { code: 'es', name: 'Spanish', ja: ['スペイン語'] },
  { code: 'de', name: 'German', ja: ['ドイツ語'] },
]

// 翻訳の頼み方。ふつうは Hy-MT の推奨の書き方（英語の指示＋本文）で、汎用モデルにもそのまま通じる。
// PLaMo 3 Translate（カタログの translateStyle: 'targetLang'）は指示を書かず本文だけを渡し、訳す先は
// チャットテンプレートの target_lang で伝える（指示を書くと、その指示まで訳してしまう）。
export const translationPrompt = (text, targetName) =>
  `Translate the following segment into ${targetName}, without additional explanation.\n\n${text}`

// 画面の言語コードを PLaMo の言語コードに（中国語は簡体字）
const PLAMO_CODES = { zh: 'zh-hans' }

// generate(messages, options) に渡す 2 つを返す
export function translationRequest(model, text, target) {
  if (model?.translateStyle === 'targetLang') {
    return {
      messages: [{ role: 'user', content: text }],
      options: { chatTemplateKwargs: { target_lang: PLAMO_CODES[target.code] ?? target.code } },
    }
  }
  return {
    messages: [{ role: 'user', content: translationPrompt(text, target.name) }],
    options: {},
  }
}

// 「なんでも」画面の頼み（「これを英語にして: 駅まで歩いて 5 分です。」）を、訳す本文と訳す先に分ける。
// 翻訳だけのモデルは頼みの文まで訳してしまうので、本文だけを渡す。
// 本文が無いか「今の答え」を指していれば、直前の返事を訳す。訳す先が書かれていなければ、日本語なら英語へ、それ以外は日本語へ
const hasKana = (s) => /[\u3040-\u30ff]/.test(s)
const LANG_JA = TARGETS.flatMap((x) => x.ja).join('|')
const ASK_JA_END = new RegExp(
  `(を|は)?\\s*(?:(?:${LANG_JA})\\s*(?:に|へ|で)\\s*(?:(?:訳し|翻訳し|直し|し|変え|言っ|話し|書い|書き直し|教え)て|言うと|(?:なんて|何て)言う(?:の)?|だと|は)|(?:${LANG_JA})\\s*(?:だと|では)|(?:訳して|翻訳して))(?:みて|みる|ください|下さい|くれる|もらえる|くれない|もらえない|くれ|ちょうだい|ほしい|欲しい)*(?:か|かな|の)?[？?。.!！]*\\s*$`,
)
const ASK_JA_START = new RegExp(
  `^(?:${LANG_JA})\\s*(?:に|へ|で)\\s*(?:訳して|翻訳して|して)(?:ください|下さい)?[、,。\\s]*`,
)
const ASK_EN =
  /^(please\s+)?(translate|say)( this| that| the following)?(\s+(into|to|in)\s+[a-z]+)?\s*[:：]?|(\s*(please\s+)?translate( it| this| that)?)?\s+(into|to|in)\s+(english|japanese|chinese|korean|french|spanish|german)\s*[.!?]?$/gi
export function translationTask(message, lastReply) {
  const msg = String(message ?? '').trim()
  let text
  let ask
  const colon = msg.match(/^([^:：\n]{1,40})[:：]\s*([\s\S]+)$/)
  const quoted = msg.match(/[「『"“]([^」』"”]+)[」』"”]/)
  if (colon) {
    ask = colon[1]
    text = colon[2]
  } else if (quoted) {
    text = quoted[1]
    ask = msg.replace(quoted[0], ' ')
  } else {
    text = msg.replace(ASK_JA_END, '').replace(ASK_JA_START, '').replace(ASK_EN, '')
    ask = msg
  }
  text = text.trim()
  const bare = text.replace(/[、,。]+$/, '').trim()
  const pointsBack =
    /^(これ|それ|今の|いまの|さっきの|その|この)?(答え|返事|回答|文|説明)?$|^(it|that|this|the)?\s*(answer|reply|response)?$/i.test(bare)
  if ((text.length < 1 || pointsBack) && lastReply) text = lastReply
  if (!text) text = msg
  const lower = ask.toLowerCase()
  const named = TARGETS.find(
    (x) => x.ja.some((w) => ask.includes(w)) || new RegExp(`\\b(into|to|in)\\s+${x.name}\\b`, 'i').test(lower),
  )
  const target = named ?? TARGETS.find((x) => x.code === (hasKana(text) ? 'en' : 'ja'))
  return { text, target }
}
