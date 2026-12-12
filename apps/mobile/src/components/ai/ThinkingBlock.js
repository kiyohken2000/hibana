// 考えてから答えたときの思考の部分。たたんでおき、押すと開く。
// live のときは「考えています…」と出し、まだ答えが出ていないことを伝える。
import React, { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'

export default function ThinkingBlock({ text, live = false, testID = 'thinking-block' }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  if (!text) return null
  return (
    <View style={styles.box} testID={testID}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        hitSlop={6}
        accessibilityRole="button"
        style={styles.head}
      >
        <Ionicons
          name={open ? 'chevron-down' : 'chevron-forward'}
          size={14}
          color={colors.grayPrimary}
        />
        <Text style={styles.label}>
          {t(live ? 'thinking.live' : 'thinking.done', { count: text.length })}
        </Text>
      </Pressable>
      {open && (
        <Text style={styles.text} selectable>
          {text.trim()}
        </Text>
      )}
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  box: { marginBottom: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { fontSize: 13, color: colors.grayPrimary },
  text: {
    marginTop: 6,
    paddingLeft: 8,
    borderLeftWidth: 2,
    borderLeftColor: colors.grayFifth,
    fontSize: 13,
    lineHeight: 19,
    color: colors.grayPrimary,
  },
}))
