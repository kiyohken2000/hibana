# ストア掲載メタデータ（App Store / Google Play）

App Store Connect と Google Play Console に貼り付けるためのテキスト集。コードブロックの中身をそのままコピーして使う。
アプリは日本語と英語に対応しているので、両方の言語で載せる（日本語を主、英語をローカライズとして追加）。

最終更新: 2026-12-19（1.0.4 に合わせた）

---

## 0. 共通の基本情報

| 項目 | 値 |
|---|---|
| アプリ名 | Hibana |
| バンドル ID（iOS） | `net.votepurchase.hibana` |
| パッケージ名（Android） | `net.votepurchase.hibana` |
| バージョン | 1.0.4（ストアで公開中なのは 1.0.3。2026-12-19 時点、App Store で確認） |
| プライバシーポリシー URL | https://hibana.pages.dev/privacy |
| 利用規約 URL | https://hibana.pages.dev/terms |
| マーケティング URL | https://hibana.pages.dev/ |
| サポート URL | https://hibana.pages.dev/ （フッターにお問い合わせのメールリンクあり） |
| サポートメール | retwpay@gmail.com |
| 価格 | 無料（アプリ内課金なし、広告なし） |
| 配信地域 | **中国（中国本土）以外のすべての国と地域** |
| 年齢区分 | App Store は 18+（旧 17+ に当たる区分）、Google Play は対象年齢 18 歳以上 |
| iPad | 対応しない（`supportsTablet: false`。iPad では iPhone 用の画面で動く） |
| マスコット | にもにゃん（申請者本人のオリジナル。LINE スタンプとして公開済み） |
| LINE Creators 作家ページ | https://store.line.me/stickershop/author/5435882/ja |

---

## 1. App Store Connect（iOS）

### 1.1 名前（30 文字まで）

```
Hibana
```

英語:

```
Hibana
```

### 1.2 サブタイトル（30 文字まで）

候補（1 つ選ぶ）:

```
ローカルAIを自分のスマホで試す
```

```
端末の中で動くAIを試して測る
```

英語:

```
Try local AI on your own phone
```

### 1.3 プロモーションテキスト（170 文字まで、いつでも差し替え可）

```
スマホサイズのローカルAIは、いまどこまでできる？ 話す、訳す、写真を読む、声にする、絵を描く、調べる。どれもこの端末の中で動きます。速さを測って、ほかの端末と比べることもできます。
```

英語:

```
How far have phone-sized local AI models come? Chat, translate, read photos, speak, draw and research, all on this device. Measure the speed and compare it with other phones.
```

### 1.4 キーワード（100 文字まで、半角カンマ区切り、スペースなし）

```
AI,LLM,ローカルAI,オンデバイス,オフライン,チャット,翻訳,画像生成,文字起こし,ベンチマーク,Gemma,Qwen,エージェント
```

英語:

```
AI,LLM,local,on-device,offline,chat,translate,image,transcribe,benchmark,Gemma,Qwen,agent,private
```

### 1.5 概要（4000 文字まで。英語版の画面では Description）

