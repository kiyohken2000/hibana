// トーストの見た目。外観（ライト / ダーク）の組の色で描く。
// 左の線の色は種類ごと（成功は緑、失敗は赤、お知らせは紫）。
import React from 'react'
import { StyleSheet } from 'react-native'
import { BaseToast } from 'react-native-toast-message'
import { themed } from '../theme'

const styles = themed((colors) => StyleSheet.create({
  base: {
    backgroundColor: colors.surface,
    borderLeftWidth: 5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.grayFifth,
  },
  success: { borderLeftColor: colors.success },
  error: { borderLeftColor: colors.redSecondary },
  info: { borderLeftColor: colors.purple },
  text1: { fontSize: 13, fontWeight: '700', color: colors.black },
  text2: { fontSize: 12, color: colors.grayPrimary },
}))

const make = (kind) =>
  function ThemedToast(props) {
    return (
      <BaseToast
        {...props}
        style={[styles.base, styles[kind]]}
        text1Style={styles.text1}
        text2Style={styles.text2}
      />
    )
  }

export const toastConfig = {
  success: make('success'),
  error: make('error'),
  info: make('info'),
}
