// 振り分け。入力の種類で決まるもの（写真 → 画像を読む、声 → 文字起こし）はモデルに聞かない。
// 文だけのときは、d1 の decide() に「何をしてほしいか」を選択肢で選ばせる。
// 自信が低いとき（一番高い確率が CONFIDENT 未満）はふつうの会話に回す。

export const INTENTS = {
  chat: 'Answer a question, explain something, write text, give advice, or just talk.',
  draw: 'Draw, paint, create or generate a new picture, image, illustration or photo.',
  speak: 'Read some text aloud or say something out loud with a voice.',
  translate: 'Translate a text into another language.',
}

// 調べもの。会話のモデルが道具を使えるときだけ選択肢に入れる
export const RESEARCH_INTENT =
  'Look up facts, numbers or dates about real places, people, things or events, calculate with them, convert currencies, look up word meanings, books or papers, or read a web page at a URL.'

// スマホ操作（src/ai/actions）。これも会話のモデルが道具を使えるときだけ
export const ACTION_INTENT =
  "Add an event to the user's calendar, set a reminder or a timer, or show the user's schedule."

const question = (research, draw) =>
  `The user typed this message to an assistant that can talk, ${
    research ? 'look things up on Wikipedia, read web pages, use the calendar, reminders and timer, ' : ''
  }${draw ? 'draw pictures, ' : ''}read text aloud and translate. What does the user want it to do?`

export const CONFIDENT = 0.5

// 写真が添えてあるときの選択肢。読み取りの 4 つは「読み取り」画面と同じ型（src/ai/extract/templates.js）
export const IMAGE_INTENTS = {
  vision:
    'Answer a question about the photo, describe it, or read or translate the text in it as plain text.',
  receipt: 'Read a receipt in the photo into structured data: store, items with prices, and the total.',
  card: 'Read a business card in the photo into structured data: name, company, title, phone, email, address.',
  list: 'Read a note or list in the photo into structured items.',
  table: 'Read a table in the photo into rows and columns, as a table or CSV.',
}

// 写真といっしょに来た文で、ふつうに写真を読むか、決まった形で読み取るかを選ぶ。
// 文がない、または自信が低いときは、ふつうに読む
export async function routeImageText(ctx, text) {
  const t0 = Date.now()
  if (!String(text ?? '').trim()) {
    return { intent: 'vision', picked: null, probabilities: {}, confidence: 1, ms: 0 }
  }
  const res = await ctx.decide({
    state: text,
    questions: {
      q: {
        type: 'choice',
        instructions:
          'The user attached a photo and typed this message to an assistant that can look at photos and turn receipts, business cards, notes and tables into structured data. What does the user want it to do?',
        criteria: IMAGE_INTENTS,
      },
    },
  })
  const a = res?.answers?.q ?? {}
  const probabilities = a.probabilities ?? {}
  const confidence = probabilities[a.choice] ?? a.confidence ?? 0
  return {
    intent: confidence >= CONFIDENT && IMAGE_INTENTS[a.choice] ? a.choice : 'vision',
    picked: a.choice,
    probabilities,
    confidence,
    ms: Date.now() - t0,
  }
}

// d1 に聞く。{ intent, probabilities, confidence, ms }
// research が true なら「調べる」も選択肢に入れる。draw が false なら「絵を描く」を外す（絵のモデルがないとき）
export async function routeText(
  ctx,
  text,
  { research = false, action = false, draw = true } = {},
) {
  const t0 = Date.now()
  const { draw: _drawIntent, ...rest } = INTENTS // eslint-disable-line no-unused-vars
  const criteria = {
    ...(draw ? INTENTS : rest),
    ...(research ? { research: RESEARCH_INTENT } : {}),
    ...(action ? { action: ACTION_INTENT } : {}),
  }
  const res = await ctx.decide({
    state: text,
    questions: {
      q: { type: 'choice', instructions: question(research, draw), criteria },
    },
  })
  const a = res?.answers?.q ?? {}
  const probabilities = a.probabilities ?? {}
  const confidence = probabilities[a.choice] ?? a.confidence ?? 0
  return {
    intent: confidence >= CONFIDENT && criteria[a.choice] ? a.choice : 'chat',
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
