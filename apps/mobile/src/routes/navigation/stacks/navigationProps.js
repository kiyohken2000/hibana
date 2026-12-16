import React from 'react'
import { Animated } from 'react-native'
import { themed } from '../../../theme'

// ヘッダーの高さは決まっているので、題名の拡大は 1.5 倍まで（それより大きいと上下が切れる）
const HeaderTitle = ({ children, style }) => (
  <Animated.Text
    accessibilityRole="header"
    numberOfLines={1}
    maxFontSizeMultiplier={1.5}
    style={style}
  >
    {children}
  </Animated.Text>
)

// 積んだ画面のヘッダー。背景は画面と同じ色にし、影も付けない（帯に見えないように）。
const navigationProps = themed((colors) => ({
  headerTintColor: colors.accentText,
  headerStyle: {
    backgroundColor: colors.background,
    elevation: 0,
    shadowOpacity: 0,
  },
  headerTitle: (props) => <HeaderTitle {...props} />,
  headerTitleStyle: { fontSize: 17, fontWeight: '600', color: colors.black },
  headerBackButtonDisplayMode: 'minimal',
  headerMode: 'float',
}))

export { navigationProps }
