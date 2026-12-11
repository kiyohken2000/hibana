// RevenueCat。アプリ内課金は使わず、起動時に初期化するだけ（ユーザー数を数えるため。Ember と同じ）。
// - キーは Public SDK key（appl_ / goog_）。コードには書かず、.env.local と EAS の環境変数に置く
// - キーがないとき（ローカルで .env.local がないなど）は何もしない
// - ユーザー ID は RevenueCat が作る匿名の ID のまま。名前やメールは渡さない
import { Platform } from 'react-native'
import Purchases, { LOG_LEVEL } from 'react-native-purchases'

const API_KEY = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
})

let configured = false

export default function initRevenueCat() {
  if (configured || !API_KEY) return
  configured = true
  try {
    Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.WARN : LOG_LEVEL.ERROR)
    // No offerings are set up (no in-app purchases), so the SDK logs a
    // harmless "Error fetching offerings". Keep it out of the red LogBox.
    Purchases.setLogHandler((_level, message) => {
      if (__DEV__) console.log(`[RevenueCat] ${message}`)
    })
    Purchases.configure({ apiKey: API_KEY })
  } catch (e) {
    console.warn(`[revenuecat] configure failed: ${e?.message ?? e}`)
  }
}
