# Hibana 企画書: ローカルAIお試しアプリ

2026-12-10

> **最初の企画の記録。** アプリは公開済みで、作るあいだに変わったところ（機能、モデル、ランタイムなど）はここに反映していない。今の機能と構成は [README.md](../README.md) を見る。

## 概要とねらい

スマホで動くオープンウェイトの AI を、一般ユーザーが手軽に試せるアプリを作る。目玉は 2 つある。X で話題の「スマホで動いた」を自分の端末で追試できること。そして、そのモデルが何年何月ごろのクラウドのトップ水準に当たるかがわかることだ。

- **なぜ今か**: 35B 級の MoE モデル（一度に動くのは 3B 分）がスマホで動いたという投稿が出始めている。iPhone 15 Pro で Qwen3.5-35B-A3B が約 11 tok/s という報告もある。ただ、一般の人には試す手段がない。
- **使える知見**: FeedOwn、Priveat、Ember でスマホのローカル LLM を運用してきた。
    - 端末ごとに、落ちるモデルを出さない判定（FeedOwn）
    - executorch と llama.rn の使い分けと、両者の切り替え（FeedOwn）
    - 選択肢で答えさせる意思決定（llama.rn の `decide()`）
    - 端末ベンチ（FeedOwn の BenchmarkLab）
    - 埋め込みによるゼロショット分類（Ember の bge-m3-zeroshot）
- **アプリ名**: Hibana（火花の意味）。Ember（燠火）と同じ「火」の系統で、手元の端末で小さな火花のように手軽に AI を試す、という見立て。

## 対象ユーザーと提供価値

対象は、スマホでローカル AI を試してみたい一般ユーザー。開発者や愛好家向けの細かい設定より、「自分の端末で何がどれだけ動くか」がすぐわかることを優先する。

- **確かめられる**: 話題のモデルが自分の端末で本当に動くか、速さと発熱を測れる。
- **比べられる**: 今動いているモデルの賢さを、クラウドのモデルの歴史の上に置いて見られる。
- **安心できる**: 写真や声、文章が端末の外に出ない。圏外でも動く。
- **失敗しない**: ダウンロードの前に「この端末だと約 N tok/s、何 GB 必要」がわかる。20GB を落としてから動かなかった、という事故を防ぐ。

すでにある同種のアプリ（Google AI Edge Gallery、PocketPal など）は、モデルを選んで試すところまでにとどまる。端末での検証、クラウド相当の表示、モデルをつなぐレシピで差をつける。

## 主な機能

機能は 4 つの柱で構成する。最初の 2 つが目玉で、残りの 2 つが日常的に使う理由になる。

### 1. この端末で検証

- **測るもの**:
    - 読み込み時間と、初回トークンまでの時間
    - 生成の tok/s（短いプロンプトと長いプロンプト）
    - 5 分続けたときの速度の落ち方（発熱）
    - メモリと、電池の減り
    - VLM では、画像のエンコード時間をテキストとは分けて測る
- **共有カード**: 「iPhone Air で Qwen4-35B-A3B：8.2 tok/s」のような画像を X に投稿できる。拡散の起点にする。
- **みんなの結果**: CPU-Z や GPU-Z のように結果を登録し、ほかの人と比べられる。詳しくは次の項。

#### 結果の登録と比較

CPU-Z の Validation や Geekbench Browser のように、計測結果を登録して公開の表で比べられるようにする。「iPhone Air で 35B-A3B が動いた」という投稿を、誰でも数字で確かめられる場にする。

- **ランキングに載せるのは「標準ベンチ」だけ**:
    - プロンプト、出力の長さ、シード、コンテキスト長、量子化を固定した計測モードを用意する。条件がそろった結果だけを比べる。
    - 自由に試したときの数値は、自分の履歴には残すがランキングには載せない。
- **登録する中身**:
    - 端末: 機種名、チップ、RAM、OS のバージョン。機種名は OS から取り、手入力させない。
    - モデル: ID、量子化、ファイルの sha256。別物のファイルが同じ名前で混ざらないようにする。
    - 実行環境: ランタイム（llama.rn など）とそのバージョン、アプリのバージョン、GPU に載せた層の数などの設定。
    - 状態: 計測を始めたときの温度の状態、充電中か、低電力モードか。
    - 結果: 読み込み時間、最初のトークンまでの時間、tok/s、5 分後の落ち方、ピークメモリ。クラウド相当テストの正答率。
- **比べ方**:
    - **モデル別**: このモデルはどの機種で何 tok/s 出るか。
    - **機種別**: この機種で実用的に動くモデルはどれか。購入前の参考にもなる。
    - **自分の位置**: 同じ機種の中で自分の結果が何パーセンタイルか。極端に遅ければ、発熱や低電力モードを疑うよう案内する。
    - **ランタイムの版ごと**: llama.rn の更新でどれだけ速くなったか。上流への PR の効果を示す材料にもなる。
- **共有カードとつなぐ**: カードに結果ページの URL を載せ、X から来た人が条件と数値を確かめられるようにする。結果ページはブラウザでも見られるようにする。
- **不正と外れ値**:
    - 機種ごとの代表値は最大値ではなく中央値にする。
    - 送信元の正当性は App Attest と Play Integrity で確かめる。
    - 改造したアプリや、物理的にありえない値は除く。
    - 公式に確かめた結果には「検証済み」の印を付ける（CPU-Z の Validation に当たる）。
- **プライバシー**:
    - アカウントは不要にする。端末ごとの匿名 ID で、自分の結果の削除だけはできるようにする。
    - プロンプトや出力の中身は送らない。数値と環境だけを送る。
    - 送る前に、送る中身をそのまま見せて同意を取る。
    - 自由入力の欄（端末のあだ名やコメント）は置かない。ユーザー投稿コンテンツの扱いになり、通報や監視の仕組みが要るため。
- **集まったデータの使い道**: ダウンロード前の速さ予測と、機種ごとのおすすめモデルに使う。

### 2. クラウド相当表示

2 段構えで表示する。

1. **公開ベンチでの換算**: 公開スコア（Epoch AI の Capabilities Index（ECI）と GPQA Diamond）で、近いスコアのクラウドモデルと、その発表時期に当てはめる。年表のグラフ上に置く。
2. **端末での実測**: 数十問の固定問題を、この端末で量子化後のモデルに解かせる。クラウド側の正答率は、こちらで事前に測った値を同梱する。

- **表示**: 「公開スコア上は 2025 年 11 月ごろのトップ水準、この端末での実測は△△ごろ」のように並べる。
    - 小さいモデルはベンチに強く出がちで、量子化でも賢さが落ちる。この差を見せること自体を誠実さと面白さにする。
- **表現**: 他社モデルと「同等」とは言い切らない。時期を主語にし、同じ時期のモデル名は参考として添える。
- **年表を分ける**: VLM は画像ベンチ（MMMU など）で換算し、テキストとは別の年表にする。

### 3. ジャンル別のお試し

ジャンルごとに、すぐ試せる画面を用意する（対象のジャンルは次の章）。最初に触るのは数百 MB の小さいモデルにし、ダウンロードを待たせない。

### 4. レシピ（モデルをつなぐ）

- **写真の翻訳**: 看板やメニューを撮る → VLM が読む → 翻訳 → irodori-TTS で読み上げる。圏外の旅行で効くので、ローカルの価値が一番伝わる。
- **記事の読み上げ**: 記事を貼る → 翻訳 → irodori-TTS で読み上げる。
- **アイコン作り**: 説明を書く → Unlimited-SVG で SVG を作る → 画像生成で清書する。
- **写真の整理**: 写真 → 説明文 → `decide()` で分類する。
- **審査対策**: ほかのアプリにない機能なので、「最低限の機能しかない」という指摘（4.2）への説明にもなる。

## 扱うモデルのジャンル

最初のリリースでは、FeedOwn で動かした実績のあるジャンルと、見た瞬間に伝わるジャンルを優先する。ライセンスは、採用を決める前にモデルごとに確かめる。

