// 返事のあとに出す入力候補を、返事を書いたモデルに作らせる（チャットとなんでもで共通）
import { stripThinking } from '../llama/thinking'

// said: ユーザーの発言、reply: モデルの返事
export const followUpMessages = (said, reply) => [
  {
    role: 'user',
    content: `Here is a conversation.\nUser: ${said}\nAssistant: ${reply.slice(
      0,
      1200,
    )}\n\nWrite 3 short follow-up messages the user might send next, in the same language as the user. One per line, no numbering, no quotes.`,
  },
]

// モデルの出力を候補の配列にする（番号や記号、かぎかっこを外し、長すぎるものは捨てる）
export const parseFollowUps = (text) =>
  stripThinking(text ?? '')
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s*([-*・•]|\d+[.)、．])\s*/, '')
        .replace(/^["「]|["」]$/g, '')
        .trim(),
    )
    .filter((l) => l.length > 1 && l.length < 80)
    .slice(0, 3)
