// 検証 1〜2 で使う、決まった入力。端末どうしを比べられるよう、中身を変えないこと。
// 変えたら FIXTURE_VERSION を上げる。

export const FIXTURE_VERSION = 1

// 短いプロンプト（初回トークンまでの時間と、生成の速さを見る）
export const SHORT_MESSAGES = [
  {
    role: 'user',
    content:
      'Explain in three sentences why the sky looks blue during the day and red at sunset.',
  },
]

// 約 1500 トークンのプロンプト（プロンプトの処理の速さを見る）。
// 節ごとに数字と話題を変えて、同じ文の繰り返しにならないようにしている。
const TOPICS = [
  ['a coastal town', 'its fishing harbor', 'storms in late autumn'],
  ['a mountain railway', 'its narrow tunnels', 'snow on the tracks'],
  ['a city library', 'its rare map collection', 'humidity in summer'],
  ['a rice farm', 'its irrigation channels', 'a dry spring'],
  ['a small bakery', 'its wood-fired oven', 'rising flour prices'],
  ['a river ferry', 'its two wooden boats', 'a new bridge upstream'],
  ['a weather station', 'its wind sensors', 'a power outage'],
  ['a night market', 'its food stalls', 'a week of heavy rain'],
  ['a primary school', 'its rooftop garden', 'a teacher shortage'],
  ['a bicycle workshop', 'its spare parts shelf', 'a sudden rush of orders'],
  ['a hot spring inn', 'its outdoor bath', 'fewer winter guests'],
  ['an island clinic', 'its single ambulance boat', 'a typhoon warning'],
]

function section(i, [place, feature, problem]) {
  const year = 1980 + i * 3
  const people = 120 + i * 37
  return (
    `Section ${i + 1}. In ${year}, ${place} with about ${people} regular visitors began keeping a written log. ` +
    `The log describes ${feature} in detail, including who maintained it, how often it was repaired and what each repair cost. ` +
    `It also records how the staff dealt with ${problem}: they wrote down the first signs, the decisions they made in the first week, ` +
    `and what they would do differently next time. Several entries mention small disagreements about priorities, ` +
    `and one entry notes that a visitor suggested a change that was later adopted and kept for ${i + 4} years.`
  )
}

const LONG_SOURCE = TOPICS.map((t, i) => section(i, t)).join('\n\n')

export const LONG_MESSAGES = [
  {
    role: 'user',
    content:
      `Read the following records and answer: which section describes the change that was kept the longest, ` +
      `and what was the problem in that section? Answer in two sentences.\n\n${LONG_SOURCE}`,
  },
]

// 5 分間の連続生成で使う。長く書き続けられる題にする。
export const SUSTAINED_MESSAGES = [
  {
    role: 'user',
    content:
      'Write a long, detailed travel diary of a ten-day trip across Japan, one day after another. Do not stop early.',
  },
]

// 検証 2（VLM）で画像に付ける問い
export const VLM_PROMPT =
  'Describe this image. If it contains text, transcribe it and translate it into English and Japanese.'

// 検証 2（d1-omni）で画像を分ける問い。写真 3 枚（看板かメニュー、説明書、風景）に合わせている。
export const IMAGE_QUESTIONS = {
  kind: {
    type: 'choice',
    instructions: 'What kind of image is this?',
    criteria: {
      sign: 'A sign, a menu or a poster with text in Japanese',
      manual: 'A page of an instruction manual or a document in English',
      landscape: 'A landscape or outdoor scene without much text',
      other: 'Something else',
    },
  },
  hasText: {
    type: 'noul',
    instructions: 'Does the image contain readable text?',
  },
}
