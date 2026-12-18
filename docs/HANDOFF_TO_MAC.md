# Mac セッションへの引き継ぎ

> **過去の記録（2026-12-10 時点）。** ここに書いた作業は終わっていて、アプリは App Store と Google Play で公開中。今の構成と開発の始め方は [README.md](../README.md) を見る。

2026-12-10 に Windows のセッションで企画を固め、このリポジトリを作った。ここから先は Mac で進める。

## 最初に読むもの

- **[docs/PROPOSAL.md](PROPOSAL.md)**: 企画書。決定事項（「次の一手と未確定事項」の「決めたこと」）、ジャンルごとの機能、ランタイムの割り当て、ストア対策、検証の手順がすべてここにある。
- このファイル: 今の状態と、Mac で次にやること。

## 今の状態

- このリポジトリは、ひな形（ReactNativeExpoBoilerplate）のテンプレートから作っただけ。コードはまだひな形のまま。
- 入れたもの:
    - `docs/PROPOSAL.md`
    - `assets/images/icon/` のアイコン 6 枚（iOS 用、Android の前景、背景、単色版、iOS の色合い用、元の画像）。詳しくは企画書の「アプリアイコン > できたもの」。
    - `README.md`（Hibana 用に差し替え済み）
- まだ `yarn install` もしていない。

## 決まっていること（要点）

詳しくは企画書。作業で効いてくるものだけ挙げる。

- Bundle ID とパッケージ名は `net.votepurchase.hibana`。販売者は FeedOwn と同じ個人アカウント。
- iOS と Android を同時に出す。JavaScript のまま（TypeScript にしない）。
- 公開リポジトリ、MIT。名前とアイコンは MIT の対象外。**秘密はリポジトリに書かない**（Cloudflare の secrets と EAS の環境変数に置く）。
- 非商用と AGPL のモデルは使わない（YOLO26、FastSAM、Hammer 2.1、Reverb-TTS、RMBG など）。
- モデルは Hugging Face から直接取る。manifest にリビジョン（コミットハッシュ）と sha256 を固定する。
- 年齢区分は 17+。
- ランキングのサーバーは Cloudflare Workers と D1。ドメインは `workers.dev` か `pages.dev`。
- UI は端末の言語で日本語と英語を切り替える。基準の言語は英語。
- 検証は FeedOwn ではなく、このリポジトリでやる。

## Mac で次にやること

順番どおりに進める。

### 1. ひな形の片付け

- 消すもの:
    - ログイン周り: SignIn、SignUp、`UserContext`、`src/config.js` の `isAutoLogin` と `dummyUser`、LoginStacks。
    - サンプル画面: Drawer、Read/Write のトップタブ、Post、Print、Details、Modal のサンプル。
    - `__DELELE_ME__/`、ひな形のロゴ（`assets/images/logo*`）、`docs/expo-sdk-56-vector-icons.md`（読んで不要なら）。
- タブは企画書の「技術基盤 > ひな形 > タブの構成（案）」にする: 試す、測る、比べる、モデル、設定。中身は空の画面でよい。
- `yarn install` してから、Expo Go ではなく開発ビルドで動かす前提にする（次の手順）。

### 2. `app.json` を `app.config.js` にする

- 名前 `Hibana`、slug `hibana`、Bundle ID とパッケージ名 `net.votepurchase.hibana`。
- アイコン:
    - `ios.icon`: `assets/images/icon/hibana-icon-ios-1024.png`
    - `android.adaptiveIcon`: `foregroundImage` に `hibana-adaptive-foreground-1024.png`、`backgroundColor` に `#000624`、`monochromeImage` に `hibana-adaptive-monochrome-1024.png`
    - iOS 18 の色合いアイコン（`hibana-icon-ios-tinted-1024.png`）を Expo SDK 58 でどう指定するかは未確認。確かめてから入れる。
- `ios.infoPlist.CFBundleDevelopmentRegion` は `ja_JP` から `en` に変える。
- `expo-localization` の config plugin で `supportedLocales: ['en', 'ja']` を指定する。
- カメラ、マイク、写真の権限の説明は、日本語と英語の両方を用意する（Expo の `locales`）。
- entitlement の `com.apple.developer.kernel.increased-memory-limit` は、検証 1 で必要とわかってから足す。**足す前にユーザーに確認する**（EAS のプロビジョニングの更新が要るため）。

### 3. 開発ビルドの準備

- `expo-dev-client`、`expo-device`、`expo-file-system` を入れる。
- `eas.json` は FeedOwn の `apps/mobile/eas.json` を下敷きにする（development、development-simulator、preview、production の 4 つ）。
- **`eas init`（EAS のプロジェクト作成）と、EAS のビルドや提出は、実行する前にユーザーに確認する。**

### 4. 表示言語の土台

- `expo-localization`、`i18next`、`react-i18next` を入れる。
- 辞書は `en` と `ja`。画面の文言はコードに直接書かず、キーで引く。辞書にない言語の端末では英語を出す。

### 5. FeedOwn の `src/ai/` を持ってくる

- FeedOwn（https://github.com/kiyohken2000/feedown）の `apps/mobile/src/ai/` から、必要なものをコピーする。どちらも MIT で作者も同じなので、そのまま持ってこられる。
- まず要るもの: `llama/models.js`、`llama/download.js`、`llama/useLlamaRnLLM.js`、`llama/index.js`。ベンチ用の `benchmark.js`、`llama/benchFixtures.js` も下敷きになる。
- 記事向けのもの（`articleContext.js`、`useArticleAi.js`、`translationChunks.js` など）は持ってこない。
- `download.js` は 1 ファイル前提になっている。mmproj と分割 GGUF（`-00001-of-00003`）を扱えるように広げる必要がある。
- バージョン:
    - FeedOwn は `llama.rn` を `0.13.0-rc.13` に固定している。入れる前に npm の最新を確かめる。
    - FeedOwn の `package.json` は `react-native-executorch` を `1.0.0` にしている。ただ、Windows の手元の `node_modules` は 0.11.1 で、食い違っていた。このリポジトリで入れ直してから、型（`models.ts` など）を確かめる。

### 6. 検証用の画面と、検証 1〜3

- `__DEV__` の中だけで開ける検証用の画面を 1 つ作る。作りは FeedOwn の `src/scenes/profile/BenchmarkLab.js` を下敷きにする。
- 企画書の「次の一手と未確定事項」の手順どおりに進める。
    - **検証 1**: 35B-A3B を iPhone Air で、mmap と `n_cpu_moe` を使って動かす。
    - **検証 2**: VLM（Gemma 4 E2B と mmproj）と d1-omni。
    - **検証 3**: irodori-TTS v4.1-Small-MF の ONNX 版を `onnxruntime-react-native` で動かす。
- 結果は端末と日付ごとに表にして、企画書に足す。

## 未確定のこと

- 名前の商標の確認（J-PlatPat、USPTO の TSDR）。ユーザーが確かめる。
- irodori-TTS のランタイム。検証 3 の結果で決める。
- 固定問題セットの問題数と、入れ替えの頻度。
- `workers.dev` と `pages.dev` の `hibana` のサブドメインを押さえる（ユーザーが Cloudflare のダッシュボードで行う）。

## 作業の決まり

- 返事は日本語で、簡潔に。
- コミットと push は、頼まれたときだけ。
- ビルド、ストアへの提出、EAS のプロジェクト作成、entitlement の追加は、実行する前に確認する。
- 公開リポジトリなので、鍵、トークン、個人の連絡先をコミットしない。
