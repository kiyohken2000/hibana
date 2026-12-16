// 色。ライトとダークの 2 組を持ち、`colors` はいまの組を指す（読むたびに切り替わる）。
// 画面の見た目は themed() で作る。組ごとに 1 回だけ StyleSheet を作り、いまの組のものを返す。
// 組を替えたら（setColorScheme）、App の下を作り直して読み直させる（src/theme/ThemeProvider.js）。
//
// 見た目は iOS の標準アプリに合わせる: 薄いグレーの地（background）に、角丸の白いまとまり（graySixth）を並べ、
// 押せるものと選んだものは青にする。
//
// 名前は昔のまま（white、darkPurple など）。意味で読むこと:
//   black: 文字 / white: 色の付いたボタンの上の文字やアイコン（ダークでも白）
//   background: 画面やシートの地 / surface、graySixth、lightGrayPurple: 地の上のまとまり（カード、行、吹き出し）
//   fill: まとまりの中の薄い地 / segmentOn: 切り替えで選んでいるもの
//   darkPurple: 主ボタンの地（青）/ purple、accentText: 強調の文字やアイコン（青）/ pink: 止める、消す（赤）
//   grayPrimary: 薄い文字（これより薄い灰色は読みにくいので文字に使わない）/ grayFifth、grayFourth: 線、切り替えの溝
const light = {
  darkPurple: '#007aff',
  purple: '#007aff',
  lightPurple: '#d6e8ff',
  lightGrayPurple: '#ffffff',
  pink: '#ff3b30',
  gray: '#797777',
  black: '#000000',
  white: '#ffffff',
  bluePrimary: '#007aff',
  blueSecondary: '#024895',
  yellowPrimary: '#FFFF00',
  yellowSecondary: '#F8DC00',
  grayPrimary: '#6c6c72',
  graySecondary: '#959595',
  grayThird: '#A6A6A6',
  grayFourth: '#c6c6c8',
  grayFifth: '#e5e5ea',
  graySixth: '#ffffff',
  redPrimary: '#FF0000',
  redSecondary: '#FF4444',
  loadingSpinnerColor: 'rgba(0,0,0,0.5)',
  surface: '#ffffff',
  background: '#f2f2f7',
  accentText: '#007aff',
  success: '#2e7d32',
  // 白いまとまりの中に置く、薄い地（入力欄、チップ、コード）
  switchOn: '#34c759',
  fill: '#f2f2f7',
  // 切り替え（セグメント）で選んでいるもの
  segmentOn: '#ffffff',
  iosGround: '#f2f2f7',
  iosCell: '#ffffff',
  iosFill: 'rgba(120,120,128,0.12)',
  iosSeparator: 'rgba(60,60,67,0.29)',
  iosLabel2: 'rgba(60,60,67,0.73)',
  iosBlue: '#007aff',
  iosRed: '#ff3b30',
}

const dark = {
  darkPurple: '#0a84ff',
  purple: '#0a84ff',
  lightPurple: '#d6e8ff',
  lightGrayPurple: '#1c1c1e',
  pink: '#ff453a',
  gray: '#8e8e93',
  black: '#f2f2f7',
  white: '#ffffff',
  bluePrimary: '#0a84ff',
  blueSecondary: '#409cff',
  yellowPrimary: '#FFFF00',
  yellowSecondary: '#F8DC00',
  grayPrimary: '#a1a1a8',
  graySecondary: '#8e8e93',
  grayThird: '#7c7c82',
  grayFourth: '#48484a',
  grayFifth: '#38383a',
  graySixth: '#1c1c1e',
  redPrimary: '#ff453a',
  redSecondary: '#ff6961',
  loadingSpinnerColor: 'rgba(255,255,255,0.5)',
  surface: '#1c1c1e',
  background: '#000000',
  accentText: '#0a84ff',
  success: '#66bb6a',
  switchOn: '#30d158',
  fill: '#2c2c2e',
  segmentOn: '#636366',
  iosGround: '#000000',
  iosCell: '#1c1c1e',
  iosFill: 'rgba(120,120,128,0.24)',
  iosSeparator: 'rgba(84,84,88,0.65)',
  iosLabel2: 'rgba(235,235,245,0.6)',
  iosBlue: '#0a84ff',
  iosRed: '#ff453a',
}

export const palettes = { light, dark }

let scheme = 'light'
export const getColorScheme = () => scheme
export const setColorScheme = (next) => {
  scheme = next === 'dark' ? 'dark' : 'light'
}

// いまの組の色。colors.black のように読む
const colors = new Proxy(
  {},
  {
    get: (_, key) => palettes[scheme][key],
    has: (_, key) => key in palettes[scheme],
    ownKeys: () => Reflect.ownKeys(palettes[scheme]),
    getOwnPropertyDescriptor: (_, key) => ({
      value: palettes[scheme][key],
      enumerable: true,
      configurable: true,
    }),
  },
)

// themed() の中身を、いまの組のふつうのオブジェクトとして取り出す（ネイティブに渡すとき用）
const CURRENT = Symbol('themed.current')
export const resolveThemed = (t) => t[CURRENT]

// 文字の大きさ（fontSize）があって色がないものには、その組の文字色を足す。
// 色を書かずに既定の黒に頼っていた見出しが、ダークで黒地に黒にならないように
function withTextColor(sheet, palette) {
  if (!sheet || typeof sheet !== 'object') return sheet
  const out = {}
  for (const [name, style] of Object.entries(sheet)) {
    out[name] =
      style &&
      typeof style === 'object' &&
      !Array.isArray(style) &&
      style.color == null &&
      'fontSize' in style // fontWeight だけの入れ子の文字は、親の色を受け継がせる
        ? { ...style, color: palette.black }
        : style
  }
  return out
}

// make(colors) → StyleSheet。組ごとに 1 回だけ作る
export function themed(make) {
  const cache = {}
  const current = () => {
    if (!cache[scheme]) cache[scheme] = withTextColor(make(palettes[scheme]), palettes[scheme])
    return cache[scheme]
  }
  return new Proxy(
    {},
    {
      get: (_, key) => (key === CURRENT ? current() : current()[key]),
      has: (_, key) => key in current(),
      ownKeys: () => Reflect.ownKeys(current()),
      getOwnPropertyDescriptor: (_, key) => ({
        value: current()[key],
        enumerable: true,
        configurable: true,
      }),
    },
  )
}

export { colors }
