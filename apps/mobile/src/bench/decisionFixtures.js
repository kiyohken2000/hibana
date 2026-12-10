// 決定モデル（d1 の decide()、bge-m3 のゼロショット）の標準ベンチで使う、決まった問いと文。
// 文は Hibana のために書いた架空のもの。中身を変えたら DECISION_FIXTURE_VERSION を上げる。
export const DECISION_FIXTURE_VERSION = 1

// はい / いいえ: これは苦情か。expected は正解（true = 苦情）
export const YESNO_SET = {
  question: 'Is this customer review a complaint?',
  hypothesis: 'This customer review is a complaint.',
  items: [
    {
      text: 'Arrived two weeks late and the box was crushed. Never again.',
      expected: true,
    },
    {
      text: 'Great battery life, I charge it once every three days.',
      expected: false,
    },
    {
      text: '店員さんの対応がとても丁寧で、また来たいと思いました。',
      expected: false,
    },
    {
      text: '注文と違う商品が届いたのに、問い合わせても返事がない。',
      expected: true,
    },
    {
      text: 'Le plat était froid et le serveur nous a ignorés pendant vingt minutes.',
      expected: true,
    },
    {
      text: 'La habitación estaba limpia y la vista al mar era increíble.',
      expected: false,
    },
    {
      text: 'Die App stürzt bei jedem Start ab, seit dem letzten Update.',
      expected: true,
    },
    { text: '배송이 빠르고 포장도 꼼꼼해서 만족합니다.', expected: false },
  ],
}

// 選択肢: ニュースの見出しの分野。expected は正解のキー
export const CHOICE_SET = {
  question: 'Which topic is this news headline about?',
  options: {
    politics: 'Politics, government or elections',
    business: 'Business, economy or markets',
    sports: 'Sports',
    tech: 'Science or technology',
    world: 'War, diplomacy or international conflict',
    life: 'Daily life, culture, weather or crime',
  },
  hypotheses: {
    politics: 'This headline is about politics, government or elections.',
    business: 'This headline is about business, the economy or markets.',
    sports: 'This headline is about sports.',
    tech: 'This headline is about science or technology.',
    world:
      'This headline is about war, diplomacy or an international conflict.',
    life: 'This headline is about daily life, culture, the weather or a crime.',
  },
  items: [
    {
      text: 'Parliament passes the new budget after a late-night vote',
      expected: 'politics',
    },
    { text: '日経平均が反落、円高が重荷に', expected: 'business' },
    { text: 'Underdogs win the cup final on penalties', expected: 'sports' },
    { text: '新しい電池の材料で、充電の時間が半分に', expected: 'tech' },
    {
      text: 'Ceasefire talks resume as both sides exchange prisoners',
      expected: 'world',
    },
    { text: '週末は各地で大雪、交通の乱れに注意', expected: 'life' },
    {
      text: 'Startup shares jump 30% on its first day of trading',
      expected: 'business',
    },
    { text: '知事選、現職が 3 選を目指して出馬を表明', expected: 'politics' },
  ],
}
