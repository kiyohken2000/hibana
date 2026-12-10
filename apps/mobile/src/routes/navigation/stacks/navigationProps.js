import { colors } from '../../../theme'

// 積んだ画面のヘッダー。背景は画面と同じ白にし、影も付けない（帯に見えないように）。
const navigationProps = {
  headerTintColor: colors.darkPurple,
  headerStyle: {
    backgroundColor: colors.white,
    elevation: 0,
    shadowOpacity: 0,
  },
  headerTitleStyle: { fontSize: 17, fontWeight: '600', color: colors.black },
  headerBackButtonDisplayMode: 'minimal',
  headerMode: 'float',
}

export { navigationProps }
