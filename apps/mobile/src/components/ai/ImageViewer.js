// 画像をタップすると全画面で見られる。savable なら写真ライブラリに保存もできる。
// 保存は追加だけの許可（writeOnly）で足りるので、ライブラリを読む許可は求めない。
import React, { useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { Ionicons } from '@expo/vector-icons'
import {
  requestPermissionsAsync,
  saveToLibraryAsync,
} from 'expo-media-library/legacy'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { colors, themed } from '../../theme'

export default function ImageViewer({ uri, style, savable, testID }) {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const [open, setOpen] = useState(false)
  const [state, setState] = useState('idle') // idle | saving | saved | denied | failed

  const close = () => {
    setOpen(false)
    setState('idle')
  }

  const save = async () => {
    setState('saving')
    try {
      const perm = await requestPermissionsAsync(true)
      if (!perm.granted) {
        setState('denied')
        return
      }
      // 描いた絵は BMP で持っているので、写真に入れる前に PNG にする
      const ref = await ImageManipulator.manipulate(uri).renderAsync()
      const png = await ref.saveAsync({ format: SaveFormat.PNG })
      await saveToLibraryAsync(png.uri)
      setState('saved')
    } catch (e) {
      console.warn('[ImageViewer] save failed', e)
      setState('failed')
    }
  }

  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="imagebutton"
        accessibilityLabel={t('imageViewer.open')}
        onPress={() => setOpen(true)}
      >
        <Image source={{ uri }} style={style} />
      </Pressable>
      <Modal
        visible={open}
        animationType="fade"
        presentationStyle="fullScreen"
        statusBarTranslucent
        onRequestClose={close}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            testID="image-viewer"
          >
            <Image source={{ uri }} style={styles.full} resizeMode="contain" />
          </Pressable>
          <Pressable
            testID="image-viewer-close"
            accessibilityLabel={t('imageViewer.close')}
            onPress={close}
            hitSlop={12}
            style={[styles.close, { top: insets.top + 12 }]}
          >
            <Ionicons name="close" size={28} color={colors.white} />
          </Pressable>
          {savable && (
            <View style={[styles.bar, { bottom: insets.bottom + 24 }]}>
              {(state === 'denied' || state === 'failed') && (
                <Text style={styles.note}>{t(`imageViewer.${state}`)}</Text>
              )}
              <Pressable
                testID="image-viewer-save"
                onPress={save}
                disabled={state === 'saving' || state === 'saved'}
                style={[
                  styles.save,
                  (state === 'saving' || state === 'saved') && styles.dim,
                ]}
              >
                {state === 'saving' ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Ionicons
                    name={state === 'saved' ? 'checkmark' : 'download-outline'}
                    size={18}
                    color={colors.white}
                  />
                )}
                <Text style={styles.saveText}>
                  {t(
                    state === 'saving'
                      ? 'imageViewer.saving'
                      : state === 'saved'
                      ? 'imageViewer.saved'
                      : 'imageViewer.save',
                  )}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </Modal>
    </>
  )
}

const styles = themed((colors) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#000' },
  full: { width: '100%', height: '100%' },
  close: {
    position: 'absolute',
    right: 16,
    padding: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  bar: {
    position: 'absolute',
    left: 24,
    right: 24,
    alignItems: 'center',
    gap: 10,
  },
  note: { color: colors.white, fontSize: 13, textAlign: 'center' },
  save: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  dim: { opacity: 0.6 },
  saveText: { color: colors.white, fontSize: 15, fontWeight: '600' },
}))
