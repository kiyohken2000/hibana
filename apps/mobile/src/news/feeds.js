// 「訳す」に並べるニュースの配信元（RSS）。見出しと要約だけを取り、本文は元のサイトで読んでもらう。
// TODO: 公開前に、各社の RSS の利用条件（アプリでの表示、商用の扱い）を確かめる。
export const FEEDS = [
  { id: 'bbc-world', lang: 'en', flag: '🇬🇧', source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { id: 'lemonde', lang: 'fr', flag: '🇫🇷', source: 'Le Monde', url: 'https://www.lemonde.fr/rss/une.xml' },
  { id: 'france24-fr', lang: 'fr', flag: '🇫🇷', source: 'France 24', url: 'https://www.france24.com/fr/rss' },
  { id: 'tagesschau', lang: 'de', flag: '🇩🇪', source: 'tagesschau', url: 'https://www.tagesschau.de/index~rss2.xml' },
  { id: 'elpais', lang: 'es', flag: '🇪🇸', source: 'El País', url: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/portada' },
  { id: 'bbc-zhongwen', lang: 'zh', flag: '🇨🇳', source: 'BBC 中文', url: 'https://feeds.bbci.co.uk/zhongwen/simp/rss.xml' },
  { id: 'yonhap', lang: 'ko', flag: '🇰🇷', source: '연합뉴스', url: 'https://www.yna.co.kr/rss/news.xml' },
  { id: 'nhk', lang: 'ja', flag: '🇯🇵', source: 'NHK', url: 'https://www3.nhk.or.jp/rss/news/cat0.xml' },
]
