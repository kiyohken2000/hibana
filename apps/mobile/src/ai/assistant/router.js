// 振り分け。入力の種類で決まるもの（写真 → 画像を読む、声 → 文字起こし）はモデルに聞かない。
// 文だけのときは、d1 の decide() に「何をしてほしいか」を選択肢で選ばせる。
// 自信が低いとき（一番高い確率が CONFIDENT 未満）はふつうの会話に回す。

export const INTENTS = {
  chat: 'Answer a question, explain something, write text, give advice, or just talk.',
  draw: 'Draw, paint, create or generate a new picture, image, illustration or photo.',
  speak: 'Read some text aloud or say something out loud with a voice.',
  translate: 'Translate a text into another language.',
}

const QUESTION =
  'The user typed this message to an assistant that can talk, draw pictures, read text aloud and translate. What does the user want it to do?'

export const CONFIDENT = 0.5

// d1 に聞く。{ intent, probabilities, confidence, ms }
export async function routeText(ctx, text) {
  const t0 = Date.now()
  const res = await ctx.decide({
    state: text,
    questions: {
      q: { type: 'choice', instructions: QUESTION, criteria: INTENTS },
    },
  })
  const a = res?.answers?.q ?? {}
  const probabilities = a.probabilities ?? {}
  const confidence = probabilities[a.choice] ?? a.confidence ?? 0
  return {
    intent: confidence >= CONFIDENT && INTENTS[a.choice] ? a.choice : 'chat',
    picked: a.choice,
    probabilities,
    confidence,
    ms: Date.now() - t0,
  }
}

// 読み上げる文を取り出す。「」や "" の中があればそれ、なければ命令の言葉を除いた残り
export function textToSpeak(message, lastReply) {
  const quoted = message.match(/[「『"“]([^」』"”]+)[」』"”]/)
  if (quoted) return quoted[1].trim()
  const rest = message
    .replace(
      /(を|って|と)?\s*(読み上げて|読んで|声に出して|言って|しゃべって|話して)(ください|下さい)?[。.!！]?/g,
      '',
    )
    .replace(
      /\b(please\s+)?(read( this)?( out)?( aloud| out loud)?|say|speak)\b[:：]?/gi,
      '',
    )
    .replace(/\b(aloud|out loud)\b[.!]?/gi, '')
    .trim()
  // 命令だけ（「読み上げて」）か、直前の返事を指している（「今の答えを」）なら、直前の返事を読む
  const pointsBack = /^(今の|いまの|さっきの|その|この)?(答え|返事|回答|文|説明)?$|^(that|this|the)?\s*(answer|reply|response)?$/i.test(rest)
  if ((rest.length < 2 || pointsBack) && lastReply) return lastReply
  return rest || lastReply || message
}
