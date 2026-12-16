// 色。ライトとダークの 2 組を持ち、`colors` はいまの組を指す（読むたびに切り替わる）。
// 画面の見た目は themed() で作る。組ごとに 1 回だけ StyleSheet を作り、いまの組のものを返す。
// 組を替えたら（setColorScheme）、App の下を作り直して読み直させる（src/theme/ThemeProvider.js）。
//
// 名前は昔のまま（white、black など）。意味で読むこと:
//   black: 文字 / white: 色の付いたボタンの上の文字やアイコン（ダークでも白）
//   surface: 画面やカードの地 / background: 画面の地（surface と同じかやや暗い）
//   darkPurple: 主ボタンの地 / accentText: 強調の文字やアイコン（リンク、選んだもの）
//   grayPrimary: 薄い文字（これより薄い灰色は読みにくいので文字に使わない）/ graySixth: 薄い地（チップ、見出しの帯）/ grayFifth、grayFourth: 線
const light = {
  darkPurple: '#231d54',
  purple: '#8100ff',
  lightPurple: '#9388db',
  lightGrayPurple: '#f7f7fb',
  pink: '#ff3d69',
  gray: '#797777',
  black: '#000000',
  white: '#ffffff',
  bluePrimary: '#006EE7',
  blueSecondary: '#024895',
  yellowPrimary: '#FFFF00',
  yellowSecondary: '#F8DC00',
  grayPrimary: '#6E6E6E',
  graySecondary: '#959595',
  grayThird: '#A6A6A6',
  grayFourth: '#B2B2B2',
  grayFifth: '#E5E5E5',
  graySixth: '#F2F2F2',
  redPrimary: '#FF0000',
  redSecondary: '#FF4444',
  loadingSpinnerColor: 'rgba(0,0,0,0.5)',
  surface: '#ffffff',
  background: '#ffffff',
  accentText: '#231d54',
  success: '#2e7d32',
  // Apple 風の画面（いまは「訳す」）。地の上に、白いまとまりを並べる
  iosGround: '#f2f2f7',
  iosCell: '#ffffff',
  iosFill: 'rgba(120,120,128,0.12)',
  iosSeparator: 'rgba(60,60,67,0.29)',
  iosLabel2: 'rgba(60,60,67,0.73)',
  iosBlue: '#007aff',
  iosRed: '#ff3b30',
}

const dark = {
  darkPurple: '#4b3fb3',
  purple: '#a66bff',
  lightPurple: '#a99ff0',
  lightGrayPurple: '#1f1c2e',
  pink: '#ff5c80',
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
  grayFourth: '#545458',
  grayFifth: '#3a3a3c',
  graySixth: '#2c2c2e',
  redPrimary: '#ff453a',
  redSecondary: '#ff6961',
  loadingSpinnerColor: 'rgba(255,255,255,0.5)',
  surface: '#1c1c1e',
  background: '#000000',
  accentText: '#b9aff5',
  success: '#66bb6a',
  // Apple 風の画面（いまは「訳す」）。地の上に、白いまとまりを並べる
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