| ジャンル | 代表例 | 見せ方 | 優先度 |
| --- | --- | --- | --- |
| テキスト生成 | Qwen 系、LFM、Gemma | チャット。35B-A3B 級の実機検証 | 最初から |
| VLM | Gemma 4 E2B + mmproj、LFM2-VL、SmolVLM | これ何？、写真の翻訳、スクショに質問 | 最初から |
| 翻訳 | HY-MT2 など | 写真の翻訳と記事読み上げのレシピの一部 | 最初から |
| TTS | irodori-TTS | 読み上げ。レシピの出口 | 最初から |
| 文字起こし | Whisper 系 | 録音を文字にする | 最初から |
| 意思決定 | llama.rn の `decide()` | 分類、振り分け、はい/いいえを一瞬で | 最初から |
| 背景除去・切り抜き | U2NetP、RF-DETR（セグメンテーション）。RMBG は非商用、FastSAM は AGPL なので使わない | タップした物だけ切り抜く | 早めに |
| 画像生成 | SDXS-512-DreamShaper（executorch 対応） | プロンプトから画像。安全フィルタが前提 | 早めに |
| SVG 生成 | Unlimited-SVG | アイコン作り | 早めに |
| 埋め込み・意味検索 | bge-m3、EmbeddingGemma | 写真やメモを言葉で探す | 早めに |
| OCR | PaddleOCR 系 | VLM との速さ比べ | 早めに |
| 音源分離 | Demucs 系 | 曲からボーカルを消す | 後で |
| 音楽・効果音生成 | Stable Audio Open Small など | 「雨の音」を作る | 後で |
| 深度推定、超解像、物体検出 | Depth Anything、Real-ESRGAN、RF-DETR（YOLO26 は AGPL なので使わない） | 写真を立体に、古い写真の補正、カメラに枠 | 後で |
| 音声で直接会話（omni） | Qwen Omni、Gemma 系 omni | スマホ単体で会話する | 後で（重い） |
| 関数呼び出し | FunctionGemma、Qwen3 のツール呼び出し（Hammer 2.1 と xLAM は非商用なので使わない） | 言葉をアプリの操作に変える | 後で |

- **入れないもの**: 声のクローン。なりすましに使えるため、審査と評判の両面で危うい。
- **見張り役（裏方）**: 安全分類（ShieldGemma、Llama Guard）は、画像生成と LLM の出力を見張るのに使う。

## ジャンルごとの機能

ジャンルをアプリの画面に落とし込むと、次のようになる。

### すべての画面に共通する枠

- **名前は「やりたいこと」で付ける**: 一般ユーザーにはジャンル名が伝わらないので、「これ何？」「文字にする」のような動詞にする。ジャンル名は小さく添える。
- **モデルを切り替えて比べる**: 画面の上でモデルを選ぶ。同じ入力を 2 つのモデルに渡して、並べて比べられる。
- **計測バー**: 実行中は画面の下に、読み込み時間、最初の出力までの時間、速さ、メモリを出す。終わったら、そのまま共有カードにできる。
- **機内モードの案内**: 「機内モードにして試してみて」と促し、外に送っていないことを体感してもらう。
- **入力の口をそろえる**: カメラ、写真、マイク、貼り付けに加えて、ほかのアプリの共有シートから受け取れるようにする。

### 言葉を扱う

- **テキスト生成 →「話す」**:
    - ふつうのチャット。
    - **速さ比べ**: 同じ質問を 2 つのモデルに投げて並べる。
    - **クラウド相当テスト**: 固定問題を解かせ、結果を年表に置く（機能 2）。
    - 測る数値: tok/s、最初のトークンまでの時間、5 分後の落ち方。
- **翻訳 →「訳す」**:
    - 2 欄の翻訳画面。共有シートで受け取った文もそのまま訳す。
    - 翻訳専用の小さいモデルと汎用 LLM を並べ、「専用のほうが小さくて速い」を見せる。
    - 測る数値: 1 秒あたりの文字数。
- **意思決定 →「振り分ける」**:
    - 質問を 1 つ書く（例:「これはレシート？」）。写真や文をまとめて流すと、はい/いいえ、選択肢、点数が一瞬で出る。
    - アルバムの写真を一括で振り分けるデモを看板にする。
    - d1-omni なら、画像や音声を説明文にせず直接判定できる。
    - 測る数値: 1 件あたりのミリ秒、1 秒あたりの件数。
- **埋め込み →「言葉で探す」**:
    - 写真やメモに索引を作り、「海で撮った夕焼け」のような言葉で探す。
    - 測る数値: 索引作りの速さ（件/秒）、検索にかかるミリ秒。
- **関数呼び出し →「話して操作する」**:
    - 「明日 7 時に起こして」を、アプリ内のおもちゃの操作（タイマー、メモ、ライトの点灯）に変える。
    - OS やほかのアプリは操作しない。審査で説明しにくくなるため。
    - 測る数値: 正しい操作を選べた割合。

### 画像を読む

- **VLM →「これ何？」**:
    - カメラを向けて質問する、スクショに質問する、レシートを読む。詳しくは次の章。
    - 測る数値: 画像のエンコード時間と、回答の速さを分けて出す。
- **OCR →「文字にする（紙）」**:
    - 撮った紙を文字に起こす。同じ写真を VLM にも読ませ、速さと正確さを並べる。
- **背景除去・切り抜き →「切り抜く」**:
    - タップした物だけを切り抜き、ステッカーとして保存する。
    - 測る数値: 1 枚あたりの時間。
- **深度推定、超解像、物体検出 →「写真ラボ」**:
    - 写真を少し動かして立体に見せる、古い写真をくっきりさせる、カメラ映像の物に枠と名前を付ける。
    - 測る数値: 物体検出は 1 秒あたりのフレーム数、ほかは 1 枚あたりの時間。

### 音を扱う

- **文字起こし →「文字にする（声）」**:
    - 録音や音声ファイルを文字にし、そのまま要約や翻訳につなげる。
    - 測る数値: 実時間の何倍速で起こせるか。
- **TTS →「読み上げる」**:
    - 文を貼って読ませる。声は用意したものから選ぶだけにする（声のクローンはしない）。
    - 測る数値: 最初の音が出るまでの時間、実時間比。
- **音源分離 →「ボーカルを消す」**:
    - 手持ちの曲ファイルを、伴奏とボーカルに分ける。
    - 著作物を扱うので、結果は端末内で聴くだけにし、共有ボタンは置かない。
- **音楽・効果音生成 →「音を作る」**:
    - 「雨の音」「拍手」のような短い音を作る。
    - 測る数値: 10 秒の音を作るのにかかる時間。
- **音声で直接会話（omni）→「声で話す」**:
    - 押して話すと、声で返ってくる。
    - 測る数値: 話し終えてから返答の声が出るまでの遅れ。会話として使えるかの分かれ目になる。

### 画像を作る

- **画像生成 →「絵を描く」**:
    - プロンプトから画像を作る。ステップが進む様子を見せ、待ち時間を楽しませる。
    - 見張り役を通った画像だけを表示する。通報ボタンを置く。
    - 測る数値: 1 枚あたりの秒数。
- **SVG 生成 →「アイコンを作る」**:
    - 説明から SVG を作り、見た目とコードを並べて表示する。書き出しもできる。
    - 測る数値: 生成時間、正しく描画できた割合。

### 裏方

- **安全分類**: 専用の画面は持たない。画像生成と LLM の出力を見張る。設定から、見張りが何を止めたかを確かめられるようにする。

## VLM（画像を読むモデル）

VLM は、ローカルの価値が一番伝わるジャンルとして主役に置く。写真、レシート、スクショには個人情報が写りがちで、外に送らずに済むことに意味があるからだ。

### できること

