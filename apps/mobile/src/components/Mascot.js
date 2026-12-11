// マスコット「にもにゃん」。作者本人のキャラクターで、Priveat と同じもの。
// 元は JPEG 連番を埋め込んだ Lottie（21 種で 91MB）。背景が白いまま使えるものを
// 256px のアニメーション WebP（16 種で約 7MB）にして expo-image で再生する。
// - 外したもの: 0001、0003、0004（すぐ背景が黒になる）、0007、0011（ビール）
// - 途中で背景が変わるもの（0006、0009、0013、0014、0018、0019、0021）は
//   白い間のコマだけを行って戻る形でつないだ
// 場面（mood）ごとに数種類あり、出るたびにランダムで 1 つ選ぶ。
// 設定でオフにすると何も描かない（useMascotSetting）。
import React, { useEffect, useState } from 'react'
import { StyleSheet } from 'react-native'
import { Image } from 'expo-image'
import AsyncStorage from '@react-native-async-storage/async-storage'

const N = {
  '0002': require('../../assets/mascot/nimonyan0002.webp'), // 鍋を食べてにっこり
  '0005': require('../../assets/mascot/nimonyan0005.webp'), // ほほえむ
  '0006': require('../../assets/mascot/nimonyan0006.webp'), // 喜ぶ
  '0008': require('../../assets/mascot/nimonyan0008.webp'), // スマホを見てむっとする
  '0009': require('../../assets/mascot/nimonyan0009.webp'), // 立って待つ
  '0010': require('../../assets/mascot/nimonyan0010.webp'), // 両手を上げて喜ぶ
  '0012': require('../../assets/mascot/nimonyan0012.webp'), // あわてる
  '0013': require('../../assets/mascot/nimonyan0013.webp'), // ⚠️
  '0014': require('../../assets/mascot/nimonyan0014.webp'), // ？と首をかしげる
  '0015': require('../../assets/mascot/nimonyan0015.webp'), // すねる
  '0016': require('../../assets/mascot/nimonyan0016.webp'), // 猫を抱く
  '0017': require('../../assets/mascot/nimonyan0017.webp'), // ギターを弾く
  '0018': require('../../assets/mascot/nimonyan0018.webp'), // ヘルメットとスパナ
  '0019': require('../../assets/mascot/nimonyan0019.webp'), // 驚く
  '0020': require('../../assets/mascot/nimonyan0020.webp'), // 飲み物を飲んで待つ
  '0021': require('../../assets/mascot/nimonyan0021.webp'), // 🚫
}

const MOODS = {
  hello: ['0005', '0017', '0009', '0002'], // 待ち受け
  wait: ['0020', '0016', '0015', '0008', '0014'], // 読み込み、考え中
  work: ['0018', '0008'], // ダウンロード
  done: ['0010', '0006', '0017'], // 終わった
  error: ['0012', '0013', '0021', '0019'], // うまくいかなかった
}

const pick = (mood) => {
  const list = MOODS[mood] ?? MOODS.hello
  return N[list[Math.floor(Math.random() * list.length)]]
}

// ---- 出すかどうか（画面をまたいで同じ値。既定は出す） ----
const KEY = '@hibana_mascot_v1'
let enabled = null
const listeners = new Set()

async function loadEnabled() {
  if (enabled !== null) return enabled
  try {
    enabled = (await AsyncStorage.getItem(KEY)) !== '0'
  } catch {
    enabled = true
  }
  return enabled
}

export function useMascotSetting() {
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
  const set = (next) => {
    enabled = next
    listeners.forEach((l) => l(next))
    AsyncStorage.setItem(KEY, next ? '1' : '0').catch(() => {})
  }
  return [on, set]
}

export default function Mascot({ mood = 'hello', size = 96, animate = true, style, testID }) {
  const [on] = useMascotSetting()
  // 同じ場面のあいだは同じ子のまま（描き直しで入れ替わらない）
  const [shown, setShown] = useState(() => ({ mood, source: pick(mood) }))
  if (shown.mood !== mood) setShown({ mood, source: pick(mood) })
  const { source } = shown
  if (!on) return null
  return (
    <Image
      testID={testID ?? `mascot-${mood}`}
      source={source}
      style={[styles.image, { width: size, height: size, borderRadius: size * 0.22 }, style]}
      contentFit="cover"
      autoplay={animate}
      accessible={false}
    />
  )
}

const styles = StyleSheet.create({
  image: { backgroundColor: '#fff' },
})
