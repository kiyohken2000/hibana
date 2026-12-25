// Hibana の Expo 設定。
// 秘密（API キーなど）はここに書かない。EAS の環境変数か Cloudflare の secrets に置く。

const fs = require('fs')
const path = require('path')
const { withDangerousMod, withEntitlementsPlist } = require('expo/config-plugins')
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode')
const en = require('./locales/en.json')

// expo-notifications は入れただけで aps-environment を足す。使うまでは外す。
const withoutPushEntitlement = (config) =>
  withEntitlementsPlist(config, (c) => {
    delete c.modResults['aps-environment']
    return c
  })

// onnxruntime-react-native が頼る onnxruntime-c pod を、NuGet から取り出したローカルのものに差し替える
// （本来の取得先 download.onnxruntime.ai が使えないため。vendor/onnxruntime-c を参照）
const withLocalOnnxruntime = (config) =>
  withDangerousMod(config, [
    'ios',
    (c) => {
      const podfile = path.join(c.modRequest.platformProjectRoot, 'Podfile')
      const src = fs.readFileSync(podfile, 'utf8')
      const { contents } = mergeContents({
        src,
        newSrc: "  pod 'onnxruntime-c', :path => '../vendor/onnxruntime-c'",
        tag: 'hibana-onnxruntime-c',
        anchor: /^target.+do$/,
        offset: 1,
        comment: '  #',
      })
      fs.writeFileSync(podfile, contents)
      return c
    },
  ])

const BUNDLE_ID = 'net.votepurchase.hibana'
const BACKGROUND = '#000624'
const EAS_PROJECT_ID = 'f8ad415f-4055-462e-9694-6cc0fc252966'