```
Hibana は、オープンな AI モデルを自分のスマホの中で動かして、いまどこまでできるのかを確かめるアプリです。推論はすべて端末の中で行います。

■ ワンタップで試せる
用意した例を押すだけで、それぞれの得意分野をすぐ試せます。自分の文や写真でも試せます。
・話す: 言語モデルと会話する
・なんでも: 会話、写真の質問、絵を描く、読み上げ、声での入力を 1 つのチャットで。予定やリマインダーの追加、タイマーも、確かめてから実行します
・訳す: 文章、写真の中の文字、海外ニュースの見出しを訳す
・これ何？: 写真について質問する
・読み取り: レシートや名刺の写真から表や項目を取り出す
・振り分ける: たくさんの文や写真に、同じ問いでまとめて答える
・読み上げる / 文字にする: 文を声に、声を文字に
・絵を描く: 文から絵を描く

■ 調べものをするエージェント
モデルが Wikipedia や Wikidata、辞書、為替、本と論文の検索を使い、渡した URL のページも読み、計算して、答えが出るまで何周も考えます。どの道具をどう使ったかもすべて見え、天気や近くの場所は地図にも出ます。設定で自分の API キーを入れれば、ウェブ検索も使えます。

■ 速さを測って、比べる
読む速さ、書く速さ、最初の出力までの時間、5 分続けたときの落ち込み、メモリの使い方を同じ条件で測れます。モデルが道具を正しく呼べるかを採点するテストもあります。速さの結果は内容を確かめてから登録でき、ほかの端末やモデルとランキングで比べられます。登録はいつでも取り下げられます。

■ モデルを選んで入れる
Gemma、Qwen、LFM などのオープンなモデルから、端末のメモリに合うものを選んでダウンロードします。最初はおすすめのセットから始められます。いらなくなったモデルは消して空きを戻せます。

■ プライバシー
・入力した文、写真、声を、AI に渡すために外へ送ることはありません
・アカウント登録はありません
・広告 SDK は入れていません（利用者数を数えるため、起動時に匿名の ID だけを送ります）
・モデルを入れたあとは、機内モードでも試せます

■ ご注意
・モデルのダウンロードには数百 MB〜数 GB の空き容量と通信が必要です。Wi-Fi での利用をおすすめします
・大きなモデルを動かすと、端末が熱くなったり電池を多く使ったりします
・AI の出力には誤りが含まれることがあります。大切なことは確かめてください

利用規約: https://hibana.pages.dev/terms
プライバシーポリシー: https://hibana.pages.dev/privacy
お問い合わせ: retwpay@gmail.com
```

英語:

```
Hibana lets you run open AI models on your own phone and see what they can really do. All inference runs on the device.

- Try it in one tap
Tap a ready-made example to try each skill right away, or use your own text and photos.
・Chat: talk with a language model
・Everything: chat, ask about photos, draw, listen and speak in one conversation. It can also add events and reminders or start a timer, after you confirm
・Translate: text, words in photos and foreign news headlines
・What is this?: ask questions about a photo
・Extract: pull tables and fields out of receipts and business cards
・Decide: answer the same question for many texts or photos at once
・Read aloud and Transcribe: text to voice, voice to text
・Draw: create images from text

- A research agent
The model looks things up on Wikipedia, Wikidata, a dictionary, exchange rates, and book and paper search, reads pages you give it, calculates, and keeps going until it has an answer. You can see every tool it used, and weather and nearby places also appear on a map. Add your own API key in Settings to let it search the web too.

- Measure and compare
Measure reading and writing speed, time to first output, the drop after five minutes and memory use, all under the same conditions. A separate test scores how well a model calls tools. Review a speed result before you submit it, then compare phones and models in the rankings. You can withdraw a submission at any time.

- Pick your models
Choose from open models such as Gemma, Qwen and LFM to fit your phone's memory. Start with a recommended set, and delete models you no longer need.

- Privacy
・Your text, photos and voice are never sent off the device for the AI
・No account
・No advertising SDKs (the app only sends an anonymous ID at launch to count users)
・Once a model is downloaded, it works in airplane mode

- Please note
・Models need from a few hundred MB to several GB of storage and a download. Wi-Fi is recommended
・Running large models can make your phone warm and use more battery
・AI output can be wrong. Check anything important

Terms of Use: https://hibana.pages.dev/terms
Privacy Policy: https://hibana.pages.dev/privacy
Contact: retwpay@gmail.com
```

### 1.6 このバージョンの新機能（1.0.4）

```
・「なんでも」で、カレンダーの予定、リマインダー、タイマーを頼めるようになりました。追加や開始の前に、内容を確かめられます
・「富士山の高さを英語で教えて、読み上げて」のように、続けて頼めるようになりました
・天気や近くの場所の答えに、地図が出るようになりました
・モデルが道具を正しく呼べるかを採点する「ツール呼び出しテスト」を「測る」に加えました
・読み上げを途中で止められるようになりました
・翻訳に使うモデルを「なんでも」でも選べるようになりました
```

