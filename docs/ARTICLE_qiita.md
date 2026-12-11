<!--
Qiita 投稿用の下書き。
タイトル: ローカル AI を自分のスマホで試して測るアプリ「Hibana」を作った
タグ: ReactNative, Expo, LLM, llama.cpp, ローカルLLM
公開前に、下の「ストアのリンク」を実際の URL に差し替える。
画像は docs/article-images/ にある。投稿画面に貼り付けると Qiita の URL に置き換わる。
-->

# ローカル AI を自分のスマホで試して測るアプリ「Hibana」を作った

![Hibana](article-images/feature-graphic-ja.png)

X で「35B のモデルが iPhone で動いた」という投稿を見かけるようになりました。でも、自分のスマホで試す手段は、一般の人にはほとんどありません。

そこで、オープンな AI モデルを自分のスマホの中で動かして、**何がどこまでできるのか、どれくらいの速さで動くのか**を確かめられるアプリ「Hibana」を作りました。iOS と Android に対応していて、無料です。アプリ内課金も広告もありません。

- サイト: https://hibana.pages.dev/
- App Store: （公開後に差し替え）
- Google Play: （公開後に差し替え）
- ソースコード（MIT）: https://github.com/kiyohken2000/hibana

## できること

推論はすべて端末の中で行います。入力した文や写真、声を、AI に渡すために外へ送ることはありません。モデルを入れたあとは、機内モードでも動きます。

| 画面 | 内容 | 主なモデル |
|---|---|---|
| 話す | チャット | Qwen3.5、Gemma 4、LFM など |
| なんでも | 会話、写真の質問、絵、読み上げ、声の入力を 1 つのチャットで | 上の組み合わせ |
| 訳す | 文章や海外ニュースの見出しを翻訳 | HY-MT、PLaMo 翻訳 |
| これ何？ | 写真について質問 | Gemma 4、Qwen3-VL、LFM-VL、SmolVLM2 |
| 読み取り | レシートや名刺の写真から表や項目を取り出す | VLM |
| 振り分ける | たくさんの文や写真に、同じ問いでまとめて答える | LFM d1 2B（文）、LFM d1-omni 600M（写真）、bge-m3 zero-shot |
| 読み上げる | 文を声に | irodori-TTS、Supertonic、Kokoro |
| 文字にする | 声を文字に | Whisper、Qwen3-ASR |
| 絵を描く | 文から絵を描く | SDXS-512-DreamShaper |
| 調べもの | Wikipedia を検索して読み、計算して答えるエージェント | ツール呼び出しに対応した LLM |

どの画面も、用意した例を**ワンタップ**するだけで試せます。初めて触る人が「何を入力すればいいか」で止まらないようにするためです。自分の文や写真で試す欄は、その下に畳んであります。

<p>
<img src="article-images/try.png" alt="試すの一覧" width="260">
<img src="article-images/chat.png" alt="話す（天気を調べて答える）" width="260">
<img src="article-images/vision.png" alt="これ何？（写真に質問する）" width="260">
</p>

「測る」タブでは、同じ条件で速さを測れます。結果は登録して、ほかの端末やモデルとランキングで比べられます。

- 読む速さ（prompt の tok/s）と書く速さ（生成の tok/s）
- 最初の出力までの時間
- 5 分続けたときの落ち込み（発熱による低下）
- メモリの使い方

<p>
<img src="article-images/measure.png" alt="測る" width="260">
<img src="article-images/compare.png" alt="比べる（ランキング）" width="260">
<img src="article-images/models.png" alt="モデルを選んで入れる" width="260">
</p>

## 技術構成

```
apps/
  mobile/   Expo SDK 58（React Native 0.88、New Architecture）
  landing/  Cloudflare Pages（サイト、ランキング、API）+ D1
```

推論エンジンは、モデルの種類で使い分けています。

