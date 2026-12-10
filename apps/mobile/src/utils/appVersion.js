// 画面に出すバージョン。Ember（kiyohken2000/5ch-browser-template）の lib/appVersion.js と同じ決まり。
//
//   ストアリリース: 1.0.X（app.config.js の version。リリースごとに X を上げる）
//   OTA 更新:       1.0.X.Y（下の OTA_REVISION の y を上げてから配信する）
//
// App Store のバージョンは数字 3 つまでなので、Y はネイティブ側に持たせられない。
// runtimeVersion は version に従うので、OTA は同じ 1.0.X にだけ届く。
// base が今の version と違えば Y は無視する（X を上げたときに Y を戻し忘れても、古い Y が付かない）。
import Constants from 'expo-constants'

export const OTA_REVISION = { base: '1.0.0', y: 0 }

export function displayVersion(version, revision = OTA_REVISION) {
  if (!version) return '?'
  return revision.y > 0 && revision.base === version
    ? `${version}.${revision.y}`
    : version
}

export const APP_VERSION = displayVersion(Constants?.expoConfig?.version)