英語:

```
- Everything can now add calendar events and reminders and start timers. You check the details before anything is added or started
- Ask for several steps at once, such as "Tell me the height of Mt. Fuji in Japanese and read it aloud"
- Answers about the weather and nearby places now show a map
- A new tool-call test in Measure scores how well a model calls tools
- Stop speech partway through
- Choose the translation model in Everything too
```

### 1.7 カテゴリ

| 項目 | 値 |
|---|---|
| プライマリ | ユーティリティ（Utilities） |
| セカンダリ | 開発ツール（Developer Tools）または 教育（Education） |

### 1.8 年齢区分（質問票）

**17+ 相当にする**。App Store の年齢区分は 4+、9+、13+、16+、18+ に変わっていて 17+ はもうないので、**18+** を選ぶ。
自由に入力できる AI との会話と画像生成があり、出力を完全には制御できないため、上の区分にしておく。
質問票の答えだけでは 18+ にならないので、最後の「年齢区分を上げる（Override to higher rating）」で 18+ を選ぶ。

| 項目 | 回答の目安 |
|---|---|
| 暴力、性的な内容、薬物、ギャンブル、恐怖などの「アプリ内の内容」 | なし（アプリとして用意した内容にはない） |
| ユーザー生成コンテンツ・ユーザー間のやり取り | なし（ほかのユーザーと内容を共有する機能はない） |
| 制限のない Web アクセス | なし（ブラウザ機能はない。調べものは Wikipedia などの決まった情報源、渡した URL の本文、ユーザーが自分の API キーを設定したときのウェブ検索の結果の要約を、モデルが読むだけ。ユーザーがページを見て回る機能はない） |
| 広告 | なし |
| 医療・治療の情報 | なし |
| AI による生成 | 文章と画像を生成する。画像は生成前に安全フィルタのモデルで判定し、出力は通報できる |

### 1.8.1 配信地域（価格と配信状況）

「すべての国または地域」を選び、**中国本土（China mainland）** だけ外す。

### 1.8.2 iPad

`supportsTablet: false` なので iPad 用のスクリーンショットは不要。iPad では iPhone 用の画面がそのまま動く（App Review は iPad でも確かめることがある）。

### 1.9 App Review に出す情報

| 項目 | 値 |
|---|---|
| 連絡先の名前 | （Apple Developer の登録名） |
| 電話番号 | （登録の電話番号） |
| メール | retwpay@gmail.com |
| デモアカウント | 不要（アカウント機能なし） |
| メモ | 下の文面 |

**メモ（Notes for Review）**:

