#!/bin/sh
# irodori-cpu の本体と C の入口を、iPhone と iOS シミュレーター（arm64）向けにビルドして
# ios/IrodoriBridge.xcframework にまとめる。pod install の前に 1 回実行する。
set -eu
cd "$(dirname "$0")/.."
ROOT=$(pwd)
WORK="$ROOT/build/ios"
rm -rf "$WORK" "$ROOT/ios/IrodoriBridge.xcframework"
for sdk in iphoneos iphonesimulator; do
  cmake -S "$ROOT/cpp" -B "$WORK/$sdk" -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_SYSTEM_PROCESSOR=arm64 \
    -DCMAKE_OSX_SYSROOT=$sdk -DCMAKE_OSX_ARCHITECTURES=arm64 -DCMAKE_OSX_DEPLOYMENT_TARGET=17.0 \
    -DCMAKE_BUILD_TYPE=Release >/dev/null
  cmake --build "$WORK/$sdk" -j"$(sysctl -n hw.ncpu)" >/dev/null
done
xcodebuild -create-xcframework \
  -library "$WORK/iphoneos/libirodori_bridge.a" \
  -library "$WORK/iphonesimulator/libirodori_bridge.a" \
  -output "$ROOT/ios/IrodoriBridge.xcframework" >/dev/null
echo "built ios/IrodoriBridge.xcframework"
