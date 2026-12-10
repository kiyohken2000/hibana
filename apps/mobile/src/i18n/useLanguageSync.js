import { useEffect } from 'react'
import { useLocales } from 'expo-localization'
import i18n, { pickLanguage } from './index'

// アプリの外で端末の言語を変えて戻ってきたときに、UI の言語を追いつかせる。
export default function useLanguageSync() {
  const locales = useLocales()
  useEffect(() => {
    const next = pickLanguage(locales)
    if (i18n.language !== next) i18n.changeLanguage(next)
  }, [locales])
}
