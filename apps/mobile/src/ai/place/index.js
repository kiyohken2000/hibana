// 現在地、天気、近くの名所。モデルに渡す「いまどこで、どんな天気か」を作る。
// - 位置そのものは端末で取る（expo-location）
// - 住所への変換は OS の機能（iOS は Apple のサーバー）、天気は MET Norway、近くの名所は Wikipedia に問い合わせる。
//   ここで座標が端末の外に出るので、画面ではそれを示す。
// - 位置の許可は、設定画面のボタンを押したときだけ求める（requestLocation）。それまでは位置を使わず、天気や近くの見本も出さない。
// - 話す・なんでもでは、天気や近くのことを聞かれたときだけ取る（placeNeeds）。常に取ったり画面に出したりはしない。
// - これ何？では、利用者が 📍 をオンにしたときだけ使う（usePlaceSetting）。
import * as Location from 'expo-location'
import * as Application from 'expo-application'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'

// これ何？の 📍（撮った場所を使う）の設定
const KEY = '@hibana_vision_place_v1'
const USER_AGENT = `Hibana/${
  Application.nativeApplicationVersion ?? '1.0'
} (https://github.com/kiyohken2000/hibana)`
const HERE_TTL = 10 * 60 * 1000
const WEATHER_TTL = 30 * 60 * 1000

// ---- 位置の許可（設定画面のボタンからだけ求める） ----
// status: 'unknown'（まだ調べていない）| 'undetermined'（まだ聞いていない）| 'granted' | 'denied'
let permStatus = 'unknown'
let canAskAgain = true
const permListeners = new Set()

function setPerm(p) {
  permStatus = p.granted
    ? 'granted'
    : p.status === 'undetermined'
    ? 'undetermined'
    : 'denied'
  canAskAgain = p.canAskAgain !== false
  permListeners.forEach((l) => l({ status: permStatus, canAskAgain }))
  return permStatus
}

// 尋ねずに今の状態だけ見る。iOS の設定アプリで変えられることもあるので、毎回見る
export async function checkLocation() {
  try {
    return setPerm(await Location.getForegroundPermissionsAsync())
  } catch {
    return permStatus
  }
}

export const locationAllowed = async () => (await checkLocation()) === 'granted'

// 許可のダイアログを出す。設定画面のボタンからだけ呼ぶ
export async function requestLocation() {
  return setPerm(await Location.requestForegroundPermissionsAsync())
}

// { status, canAskAgain }。アプリに戻ってきたときにも見直す（設定アプリで変えたとき）
export function useLocationPermission() {
  const [perm, setPermState] = useState({ status: permStatus, canAskAgain })
  useEffect(() => {
    permListeners.add(setPermState)
    checkLocation()
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') checkLocation()
    })
    return () => {
      permListeners.delete(setPermState)
      sub.remove()
    }
  }, [])
  return perm
}

// ---- 使うかどうか（画面をまたいで同じ値） ----
let enabled = null
const listeners = new Set()

async function loadEnabled() {
  if (enabled !== null) return enabled
  try {
    enabled = (await AsyncStorage.getItem(KEY)) === '1'
  } catch {
    enabled = false
  }
  return enabled
}

export function usePlaceSetting() {
  const [on, setOn] = useState(enabled ?? false)
  useEffect(() => {
    let alive = true
    loadEnabled().then((v) => alive && setOn(v))
    listeners.add(setOn)
    return () => {
      alive = false
      listeners.delete(setOn)
    }
  }, [])
  // オンにできるのは、設定画面で位置を許可したあとだけ。許可がなければ false を返してオフのまま
  const set = useCallback(async (next) => {
    if (next && !(await locationAllowed())) return false
    enabled = next
    listeners.forEach((l) => l(next))
    AsyncStorage.setItem(KEY, next ? '1' : '0').catch(() => {})
    return true
  }, [])
  return [on, set]
}

// ---- 現在地 ----
let hereCache = null // { at, value }

const areaName = (a, lang) => {
  if (!a) return null
  // 日本の住所は region（都道府県）、city（市区町村）、district（町名）の順に大きい
  const parts = [a.region, a.city ?? a.subregion, a.district].filter(Boolean)
  const unique = parts.filter((p, i) => parts.indexOf(p) === i)
  if (!unique.length) return a.name ?? a.country ?? null
  return lang === 'ja' ? unique.join('') : unique.reverse().join(', ')
}

