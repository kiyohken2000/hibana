// 設定 → オープンソースのライセンス。アプリに入っているパッケージと、そのライセンスの本文。
// 一覧は scripts/build-licenses.mjs が作る src/licenses.json。大きいので、この画面を開いたときに読む。
// モデルのライセンスは、モデルの一覧（各モデルの行）に出している。
import React, { useMemo, useState } from 'react'
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { themed } from '../../theme'

let cache = null
const load = () => {
  // eslint-disable-next-line global-require
  if (!cache) cache = require('../../licenses.json')
  return cache
}

function Item({ item, texts, open, onToggle, t }) {
  const text = item.text == null ? null : texts[item.text]
  return (
    <View style={styles.item}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <Text style={styles.name}>
          {item.name}
          {!!item.version && <Text style={styles.version}> {item.version}</Text>}
        </Text>
        <Text style={styles.license}>{item.license ?? t('settings.licenses.unknown')}</Text>
      </Pressable>
      {open && (
        <Text style={styles.text} selectable>
          {text ?? t('settings.licenses.noText', { license: item.license ?? '?' })}
          {item.homepage ? `\n\n${item.homepage}` : ''}
        </Text>
      )}
    </View>
  )
}

export default function Licenses() {
  const { t } = useTranslation()
  const { packages, texts } = useMemo(load, [])
  const [openKey, setOpenKey] = useState(null)
  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.content}
      data={packages}
      keyExtractor={(p) => `${p.name}@${p.version}`}
      initialNumToRender={30}
      ListHeaderComponent={
        <Text style={styles.lead}>{t('settings.licenses.lead', { count: packages.length })}</Text>
      }
      renderItem={({ item }) => {
        const key = `${item.name}@${item.version}`
        return (
          <Item
            item={item}
            texts={texts}
            open={openKey === key}
            onToggle={() => setOpenKey(openKey === key ? null : key)}
            t={t}
          />
        )
      }}
    />
  )
}

const styles = themed((colors) => StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: 40 },
  lead: { fontSize: 13, color: colors.grayPrimary, padding: 16, lineHeight: 18 },
  item: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.grayFifth,
  },
  head: { paddingHorizontal: 16, paddingVertical: 12 },
  pressed: { opacity: 0.6 },
  name: { fontSize: 15, color: colors.black },
  version: { fontSize: 13, color: colors.grayPrimary },
  license: { fontSize: 13, color: colors.grayPrimary, marginTop: 2 },
  text: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.grayPrimary,
    paddingHorizontal: 16,
    paddingBottom: 14,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
}))