```
Hibana runs open-weight AI models entirely on the device. There is no account.

[How to try it]
The app needs at least one AI model before it can answer. Model files are model weights (data), not executable code.
1. Open the "Models" tab. The recommended set for this device is shown at the top. Tap download (Wi-Fi recommended).
   For a quicker check, you can instead download only "Qwen3.5 2B" (about 1.3 GB).
2. Open the "Try" tab and tap "Chat". Tap one of the example prompts. The answer is generated on the device.
3. Other screens in "Try" work the same way: tap an example. Each screen tells you which model it needs and offers to download it.
4. "Measure" runs a speed test. Submitting a result is optional and shows exactly what will be sent before asking for consent.
After a model is downloaded, the app works in airplane mode.

[Network use]
- Model downloads from Hugging Face
- At launch: RevenueCat SDK is initialized only to count users (anonymous ID). The app has no in-app purchases.
- Optional: submitting benchmark results and reporting AI output, to our server (hibana.pages.dev)
- Only when the user asks: Wikipedia, Wikidata, Wiktionary, Open Library, arXiv, and Frankfurter lookups and pages for Research, weather from MET Norway, and RSS news headlines in Translate
- Location is used only after the user allows it in Settings, and only for weather, nearby-place questions and photo landmarks
- Maps under answers about the weather or nearby places: Apple Maps on iOS
- Optional web search: only if the user enters their own API key for Tavily or Exa in Settings, Research sends its search terms to that service. Without a key, everything else works the same. The key is stored only on the device.

[Calendar, reminders and notifications]
Used only in "Everything", when the user asks for it (for example "Add dentist tomorrow at 10", "What's on my schedule this week?" or "3 minute timer"). Adding and starting show a card first, and nothing happens until the user taps it. Asking for the schedule reads the calendar and lists it right away. Permission is requested when one of these first needs it. Calendar data is not sent off the device by the app.

[AI-generated content]
Image generation checks every prompt with an on-device safety model (ShieldGemma) before drawing and refuses unsafe requests. Every AI output (text, image, audio) has a report button; reported items are hidden immediately and reviewed by the developer.

[Memory entitlements]
The app uses the increased-memory-limit and extended-virtual-addressing entitlements to load multi-gigabyte model files with mmap.

[Mascot character]
The mascot character "Nimonyan" is an original creation by the applicant. Illustrations of this character are published and sold on LINE Creators Market by the same author.
LINE Creators author page: https://store.line.me/stickershop/author/5435882/ja
```

> モデルの名前や手順は、提出するビルドの画面と合っているかを最後に確かめる。

### 1.10 App のプライバシー（App Privacy）

Apple の定義では、リクエストに応えるためだけにその場で使い、残さないデータ（天気のための座標、Wikipedia の検索語など）は「収集」に当たらない。残るのは、自分のサーバの計測結果と通報、RevenueCat の匿名 ID なので、それを申告する。RevenueCat の申告の仕方は、RevenueCat の「Apple App Privacy」の案内とも見比べる。

| データの種類 | 申告 | ユーザーとの紐付け | トラッキング | 目的 |
|---|---|---|---|---|
| 診断 > パフォーマンスデータ（計測結果） | 収集する | しない | しない | アプリの機能（ランキング） |
| ユーザーコンテンツ > その他のユーザーコンテンツ（通報したAIの出力・入力・コメント） | 収集する | しない | しない | アプリの機能（不適切な出力への対応） |
| 位置情報 | 収集しない（その場で天気と近くの記事を調べるためだけに送り、残さない） | — | — | — |
| 検索履歴 | 収集しない（ユーザーが自分の API キーを設定したときだけ、検索語をその場で Tavily か Exa に送り、残さない） | — | — | — |
| ID > ユーザー ID（RevenueCat の匿名 ID） | 収集する | しない | しない | 分析（利用者数を数える） |
| ID > デバイス ID | 収集しない（RevenueCat に IDFA・IDFV は渡さない。取り下げ用の乱数はアプリ内で作ったもので、人や端末を特定しない） | — | — | — |
| カレンダーとリマインダー | 収集しない（端末の中だけで読み書きする） | — | — | — |
| それ以外 | 収集しない | — | — | — |

- 第三者とのデータの共有: しない
- トラッキング: しない（ATT の画面は出さない）

---

## 2. Google Play Console（Android）

### 2.1 アプリ名（30 文字まで）

```
Hibana
```

### 2.2 簡単な説明（80 文字まで）

```
オープンなAIモデルを自分のスマホで試す。会話・翻訳・写真・声・絵・調べものが端末の中で動く。
```

英語:

```
Try open AI models on your own phone. Chat, translate, photos, voice and drawing.
```

### 2.3 詳しい説明（4000 文字まで）

App Store の「1.5 概要」と同じ文面を使う（日本語・英語とも）。

### 2.4 カテゴリ

| 項目 | 値 |
|---|---|
| アプリのカテゴリ | ツール（Tools） |
| タグ | AI、チャット、翻訳、ベンチマーク |

### 2.5 連絡先

