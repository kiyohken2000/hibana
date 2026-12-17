// ダウンロードの前に、ライセンスへの同意をもらう（カタログの licenseAction: 'accept' のモデル）。
// PLaMo コミュニティライセンスは、モデルを受け取る人にライセンスのコピーを渡し、守ってもらうことを求める（第 4 条第 1 項）。
// 同意はライセンスごとに端末に覚え、2 回目からは聞かない。
import { Alert, Linking } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import i18n from '../i18n'

const KEY = '@hibana_license_agreed_v1'

export const needsAgreement = (model) => model?.licenseAction === 'accept'

async function agreedSet() {
  try {
    return new Set(JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]'))
  } catch {
    return new Set()
  }
}

// ライセンスの名前と改定日（licenseVersion）が同じなら、前の同意を使う
const agreementId = (model) => `${model.license}@${model.licenseVersion ?? ''}`

export async function hasAgreed(model) {
  if (!needsAgreement(model)) return true
  return (await agreedSet()).has(agreementId(model))
}

async function remember(model) {
  const set = await agreedSet()
  set.add(agreementId(model))
  await AsyncStorage.setItem(KEY, JSON.stringify([...set])).catch(() => {})
}

// licenseUrl と licenseName は { ja, en } か文字列
const localized = (v, language) => (!v || typeof v === 'string' ? v ?? null : v[language] ?? v.en ?? null)
export const licenseUrlOf = (model, language) => localized(model?.licenseUrl, language)
export const licenseNameOf = (model, language) => localized(model?.licenseName, language) ?? model?.license

// 同意が要らないか、もう同意済みか、いま同意したら true
export async function ensureAgreement(model) {
  if (await hasAgreed(model)) return true
  const t = i18n.t.bind(i18n)
  const agreed = await new Promise((resolve) => {
    Alert.alert(
      t('license.title', { name: model.displayName }),
      t('license.body', { license: licenseNameOf(model, i18n.language) }),
      [
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        {
          text: t('license.read'),
          onPress: () => {
            const url = licenseUrlOf(model, i18n.language)
            if (url) Linking.openURL(url).catch(() => {})
            resolve(false)
          },
        },
        { text: t('license.agree'), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    )
  })
  if (agreed) await remember(model)
  return agreed
}
