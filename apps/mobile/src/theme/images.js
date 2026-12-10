import { Asset } from 'expo-asset'

// png/jpeg
export const images = {}

// image preloading
export const imageAssets = Object.keys(images).map((key) => Asset.fromModule(images[key]).downloadAsync())
