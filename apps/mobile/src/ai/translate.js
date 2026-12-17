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
