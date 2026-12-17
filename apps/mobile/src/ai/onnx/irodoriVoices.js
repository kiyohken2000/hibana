// irodori の声の説明（モデルには日本語の文で渡す）。key は画面の名前（speak.voices.<key>）に使う。
// 読み上げる画面と、設定の「なんでもで読み上げる声」が使う（2 つは連動しない）。
export const IRODORI_VOICES = [
  { key: 'none', caption: '' },
  {
    key: 'brightWoman',
    caption: '明るく元気な若い女性の声で、はきはきと話す。',
  },
  {
    key: 'calmMan',
    caption: '落ち着いた低い声の男性が、ゆっくりと穏やかに話す。',
  },
  {
    key: 'announcer',
    caption:
      'ニュースを読むアナウンサーのように、はっきりと聞き取りやすく話す。',
  },
  {
    key: 'gentle',
    caption: 'やさしく柔らかい声で、語りかけるように静かに話す。',
  },
  {
    key: 'whisper',
    caption: '耳元でささやくような、小さく息の多い声で話す。',
  },
  {
    key: 'energetic',
    caption: 'テンションが高く、楽しそうに弾んだ声で話す。',
  },
]

// 選んだ候補（key）か、'custom' なら自分で書いた文から、モデルに渡す声の説明を作る
export const irodoriCaption = (preset, customText = '') =>
  preset === 'custom'
    ? customText.trim()
    : IRODORI_VOICES.find((v) => v.key === preset)?.caption ?? ''
