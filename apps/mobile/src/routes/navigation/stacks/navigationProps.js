import { themed } from '../../../theme'

// 積んだ画面のヘッダー。背景は画面と同じ色にし、影も付けない（帯に見えないように）。
const navigationProps = themed((colors) => ({
  headerTintColor: colors.accentText,
  headerStyle: {
    backgroundColor: colors.background,
    elevation: 0,
    shadowOpacity: 0,
  },
  headerTitleStyle: { fontSize: 17, fontWeight: '600', color: colors.black },
  headerBackButtonDisplayMode: 'minimal',
  headerMode: 'float',
}))

export { navigationProps }