| 用途 | 例 | このアプリでの位置づけ |
| --- | --- | --- |
| 文字を読む・翻訳する | 看板、メニュー、説明書、手書きのメモ | 写真の翻訳のレシピ（最優先） |
| 文書を構造化する | レシートから店名・日付・合計、名刺から連絡先 | お金や個人情報を外に出さない例として見せる |
| スクショに質問する | 「通知を切るにはどこを押す？」「このエラーは何？」 | 画面に写る個人情報を守れる |
| 写真を説明する・質問に答える | 「この植物は何？」「この料理の材料は？」 | ジャンル別お試しの入口 |
| 分類・確認する | 写真の振り分け、個人情報が写っていないかの確認 | `decide()` と組み合わせた写真の整理のレシピ |
| 表やグラフを読む | 「一番伸びたのはどこ？」 | お試しの題材 |
| 位置を答える（一部のモデル） | 「猫はどこ？」に枠で答える | Moondream、Qwen-VL、Florence-2 |
| 短い動画を要約する（一部のモデル） | SmolVLM2、Qwen-VL | スマホではまだ重い。後回し |

### 苦手なこと

- **数える**: 5 人を超えるとよく間違える。
- **細かい文字**: モデルが内部で画像を縮小するため、小さい文字を読み落とす。
- **もっともらしい嘘**: 写っていないものを「ある」と言う。小さいモデルほど多い。
- **専門的な判断**: 病気の診断やキノコの毒の有無は、それらしく答えるが信用できない。アプリに注意書きを出す。
- **人物の特定**: プライバシーの面で機能にしない。

苦手なことは検証機能の題材にする。たとえば同じ写真で人数を数えさせると、モデルの差と限界が一目でわかる。

### 候補モデル

| モデル | 大きさ | 役割 | 確認が要ること |
| --- | --- | --- | --- |
| SmolVLM / SmolVLM2 | 256M、500M、2.2B | 最初の一体験。審査員の端末でもすぐ動く | |
| LFM2-VL | 450M、1.6B | 速さの見せ場 | ライセンス |
| FastVLM（Apple） | 0.5B、1.5B、7B | 速さの見せ場。画像の読み込みを速くする設計 | 研究用ライセンスで商用に使えるか。llama.cpp 以外の経路になりそう |
| Moondream 2 | 約 1.9B | 「これ何？」と位置の指し示し | |
| Florence-2 | 0.23B、0.77B | キャプション、OCR、物体検出（会話はしない） | llama.cpp 以外の経路になりそう |
| Qwen3-VL | 2B、4B、8B など | 写真の翻訳の本命。多言語の文字読み取りが強い | |
| Gemma 4（E2B、E4B） | 実効 2B、4B | 画像と音声。E2B は FeedOwn に登録済みで実機検証 2 に使う | Gemma の利用規約 |
| InternVL3 | 1B、2B など | 図表や文書 | |
| MiniCPM-V / MiniCPM-o | 約 4〜8B | スマホ向けの定番。o は音声つき | 商用には登録が要る |
| Phi-4-multimodal | 約 5.6B | 画像と音声。MIT ライセンス | |
| PaddleOCR-VL、Granite-Docling | 約 0.9B、258M | 文書・レシートの読み取り | |

- **llama.rn で動かせるか**: Qwen 系、Gemma 系、SmolVLM、InternVL、MiniCPM-V、LFM2-VL は llama.cpp の mmproj 方式で動いた実績がある。採用前に、GGUF と mmproj が配布されているかを一つずつ確かめる。
- **一覧の時点**: 2026 年 6 月時点の知識による。採用を決める前に新しいモデルを洗い直す。

## 個人が作った派生モデル

Qwen4-35B-A3B を日本語向けに追加学習したもののように、個人が派生モデル（ファインチューンやマージ）を Hugging Face で配ることは多い。「日本語に強くなった」「元より速い」といった触れ込みを、自分の端末で数字で確かめられるようにする。「X の投稿を追試する」という目玉と同じ考え方の延長になる。

### 取り込み方

- **Hugging Face から追加**: リポジトリ名か URL を貼ると、中の GGUF ファイルを一覧にする（Hugging Face の API でファイル名とサイズを取る）。量子化の種類を選んでダウンロードする。
- **ダウンロード前に確かめること**:
    - サイズと、この端末の RAM で動きそうか（大型なら mmap 前提であることを示す）。
    - 分割 GGUF（`-00001-of-00003`）と、VLM の mmproj を一緒に取る必要があるか。
- **ダウンロード後に確かめること**: llama.rn の `loadLlamaModelInfo` で、重みを載せずに GGUF の中の情報を読む。
    - アーキテクチャ（`general.architecture`）が、組み込みの llama.rn で動くか。動かなければ、ここで止めて理由を出す。
    - チャットテンプレート（`tokenizer.chat_template`）があるか。なければ元モデルのテンプレートを選ばせる。
    - 元モデル（`general.base_model.*`）が書かれていれば、それに紐づける。
- **ライセンス**: モデルカードに書かれたライセンスを表示し、同意してから使う。読めないときは「不明」と出す。
- **認証が要るリポジトリ**: 最初は対象外にする。対応するなら、ユーザーの Hugging Face トークンを `expo-secure-store` に入れる。

### 元モデルと並べる

- **派生の系譜を見せる**: 派生モデルは元モデルの下にまとめて表示する（量子化違いをまとめるのと同じ仕組み）。
- **同じ条件で比べる**: 標準ベンチとクラウド相当テストを、元モデルと派生モデルの両方で回し、差を並べる。
    - 速さの差: tok/s、読み込み時間、メモリ。
    - 賢さの差: 固定問題の正答率。日本語特化をうたうモデルのために、日本語の固定問題セットも用意する。
- **共有カード**: 「元モデルより日本語の正答率 +12 点、速さは同じ」のようなカードを作れる。作者が自分のモデルを宣伝する道具にもなり、作者側から広まる経路になる。

### ランキングでの扱い

- 結果は、モデル名ではなくファイルの sha256 で区別する。同じ名前の別ファイルが混ざらない。
- **表に出すのは公式の一覧に載せたモデルだけ**: ユーザーが追加した派生モデルの結果も集めはするが、運営が確かめるまでは公開の表に名前を出さない。
    - 検閲を外したモデル（abliterated など）を、アプリが見つけやすくしてしまうのを防ぐため。年齢区分と App Store 1.1 に響く。
    - 多くの人が測った派生モデルは、運営が確かめたうえで公式の一覧に載せる。ランキングが、良い派生モデルを見つける場にもなる。

### 守るための仕組み

- **自分で入れたモデルは自己責任と明示する**: 追加の画面で一度だけ同意を取る。
- **出力の見張りは外さない**: 派生モデルの出力にも、公式モデルと同じ見張り役と報告ボタンを付ける。
- **落ちても巻き込まない**: 読み込み中に落ちた派生モデルは、次に起動したときに印を付け、自動では読み込まない（クラッシュの目印）。
- **llama.rn 以外は最初は対象外**: executorch など、ほかのランタイム向けの派生モデルは、需要を見てから考える。

## アプリアイコン

Nano Banana（Gemini の画像生成）で作る。

### 方針

- **モチーフは「火花」1 つに絞る**: ホーム画面では 60px 前後まで縮むので、要素は 1 つ、細い線は使わない。
- **文字は入れない**: 「H」や「Hibana」の文字は、縮むと読めず、ほかの言語圏で意味も伝わらない。
- **色**: 夜空のような濃い紺か黒の地に、白から橙、黄色の光。Ember（燠火）と並べたときに区別がつくよう、Ember は赤くくすぶる火、Hibana は一瞬はじける明るい光、と描き分ける。
- **避けるもの**: MTG のマナシンボルや、実在のロゴに似た形（Spark 系のロゴや、AI 企業の星形のロゴ）。
- **ストアの決まり**:
    - iOS は 1024×1024 の正方形で、透過なし。角丸はシステムが付けるので、画像には付けない。
    - Android はアダプティブアイコンで、前景と背景に分ける。前景の主要部分は中央の約 66% の円に収める（外側は端末によって切られる）。
    - iOS 18 以降のダーク、色合いの変えられるアイコンと、Android 13 以降のテーマアイコン（単色）も用意する。