async function addressOf(coords, lang) {
  try {
    const [a] = await Location.reverseGeocodeAsync(coords)
    return {
      area: areaName(a, lang),
      country: a?.country ?? null,
      countryCode: a?.isoCountryCode ?? null,
    }
  } catch {
    return { area: null, country: null, countryCode: null }
  }
}

// { latitude, longitude, area, country, countryCode }。許可がなければ例外（ここでは許可を求めない）
export async function getHere({ lang = 'ja' } = {}) {
  if (!(await locationAllowed()))
    throw new Error('Location permission was not granted.')
  if (
    hereCache &&
    Date.now() - hereCache.at < HERE_TTL &&
    hereCache.lang === lang
  ) {
    return hereCache.value
  }
  const pos =
    (await Location.getLastKnownPositionAsync({ maxAge: HERE_TTL }).catch(
      () => null,
    )) ??
    (await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    }))
  const coords = {
    latitude: pos.coords.latitude,
    longitude: pos.coords.longitude,
  }
  const value = { ...coords, ...(await addressOf(coords, lang)) }
  hereCache = { at: Date.now(), lang, value }
  return value
}

// 地名から座標（天気の道具で「大阪の天気」のように聞かれたとき）
export async function findPlace(name, { lang = 'ja' } = {}) {
  const [hit] = await Location.geocodeAsync(name)
  if (!hit) return null
  const coords = { latitude: hit.latitude, longitude: hit.longitude }
  const addr = await addressOf(coords, lang)
  return { ...coords, ...addr, area: addr.area ?? name }
}

// ---- 天気（MET Norway。鍵なしで使え、商用も可。CC BY 4.0 なので出典を出す） ----
export const WEATHER_CREDIT = 'MET Norway'
const weatherCache = new Map()

const SKY = {
  ja: {
    thunder: '雷雨',
    snow: '雪',
    sleet: 'みぞれ',
    heavyrain: '大雨',
    lightrain: '小雨',
    showers: 'にわか雨',
    rain: '雨',
    fog: '霧',
    partlycloudy: '晴れ時々くもり',
    cloudy: 'くもり',
    fair: 'おおむね晴れ',
    clearsky: '晴れ',
  },
  en: {
    thunder: 'thunderstorms',
    snow: 'snow',
    sleet: 'sleet',
    heavyrain: 'heavy rain',
    lightrain: 'light rain',
    showers: 'showers',
    rain: 'rain',
    fog: 'fog',
    partlycloudy: 'partly cloudy',
    cloudy: 'cloudy',
    fair: 'mostly clear',
    clearsky: 'clear',
  },
}

// MET Norway の symbol_code（lightrainshowers_day など）を短い言葉に
export function skyText(code, lang = 'ja') {
  const words = SKY[lang] ?? SKY.en
  const c = String(code ?? '').replace(/_(day|night|polartwilight)$/, '')
  if (!c) return null
  if (c.includes('thunder')) return words.thunder
  if (c.includes('snow')) return words.snow
  if (c.includes('sleet')) return words.sleet
  if (c.includes('showers')) return words.showers
  if (c.startsWith('heavyrain')) return words.heavyrain
  if (c.startsWith('lightrain')) return words.lightrain
  if (c.includes('rain')) return words.rain
  return words[c] ?? c
}

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

