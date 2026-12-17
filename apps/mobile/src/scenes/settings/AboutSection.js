// 設定の「このアプリについて」。Ember の設定画面（アイコン、名前、バージョン、公式サイトの行）を下敷きにした。
import React from 'react'
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { APP_VERSION } from '../../utils/appVersion'
import { LANDING_PAGE_URL } from '../../utils/links'

const ICON = require('../../../assets/images/icon/hibana-icon-ios-1024.png')

const hostOf = (url) => url.replace(/^https?:\/\//, '')

function open(url) {
  Linking.openURL(url).catch((e) =>
    console.warn(`[settings] cannot open ${url}: ${e?.message ?? e}`),
  )
}

function LinkRow({ label, url }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => open(url)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.link} numberOfLines={1}>
        {hostOf(url)}
      </Text>
    </Pressable>
  )
}

export default function AboutSection() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{t('settings.about.title')}</Text>
      <View style={styles.card}>
        <View style={styles.about}>
          <Image
            source={ICON}
            style={styles.icon}
            accessibilityLabel={t('settings.about.iconLabel')}
          />
          <View style={styles.aboutText}>
            <Text style={styles.name}>Hibana</Text>
            <Text style={styles.hint}>
              {t('settings.about.version', { version: APP_VERSION })}
            </Text>
            <Text style={styles.hint}>{t('settings.about.tagline')}</Text>
          </View>
        </View>
        <LinkRow label={t('settings.about.website')} url={LANDING_PAGE_URL} />
        <LinkRow label={t('settings.about.privacy')} url={`${LANDING_PAGE_URL}/privacy`} />
        <LinkRow label={t('settings.about.terms')} url={`${LANDING_PAGE_URL}/terms`} />
        <Pressable
          testID="settings-licenses"
          accessibilityRole="button"
          onPress={() => navigation.navigate('Licenses')}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Text style={styles.label}>{t('settings.about.licenses')}</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  section: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: {
    fontSize: 13,
    color: colors.grayPrimary,
    marginBottom: 8,
    marginLeft: 16,
  },
  card: {
    backgroundColor: colors.graySixth,
    borderRadius: 22,
    overflow: 'hidden',
  },
  about: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  icon: { width: 56, height: 56, borderRadius: 13 },
  aboutText: { flex: 1 },
  name: { fontSize: 17, fontWeight: '700', color: colors.black },
  hint: { fontSize: 13, color: colors.grayPrimary, marginTop: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.grayFifth,
  },
  pressed: { opacity: 0.6 },
  label: { fontSize: 17, color: colors.black },
  link: { fontSize: 13, color: colors.bluePrimary, flexShrink: 1 },
  chevron: { fontSize: 20, color: colors.grayThird },
}))
