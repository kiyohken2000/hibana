// 「訳す」のデモ用の記事。どれも Hibana のために書いた架空のニュースで、実在の記事の引用ではない。
// lang は記事の言語。訳す先は端末の言語（記事が同じ言語なら英語か日本語）にする。
export const SAMPLE_ARTICLES = [
  {
    id: 'en-library',
    lang: 'en',
    flag: '🇺🇸',
    title: 'City library opens overnight study hall',
    body:
      'The central library will keep its third floor open until 2 a.m. during exam season. Officials said the trial responds to students who lack quiet space at home. Free coffee will be offered after midnight, and security staff will be added to every floor.',
  },
  {
    id: 'fr-train',
    lang: 'fr',
    flag: '🇫🇷',
    title: 'Un train de nuit relie de nouveau Paris et Rome',
    body:
      "Après six ans d'absence, un train de nuit circule à nouveau entre Paris et Rome. Le trajet dure environ quatorze heures. La compagnie promet des cabines plus calmes et un petit-déjeuner servi avant l'arrivée.",
  },
  {
    id: 'es-market',
    lang: 'es',
    flag: '🇪🇸',
    title: 'El mercado del barrio estrena horario nocturno',
    body:
      'El mercado municipal abrirá los viernes hasta las once de la noche a partir del próximo mes. Los comerciantes esperan atraer a familias jóvenes que no pueden comprar por la mañana. Habrá música en directo en la plaza.',
  },
  {
    id: 'zh-bike',
    lang: 'zh',
    flag: '🇨🇳',
    title: '城市新增五十公里自行车道',
    body:
      '市交通局宣布，今年年底前将新增五十公里自行车专用道，主要连接地铁站和大学。官员表示，新车道将用隔离带与机动车道分开，以提高骑行安全。',
  },
  {
    id: 'ko-festival',
    lang: 'ko',
    flag: '🇰🇷',
    title: '한강에서 드론 불꽃 축제 열려',
    body:
      '이번 주말 한강 공원에서 드론 천 대가 밤하늘을 수놓는 축제가 열린다. 주최 측은 소음과 연기가 없는 친환경 행사라고 설명했다. 관람은 무료이며 지하철 운행 시간이 한 시간 연장된다.',
  },
  {
    id: 'de-heat',
    lang: 'de',
    flag: '🇩🇪',
    title: 'Schwimmbäder bleiben bei Hitze länger offen',
    body:
      'Wegen der anhaltenden Hitze öffnen die städtischen Freibäder in dieser Woche bis 22 Uhr. Die Stadt bittet Besucher, Wasser mitzubringen und Pausen im Schatten einzulegen. Kinder unter zwölf Jahren haben freien Eintritt.',
  },
  {
    id: 'ja-station',
    lang: 'ja',
    flag: '🇯🇵',
    title: '駅前に無人の野菜売り場',
    body:
      '市内の駅前広場に、農家が朝採りの野菜を並べる無人の売り場ができた。支払いはスマートフォンのコード決済のみ。開設から一か月で利用者は延べ三千人を超え、市は他の駅にも広げる方針だ。',
  },
]
