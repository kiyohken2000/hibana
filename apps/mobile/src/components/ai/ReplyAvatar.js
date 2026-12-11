// 返信の上に出す小さなにもにゃん（名前は出さない）。吹き出しの幅は変えない。
// 動かすのは考え中の返信だけ（たくさん並んでも重くならないように、ほかは止め絵）。
import React from 'react'
import { StyleSheet, View } from 'react-native'
import Mascot, { useMascotSetting } from '../Mascot'

// size: 既定は吹き出しの上の小さいもの。読み上げ画面では話し手として大きく出す
export default function ReplyAvatar({ active, failed, size = 60 }) {
  const [on] = useMascotSetting()
  if (!on) return null
  return (
    <View style={styles.row} testID="reply-avatar">
      <Mascot
        mood={active ? 'wait' : failed ? 'error' : 'hello'}
        size={size}
        animate={!!active || !!failed}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { marginBottom: 4, marginLeft: 2 },
})