### プロンプト

英語のほうが指示が通りやすいので英語で書く。どれも最後に共通の条件を付ける。

**共通の条件**（各プロンプトの末尾に付ける）:

```
Square 1:1 app icon, 1024x1024, full-bleed artwork filling the entire canvas edge to edge.
No rounded corners, no border, no frame, no drop shadow outside the artwork, no transparency.
No text, no letters, no numbers, no logos, no watermark.
Single centered subject that stays recognizable when scaled down to 60x60 pixels.
Simple bold shapes, no thin lines, no tiny details.
```

**案 A: はじける一点の火花**（第一候補）

```
A single bright spark bursting at the center, like the instant a flint strikes steel.
A small white-hot core with six to eight short, thick rays radiating outward in warm gold and orange,
a few tiny glowing particles flying off. Deep navy to near-black background with a subtle radial glow
behind the spark. Modern, minimal, flat-vector style with a soft inner glow. Feels energetic, quick, and hopeful. Square 1:1 app icon, 1024x1024, full-bleed artwork filling the entire canvas edge to edge.
No rounded corners, no border, no frame, no drop shadow outside the artwork, no transparency.
No text, no letters, no numbers, no logos, no watermark.
Single centered subject that stays recognizable when scaled down to 60x60 pixels.
Simple bold shapes, no thin lines, no tiny details.
```

**案 B: 手のひらの中の火花（端末の中で動く AI）**

```
A rounded-square smartphone-like silhouette, very simplified, seen from the front, in dark charcoal,
with a single bright gold-orange spark glowing at its center as if the device itself is igniting.
The spark's light spills softly onto the device edges. Deep navy background.
Minimal geometric flat-vector style, strong contrast, calm and premium.
Square 1:1 app icon, 1024x1024, full-bleed artwork filling the entire canvas edge to edge.
No rounded corners, no border, no frame, no drop shadow outside the artwork, no transparency.
No text, no letters, no numbers, no logos, no watermark.
Single centered subject that stays recognizable when scaled down to 60x60 pixels.
Simple bold shapes, no thin lines, no tiny details.
```

**案 C: 火花でできたチップ（ローカル AI の計測）**

```
A small, simplified microchip shape seen from above, square with a few short thick pins on each side,
rendered in dark graphite, with a bright spark bursting out of its center in white, gold and orange.
A faint circular glow behind it. Deep navy background. Flat-vector, bold, geometric, high contrast.
Square 1:1 app icon, 1024x1024, full-bleed artwork filling the entire canvas edge to edge.
No rounded corners, no border, no frame, no drop shadow outside the artwork, no transparency.
No text, no letters, no numbers, no logos, no watermark.
Single centered subject that stays recognizable when scaled down to 60x60 pixels.
Simple bold shapes, no thin lines, no tiny details.
```

**案 D: 和の線香花火**

```
A single Japanese senko-hanabi sparkler moment: a glowing orange molten bead at the center
with delicate but bold branching sparks spreading outward in gold, like a pine-needle pattern,
simplified into clean graphic shapes. Deep indigo night background with a gentle vignette.
Elegant, minimal, flat-vector with soft glow, Japanese aesthetic without any text or symbols.
Square 1:1 app icon, 1024x1024, full-bleed artwork filling the entire canvas edge to edge.
No rounded corners, no border, no frame, no drop shadow outside the artwork, no transparency.
No text, no letters, no numbers, no logos, no watermark.
Single centered subject that stays recognizable when scaled down to 60x60 pixels.
Simple bold shapes, no thin lines, no tiny details.
```

### 書き出し用の追加プロンプト

案が決まったら、同じ絵を基準にして次を作る。Nano Banana は前の画像を元に直せるので、決まった画像を渡して頼む。

**Android の前景**（背景を単色にして、後で切り抜く）:

```
Using the attached icon, isolate only the spark (and the device/chip if present) on a plain,
solid #00FF00 green background so it can be cut out. Keep the subject the same design and colors,
scaled so it fits inside the central 60% of the canvas with generous empty margin on all sides.
1024x1024, no text, no shadow on the background.
```

**Android の背景**:

```
Using the attached icon, recreate only the background without the subject:
the same deep navy to near-black gradient with the subtle radial glow at the center. 1024x1024, no text.
```

**単色版（Android のテーマアイコン、iOS の色合いアイコン）**:

```
Using the attached icon, create a single-color silhouette version: the spark shape in solid white
on a solid black background, no gradients, no glow, no particles smaller than 3% of the canvas.
Same composition and proportions. 1024x1024, no text.
```

**ダーク版（iOS 18 以降）**:

```
Using the attached icon, create a dark-mode variant: keep the spark identical, make the background
pure black with no gradient so the system can place it on a dark home screen. 1024x1024, no text.
```

### できたもの（2026-12-10）

案 A（はじける一点の火花）で作った。元の画像と書き出した画像は `apps/mobile/assets/images/icon/` にある。

| ファイル | 用途 |
| --- | --- |
| `hibana-icon-source.png` | Nano Banana で作った元の画像（1254×1254） |
| `hibana-icon-ios-1024.png` | iOS のアイコン |
| `hibana-adaptive-foreground-1024.png` | Android の前景（火花を 76% に縮め、丸いマスクでも切れない大きさ） |
| `hibana-adaptive-background-1024.png` | Android の背景（`#000624` の単色。`backgroundColor` で代えてもよい） |
| `hibana-adaptive-monochrome-1024.png` | Android のテーマアイコン（透過に白い星形） |
| `hibana-icon-ios-tinted-1024.png` | iOS 18 以降の色合いアイコン（黒地に白い星形） |

- 単色版は、元の画像の 7 本の光の筋の向きと長さを測り、星形として描き直したもの。
- iOS の色合いアイコンを Expo SDK 58 でどう指定するかは未確認。

### 作ったあとに確かめること

- 60px と 120px に縮めて、ホーム画面で何の絵かわかるか。Ember、FeedOwn と並べて区別がつくか。
- Android の前景が中央の円に収まっているか（丸、角丸、しずく形のマスクで切れないか）。
- 生成画像に、うっすら文字や透かしが混ざっていないか。
- 似たアイコンのアプリが App Store と Google Play にないか（「spark」「AI」で検索）。
- 生成した画像をアプリアイコンとして配ってよいか、使う前に Gemini の利用規約の画像生成の項を確かめる（未確認）。

## 技術基盤

基盤は FeedOwn の `src/ai/` を出発点にする。後から足すと大変なのは、モデル登録、ダウンロード管理、端末判定の 3 つなので、最初から作る。

### ひな形