| 項目 | 値 |
|---|---|
| メール | retwpay@gmail.com |
| ウェブサイト | https://hibana.pages.dev/ |
| 電話番号 | （必要なら記入） |

### 2.6 データ セーフティ

Google Play は、端末から外へ送るデータを、その場で処理するだけのものも含めて申告する（その場で処理するだけのものには「一時的に処理」の印を付けられる）。

| データの種類 | 収集 | 共有 | 任意か | 目的 | 備考 |
|---|---|---|---|---|---|
| 位置情報 > おおよその位置情報・正確な位置情報 | する（一時的に処理） | しない※ | 任意 | アプリの機能 | 天気と近くの記事を調べるときだけ。※ユーザー自身の操作で送るので共有の例外に当たる |
| アプリのアクティビティ > その他のユーザー作成コンテンツ | する | しない | 任意 | アプリの機能 | 通報したAIの出力・入力・コメント |
| アプリの情報とパフォーマンス > その他のアプリのパフォーマンス データ | する | しない | 任意 | アプリの機能 | 計測結果（公開される） |
| アプリのアクティビティ > アプリの操作 | する | しない | 必須 | 分析 | RevenueCat に送る起動の記録 |
| アプリのアクティビティ > アプリ内検索履歴 | する（一時的に処理） | しない※ | 任意 | アプリの機能 | ユーザーが設定で自分の API キーを入れたときだけ、調べものの検索語を Tavily か Exa に送る。※ユーザーが選んだサービスにユーザー自身の操作で送るので共有の例外に当たる |
| デバイスまたはその他の ID | する | しない | 計測結果の乱数は任意、RevenueCat の ID は必須 | アプリの機能、分析 | 計測結果を取り下げるための乱数と、利用者数を数えるための RevenueCat の匿名 ID |
| 写真と動画、音声、カレンダー、メッセージ、連絡先、財務情報、健康 | しない | しない | — | — | 端末の中だけで使う |

