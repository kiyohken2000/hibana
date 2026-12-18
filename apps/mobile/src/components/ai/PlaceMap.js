// 答えに出てきた場所の地図（なんでも、調べもの）。近くの名所は番号つきのピン、天気は調べた地点のピン。
// 地図を出すだけでは位置をどこにも送らない（地図のタイルは iOS は Apple、Android は Google から読む）。
// 会話の中で地図が動くとスクロールの邪魔になるので、吹き出しの地図は動かさない。
// 押すと全画面の地図を開き、そこでは拡大・縮小・移動ができ、ピンを押すと名前と記事へのリンクが出る。
import React, { useMemo, useState } from 'react'
import { Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import MapView, { Callout, Marker } from 'react-native-maps'
import { Ionicons } from '@expo/vector-icons'
import { colors, themed } from '../../theme'

// ピンがすべて入る範囲（少し余白をとる）
export function regionOf(places) {
  const pts = [...places.pins, ...(places.here ? [places.center] : [])].filter((p) => p?.lat != null && p?.lon != null)
  if (!pts.length) return null
  const lats = pts.map((p) => p.lat)
  const lons = pts.map((p) => p.lon)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLon = Math.min(...lons)
  const maxLon = Math.max(...lons)
  // 1 点だけ（天気の地点）なら、街が見えるくらいの広さ
  const latDelta = Math.max((maxLat - minLat) * 1.5, pts.length === 1 ? 0.12 : 0.006)
  const lonDelta = Math.max((maxLon - minLon) * 1.5, pts.length === 1 ? 0.12 : 0.006)
  return { latitude: (minLat + maxLat) / 2, longitude: (minLon + maxLon) / 2, latitudeDelta: latDelta, longitudeDelta: lonDelta }
}

// OS の地図アプリで開く URL
export function mapsUrl({ lat, lon, title }) {
  const label = encodeURIComponent(title || '')
  return Platform.OS === 'ios'
    ? `http://maps.apple.com/?ll=${lat},${lon}&q=${label || `${lat},${lon}`}`
    : `geo:${lat},${lon}?q=${lat},${lon}${label ? `(${label})` : ''}`
}

// 現在地の点と、名所・天気のピン。callout: 押すと名前と記事へのリンクを出す（全画面のときだけ）
function Pins({ places, t, callout }) {
  return (
    <>
      {places.here && (
        <Marker coordinate={{ latitude: places.center.lat, longitude: places.center.lon }} anchor={{ x: 0.5, y: 0.5 }} title={callout ? t('placeMap.here') : undefined}>
          <View style={styles.hereDot} />
        </Marker>
      )}
      {places.pins.map((p, i) => (
        <Marker key={`${p.title}-${i}`} coordinate={{ latitude: p.lat, longitude: p.lon }} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={[styles.pin, p.weather && styles.pinWeather]}>
            {p.weather ? (
              <Ionicons name="partly-sunny" size={14} color="#ffffff" />
            ) : (
              <Text style={styles.pinText}>{p.n ?? i + 1}</Text>
            )}
          </View>
          {callout && (
            // tooltip: 吹き出しを自分で描く（iOS の既定の吹き出しはダークでも白く、幅も縮んで文字が縦に並んだ）
            <Callout tooltip onPress={() => p.url && Linking.openURL(p.url)}>
              <View style={styles.callout}>
                <Text style={styles.calloutTitle} numberOfLines={2}>{p.title}</Text>
                {p.meters != null && <Text style={styles.calloutSub}>{t('placeMap.meters', { m: p.meters })}</Text>}
                {!!p.url && <Text style={styles.calloutLink}>{t('placeMap.openArticle')}</Text>}
              </View>
            </Callout>
          )}
        </Marker>
      ))}
    </>
  )
}

export default function PlaceMap({ places, t }) {
  const region = useMemo(() => regionOf(places), [places])
  const [open, setOpen] = useState(false)
  const insets = useSafeAreaInsets()
  if (!region) return null
  const first = places.pins[0] ?? places.center
  const openInMaps = () => Linking.openURL(mapsUrl(first)).catch(() => {})
  return (
    <View style={styles.wrap} testID="place-map">
      <View style={styles.map}>
        <MapView
          style={StyleSheet.absoluteFill}
          initialRegion={region}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
        >
          <Pins places={places} t={t} />
        </MapView>
        {/* 地図の上を覆って、押したら全画面で開く（地図そのものには触らせない） */}
        <Pressable
          testID="place-map-expand"
          accessibilityRole="button"
          accessibilityLabel={t('placeMap.expand')}
          onPress={() => setOpen(true)}
          style={StyleSheet.absoluteFill}
        >
          <View style={styles.expandBadge}>
            <Ionicons name="expand" size={14} color="#ffffff" />
          </View>
        </Pressable>
      </View>
      <Pressable
        testID="place-map-open"
        accessibilityRole="button"
        onPress={openInMaps}
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}
      >
        <Ionicons name="map-outline" size={14} color={colors.accentText} />
        <Text style={styles.openText}>{t('placeMap.openInMaps')}</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setOpen(false)}>
        <View style={styles.full} testID="place-map-full">
          <MapView style={StyleSheet.absoluteFill} initialRegion={region} toolbarEnabled={false} showsCompass>
            <Pins places={places} t={t} callout />
          </MapView>
          <Pressable
            testID="place-map-close"
            accessibilityRole="button"
            accessibilityLabel={t('placeMap.close')}
            onPress={() => setOpen(false)}
            hitSlop={12}
            style={[styles.round, { top: insets.top + 12, left: 16 }]}
          >
            <Ionicons name="close" size={24} color={colors.black} />
          </Pressable>
          <Pressable
            testID="place-map-full-open"
            accessibilityRole="button"
            onPress={openInMaps}
            style={({ pressed }) => [styles.fullOpen, { bottom: insets.bottom + 24 }, pressed && styles.pressed]}
          >
            <Ionicons name="map-outline" size={16} color={colors.iosBlue} />
            <Text style={styles.fullOpenText}>{t('placeMap.openInMaps')}</Text>
          </Pressable>
        </View>
      </Modal>
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  wrap: { marginTop: 8, gap: 6 },
  map: { height: 190, borderRadius: 14, overflow: 'hidden' },
  expandBadge: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  full: { flex: 1, backgroundColor: colors.background },
  round: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  fullOpen: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: colors.surface,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  fullOpenText: { fontSize: 15, color: colors.iosBlue, fontWeight: '600' },
  hereDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.iosBlue,
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  pin: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ff3b30',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  pinWeather: { backgroundColor: '#ff9500' },
  pinText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  callout: {
    width: 220,
    padding: 10,
    gap: 2,
    borderRadius: 12,
    backgroundColor: colors.surface,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  // ピンの吹き出しは iOS がダークモードで暗くするので、文字も組の色に合わせる
  calloutTitle: { fontSize: 14, fontWeight: '600', color: colors.black },
  calloutSub: { fontSize: 12, color: colors.grayPrimary },
  calloutLink: { fontSize: 12, color: colors.iosBlue },
  open: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 2 },
  openText: { fontSize: 13, color: colors.accentText },
  pressed: { opacity: 0.6 },
}))
