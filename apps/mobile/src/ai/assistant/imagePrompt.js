// 画像生成は英語の説明が一番よく効く。英語でない頼みは、文章のモデルに英語の説明を 1 行書かせる。
import { complete } from './engines'
import { stripThinking } from '../../scenes/try/Chat'

export const isAscii = (s) => /^[\x00-\x7F]*$/.test(s)

// ctx: 読み込んだ文章のモデル。返り値の prompt は空なら元の頼みのまま
export async function writeImagePrompt(ctx, model, text) {
  const r = await complete(
    ctx,
    model,
    [
      {
        role: 'user',
        content: `Write one short English prompt for an image generator that describes this picture request. Output only the prompt, no quotes.\n\n${text}`,
      },
    ],
    { maxNewTokens: 80 },
  )
  const prompt =
    stripThinking(r.text)
      .split('\n')[0]
      .replace(/^["']|["']$/g, '')
      .trim() || text
  return { prompt, ms: r.ms }
}
