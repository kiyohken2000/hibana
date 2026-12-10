// UI の言語。端末の言語に合わせ、辞書にない言語では英語を出す。
// アプリ内に切り替えは置かない（端末の設定、iOS のアプリ別言語に任せる）。
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { getLocales } from 'expo-localization'
import en from './locales/en'
import ja from './locales/ja'

export const SUPPORTED_LANGUAGES = ['en', 'ja']
export const FALLBACK_LANGUAGE = 'en'

// 端末の優先言語の並びから、辞書にある最初の言語を選ぶ。
export const pickLanguage = (locales = getLocales()) => {
  const match = locales
    .map((locale) => locale.languageCode)
    .find((code) => SUPPORTED_LANGUAGES.includes(code))
  return match || FALLBACK_LANGUAGE
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ja: { translation: ja },
  },
  lng: pickLanguage(),
  fallbackLng: FALLBACK_LANGUAGE,
  supportedLngs: SUPPORTED_LANGUAGES,
  interpolation: { escapeValue: false },
  returnNull: false,
})

export default i18n
