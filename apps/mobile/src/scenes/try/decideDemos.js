// 「振り分ける」の用意した例。押すだけで始まる（手入力をさせない）。
// 問いと選択肢の説明は英語でモデルに渡し、画面には辞書の文言を出す。
// hypothesis / hypotheses は bge-m3 zero-shot（rerank）で使う仮説の文。
// input: 'news'（取ってきたニュースの見出し）| 'reviews'（同梱の見本）| 'photos'（写真を選ぶ）
export const DECIDE_DEMOS = [
  {
    key: 'news',
    icon: 'newspaper',
    tint: '#ff2d55',
    input: 'news',
    mode: 'choice',
    question: 'Which topic is this news headline about?',
    options: {
      politics: 'Politics, government or elections',
      business: 'Business, economy or markets',
      sports: 'Sports',
      tech: 'Science or technology',
      world: 'War, diplomacy or international conflict',
      life: 'Daily life, culture, weather or crime',
    },
    // bge-m3 zero-shot で使う仮説
    hypotheses: {
      politics: 'This headline is about politics, government or elections.',
      business: 'This headline is about business, the economy or markets.',
      sports: 'This headline is about sports.',
      tech: 'This headline is about science or technology.',
      world: 'This headline is about war, diplomacy or an international conflict.',
      life: 'This headline is about daily life, culture, the weather or a crime.',
    },
  },
  {
    key: 'reviews',
    icon: 'star',
    tint: '#ff9500',
    input: 'reviews',
    mode: 'yesno',
    question: 'Is this customer review a complaint?',
    hypothesis: 'This customer review is a complaint.',
  },
  {
    key: 'photos',
    icon: 'images',
    tint: '#34c759',
    input: 'photos',
    mode: 'choice',
    question: 'What kind of photo is this?',
    options: {
      receipt: 'A receipt or a bill',
      screenshot: 'A screenshot of a phone or computer screen',
      document: 'A document, a sign or a page with text',
      food: 'Food or a drink',
      people: 'People or a selfie',
      scenery: 'A landscape, a city or an outdoor scene',
      other: 'Something else',
    },
  },
]

// 見本のレビュー。Hibana のために書いた架空のもの。
export const SAMPLE_REVIEWS = [
  { lang: 'en', text: 'Arrived two weeks late and the box was crushed. Never again.' },
  { lang: 'en', text: 'Great battery life, I charge it once every three days.' },
  { lang: 'ja', text: '店員さんの対応がとても丁寧で、また来たいと思いました。' },
  { lang: 'ja', text: '注文と違う商品が届いたのに、問い合わせても返事がない。' },
  { lang: 'fr', text: "Le plat était froid et le serveur nous a ignorés pendant vingt minutes." },
  { lang: 'es', text: 'La habitación estaba limpia y la vista al mar era increíble.' },
  { lang: 'de', text: 'Die App stürzt bei jedem Start ab, seit dem letzten Update.' },
  { lang: 'ko', text: '배송이 빠르고 포장도 꼼꼼해서 만족합니다.' },
]
