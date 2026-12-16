// AI が作った内容の下に添える注意書き（「不正確なことがあります」）。
import React from 'react'
import { StyleSheet, Text } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'

export default function AiNotice({ style }) {
  const { t } = useTranslation()
  // 会話の上に固定で出す画面もあるので、文字を大きくしても場所を取りすぎないようにする
  return (
    <Text maxFontSizeMultiplier={1.5} testID="ai-notice" style={[styles.text, style]}>
      {t('common.aiNotice')}
    </Text>
  )
}

const styles = themed((colors) => StyleSheet.create({
  text: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.grayPrimary,
    textAlign: 'center',
    marginHorizontal: 16,
    marginVertical: 6,
  },
}))
