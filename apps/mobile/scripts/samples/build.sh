#!/bin/sh
# 「読み取り」と「訳す」の画面の見本画像を作る。すべて架空の内容。Chrome と ImageMagick を使う。
#   sh scripts/samples/build.sh
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUT=../../assets/samples
mkdir -p "$OUT"
render() { # name width height
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --window-size="$2,$3" --screenshot="/tmp/hibana-sample-$1.png" "file://$PWD/$1.html" >/dev/null 2>&1
  magick "/tmp/hibana-sample-$1.png" -resize '1024x1024>' -quality 82 "$OUT/$1.jpg"
  rm "/tmp/hibana-sample-$1.png"
}
render receipt 900 1200
render card 1100 700
render memo 800 1000
render table 1000 760
render menu-en 900 1100
render notice-zh 1000 760
render notice-ja 1000 760
ls -l "$OUT"