module.exports = ({ config }) => ({
  ...config,
  name: 'Hibana',
  slug: 'hibana',
  scheme: 'hibana',
  platforms: ['ios', 'android'],
  version: '1.0.5',
  orientation: 'portrait',
  icon: './assets/images/icon/hibana-icon-ios-1024.png',
  userInterfaceStyle: 'automatic',
  runtimeVersion: { policy: 'appVersion' },
  updates: {
    enabled: true,
    fallbackToCacheTimeout: 10000,
    url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
  },
  assetBundlePatterns: ['**/*'],
  locales: {
    en: './locales/en.json',
    ja: './locales/ja.json',
  },
  ios: {
    bundleIdentifier: BUNDLE_ID,
    appleTeamId: 'Z3ZDKS38QH',
    supportsTablet: false,
    icon: {
      light: './assets/images/icon/hibana-icon-ios-1024.png',
      tinted: './assets/images/icon/hibana-icon-ios-tinted-1024.png',
    },
    infoPlist: {
      CFBundleDevelopmentRegion: 'en',
      ITSAppUsesNonExemptEncryption: false,
      // 基準の言語（英語）の文言。日本語は locales/ja.json。
      NSCameraUsageDescription: en.ios.NSCameraUsageDescription,
      NSMicrophoneUsageDescription: en.ios.NSMicrophoneUsageDescription,
      NSPhotoLibraryUsageDescription: en.ios.NSPhotoLibraryUsageDescription,
      NSPhotoLibraryAddUsageDescription:
        en.ios.NSPhotoLibraryAddUsageDescription,
      NSLocationWhenInUseUsageDescription:
        en.ios.NSLocationWhenInUseUsageDescription,
      // なんでもの「スマホ操作」（src/ai/actions）。予定とリマインダーは、確かめてから入れる
      NSCalendarsFullAccessUsageDescription: en.ios.NSCalendarsFullAccessUsageDescription,
      NSCalendarsUsageDescription: en.ios.NSCalendarsUsageDescription,
      NSRemindersFullAccessUsageDescription: en.ios.NSRemindersFullAccessUsageDescription,
      NSRemindersUsageDescription: en.ios.NSRemindersUsageDescription,
    },
    // 大きいモデル（Gemma 4 E4B、irodori-TTS、振り分け役と同時に載せる Gemma 4 E2B）は、
    // 既定のメモリ上限だと iOS に止められる / 読み込みに失敗する。
    // increased-memory-limit は使えるメモリの上限を、extended-virtual-addressing は
    // mmap で大きな GGUF を割り当てるための仮想アドレス空間を広げる。
    entitlements: {
      'com.apple.developer.kernel.increased-memory-limit': true,
      'com.apple.developer.kernel.extended-virtual-addressing': true,
    },
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: {
      foregroundImage:
        './assets/images/icon/hibana-adaptive-foreground-1024.png',
      backgroundColor: BACKGROUND,
      monochromeImage:
        './assets/images/icon/hibana-adaptive-monochrome-1024.png',
    },
    permissions: ['VIBRATE', 'CAMERA', 'RECORD_AUDIO', 'ACCESS_COARSE_LOCATION', 'READ_CALENDAR', 'WRITE_CALENDAR'],
    // background-downloader が足す権限。Android 14 以上では UIDT ジョブ（RUN_USER_INITIATED_JOBS）で
    // ダウンロードし、フォアグラウンド サービスは UIDT が使えないときの予備でしかない。
    // Android 13 以下にはこの権限自体がないので、外しても動きは変わらない。
    // 残すと Play Console でフォアグラウンド サービスの申告（動画つき）を求められる。
    // 正確な位置は使わない（expo-location が足すので止める）。天気と近くの記事はおおよその位置で足り、
    // 残すと Play Console で正確な位置が要る理由の申告を求められる。
    blockedPermissions: [
      'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
      'android.permission.ACCESS_FINE_LOCATION',
    ],
  },
  plugins: [
    'expo-font',
    'expo-asset',
    [
      'expo-splash-screen',
      {
        image: './assets/images/icon/hibana-adaptive-foreground-1024.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: BACKGROUND,
      },
    ],
    [
      'expo-build-properties',
      {
        // react-native-executorch が iOS 17 以上を求める。
        ios: { deploymentTarget: '17.0' },
      },
    ],
    ['expo-localization', { supportedLocales: ['en', 'ja'] }],
    // 答えの下の地図（src/components/ai/PlaceMap.js）。iOS は Apple の地図でキーは要らない。
    // Android は Google の地図で、キーは .env.local と EAS の環境変数（GOOGLE_MAPS_ANDROID_API_KEY）から読む。
    // キーはパッケージ名と署名の SHA-1、Maps SDK for Android だけに制限してある
    [
      'react-native-maps',
      process.env.GOOGLE_MAPS_ANDROID_API_KEY
        ? { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY }
        : {},
    ],
    [
      'expo-calendar',
      {
        calendarPermission: en.ios.NSCalendarsFullAccessUsageDescription,
        remindersPermission: en.ios.NSRemindersFullAccessUsageDescription,
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission: en.ios.NSCameraUsageDescription,
        microphonePermission: en.ios.NSMicrophoneUsageDescription,
      },
    ],
    [
      'expo-audio',
      {
        microphonePermission: en.ios.NSMicrophoneUsageDescription,
        enableBackgroundPlayback: false,
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: en.ios.NSPhotoLibraryUsageDescription,
        cameraPermission: en.ios.NSCameraUsageDescription,
        microphonePermission: en.ios.NSMicrophoneUsageDescription,
      },
    ],
    [
      'expo-media-library',
      {
        photosPermission: en.ios.NSPhotoLibraryUsageDescription,
        savePhotosPermission: en.ios.NSPhotoLibraryAddUsageDescription,
        granularPermissions: [],
      },
    ],
    // 使っている間の位置だけ。常時の位置、動きの検出、一時的な高精度は使わないので説明文を入れない
    [
      'expo-location',
      {
        locationWhenInUsePermission: en.ios.NSLocationWhenInUseUsageDescription,
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
        motionUsagePermission: false,
        locationFullAccuracyPermission: false,
      },
    ],
    'expo-image',
    // Face ID は使わない（汎用の説明文が Info.plist に残らないようにする）
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-sharing',
    'expo-sqlite',
    'expo-video',
    'expo-web-browser',
    // entitlement は自動で足させない（足すときは ios.entitlements に明示する）。
    ['llama.rn', { enableEntitlements: false }],
    '@kesha-antonov/react-native-background-downloader',
    withoutPushEntitlement,
    withLocalOnnxruntime,
    // 入れてあるが、使うときに足すもの:
    // - expo-notifications: aps-environment の entitlement が付く
    // - expo-tracking-transparency: 追跡の説明文が付く（使わないのに入れると審査で問われる）
    // - expo-share-intent: Share Extension のターゲットと App Group が要る
  ],
  extra: {
    ...config.extra,
    eas: { projectId: EAS_PROJECT_ID },
  },
})