// timeseries から、いまの様子と今日・明日の最高最低、雨の量をまとめる
export function summarizeForecast(series, lang = 'ja', now = new Date()) {
  const first = series?.[0]?.data
  if (!first) return null
  const today = dayKey(now)
  const tomorrowDate = new Date(now)
  tomorrowDate.setDate(now.getDate() + 1)
  const tomorrow = dayKey(tomorrowDate)
  const days = {}
  for (const s of series) {
    const d = new Date(s.time)
    const k = dayKey(d)
    if (k !== today && k !== tomorrow) continue
    const temp = s.data?.instant?.details?.air_temperature
    const day = (days[k] ??= {
      min: Infinity,
      max: -Infinity,
      rain: 0,
      codes: {},
    })
    if (typeof temp === 'number') {
      day.min = Math.min(day.min, temp)
      day.max = Math.max(day.max, temp)
    }
    const next1 = s.data?.next_1_hours
    if (next1) {
      day.rain += next1.details?.precipitation_amount ?? 0
      // 昼間（9〜18 時）の空模様のうち一番多いものを、その日の天気にする
      const h = d.getHours()
      if (h >= 9 && h <= 18 && next1.summary?.symbol_code) {
        const sky = skyText(next1.summary.symbol_code, lang)
        day.codes[sky] = (day.codes[sky] ?? 0) + 1
      }
    }
  }
  const dayOut = (k) => {
    const d = days[k]
    if (!d || d.min === Infinity) return null
    const sky =
      Object.entries(d.codes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    return {
      sky,
      min: Math.round(d.min),
      max: Math.round(d.max),
      rainMm: Math.round(d.rain * 10) / 10,
    }
  }
  const nowSky =
    first.next_1_hours?.summary?.symbol_code ??
    first.next_6_hours?.summary?.symbol_code
  return {
    now: {
      sky: skyText(nowSky, lang),
      temp: Math.round(first.instant?.details?.air_temperature ?? NaN),
      wind: first.instant?.details?.wind_speed ?? null,
      humidity: first.instant?.details?.relative_humidity ?? null,
    },
    today: dayOut(today),
    tomorrow: dayOut(tomorrow),
  }
}

export async function getWeather(
  { latitude, longitude },
  { lang = 'ja' } = {},
) {
  // MET Norway は小数 4 桁までを求めている（それ以上はキャッシュが効かず断られることがある）
  const lat = latitude.toFixed(4)
  const lon = longitude.toFixed(4)
  const key = `${lat},${lon},${lang}`
  const hit = weatherCache.get(key)
  if (hit && Date.now() - hit.at < WEATHER_TTL) return hit.value
  const res = await fetch(
    `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lon}`,
    { headers: { 'User-Agent': USER_AGENT } },
  )
  if (!res.ok) throw new Error(`MET Norway ${res.status}`)
  const json = await res.json()
  const value = summarizeForecast(json?.properties?.timeseries, lang)
  if (!value) throw new Error('No forecast.')
  weatherCache.set(key, { at: Date.now(), value })
  return value
}

// 画面に出す一行（例: 12℃ 晴れ）
export const weatherShort = (w) =>
  w?.now
    ? [Number.isFinite(w.now.temp) ? `${w.now.temp}℃` : null, w.now.sky]
        .filter(Boolean)
        .join(' ')
    : ''

// 傘が要るか。1 mm 未満の雨は「要らない」とみなす
const RAINY = /rain|showers|sleet|snow|thunder|雨|雪|みぞれ/
const needsUmbrella = (d) => !!d && (d.rainMm >= 1 || RAINY.test(d.sky ?? ''))

// モデルに読ませる天気の文（英語のほうが小さいモデルでも読み違えにくい）。
// 小さいモデルは数字から結論を出すのが苦手なので、傘が要るかは先に決めて書いておく
export function weatherText(w, area) {
  if (!w) return ''
  const umbrella = (label, d) =>
    d
      ? `- Umbrella ${label}: ${
          needsUmbrella(d)
            ? 'yes, rain is expected'
            : 'not needed, no rain expected'
        }`
      : null
  const day = (label, d) =>
    d
      ? `${label}: ${d.sky ?? 'unknown'}, ${d.min}°C to ${d.max}°C, rain ${
          d.rainMm
        } mm`
      : null
  return [
    area
      ? `Weather in ${area} (forecast by ${WEATHER_CREDIT}):`
      : `Weather (forecast by ${WEATHER_CREDIT}):`,
    `- Now: ${w.now.sky ?? 'unknown'}, ${w.now.temp}°C${
      w.now.wind != null ? `, wind ${w.now.wind} m/s` : ''
    }`,
    day('- Rest of today', w.today),
    day('- Tomorrow', w.tomorrow),
    umbrella('today', w.today),
    umbrella('tomorrow', w.tomorrow),
  ]
    .filter(Boolean)
    .join('\n')
}

// ---- 近くの名所（Wikipedia の位置検索） ----
// Android はおおよその位置（誤差 2〜3 km）しか取らないので、半径は 3 km
export async function nearbyPlaces(
  { latitude, longitude },
  { lang = 'ja', radius = 3000, limit = 8 } = {},
) {
  const q = new URLSearchParams({
    action: 'query',
    list: 'geosearch',
    gscoord: `${latitude.toFixed(5)}|${longitude.toFixed(5)}`,
    gsradius: String(radius),
    gslimit: String(limit),
    format: 'json',
    formatversion: '2',
  })
  const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${q}`, {
    headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT },
  })
  if (!res.ok) throw new Error(`Wikipedia ${res.status}`)
  const json = await res.json()
  return (json?.query?.geosearch ?? []).map((p) => ({
    title: p.title,
    meters: Math.round(p.dist),
    // 地図に出すときに使う（モデルには渡さない）
    lat: p.lat,
    lon: p.lon,
    url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title)}`,
  }))
}