アプリの土台は [ReactNativeExpoBoilerplate](https://github.com/kiyohken2000/ReactNativeExpoBoilerplate) にする。

- **中身**（2026-10 時点の master）:
    - Expo SDK 58、React Native 0.88、JavaScript
    - React Navigation 7（stack、bottom tabs、drawer、top tabs）
    - Redux Toolkit、react-native-storage（AsyncStorage）
    - Skia、Lottie、expo-updates、`src/` からの import 別名（babel module-resolver）
- **FeedOwn と同じ土台**: FeedOwn のモバイル版も同じひな形から作っている。`src/` の構成（`scenes`、`routes`、`slices`、`theme`、`utils`）と import 別名がそろうので、`src/ai/` はほぼそのまま持ってこられる。
- **消すもの**:
    - ログイン周り（SignIn、SignUp、ダミーユーザーの `UserContext`、`isAutoLogin`）。アカウントを作らない方針なので不要。
    - サンプル画面（Read/Write のトップタブ、Drawer、Post、Print）と `__DELELE_ME__/`。
- **足すもの**:
    - `expo-dev-client` と EAS の設定。llama.rn などのネイティブモジュールがあるので Expo Go では動かない。FeedOwn の `eas.json` を下敷きにする。
    - `app.json` を `app.config.js` にする。entitlement（`increased-memory-limit`）やカメラ、マイクの権限文言を条件付きで書けるようにするため。
    - `expo-file-system`（モデルのダウンロード）、`expo-device`（機種名と RAM）、カメラ、マイク、写真の各モジュール。
    - 計測の履歴が増えるので、保存は AsyncStorage ではなく `expo-sqlite` にする。設定は react-native-storage のままでよい。
- **タブの構成（案）**:
    - **試す**: やりたいこと別の画面の一覧（ジャンルごとの機能）
    - **測る**: 標準ベンチと、クラウド相当テスト
    - **比べる**: みんなの結果とランキング
    - **モデル**: ダウンロード済みのモデルと容量の管理
    - **設定**
- **古い依存**: axios 0.21、ESLint 6、`react-test-renderer` 16 などは古いが、FeedOwn と同じなので最初はそのままにする。困ったときに上げる。

### 表示言語

UI の言語は、端末の言語に合わせて自動で切り替える。FeedOwn は `expo-localization` を入れているだけで、画面の文言は日本語で書き込んでいる。Hibana では最初から文言を辞書に分ける。

- **最初の言語**: 日本語と英語。それ以外の言語の端末では英語を出す。X で広める先が日米なので、この 2 つで足りる。
- **仕組み**:
    - 端末の言語は `expo-localization` の `getLocales()` で取る。
    - 文言の辞書は `i18next` と `react-i18next` で引く。画面のコードに文字列を直接書かず、キーで引く。
    - アプリの外で言語を変えて戻ってきたときにも追いつくよう、`useLocales()` で変化を拾う。
- **アプリごとの言語設定**:
    - iOS の「設定 > アプリ > 言語」と Android 13 以降のアプリ別言語に出るよう、対応言語を `app.config.js` で宣言する（`expo-localization` の config plugin で `supportedLocales` を指定する）。
    - ひな形の `CFBundleDevelopmentRegion: ja_JP` は `en` に変える。基準の言語を英語にしておくと、辞書にない言語の端末で英語が出る。
    - アプリ内に言語の切り替えは置かない。端末側の設定に任せる。
- **権限の文言**: カメラ、マイク、写真の利用目的の説明も、日本語と英語の両方を用意する（Expo の `locales` 設定）。審査で見られる。
- **言語で変わる中身**:
    - **お試しの初期プロンプトと例文**: UI の言語に合わせる。翻訳の初期の向きも「端末の言語 ↔ 英語（端末が英語なら日本語）」にする。
    - **固定問題セット**: クラウド相当テストは、英語のセットを共通の基準にする（ランキングで比べるため）。日本語のセットは追加で回せるようにし、日本語特化の派生モデルの比較に使う。
    - **共有カードと結果ページ**: カードは作った人の UI の言語で作る。結果ページはブラウザの言語に合わせる。
    - **ストアの掲載情報**: 説明文とスクリーンショットを日本語と英語で用意する。
- **数値と日付**: tok/s や日付の書き方は `Intl` で端末の地域に合わせる。

```mermaid
flowchart TB
  subgraph 機能
    F1[端末で検証]
    F2[クラウド相当表示]
    F3[ジャンル別お試し]
    F4[レシピ]
  end
  subgraph 共通の基盤
    B1["モデル登録<br/>リモートの JSON<br/>同種モデルは OTA なしで追加"]
    B2["ダウンロード管理<br/>中断からの再開、容量の表示<br/>iCloud バックアップの対象外"]
    B3["端末判定<br/>RAM で選べるモデルを絞る<br/>みんなの計測から速さを予測"]
  end
  subgraph ランタイム層（メモリに載せるモデルは常に 1 つ）
    R1["llama.rn<br/>テキスト・VLM・decide()<br/>35B-A3B は mmap で読む"]
    R2["executorch<br/>LLM・OCR・画像系<br/>FeedOwn で運用中"]
    R3["その他のネイティブ<br/>TTS・画像生成・音声<br/>ジャンルごとに追加"]
  end
  機能 --> 共通の基盤 --> ランタイム層（メモリに載せるモデルは常に 1 つ）
```

- **モデル登録**: リモートの JSON に置く。同じ種類のモデルなら、ストアの審査も OTA も通さずに足せる。新しい種類のモデルを動かすコードは、審査に出すビルドで足す。
- **ダウンロード管理**: 中断から再開できること、使う容量を最初に見せること、iCloud のバックアップから外すことを必須にする。35B-A3B は約 20GB になる。
- **端末判定**: 端末の RAM で選べるモデルを絞る（FeedOwn と同じ）。みんなの計測結果が集まれば、ダウンロード前に速さを予測できる。
- **ランタイム層**: llama.rn と executorch を、モデルごとに向いているほうで使う。メモリに載せるモデルは常に 1 つで、切り替えるときは前のモデルを解放する（FeedOwn の `runWithLlamaRn` と同じ考え方）。
- **大型モデルの読み込み**: 35B-A3B は RAM に収まらないので、重みをフラッシュから読みながら動かす（mmap）。iOS のメモリ上限を上げる entitlement（`increased-memory-limit`）が要るかは、実機検証で決める。

### irodori-TTS をスマホで動かす（2026-12-10 調べ）

irodori-TTS は LLM ではないので llama.rn では動かない。executorch 1.0 の TTS の口（`useTextToSpeech`）も、対応しているのは Kokoro だけ。そのため、3 つ目のランタイムが要る。

- **モデルの中身**:
    - 文章を読む部分（テキストエンコーダ）と、音声のもとを少しずつ作る部分（DiT）、音声に戻す部分（DACVAE のデコーダ）でできている。
    - 元の版（500M-v3、v4.1-Small）は、DiT を 40 回ほど回して作るので、スマホでは重い。
    - **v4.1-Small-MF**（2026-09 公開、MIT）は、4 回で作れるように学習し直した版。スマホではこれを第一候補にする。
- **スマホで動いている例**:
    - **ONNX 版**: 「Onsei」という iOS アプリ向けに、v4.1-Small-MF などを ONNX に変換したものが Hugging Face にある（raratu/Onsei-iOS-Models）。
        - 処理の分け方（`context_kv.onnx` と `dit_step.onnx`）と、ダウンロード検証用の `manifest.json`（sha256 付き）がそろっている。
        - ライセンスは部品ごとに MIT と Apache 2.0。
    - **GGUF 版**: 500M-v3 の GGUF（Q4_K で約 850MB）がある（cstr/irodori-tts-GGUF）。ただし CrispASR という C++ の実行環境向けで、React Native から呼ぶ口はない。4 回版（MF）の GGUF はまだない。
- **案**:
    1. **ONNX Runtime（`onnxruntime-react-native`）で ONNX 版を動かす（第一候補）**: iOS と Android の両方で動く。4 回の繰り返しは JS から回せる。Onsei の分け方をそのまま使える。
    2. **GGUF 版を自前のネイティブモジュールで包む**: ggml なので Metal で速く動く見込みがある。ただし、ネイティブの作業が大きい。40 回版しかないので遅い。
    3. **executorch 用に自分で書き出す**: ランタイムを増やさずに済むが、DiT の書き出しは手間が大きい。
- **案 1 の課題**:
    - **サイズ**: 公開されている ONNX は fp32 で、声のクローンに使う部品（`speaker_encoder`、`dacvae_encode`）を除いても約 3.1GB ある。内訳はテキストエンコーダと DiT がそれぞれ約 1.27GB、デコーダが約 260MB。fp16 か int8 に変換し直さないと、メモリの少ない端末では動かない。
    - **声の選び方**: クローンは使わず、文章で声を指定する Voice Design（「落ち着いた女性の声」など）で、用意した声を数種類出す。クローン用の部品はダウンロードしない。
    - **トークナイザ**: `tokenizer.json` を JS で扱う方法が要る。
    - **ランタイムの確認**: `onnxruntime-react-native` が Expo SDK 58（New Architecture）で動くか。Expo 向けの自動リンクの修正が最近入っている。iOS で Core ML、Android で NNAPI などの高速化が使えるかも確かめる。
    - **透かし**: 公開されている ONNX 版には、合成音声だと示す透かし（SilentCipher）が入っていない。合成音声であることは画面で示す。
- **検証 3 として足す**: v4.1-Small-MF の ONNX 版を、iPhone と Android で動かす。1 文（約 3 秒の音声）を作るのにかかる時間とメモリを測る。実時間より速ければ読み上げに使える。

### ジャンルごとのランタイム（2026-12-10 調べ）

executorch の公式モデル一覧（Hugging Face の software-mansion）と、手元の react-native-executorch の `models.ts` を見て割り当てた。ライセンスはモデルの配布元に書かれたもの。

| ジャンル | ランタイム | モデル | ライセンス | メモ |
| --- | --- | --- | --- | --- |
| テキスト生成 | llama.rn | Qwen、LFM、Gemma の GGUF | Apache 2.0、lfm1.0、Gemma | 35B-A3B も llama.rn |
| VLM | llama.rn | Gemma 4 E2B + mmproj、LFM2.5-VL など | Gemma、lfm1.0 | executorch にも LFM2.5-VL と Gemma 4 E2B がある |
| 意思決定 | llama.rn | `decide()`、d1-omni | lfm1.0 | |
| 翻訳 | llama.rn | HY-MT2 の GGUF | Apache 2.0 | executorch 版（Hy-MT2-1.8B）もある。opus-mt は英独西仏だけ |
| TTS（日本語） | ONNX Runtime | irodori-TTS v4.1-Small-MF | MIT | 前の項。代わりの案は Supertonic 3（executorch、OpenRAIL、日本語あり） |
| TTS（英語など） | executorch | Kokoro-82M | Apache 2.0 | 日本語はない |
| 文字起こし | executorch | Whisper（tiny、base、small の多言語版）、Qwen3-ASR | Apache 2.0 | 日本語は多言語版で。Moonshine は英語だけ |
| 画像生成 | executorch | SDXS-512-DreamShaper | OpenRAIL++ | 商用で使えるが、利用制限を利用規約に引き継ぐ必要がある |
| 切り抜き | executorch | U2NetP、RF-DETR（セグメンテーション）、MediaPipe Selfie | Apache 2.0 | |
| 物体検出 | executorch | RF-DETR nano | Apache 2.0 | |
| 深度推定 | executorch | Depth Anything V2 / 3 Small、ZipDepth | Apache 2.0、MIT | |
| 消しゴム（写真の一部を消す） | executorch | MI-GAN | MIT | ジャンル表にはないが、切り抜きと並べられる |
| OCR | executorch | PP-OCRv6、EasyOCR | Apache 2.0 | 日本語の文字に対応しているかは要確認 |
| 埋め込み | executorch | 多言語 MiniLM、distiluse、CLIP、EmbeddingGemma | Apache 2.0、MIT | llama.rn の埋め込みでもよい |
| 音声で直接会話 | executorch | Gemma 4 E2B omni | Gemma | |
| 見張り役 | executorch | Privacy Filter（個人情報の検出） | Apache 2.0 | 有害表現の分類は別に要る（ShieldGemma を llama.rn で） |
| SVG 生成 | llama.rn | Unlimited-SVG（GGUF があれば） | 要確認 | |
| 音源分離、音楽生成 | 未定 | Demucs、Stable Audio Open Small | | 「後で」のジャンル。executorch の voice-isolator（Apache 2.0）は声と雑音を分けるもので、ボーカル除去とは違う |

- **使わないと決めたもの**（非商用か AGPL のため）: YOLO26、FastSAM（AGPL-3.0）、Hammer 2.1、Reverb-TTS（CC BY-NC 4.0）、RMBG。
- **ランタイムは 3 つ**: llama.rn（言葉と画像を読む系）、executorch（画像、音声、埋め込み）、ONNX Runtime（irodori-TTS だけ）。ONNX Runtime を入れるかは検証 3 で決める。
- **executorch の速さ**: iOS は Core ML、MLX、XNNPACK、Android は Vulkan、QNN（Snapdragon）、XNNPACK の書き出しが用意されていて、端末ごとに速いものが自動で選ばれる。
- **確かめること**: 手元の `node_modules` の react-native-executorch は FeedOwn の 1.0.0 と食い違っている可能性があるので、Hibana のリポジトリで入れ直してから型を確かめる。

### 公開リポジトリと MIT ライセンス

Hibana のリポジトリは公開し、MIT ライセンスにする。そのための決まりごと。

- **持ってくるコード**: ひな形も FeedOwn も MIT なので、そのまま持ってこられる。元の著作権表示は残す。
- **モデルの重みはリポジトリに入れない**: 重みはアプリが Hugging Face から取ってくるだけにする。重みのライセンスは、アプリのコードの MIT とは別に、モデルごとの表示と同意で扱う。
- **AGPL のモデルは、公開しても使わない**:
    - Hibana のコードは MIT のまま保ちたい。
    - GPL 系のライセンスは App Store の配布条件と相性が悪い。
    - 「非商用のモデルは使わない」も、そのまま続ける。MIT だと、誰でもフォークして商用に使えるため。
- **秘密はリポジトリに置かない**:
    - ランキングのサーバーの鍵、App Attest と Play Integrity の検証に使う設定は、Cloudflare の secrets と EAS の環境変数に置く。
    - サーバー（Cloudflare Workers）のコードも同じリポジトリに入れてよいが、`wrangler.toml` に秘密を書かない。
- **不正対策は「手の内が見えている」前提で作る**:
    - 送信の形式も計測のコードも誰でも読めるので、偽の結果を送るのは簡単になる。
    - 正しいアプリから送られたかは、サーバー側で App Attest と Play Integrity を検証して決める。機種ごとの代表値は中央値にする。
- **固定問題セットも公開される**:
    - 端末で解かせる以上、問題は端末に届くので、公開しなくても隠しきれない。
    - 問題と答えは公開を前提にする。配り直してよいライセンスのものだけを使う。
    - 学習データに混ざって点数が上がる心配があるので、問題セットには版番号を付け、ときどき入れ替える。
- **データの出典**: Epoch AI のデータ（CC BY 4.0）など、同梱するデータの出典は `NOTICE` と、アプリ内のライセンス画面に書く。
- **名前は MIT の対象外**: README に「Hibana の名前とアイコンは MIT の対象外」と書く。フォークした人が同じ名前でストアに出せないようにする。
- **公開してよいことが増える**:
    - **公式のモデル一覧**: manifest を Pull Request で受け付けられる。運営が確かめてマージしたものが「公式の一覧」になり、派生モデルの扱いと同じ仕組みで回せる。
    - **計測の透明性**: 計測のコードを誰でも確かめられる。「数字で確かめる」というアプリの信頼にもつながる。

## ストア公開の障害と対策

一番危ないのは、審査員の端末で落ちることと、生成物の中身の 2 つ。どちらも最初から設計に入れる。

| 障害 | 該当する規定 | 対策 |
| --- | --- | --- |
| 審査員の端末で落ちる、試せない | App Store 2.1 | 端末の RAM で選べるモデルを絞る。数百 MB のモデルですぐ一通り試せる流れを作り、審査メモに手順を書く |
| 不適切な生成物（性的な画像、有害な文章） | App Store 1.1、1.2、年齢区分 | 画像生成のプロンプトにローカルの安全フィルタをかける。生成物の報告ボタンを付ける。声のクローンは入れない |
| 生成 AI の報告機能 | Google Play の生成 AI ポリシー | アプリ内で不適切な出力を報告できるようにする（iOS と共通） |
| 数 GB のモデルが iCloud のバックアップに入る | iOS のデータ保存ガイドライン | キャッシュに置くか、バックアップ対象外の印を付ける |
| 「相当」表示が誤解を招く、他社の名前の扱い | App Store 2.3、5.2 | 根拠のベンチ名を添える。時期を主語にする。他社のロゴは使わない |
| モデルのライセンス | App Store 5.2 | モデルごとにライセンスを表示し、規約の同意画面を出す。非商用のモデルは、課金を入れるなら使わない |
| 後からの機能追加 | App Store 2.5.2、OTA の範囲 | 重みの追加ダウンロードは問題ない。新しい種類のモデルを動かすコードは、審査に出すビルドで足す |
| 最低限の機能しかない、同種アプリが多い | App Store 4.2、4.3 | 端末での検証、相当表示、レシピを審査メモで説明する |
| 計測結果の送信 | App Store 5.1.1 | プライバシーラベルに書く。送信前に同意を取り、送る中身を見せる。アカウントを作るなら削除機能も付ける |
| ユーザーが Hugging Face から入れる派生モデル（検閲を外したものを含む） | App Store 1.1、1.2、年齢区分、2.5.2 | 入れるのは重み（データ）だけで、動かすコードは増やさない。公開の表に名前を出すのは運営が確かめたモデルだけ。出力の見張りと報告ボタンは派生モデルにも付ける |
| 写真、カメラ、マイクの権限 | App Store 5.1.1 | 用途を具体的に書く。保存だけなら追加だけの権限にする |
| ネイティブライブラリの 16KB ページ対応 | Google Play の要件 | llama.rn、executorch など、使う推論ライブラリがすべて対応しているか確かめる |

ライセンスで特に注意するもの:

- **Gemma**: 利用規約があり、禁止用途をユーザーに伝える義務がある。
- **Llama**: 表示義務と命名のルールがある。
- **Stable Audio Open Small**: 売上の上限つきのコミュニティライセンス。
- **RMBG 系**: 商用には別契約が要る。
- **irodori-TTS**: 未確認。

Qwen は多くが Apache 2.0。

## 次の一手と未確定事項

次にやるのは、ひな形から Hibana のリポジトリを作り、そこで実機検証をすること（実機検証は Mac セッションで行う）。

**進める順番**

1. ひな形（ReactNativeExpoBoilerplate）から Hibana のリポジトリを作る。「技術基盤 > ひな形」のとおり、ログイン周りとサンプル画面を消し、`expo-dev-client`、EAS、`app.config.js` を入れる。
2. FeedOwn の `src/ai/` をコピーし、llama.rn が動く開発ビルドを作る。
3. 検証用の画面を 1 つ作り、検証 1 と検証 2 をそこで行う。FeedOwn には検証用のコードを混ぜない。

**検証の場所**

- Hibana のリポジトリに、検証用の画面を `__DEV__` の中だけで開けるように作る。作りは FeedOwn の `src/scenes/profile/BenchmarkLab.js` を下敷きにする。
- モデルの定義は FeedOwn の `src/ai/llama/models.js` の形式から始める。ダウンロードは `src/ai/llama/download.js` の `downloadModel` を持ってくる。ただし 1 ファイル前提なので、mmproj と分割 GGUF の扱いを足す必要がある。

**検証 1: 35B-A3B（テキスト）**

- **内容**: iPhone Air で、llama.rn に Q4_K_M（約 20GB）をフラッシュから読みながら動かし、落ちずに何 tok/s 出るかを確かめる。
- **モデル**: Qwen4-35B-A3B の GGUF を第一候補にする。見つからなければ Qwen3.5-35B-A3B にして、iPhone 15 Pro の約 11 tok/s と比べる。
- **読み込み**:
    1. `initLlama({ model, n_ctx: 4096, n_gpu_layers: 99, use_mmap: true, n_cpu_moe: <全層> })` で読み込む。`n_cpu_moe` は専門家の重みを CPU 側（mmap でフラッシュから読む）に置き、それ以外を Metal に載せる設定。
    2. 落ちたら `n_cpu_moe` と `n_gpu_layers` の組み合わせを変えて切り分ける。
    3. それでも落ちる場合は、iOS がアプリを強制終了している（jetsam）可能性がある。entitlement に `com.apple.developer.kernel.increased-memory-limit` を足す。EAS のプロビジョニングの更新が要るので、足す前にユーザーに確認する。
- **測るもの**: 読み込み時間、初回トークンまでの時間、tok/s（短いプロンプトと約 1500 トークン）、5 分間生成を続けたときの 1 分ごとの tok/s、メモリ（Xcode の Memory gauge）、5 分での電池の減り、2 回目の読み込みが速くなるか。
- **ダウンロード**: 中断から再開できるか、20GB のファイルで整合性チェック（`verifyModelIntegrity`）が通るかも見る。
- **判断の目安**:
    - 5 tok/s 以上で 5 分間落ちなければ、目玉にする。
    - 2〜5 tok/s なら、「動くこと自体を確かめる」見せ方にする。
    - それ未満か落ちるなら、目玉から外し、主役を 4〜9B 級と VLM にする。

**検証 2: VLM と d1-omni**

- **VLM**: Gemma 4 E2B（FeedOwn に登録済み）に、同じ unsloth のリポジトリの mmproj を足す。
    - `initLlama` のあと `ctx.initMultimodal({ path: <mmproj>, use_gpu: true })` を呼び、`ctx.getMultimodalSupport()` で vision が有効かを見る。
    - `completion` の `messages` に `image_url` の部品を入れて投げる。引数の形は rc.13 の型定義で確かめる。
    - 画像は自前の写真 3 枚（日本語の看板かメニュー、英語の説明書、風景）を使う。
    - 測るもの: 画像のエンコード時間（画像を渡してから最初のトークンまで）、tok/s、mmproj で増えるメモリ、答えの中身、`releaseMultimodal()` と `release()` のあとにメモリが戻るか。
- **d1-omni-600M**: llama.rn の `decide()` は `lfm2-d1-omni` に対応している（`files` に画像か音声を 1 つ渡す）。公式 GGUF（Q8_0 407MB + mmproj Q8_0 263MB）で、同じ写真を `choice` で分類し、VLM で説明文を作ってから分類する方法と速さを比べる。
- **判断の目安**: 画像 1 枚のエンコードが数秒以内なら、写真の翻訳のレシピは成り立つ。

**検証 3: irodori-TTS（ONNX）**

- 「技術基盤 > irodori-TTS をスマホで動かす」の案 1 を試す。`onnxruntime-react-native` で、raratu/Onsei-iOS-Models の `v4.1-small-mf` を動かす。
- まずは公開されている fp32 のまま 8GB 級の端末で動かす。動いたら fp16 か int8 に変換し直す。
- 測るもの: 約 3 秒の音声を作るのにかかる時間（実時間比）、ピークメモリ、読み込み時間。
- 判断の目安: 実時間より速ければ読み上げとレシピに使う。遅ければ、最初のリリースの日本語 TTS は Supertonic 3（executorch、OpenRAIL、日本語あり）にして、irodori は後で入れる。Kokoro は日本語に対応していない。

**結果の記録**: 端末と日付ごとに表にして、この企画書に足す。

決めたこと（2026-12-10）:

- **最初のリリースの範囲**: 企画書のとおり全部入れる。「最初から」のジャンル 6 つ、標準ベンチ、ランキングのサーバー、Hugging Face からの派生モデルの追加まで。
- **対応 OS**: iOS と Android を同時に出す。
    - ランタイムは両方で動くもの（llama.rn、executorch）を基本にし、Core ML だけで動くモデルは最初は使わない。
    - Android では 16KB ページ対応と Play Integrity を最初から入れる。
- **言語**: JavaScript のまま。FeedOwn の `src/ai/` はコピーで持ってくる。モデル定義（manifest）は検証スクリプトで補う。
- **課金**: 最初は無料で出し、反響を見て課金を足す。後で課金を入れても困らないよう、非商用ライセンスのモデル（RMBG など）は最初から使わない。
- **対応端末**: インストールは制限しない。RAM で選べるモデルを絞る（FeedOwn と同じ）。
- **リポジトリ**: ひな形から新しいリポジトリを作り、この企画書もそちらに移す。FeedOwn には残さない。2026-12-10 に作成済み（https://github.com/kiyohken2000/hibana）。リポジトリは公開し、MIT ライセンスにする（「技術基盤 > 公開リポジトリと MIT ライセンス」）。名前は `kiyohken2000/hibana`。
- **ランキングのサーバー**: Cloudflare Workers と D1 で作る。結果の受け付け、App Attest と Play Integrity の検証、結果ページを Workers に置く。
- **ドメイン**: 独自ドメインは取らず、`workers.dev` か `pages.dev` を使う。共有カードの URL は X に流れたら変えられないので、サブドメイン名（`hibana` など）は最初に押さえる。
- **Bundle ID とパッケージ名**: `net.votepurchase.hibana`（FeedOwn と同じ形）。
- **販売者**: FeedOwn と同じ個人の開発者アカウントで出す。
- **年齢区分**: 17+ を受け入れる（Google Play では成人向けに当たる区分）。自分で入れたモデルの出力までは保証できないため。見張り役と報告ボタンは付ける。
- **モデルのダウンロード元**: Hugging Face から直接取る。manifest にはリビジョン（コミットハッシュ）と sha256 を固定して書き、差し替えに気づけるようにする。作者が消したモデルは一覧から外す。
- **進める順番**: リポジトリを先に作り、検証もそちらで行う（下の「進める順番」）。
- **アプリ名**: Hibana。ホーム画面でも 6 文字で切れない。ストアの名前は「Hibana: ローカル AI ラボ」のように副題を付ける。2026-12-10 に調べた結果:
    - App Store に「Hibana」という名前のアプリは見当たらなかった。似た名前に「HANABI」（ビデオチャット）、「Hibi」（日記、日本語学習）がある。
    - 米国の商標に「HIBANA」が 2 件ある。ソフトウェアを含む第 9 類の出願（2018 年、審査中のまま。指定商品は未確認）と、宝飾品の第 14 類の登録。第 9 類の出願の現状は USPTO の TSDR で確かめる。
    - 又吉直樹の小説『火花』と同じ読みなので、検索では埋もれやすい。副題はその対策も兼ねる。
    - Google Play にも「Hibana」という名前のアプリはない。同名の開発者アカウント（Catan の補助アプリなど）はある。J-PlatPat（日本の商標）はまだ見ていない。
    - ほかの候補（2026-12-10 に調べた結果）:
        - **Mirari**（MTG の宝珠。ラテン語で「驚く」）: MTG のファン製アプリ「Mirari: Card Scanner」が 2026 年 5 月に出ている。ソフトウェアの区分（第 9 類、第 42 類）で「MIRARI」の商標出願が 2026 年 5 月にある（パーソナルカラー診断のアプリ向け、審査中）。ほかに、第 9 類を含む登録商標「MIRARI」を持つ会社もある。
        - **Ponder**（MTG の思案。英語で「考える」）: App Store に「Ponder」を名乗る AI アプリや日記アプリが 7 つ以上ある。「PONDER AI」の商標出願（第 9 類、2024 年、審査中）と、投票アプリ向けの「PONDER」もある。一番混んでいる。
        - ぶつかりにくさは Hibana、Mirari、Ponder の順。
    - 前の案の Kiln は、LLM 評価ツールの Kiln AI と、暗号資産企業 kiln.fi の商標出願とぶつかるのでやめた。

未確定事項:

- [ ] 名前の残りの確認: J-PlatPat（日本の商標）と、米国の「HIBANA」第 9 類の出願（serial 87773923）の現状と指定商品を USPTO の TSDR で確かめる
- [x] 「相当」表示に使う公開ベンチ（2026-12-10 調べ）: **Epoch AI** に決める。
    - **Artificial Analysis は使わない**: データを配り直すには有料の Commercial パッケージが要る。アプリへの同梱は配り直しに当たる可能性が高い。
    - **Epoch AI のデータ**: CC BY 4.0 で、出典を書けば同梱できる。`benchmark_data.zip` で一括で取れる。Epoch が自分で測った GPQA Diamond と、複数のベンチをまとめた Capabilities Index（ECI）を使う。外部から取り込んだ列（ファイル名が `_external`）は元のライセンスに従うので使わない。
    - **載っているローカル向けモデル**: Qwen3（1.7B〜32B、30B-A3B）、Qwen3.5-9B、Qwen3.5-35B-A3B、Qwen3.6-35B-A3B、gpt-oss-20b、Gemma 3（1B〜27B）、Gemma 4（26B-A4B、31B）、Granite 4.0（350M〜micro）、Phi-4 など。
    - **載っていないもの**: Qwen4-35B-A3B（Qwen4 は Max だけ）、Gemma 4 E2B/E4B、LFM 系。これらは「公開スコアなし」と出し、端末での実測だけを見せる。
    - **換算の例**（ECI で、そのスコアに初めて届いたモデルと時期）:
        - Qwen3.5-35B-A3B（143.99）→ 2025 年 4 月の o3（147.03）のころ
        - Qwen3.5-9B（139.52）→ 2024 年 12 月の o1（141.17）のころ
        - Qwen3-8B（132.2）→ 2024 年 9 月の o1-mini（135.27）のころ
        - GPQA Diamond では、Qwen3.5-35B-A3B（0.835）は 2025 年 3 月の Gemini 2.5 Pro（0.838）のころに当たる。
    - 表示は「2025 年春ごろのトップ水準」のように時期を主語にし、モデル名は参考として添える（機能 2 の方針どおり）。
    - データは月ごとに更新されるので、アプリに同梱した版の日付を表示し、サーバーから差分を取れるようにする。
- [x] 画像生成モデルのライセンス（2026-12-10）: SDXS-512-DreamShaper（executorch 対応）は OpenRAIL++ で、商用で使える。モデルの利用制限を Hibana の利用規約に引き継ぐ。
- [ ] irodori-TTS のランタイム（第一候補は ONNX Runtime。検証 3 の結果で決める）
- [x] irodori-TTS のライセンス（2026-12-10 確認）: Aratako の公式モデル（v4.1-Small、500M-v3、500M-v2-VoiceDesign）は Hugging Face 上で MIT。生成した音声の商用利用もできる。
    - 一部のモデルカードには、本人の同意のないなりすましを禁じる倫理上の制限が付いている。声のクローンを入れない方針と合う。
    - v4-Large の重みは Gemma の利用規約なので、MIT のモデルと混同しない。
- [ ] 固定問題セット（2026-12-10 調べ）。端末で自動採点できる選択式と数値の答えのものに絞る。リポジトリが公開なので、配り直してよいライセンスのものだけを使う。
    - **英語（共通の基準）**: MMLU-Pro（MIT、10 択）と GSM8K（MIT、算数）から数十問ずつ選ぶ。
    - **日本語**: JCommonsenseQA（CC BY-SA 4.0、5 択）と MGSM の日本語分（CC BY-SA 4.0、算数）から選ぶ。
    - **使わないもの**:
        - JMMLU: CC BY-NC-ND 4.0（非商用、改変禁止）。
        - GPQA: 閲覧に同意が要る形で配られていて、問題を平文で公開しないよう求められている。公開スコアの参照には使うが、問題は同梱しない。
        - ELYZA-tasks-100: CC BY-SA 4.0 だが、自由記述で採点に別の LLM が要るため、端末だけで採点できない。
    - CC BY-SA のデータはコードの MIT とは別に、データのフォルダにライセンスと出典を置く。
    - 決め残り: 問題数（1 回の計測が数分で終わる量）と、版の入れ替えの頻度。

**参考（スマホでの 35B-A3B の報告）**:

- [How to Run a 35-Billion-Parameter AI Model on Your iPhone（Better Stack）](https://betterstack.com/community/guides/ai/35b-model-on-iphone/)
- [Run a 35B Parameter LLM On Your iPhone（Stork.ai）](https://www.stork.ai/blog/this-trick-runs-a-35b-llm-on-your-iphone)
- [A deep dive into Qwen4-35B-A3B（Flavio Copes）](https://flaviocopes.com/qwen4-35b-a3b/)
