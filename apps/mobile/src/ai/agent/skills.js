// スキル: 質問の種類ごとの短い手順書と、その手順に要る道具だけの組（toolset）。
// OpenClaw と Hermes Agent の skills / toolsets と同じ考え。大きいモデルは手順書を自分で選んで読むが、
// 小さいモデルにはその余裕がないので、ここで質問の言葉から 1 つ選んでシステムの指示に足す。
// 道具を絞ると、2B 前後のモデルが道具を選び間違えにくくなる。
//
// 上から順に見て、最初に当てはまったものを使う。どれにも当てはまらなければ、道具はすべて渡す。

const URL = /https?:\/\//i

export const SKILLS = [
  {
    id: 'follow_link',
    when: (q) => URL.test(q) && /リンク|たど|辿|飛んで|link|follow/i.test(q),
    tools: ['read_url', 'calculator', 'now'],
    steps: [
      "Call read_url on the user's URL.",
      'In its link list, find the link the user means and call read_url with that exact URL.',
      'Answer from the second page. If the link is not in the list, say so.',
    ],
  },
  {
    id: 'read_page',
    when: (q) => URL.test(q),
    tools: ['read_url', 'wiki_search', 'wiki_read', 'calculator', 'now'],
    steps: [
      "Call read_url on the user's URL.",
      'Answer from the page text. If the page does not say, tell the user so.',
      'Only if the question needs it, follow one link from the link list.',
    ],
  },
  {
    id: 'weather',
    when: (q) => /天気|気温|雨|雪|傘|暖か|寒い|暑い|weather|forecast|rain|snow|umbrella|temperature|warm|cold/i.test(q),
    tools: ['weather', 'now', 'calculator'],
    steps: [
      'Call weather once for each place in the question (no place means here).',
      'Compare the numbers if the question asks, using calculator for differences.',
      'Answer in one or two sentences.',
    ],
  },
  {
    id: 'nearby',
    when: (q) => /近く|近所|周辺|周り|このあたり|nearby|near me|around (me|here)/i.test(q),
    tools: ['nearby', 'wiki_read', 'wiki_search'],
    steps: [
      'Call nearby.',
      'If the user wants details about one place, call wiki_read with its exact title.',
      'Answer with the places and their distances.',
    ],
  },
  {
    id: 'years_since',
    when: (q) => /何年|年前|今年で|経っ|how many years|years ago|how long ago/i.test(q),
    tools: ['wiki_search', 'wiki_read', 'now', 'calculator'],
    steps: [
      'Call wiki_search, then wiki_read on the best title to find the year.',
      'Call now to get this year.',
      'Call calculator to subtract, then answer.',
    ],
  },
  {
    id: 'compare_numbers',
    when: (q) => /差|違い|何倍|何本分|何個分|比べ|より.*(高|大|長|重|広|多)|how (much|many) (taller|bigger|longer|higher|more)|times (taller|bigger|as)|how many .+ (tall|long|high|big|heavy)|difference|compare/i.test(q),
    tools: ['wiki_search', 'wiki_read', 'calculator'],
    steps: [
      'For each thing in the question: call wiki_search, then wiki_read on the best title to get its number.',
      'Call calculator with the two numbers.',
      'Answer with both numbers and the result.',
    ],
  },
]

export function pickSkill(question) {
  const q = String(question ?? '')
  return SKILLS.find((s) => s.when(q)) ?? null
}

export const skillPrompt = (skill) =>
  skill
    ? ['Plan for this question:', ...skill.steps.map((s, i) => `${i + 1}. ${s}`)].join('\n')
    : ''