**1.0.4 で見直すところ（Google の地図）**: Maps SDK for Android は、次のデータを自動で Google に送る（[Google の案内](https://developers.google.com/maps/documentation/android-sdk/play-data-disclosure)、2026-12-19 に確認）。フォームの答えは開発者が決めるので、送る前に案内と見比べる。

| SDK が送るもの | 当てはまりそうな区分 |
|---|---|
| 端末の機種、OS、SDK のバージョンなど | アプリの情報とパフォーマンス（診断） |
| SDK の中で起きたクラッシュの情報 | アプリの情報とパフォーマンス > クラッシュログ |
| SDK 専用の匿名の ID | デバイスまたはその他の ID |
| 地図の操作（カメラの API を使ったとき） | アプリのアクティビティ > アプリの操作 |
| IP アドレス | 案内に区分の指定はない |

暗号化、削除の依頼、第三者との共有については、この案内に書かれていない。下の「転送中のデータは暗号化されるか」などの答えも、地図の分を確かめてから出す。

| 質問 | 回答 |
|---|---|
| 転送中のデータは暗号化されるか | はい（すべて HTTPS） |
| データの削除をリクエストできるか | はい（計測結果はアプリから取り下げられる。それ以外は retwpay@gmail.com に依頼） |

### 2.7 コンテンツのレーティング（IARC）

| 質問 | 回答 |
|---|---|
| 暴力、性的表現、薬物、恐怖、ギャンブル | なし |
| ユーザー同士のやり取り、ユーザー作成コンテンツの共有 | なし |
| 位置情報の共有 | なし（他のユーザーには共有しない） |
| デジタル商品の購入 | なし |
| AI による生成コンテンツ | あり（文章と画像。画像は安全フィルタあり、すべての出力に通報ボタンあり） |

### 2.8 ターゲット ユーザー

- 対象年齢: **18 歳以上**のみを選ぶ
- 子ども向けではない
- IARC の質問票の結果で決まるレーティングとは別に、ここで 18 歳以上を指定する

### 2.8.1 配信国

「製品版」→「国 / 地域」で、すべての国と地域を追加する（Google Play は中国本土では提供されていないので、外す操作は要らない）。

### 2.9 AI 生成コンテンツのポリシー

アプリ内の通報機能（すべての AI の出力に ⚑）があり、通報は開発者のサーバに届く。審査で聞かれたらこの点を答える。

### 2.10 マスコットの権利の説明（問い合わせが来たとき用）

```
本アプリに登場するマスコットキャラクター「にもにゃん」は、申請者本人のオリジナル創作です。同キャラクターを含むイラスト作品は LINE Creators Market にて公開・販売しており、第三者の版権キャラクターを模倣したものではありません。

LINE Creators 作家ページ:
https://store.line.me/stickershop/author/5435882/ja
```

### 2.11 フィーチャー グラフィック（1024×500）

アプリのアイコンを元に作った。日本語と英語の 2 枚。

- 日本語: `docs/store/feature-graphic-ja.png`
- 英語: `docs/store/feature-graphic-en.png`
- 元の HTML: `docs/store/feature-graphic.html`（文言を変えたら、下のコマンドで書き出し直す）

```
cd docs/store && for l in ja en; do "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=1 --window-size=1024,500 --screenshot=$PWD/feature-graphic-$l.png "file://$PWD/feature-graphic.html?lang=$l"; done
```

---

## 3. スクリーンショット

元画像は iPhone Air で撮った 1260×2736 の PNG（`_temp/` に置く。公開リポジトリには入れない）。ランディングページ用に縮小したものは `apps/landing/public/screenshots/` にある。

### 3.1 サイズ

| ストア | 種類 | 要件 | メモ |
|---|---|---|---|
| App Store | iPhone 6.9 インチ | 1260×2736 が受け付けられるかアップロードして確かめる | だめなら 1320×2868 などに書き出す |
| App Store | iPad | 不要 | `supportsTablet: false` |
| Google Play | スマートフォン | 長辺は短辺の 2 倍まで | 1260×2736 は 2.17 倍なので、そのままでは通らない。1260×2520 などに切り詰めるか、余白を足す |
| Google Play | フィーチャー グラフィック | 1024×500 | 作成済み（2.11） |

### 3.2 並べる順番

1. 試す（一覧、にもにゃんが入っている）
2. 話す（天気の答え）
3. 調べもの（道具の呼び出しと答え）
4. これ何？
5. 絵を描く
6. 測る
7. 比べる
8. モデル

---

## 4. 提出前チェックリスト

### 4.1 1.0.4 の更新

- [ ] プライバシーポリシー（地図、カレンダーの項を足したもの）をサイトに出してから、審査に出す
- [ ] 「このバージョンの新機能」（1.6）と概要（1.5）を貼り替える
- [ ] Notes for Review（1.9）を貼り替える
- [ ] Google Play のデータ セーフティを見直す（2.6 の「1.0.4 で見直すところ」）
- [ ] 地図、予定、リマインダー、タイマーを iPhone と Android の実機で確かめる

### 4.2 最初の公開（済み）

- [ ] 配信地域を「中国本土以外のすべて」にする
- [ ] App Store Connect と Play Console にアプリを作る（バンドル ID とパッケージ名が `net.votepurchase.hibana`）
- [ ] プライバシーポリシーと利用規約の URL が開ける
- [ ] retwpay@gmail.com で受信できる
- [ ] 概要、サブタイトル、キーワードを本人が読んで決める
- [ ] 年齢区分の質問票に答え、App Store は 18+、Google Play は対象年齢 18 歳以上にする
- [ ] App Privacy とデータ セーフティを、この資料とプライバシーポリシーに合わせて答える
- [ ] スクリーンショットを各ストアのサイズに書き出す
- [ ] Notes for Review の手順を、提出するビルドで実際にたどれるか確かめる
- [ ] プロダクションビルド（`docs/commands.txt` の 2 つのコマンド）