| エンジン | 使いどころ |
|---|---|
| [llama.rn](https://github.com/mybigday/llama.rn)（llama.cpp） | LLM、VLM、翻訳、`decide()`、埋め込み、ツール呼び出し |
| [react-native-executorch](https://github.com/software-mansion/react-native-executorch) | 画像生成（SDXS）、文字起こし、Kokoro と Supertonic の読み上げ |
| [onnxruntime-react-native](https://onnxruntime.ai/) | irodori-TTS（日本語の読み上げ） |

以下、作っていて面白かったところと、ハマったところを書きます。

### 1. モデルのダウンロードは自前で管理する

モデルは数百 MB から 20 GB を超えるものまであります。途中でアプリを閉じても続くように、[@kesha-antonov/react-native-background-downloader](https://github.com/kesha-antonov/react-native-background-downloader) で落としています。

- モデルの一覧（`catalog.json`）は、Hugging Face の revision、サイズ、SHA-256 をスクリプトで固定して作ります。同じ名前の別ファイルが混ざらないようにするためです。
- executorch にも自前のダウンロード機能がありますが、使っていません。落としたファイルのパスを渡すだけにして、利用統計の送信も `setTelemetryEnabled(false)` で止めています。
- 端末のメモリを見て、落ちそうなモデルはダウンロード前に分かるようにしています。

### 2. 「なんでも」画面の振り分けは d1 の `decide()` で

1 つのチャット欄で、会話、絵、読み上げ、翻訳、調べものを受け付けます。何をしたいのかの判定に LLM の自由回答を使うと遅くて不安定なので、Liquid AI の決める専用モデル **LFM d1** に、llama.rn の `decide()` で**選択肢から選ばせて**います。文を生成せず 1 回の forward で選択肢ごとの確率が出るので、小さいモデルでも速くて安定します。既定は軽い d1-omni 600M で、画面の「使うモデル」から d1 2B に切り替えられます。

「振り分ける」画面も同じ仕組みで、文には LFM d1 2B、写真には d1-omni 600M を使います。

```js
export const INTENTS = {
  chat: 'Answer a question, explain something, write text, give advice, or just talk.',
  draw: 'Draw, paint, create or generate a new picture, image, illustration or photo.',
  speak: 'Read some text aloud or say something out loud with a voice.',
  translate: 'Translate a text into another language.',
}
```

- 入力の種類で決まるもの（写真なら画像を読む、声なら文字起こし）はモデルに聞きません。
- 一番高い確率が 0.5 に届かないときは、ふつうの会話に回します。

調べものに振り分けられると、そのままエージェントが動きます。下は「富士山の高さは東京タワー何本分？」と聞いた例です。d1 2B が 164 ms で「調べる」を選び、Qwen3.5 4B が Wikipedia を 2 回検索して 2 本の記事を読み、3775.56 / 333 を計算して「約 11 本分」と答えました。道具は 5 回、全体で 40 秒ほどです。

<img src="article-images/anything-agent.png" alt="なんでも（振り分け、検索 2 回、記事 2 本、計算して答える）" width="300">

### 3. 調べものエージェント

ツール呼び出しに対応したモデルに、OpenAI と同じ形のツール定義を渡しています。

| ツール | 中身 | 外に出るか |
|---|---|---|
| `wiki_search` / `wiki_read` | Wikipedia の検索と本文 | 出る |
| `read_url` | ユーザーが渡した URL のページ | 出る |
| `weather` / `nearby` | MET Norway の天気、近くの Wikipedia 記事 | 出る（位置は設定で許可したときだけ） |
| `calculator` / `now` | 計算と現在時刻 | 端末の中だけ |

小さいモデルは、引数の JSON を壊したり、同じツールを何度も呼んだりします。引数の修復（`jsonrepair`）、ループの見張り、答えをまとめ直す段を入れて、2B〜9B 級でもそれなりに最後まで走るようにしました。どのツールをどう呼んだかは、すべて画面に出します。

<img src="article-images/research.png" alt="調べもの（検索、記事を読む、計算して答える）" width="300">

なお、Wikimedia の API は、アプリ名と連絡先の入った User-Agent を付けないと断られることがあります（[User-Agent Policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy)）。

### 4. 日本語の読み上げは irodori-TTS を ONNX Runtime で

日本語の自然な読み上げには irodori-TTS v4.1 Small を使っています。CoreML 版の実装（Apache-2.0）の ONNX の経路にならい、JS から ONNX Runtime のセッションを順に呼んでいます。

```
文 → トークン → text_encoder → duration → context_kv → dit_step × 4（MeanFlow）→ dacvae_decode（48 kHz）
```

### 5. 画像生成には安全フィルタを必ず通す

自由入力から絵を描くときは、次の 3 段を通します。

1. 小さな LLM が、頼みを英語の説明に書き直す
2. ShieldGemma 2B が、その説明を判定する（危ないものは描かない）
3. SDXS が描く

<img src="article-images/draw.png" alt="絵を描く（SDXS-512 DreamShaper、0.7 秒）" width="300">

AI の出力（文、画像、音声）にはすべて通報ボタンを付けています。ストアの AI 生成コンテンツのポリシーへの対応です。

### 6. 計測結果の登録とランキング

結果は Cloudflare Pages Functions の API に送り、D1 に保存します。

- 送るのは数値と環境（機種、OS、モデルの ID と SHA-256、ランタイムの版）だけです。送る中身をそのまま見せてから同意を取ります。
- アカウントはありません。端末で作った乱数で、自分の結果はいつでも取り下げられます。
- 機種ごとの代表値は、最大値ではなく中央値にしています。

## リリース前にハマったこと

### Android の 16 KB ページサイズ

Google Play は、Android 15 以降の 16 KB ページサイズへの対応を求めています。onnxruntime-react-native の JNI 部分は NDK 27 の既定だと 4 KB 揃えでビルドされるので、patch-package で CMake の引数に `-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON` を足しました。AAB の中の arm64 の `.so` 58 個すべてが 16 KB で揃っていることを確かめてから提出しています。

```sh
# AAB を展開して、LOAD セグメントの Align が 0x4000 か確かめる
unzip -q app.aab -d aab && for f in aab/base/lib/arm64-v8a/*.so; do
  llvm-readelf -l "$f" | awk '/LOAD/ {print $NF}' | sort -u | tr '\n' ' '; echo " $f"
done
```

### Play Console で `FOREGROUND_SERVICE_DATA_SYNC` の申告を求められた

ダウンロード用のライブラリが、マニフェストに `FOREGROUND_SERVICE_DATA_SYNC` を足していました。このライブラリは、Android 14 以上では UIDT（User-Initiated Data Transfer）ジョブで落とし、フォアグラウンド サービスは予備でしか使いません。また、この権限は Android 13 以下には存在しません。なので、Expo の `blockedPermissions` で外しました。

```js
android: {
  blockedPermissions: ['android.permission.FOREGROUND_SERVICE_DATA_SYNC'],
}
```

### react-native-purchases 12 系が iOS で入らない

利用者数を数えるためだけに RevenueCat を入れています（課金はありません）。12 系が依存する `PurchasesHybridCommon` 21 系が CocoaPods の trunk になく、`pod install` が通りませんでした。11.1.1 に固定して回避しています。

### 大きなモデルを読むための entitlement

数 GB のモデルを mmap で読むため、iOS では `increased-memory-limit` と `extended-virtual-addressing` の entitlement を付けています。審査のメモにも、その理由を書きました。

## マスコット

アプリの案内役は「にもにゃん」です。LINE スタンプとして描いていたオリジナルのキャラクターで、空の画面や読み込み中に出てきます。

## おわりに

数年前ならクラウドでしか動かなかった水準のモデルが、いまはスマホの中で動きます。ただ、それが**自分の端末で**どれくらい使えるのかは、試してみないと分かりません。

Hibana で試した結果をランキングに登録してもらえると、機種ごとの「実際に使えるモデル」が見えてきます。ぜひ手元のスマホで試してみてください。