// ---- 会話のモデルに渡す「いま・ここ」 ----
export function localTimeText(lang = 'ja', now = new Date()) {
  return now.toLocaleString(lang === 'ja' ? 'ja-JP' : 'en-US', {
    dateStyle: 'full',
    timeStyle: 'short',
  })
}

// 返事に現在地や天気が要る質問か。要らなければ null（位置は取らない）
const WEATHER_WORDS =
  /天気|天候|予報|傘|雨|雪|気温|暑い|暑く|寒い|寒く|服装|何を着|上着|晴れ|曇|くもり|weather|forecast|umbrella|rain|snow|temperature|\bwear\b|jacket|\bcold\b|\bhot\b|sunny/i
const PLACE_WORDS =
  /近く|周辺|この辺|このあたり|この近所|近所|現在地|今いる|いまいる|ここはどこ|地元|nearby|near me|near here|around here|where am i|this area/i

export function placeNeeds(text) {
  const s = String(text ?? '')
  const weather = WEATHER_WORDS.test(s)
  const place = PLACE_WORDS.test(s)
  return weather || place ? { weather, place } : null
}

// { here, weather, nearby, system }。天気や名所が取れなくても、場所と時刻だけで返す
// nearby: 近くの名所（Wikipedia の位置検索）も取る。小さいモデルが存在しない場所を作らないように、実在の一覧を渡す
export async function getContext({
  lang = 'ja',
  weather: wantWeather = true,
  nearby: wantNearby = false,
} = {}) {
  const here = await getHere({ lang })
  const [weather, nearby] = await Promise.all([
    wantWeather
      ? getWeather(here, { lang }).catch((e) => {
          console.warn('[place] weather:', e?.message ?? e)
          return null
        })
      : null,
    wantNearby
      ? nearbyPlaces(here, { lang }).catch((e) => {
          console.warn('[place] nearby:', e?.message ?? e)
          return null
        })
      : null,
  ])
  const nearbyText = nearby?.length
    ? [
        'Places near the user, from Wikipedia (distance from the user):',
        ...nearby.map((p) => `- ${p.title} (${p.meters} m)`),
        'For questions about places nearby, pick only from this list. Never name places that are not in it.',
      ].join('\n')
    : nearby
    ? 'Wikipedia lists no places within 3 km of the user. Say so if asked about places nearby.'
    : null
  const system = [
    'Facts about the user right now (use them only when the question needs them):',
    `- Local date and time: ${localTimeText(lang)}`,
    here.area
      ? `- The user is in ${here.area}${
          here.country ? `, ${here.country}` : ''
        }.`
      : null,
    weather ? weatherText(weather) : null,
    // 取れなかったときに、モデルが天気や場所を作らないように
    wantWeather && !weather
      ? '- The weather could not be fetched. If asked about it, say so. Do not guess.'
      : null,
    wantNearby && !nearby
      ? '- Places nearby could not be looked up. If asked about them, say so. Do not name any.'
      : null,
    nearbyText,
    // 英語の指示に引かれて別の言語で答えたり、データを丸ごと書き写したりしないように
    'Do not copy this list into your answer. Answer the question in a few natural sentences.',
    lang === 'ja'
      ? 'Always reply in Japanese (日本語で答える).'
      : 'Always reply in English.',
  ]
    .filter(Boolean)
    .join('\n')
  return { here, weather, nearby, system }
}

// 質問に要るときだけ現在地（と天気）を取る。要らなければ null、取れなければ { error }
// nearby が true なら、近くのことを聞かれたときに名所の一覧も取る（なんでもだけ。話すでは使わない）
export async function contextFor(text, { lang = 'ja', nearby = false } = {}) {
  const needs = placeNeeds(text)
  if (!needs) return null
  // 設定で位置を許可していなければ、調べずに「オフ」とだけ返す
  if (!(await locationAllowed())) return { error: 'off', off: true, needs }
  try {
    const c = await getContext({
      lang,
      weather: needs.weather,
      nearby: nearby && needs.place,
    })
    return { ...c, needs }
  } catch (e) {
    return { error: e?.message ?? String(e), needs }
  }
}
