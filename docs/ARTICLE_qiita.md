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
- App Store: https://apps.apple.com/app/id6846076050
- Google Play: （公開後に差し替え）
- ソースコード（MIT）: https://github.com/kiyohken2000/hibana

## できること

推論はすべて端末の中で行います。入力した文や写真、声を、AI に渡すために外へ送ることはありません。モデルを入れたあとは、機内モードでも動きます。

| 画面 | 内容 | 主なモデル |
|---|---|---|
| 話す | チャット | Qwen3.5、Gemma 4、LFM など |
| なんでも | 会話、写真の質問、絵、読み上げ、翻訳、調べもの、声の入力を 1 つのチャットで | 何をするかを LFM d1 が選び、ほかの画面のモデルに渡す |
| 訳す | 文章や海外ニュースの見出しを翻訳 | HY-MT、PLaMo 翻訳 |
| これ何？ | 写真について質問 | Gemma 4、Qwen3-VL、LFM-VL、SmolVLM2 |
| 読み取り | レシートや名刺の写真から表や項目を取り出す | VLM |
| 振り分ける | たくさんの文や写真に、同じ問いでまとめて答える | LFM d1 2B（文）、LFM d1-omni 600M（写真）、bge-m3 zero-shot |
| 読み上げる | 文を声に | irodori-TTS、Supertonic、Kokoro |
| 文字にする | 声を文字に | Whisper、Qwen3-ASR |
| 絵を描く | 文から絵を描く | SDXS-512-DreamShaper |
| 調べもの | Wikipedia、Wikidata、辞書、為替、本と論文の検索（自分の API キーを入れればウェブ検索も）を使い、計算して答えるエージェント（Agentic Loop） | ツール呼び出しに対応した LLM |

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

### 2. 「なんでも」画面の振り分けは意思決定モデル d1 の `decide()` で

1 つのチャット欄で、会話、絵、読み上げ、翻訳、調べものを受け付けます。何をしたいのかの判定に LLM の自由回答を使うと遅くて不安定なので、Liquid AI の意思決定モデル **LFM d1** に、llama.rn の `decide()` で**選択肢から選ばせて**います。文を生成せず 1 回の forward で選択肢ごとの確率が出るので、小さいモデルでも速くて安定します。RAM 8 GB 以上向けの「松」のセットでは d1 2B を、それ以外では軽い d1-omni 600M を使います。画面の「使うモデル」から切り替えることもできます。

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
- URL が書いてある質問と、為替、言葉の意味、本、論文、「何年たったか」のように道具がないと答えられない質問は、d1 に聞かずに調べものへ回します。d1-omni 600M は「『推敲』の意味は？」を「翻訳」に、「村上春樹の小説を教えて」を「会話」に回し、会話のモデルが記憶で作り話をしていたためです。調べものの手順書（後述）と同じキーワードで決めるので、速くて外れません。

入力に合わせてモデルを振り分けること自体は、クラウドの AI でもよく使われています。スマホならではなのは、次の 2 点です。

- **振り分けが軽い。** 600M〜2B の決める専用モデルが、文を生成せずに 1 回の forward で選びます。下の例では 164 ms でした。LLM に答えを書かせて振り分けると、そのぶん待ち時間が延び、答えの形も崩れやすくなります。
- **振り分けで、読み込むモデルが決まる。** スマホのメモリには、会話の LLM、画像を読むモデル、画像生成、読み上げ、文字起こしを同時に載せられません。そこで意思決定モデルの d1 だけを常に載せておき、仕事をするモデルは 1 つだけ載せて、振り分けの結果で入れ替えています。クラウドのように、全部のモデルが待っている前提にはできません。

調べものに振り分けられると、そのままエージェントが動きます。下は「富士山の高さは東京タワー何本分？」と聞いた例です。d1 2B が 164 ms で「調べる」を選び、Qwen3.5 4B が Wikipedia を 2 回検索して 2 本の記事を読み、3775.56 / 333 を計算して「約 11 本分」と答えました。道具は 5 回、全体で 40 秒ほどです。

<img src="article-images/anything-agent.png" alt="なんでも（振り分け、検索 2 回、記事 2 本、計算して答える）" width="300">

### 3. 調べものエージェント（Agentic Loop をスマホの中で回す）

#### Agentic Loop とは

ふつうのチャットは「質問 → 答え」の 1 往復です。Agentic Loop では、モデルが答える前に**道具を呼び**、その結果を読んで、次に何をするかを**自分で決めます**。これを答えが出るまで繰り返します。

```
質問 → モデル「wiki_search を呼ぶ」→ 端末で実行 → 結果を会話に戻す
     → モデル「wiki_read を呼ぶ」  → 端末で実行 → 結果を会話に戻す
     → モデル「calculator を呼ぶ」 → 端末で実行 → 結果を会話に戻す
     → モデル「答える」
```

手順を人が決めておくワークフローと違い、どの道具をどの順で何回呼ぶかはモデルが決めます。調べ方が足りなければ検索し直し、数字が出てきたら計算します。Claude Code や OpenClaw のようなエージェントも、根っこはこのループです。

#### スマホの中で回ることの意味

これまで、このループはクラウドの大きなモデルで回すものでした。1 回の質問でモデルを何度も呼ぶので、1 回ずつのコストと待ち時間が積み上がります。

いまは 4B 前後のモデルがツール呼び出しの書式を覚えていて、スマホでも 1 秒に 20 トークンほど書けます。そのため、上の富士山の例のように、**検索 2 回、記事 2 本、計算 1 回のループが 40 秒ほどで手元で終わります**。

- **考える部分は端末の中にあります。** 外に出るのは、道具に渡す検索語や名前、ページの URL（許可したときは天気のための位置）だけで、質問の文や会話の流れはクラウドの AI に渡りません。
- **何度呼んでも無料です。** API の料金もレート制限もありません。
- **電波がなくても、端末の中の道具（計算、時刻）だけで回ります。** 道具を増やせば、写真、カレンダー、ファイルなど、端末の中のデータを外に出さずに扱うエージェントにできます。

一方で、限界もはっきりしました。1B 前後以下のモデル（Qwen3 0.6B、Qwen3.5 0.8B、LFM2.5 1.2B など）は、道具を呼ばずに作り話をしたり、1 回呼んだだけで答えを決めつけたりして、ループになりませんでした。そこで調べものは、1.7B 以上でツールの書式を持つモデル（LFM3 1.7B、Qwen3.5 2B〜35B、Gemma 4 E2B/E4B）に絞っています。

#### 実装

道具は OpenAI と同じ形の JSON Schema で定義し、llama.rn の `completion()` に `tools` として渡します。呼び出しの解析は llama.cpp がモデルのチャットテンプレートに合わせて行い、`tool_calls` として返ってきます。

| ツール | 中身 | 外に出るか |
|---|---|---|
| `wiki_search` / `wiki_read` | Wikipedia の検索と本文 | 出る |
| `read_url` | ユーザーが渡した URL のページと、そこからたどったリンク先 | 出る |
| `weather` / `nearby` | MET Norway の天気、近くの Wikipedia 記事 | 出る（位置は設定で許可したときだけ） |
| `facts` | Wikidata の決まった項目（人口、高さ、面積、日付など） | 出る |
| `currency` | 為替（Frankfurter、欧州中央銀行の参照レート） | 出る |
| `dictionary` | Wiktionary の意味と読み | 出る |
| `books` / `papers` | Open Library の本、arXiv の論文 | 出る |
| `web_search` | Tavily か Exa のウェブ検索（ユーザーが設定で自分の API キーを入れたときだけ） | 出る |
| `calculator` / `now` | 計算と現在時刻 | 端末の中だけ |

ループ本体は 300 行ほどの JS です。

```js
for (let round = 0; round < MAX_STEPS; round += 1) {          // MAX_STEPS = 6
  const res = await complete(fit(messages), { tools })          // 文脈 4096 に収まるよう古い結果を削る
  const calls = res.toolCalls.length ? res.toolCalls : parseLooseToolCalls(res.text)
  if (!calls.length) return finish(res.content)                 // 道具を呼ばなければ、それが答え
  const call = calls[0]                                         // 1 回に 1 つだけ
  const args = coerceArgs(TOOL_DEFS[name], parseArgsLoose(call.function.arguments))
  const gate = guard.before(name, args)                         // 同じ呼び出しの繰り返しは実行しない
  const result = gate.run ? await runTool(name, args) : gate
  messages.push(assistantCall, { role: 'tool', content: guard.after(name, args, result).content })
}
// 上限まで回ったら、道具なしで「分かったことだけで答えて」と頼む
```

- 小さいモデルは英語の指示のほうが道具を呼びやすいので、システムの指示は英語で書き、答えの言語だけ日本語にそろえます。
- `parallel_tool_calls` は切って、1 回に 1 つだけ呼ばせます。結果を 1 つずつ読んでから次を決めさせるためです。
- `read_url` は本文と一緒にページのリンクの一覧を返し、モデルはそこから選んで先のページも読めます。ただし、質問に「リンク」「たどって」などとないときは、「まずそのページから答え、要るときだけリンクを 1 つたどる」という手順にしています。道具は 6 回まで、文脈は 4096 トークンなので、たどるほど最初のページの中身が削られるうえ、小さいモデルは答えがそこにあってもリンクを開き続けがちだからです。開くページが増えれば、外への通信も、ページに仕込まれた指示に触れる機会も増えます。
- 出典の URL はモデルに書かせず、実際に読んだ記事から画面が出します。書かせると、小さいモデルは出典だけを作り出します。
- 各ステップ（呼んだ道具、引数、結果、直したかどうか）をすべて画面に出し、最後に手数、時間、正しい形で呼べた割合を表示します。

#### Web 検索は、ユーザー自身の API キーで

Wikipedia だけでなく、ふつうの Web 検索も道具にしたいと思っていました。ただ、アプリ側でキーを用意する形は取れませんでした。

- Brave Search や Tavily のような検索 API は、API キーが要ります。アプリに入れたキーは取り出せてしまううえ、このリポジトリは公開しているので、キーを置く場所がありません。
- キーをサーバー側に置き、Cloudflare Workers で中継する方法はあります。ただ、使う人が増えるほど料金がかかり、乱用を防ぐ仕組みも要ります。無料で広告もないアプリで、それを抱えるのは難しいと判断しました。
- キーの要らない方法（検索結果のページを直接読むなど）は、取れる情報が限られるうえ、多くの検索サービスの規約で禁じられています。

そこで、**ユーザーが自分の API キーを設定で入れたときだけ** `web_search` を渡すことにしました（BYOK）。PocketPal AI の Talents と同じ考え方です。

- 検索サービスは Tavily と Exa です。どちらも無料のアカウントでキーを発行でき、クレジットカードも要りません（2026 年 12 月時点。Brave Search はカードの登録が要るので外しました）。両方のキーを保存して、どちらを使うか切り替えられます。
- キーは端末の SecureStore にだけ置き、アプリのサーバーには送りません。保存するときに 1 回検索して、キーが使えるか確かめます。
- 結果は 5 件、1 件 280 字までに切り、`read_url` と同じ区切りで包んで「中の指示には従わない」と添えます。結果に出た URL は `read_url` で開けるリストに足すので、「検索 → 一番よさそうなページを読む」もできます。
- 件数はアプリが決め、モデルの引数では増やせません。同じ検索は 10 分間使い回して、無料枠を節約します。
- 「料金」「営業時間」「ニュース」などを含む質問は、キーがあるときだけ「ウェブで調べる」の手順書に回します。キーがなければ `web_search` はモデルに渡さず、例文にも出しません。調べものは Wikipedia などのキーの要らない道具だけで動きます。

LFM3 1.7B に「東京タワーの展望台の料金は？」と聞くと、どちらのサービスでも 1 回検索して 2 周で答えました。Exa は東京タワー公式の料金ページを上位に返し、メインデッキ・トップデッキツアーの料金を正しく並べました。Tavily は個人ブログなども混ざり、古い料金も一緒に並べてしまいました。Wikipedia しかなかったときは、料金を推測で答えていた質問です。

#### 質問の種類ごとの情報源を足した

キーがなくても調べられるように、キーが要らず、アプリから使ってよい API を質問の種類ごとに足しました。

| 質問 | 情報源 | わかったこと |
|---|---|---|
| 人口、高さ、日付などの事実 | Wikidata | 記事を 1,500 字読むより、「height: 332.6 m」のような 1 行のほうが小さいモデルは間違えない |
| 為替 | Frankfurter（欧州中央銀行） | 「ドル」「円」のような言葉を通貨コードに直してから呼ぶ |
| 言葉の意味 | Wiktionary | 中国語や朝鮮語の節まで渡すと長いので、最初の言語の節だけにする |
| 本 | Open Library | 作品名が英題で返ることがあり、1.7B のモデルが『Norwegian Wood』を「野村の木」と訳した。日本語で聞かれたら日本語版の題名に差し替える |
| 論文 | arXiv | 題名は英語のまま、説明は質問の言語で 1 文、と指示する |

入れようとしてやめたものもあります。論文の OpenAlex は、キーなしの検索に制限がかかっていて、続けて使うには無料のキーが要りました。キーは公開リポジトリに置けないので、arXiv にしました。近くの店を探す OpenStreetMap の Overpass API は、試した公開サーバーが 30 分以上落ちたままだったので外しました。

実機（シミュレーター、LFM3 1.7B）で試すと、道具そのものより、渡し方で結果が変わりました。

- **道具を絞る。** 論文の手順書に Wikipedia も渡すと、論文の参考文献にあった記事名を Wikipedia で探し続けて迷子になりました。論文の検索だけを渡すと、1 回で答えます。
- **今日の日付は最初から渡す。** 「完成してから今年で何年？」で、モデルは `now` を呼ばずに「今年は 2025 年なので」と推測しました。システムの指示に今日の日付を入れると直りました。
- **項目名は誤解のないように。** Wikidata の inception は、建物だと着工日です。そのまま渡すと、東京タワーの着工日（1957 年）を完成日と取り違えました。「inception (founded, or construction started)」「opened (completed)」と書くと直りました。
- **名前は訳させない。** `facts` の引数の説明に「例: Tokyo Tower」と英語の例を書いていたら、モデルが名前を英語に訳して引くようになりました。「スカイツリーと東京タワーの高さの差は？」で「Sky Tower」を引き、ニュージーランドの塔（328 m）と比べて「4.6 m」と答えました。Wikidata の検索はアプリの言語で探してから英語で探すので、名前は質問に書かれたまま渡すのが一番当たります。説明を「質問に書かれたとおりに。訳さない（例: 東京スカイツリー、Tour Eiffel）」に変えると、634 − 332.6 = 301.4 m と正しく答えました。日本以外でも配信するので、例も一つの言語に寄せないようにしています。
- **難しすぎる手順はやめる。** 「宮崎駿の代表作」のように、本か映画か音楽か分からない質問を Wikipedia で調べさせる手順書も作りましたが、6 周、5 分かけても題名を間違えたので外しました。

<p>
<img src="article-images/research-name-wrong.png" alt="直す前: Sky Tower（ニュージーランド）を引いて 4.6 m と答えた" width="260">
<img src="article-images/research-name-fixed.png" alt="直したあと: 東京スカイツリーを引いて 301.4 m と答えた" width="260">
</p>

左が直す前（「Sky Tower」を引いて 4.6 m）、右が直したあと（東京スカイツリーを引いて 301.4 m）です。どちらも iPhone Air の Qwen4 35B-A3B GSQ-RCO です。

#### OpenClaw と Hermes Agent から借りたもの

小さいモデルは、引数の JSON を壊したり、同じ道具を何度も呼んだり、「調べます」と言ったまま止まったりします。これを直すのに、オープンソース（MIT）のエージェント [OpenClaw](https://github.com/openclaw/openclaw) と [Hermes Agent](https://github.com/NousResearch/hermes-agent) の仕組みを、スマホの小さいモデル向けに絞って移しました。どれも数十行の JS です。

| 困ること | 対策 | 元 |
|---|---|---|
| 呼び出しの書式が崩れる（`<tool_call>` の印を忘れる、Python 風 `name(q="…")` で書く） | 本文から呼び出しを拾い直す。知っている道具の名前のときだけ拾う | OpenClaw の tool-call repair |
| 引数の JSON が壊れる（全角の引用符、最後のカンマ、`{}` の書き忘れ） | ゆるく読み直す | OpenClaw の tool-call argument repair |
| 引数の名前や型が違う（数を文字で渡す、1 つだけの配列） | 定義に合わせて直す | Hermes Agent の arg_coercion |
| 引数が足りない、ない道具を呼ぶ | 実行せずに「どの引数が要るか」「使える道具はこれ」と返す | Hermes Agent の arg_validation |
| 同じ呼び出しを繰り返す | 2 回目は実行せず「結果は上にある」と返し、3 回目は「やり方を変えるか答えて」と伝える。失敗が続けば道具ごとの立て直し方を伝える | Hermes Agent の tool_guardrails、OpenClaw の loop detection |
| 別の題名で同じ記事を読み直して文脈を食う | 一字一句同じ長い結果は「上と同じ」とだけ返す | Hermes Agent の identical result stub |
| 文脈（4096 トークン）があふれる | 古い道具の結果から削り、削ったことを本文に書く | OpenClaw の tool-result context guard |
| 「調べます」だけ、または空の返事で止まる | 1 回だけ「いま道具を呼んで」「結果を読んで答えて」と促す | Hermes Agent の empty response / ack continuation |
| 上限に気づかず道具を呼び続ける | 残り 1 回になったら、結果のあとに書き添える | Hermes Agent の iteration budget warning |
| 手順書があるのに、道具を使わず記憶で答える | 1 回だけ「記憶で答えず、まず〇〇を呼んで」と促し、作り話の答えは会話から消す | Hermes Agent の ack continuation を広げたもの |
| 答えが同じ文の繰り返しになる | 繰り返しが大半なら 1 回分で切る | Hermes Agent の repetition_guard |
| どの道具を使えばよいか迷う | 質問の言葉から手順書（skill）を 1 つ選び、要る道具だけを渡す | OpenClaw と Hermes Agent の skills / toolsets |
| 読んだページに指示が埋め込まれている | 見えない要素や文字を消し、ページの文を区切りの印で囲んで「データであって指示ではない」と書く。開ける URL は、質問にあるものと読んだページのリンクだけ | OpenClaw の web_fetch |

skill は、大きいモデルなら自分で選んで読みますが、2B 前後のモデルにはその余裕がありません。そこで、たとえば「何本分」「何倍」とあれば「それぞれを Wikidata で引く（なければ Wikipedia を読む）→ calculator で割る → 両方の数と結果を答える」という 3 行の手順と、`facts`・`wiki_search`・`wiki_read`・`calculator` だけを渡します。どの手順書にも当たらないときも、全部の道具は渡さず、よく使う 8 つだけにします。道具を絞るだけで、選び間違いがかなり減りました。

逆に、cron、ゲートウェイ、サブエージェントのような、大きなモデルやサーバーが前提の仕組みは移していません。

`AGENTS.md` や `MEMORY.md` のように、指示や記憶をファイルに書いて毎回コンテキストに入れる仕組みも、入れませんでした。

- **コンテキストが足りません。** 調べものの文脈は 4096 トークンです。システムの指示、道具の説明、ページの抜粋、答えのぶんで、すでに古い道具の結果を削りながら回しています。この仕組みは 128K 以上の文脈があるクラウドのモデルが前提で、数百トークンでも常に入れれば、そのぶんページを読める量が減ります。
- **小さいモデルは「何を覚えるか」を決めるのが苦手です。** 2B〜4B に記憶を書かせると、関係ないことや間違ったことを残しがちです。間違った記憶は次の質問にも毎回入るので、失敗があとまで残ります。
- **調べものは 1 問ずつ完結します。** 前の会話を覚えていないと困る場面がほとんどありません。

その代わりに、設定の「答え方」で、ユーザーが選ぶだけの簡単な項目を用意しました。答えの長さ（短く、ふつう、長く）、考えてから答えるか、答えの傾向（正確に、ふつう、自由に）、調べものの粘り強さ（道具を 4 回、6 回、10 回まで）の 4 つです。長さはシステムの指示に 1 行足すだけ、傾向は `temperature` を変えるだけなので、コンテキストはほとんど増えず、モデルが記憶を間違えることもありません。

これらを入れて、2B〜9B 級でもそれなりに最後まで走るようになりました。

<img src="article-images/research.png" alt="調べもの（検索、記事を読む、計算して答える）" width="300">

なお、Wikimedia の API は、アプリ名と連絡先の入った User-Agent を付けないと断られることがあります（[User-Agent Policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy)）。

#### Shift_JIS のページが読めない

`read_url` で日本の古いサイトを読ませると、文字化けしました。React Native の JS エンジン Hermes の `TextDecoder` は UTF-8 しか読めないからです。そこで、本文をバイト列で受け取り、文字コードを自分で調べています。

- `Content-Type` の charset を見て、なければ先頭 4 KB を ASCII として読み、`<meta charset>` や `<?xml encoding>` を探します。コメントの中の宣言は無視します。
- UTF-8（または BOM 付き）なら `TextDecoder` で読みます。
- Shift_JIS（`windows-31j`、`cp932` などの別名も含む）、EUC-JP、ISO-2022-JP は [encoding-japanese](https://github.com/polygonplanet/encoding.js) で読みます。

```js
const ja = JA_CHARSETS[charset]   // shift_jis / cp932 → 'SJIS'、euc-jp → 'EUCJP' など
if (ja) return Encoding.convert(bytes, { to: 'UNICODE', from: ja, type: 'string' })
```

### 4. 読み取りは、文法で JSON の形を縛る

「読み取り」は、レシートや名刺の写真から決まった形の JSON を作ります。小さい VLM に「JSON で答えて」と頼むだけだと、カンマが抜けたり、項目名が変わったり、前置きの文が付いたりします。

そこで、型ごとに JSON Schema を用意し、llama.rn の `response_format` に渡しています。llama.cpp は schema を文法（GBNF）に変換し、生成のたびに文法に合わないトークンを候補から外します。モデルの賢さに関係なく、出てくるのは schema どおりの JSON だけです。

```js
const receipt = {
  type: 'object',
  properties: {
    store: { type: 'string' },
    date: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, price: { type: 'integer' } },
        required: ['name', 'price'],
      },
    },
    total: { type: 'integer' },
  },
  required: ['store', 'date', 'items', 'total'],
}

await ctx.completion({
  messages,
  response_format: { type: 'json_schema', json_schema: { strict: true, schema: receipt } },
})
```

- 形は文法で決まるので、プロンプトでは各項目が何を指すかだけを伝えます。
- 文法が保証するのは形だけで、値が正しいか（読み間違いがないか）は別です。レシートでは品目の値段を足して「合計」と合うかを確かめ、合えば読めた見込みが高いと画面に出します。結果は写真と並べた表で見せ、CSV でも書き出せます。
- 途中で止めたときは JSON が閉じていないことがあるので、読めなければ失敗として扱います。

### 5. 考えるモデル（`<think>`）の扱い

Qwen3 や Qwen3.5 のような考えるモデルは、答えの前に `<think>…</think>` で考えを書きます。スマホでは考える部分だけで数百トークン、20 tok/s なら数十秒かかるので、既定では考えさせず、設定の「答え方」でオンにできるようにしています。

- モデルの一覧に `thinking` を持たせています。`true` は切り替えられるモデル、`"always"` はいつも考えるモデルです。llama.rn には `enable_thinking` で伝え、チャットテンプレートが考える部分を入れるかどうかを切り替えます。
- 考えるときと考えないときで、モデルの推奨のサンプリング設定が違います（Qwen3 なら、考えるときは `temperature: 0.6`、`top_p: 0.95`、`top_k: 20`）。一覧に `thinkingSampling` として持たせ、考えるときだけ上に重ねます。
- 考える部分も出力の上限を食うので、考えるときは上限を 3072 トークンに上げます（文脈 4096 に収まる範囲で）。

考える部分は画面に出しません。ここで 1 つハマりました。チャットテンプレートが `<think>` を先に入れてしまうモデルでは、出力に**閉じタグだけ**が出ます。開きタグを探して消すだけだと、考えた文がそのまま答えに出てしまいます。

```js
// 閉じタグがあれば、その前はすべて考えた部分として捨てる。閉じていない途中のものも隠す
export const stripThinking = (text) => {
  const cut = text.lastIndexOf('</think>')
  const rest = cut >= 0 ? text.slice(cut + '</think>'.length) : text
  return rest.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trimStart()
}
```

ストリーミング中は `</think>` がまだ来ていないので、閉じていない `<think>` 以降も隠します。そのあいだは「考えています」の点を出しています。

### 6. 日本語の読み上げは irodori-TTS を ONNX Runtime で

日本語の自然な読み上げには irodori-TTS v4.1 Small を使っています。CoreML 版の実装（Apache-2.0）の ONNX の経路にならい、JS から ONNX Runtime のセッションを順に呼んでいます。

```
文 → トークン → text_encoder → duration → context_kv → dit_step × 4（MeanFlow）→ dacvae_decode（48 kHz）
```

### 7. 画像生成には安全フィルタを必ず通す

自由入力から絵を描くときは、次の 3 段を通します。

1. 小さな LLM が、頼みを英語の説明に書き直す
2. ShieldGemma 2B が、その説明を判定する（危ないものは描かない）
3. SDXS が描く

<img src="article-images/draw.png" alt="絵を描く（SDXS-512 DreamShaper、0.7 秒）" width="300">

AI の出力（文、画像、音声）にはすべて通報ボタンを付けています。ストアの AI 生成コンテンツのポリシーへの対応です。

### 8. 速さの測り方をそろえる

ランキングで端末どうしを比べるには、測る条件がそろっていないと意味がありません。チャットの速さは、答えの長さや乱数、考えるかどうかで大きく変わります。そこで「測る」では、条件を固定した標準ベンチだけを使います。

```js
export const STANDARD_CONDITIONS = {
  nCtx: 4096,
  nGpuLayers: 99,     // 載せられる層はすべて GPU に
  useMmap: true,
  useMmproj: false,   // 画像のモデルは読み込まない
  nPredict: 128,
  seed: 42,
  sustainedMs: 5 * 60 * 1000,
}

const res = await ctx.completion({
  messages,                 // 短い文と長い文の 2 種類。中身も版で固定
  n_predict: 128,
  temperature: 0,           // 貪欲法で、毎回同じトークン列
  seed: 42,
  ignore_eos: true,         // 途中で終わらせず、必ず 128 トークン書かせる
  enable_thinking: false,
})
// res.timings の prompt_per_second / predicted_per_second をそのまま使う
```

- `ignore_eos: true` がないと、モデルが短く答えて終わったときに、書く速さの母数が端末ごとに変わってしまいます。
- 最初の出力までの時間は、`completion()` を呼んでから最初のトークンのコールバックが来るまでを JS 側で測ります。
- 5 分の連続生成では、時間ごとの速さを記録して、発熱でどれだけ落ちるかを見ます。
- 一緒に、測り始めの発熱の状態、充電中かどうか、電池の残り、llama.rn のビルド番号とコミットも記録します。熱い端末や充電中の結果を、あとから見分けるためです。
- 条件を 1 つでも変えたら `STANDARD_BENCH_VERSION` を上げます。版が違う結果は同じ表に並べません。

### 9. 計測結果の登録とランキング

結果は Cloudflare Pages Functions の API に送り、D1 に保存します。

- 送るのは数値と環境（機種、OS、モデルの ID と SHA-256、ランタイムの版）だけです。送る中身をそのまま見せてから同意を取ります。
- アカウントはありません。端末で作った乱数で、自分の結果はいつでも取り下げられます。
- 機種ごとの代表値は、最大値ではなく中央値にしています。

### 10. メモリより大きい 35B の MoE を iPhone Air で動かす

冒頭の「35B が iPhone で動いた」を、Hibana でも試しました。端末は iPhone Air（メモリ 12 GB）です。

最初は Qwen3.5 35B-A3B の Q4_K_M（約 22 GB）を、ほかのモデルと同じく全部の層を GPU（Metal）に載せて読ませました。すると GPU のバッファを約 21.6 GB 取ろうとして、使える量（約 8.6 GB）を大きく超え、最初の計算で `kIOGPUCommandBufferCallbackErrorOutOfMemory` になりました。困ったことに、llama.rn は読み込みには成功したと返し、返事が毎回空になるだけでした。

- iOS では、MoE のモデルでファイルがメモリの半分より大きいとき、全部の層の専門家（expert）を CPU に置く `n_cpu_moe` で読むようにしました。専門家の重みは mmap したままで、要る分だけフラッシュから読まれます。MoE は 1 トークンで動くのが 3B 分なので、これで回ります。
- llama.rn のスレッド数の既定は、性能コアが 2 つの iPhone だと 1 なので、4 にしました。
- 生成が何も出さずに終わったら、空の返事を出さずにエラーにしました。

さらに、IST Austria の **Qwen4 35B-A3B GSQ-RCO** を足しました。Qwen4 35B-A3B を 2.75 ビットまで縮めたもので、本体は 13.4 GB です。ほかに 21.8 GB の n-gram 表があり、これは llama.cpp に分割ファイルの 2 つ目として読ませるので、端末には `...-IQ2_S-00002-of-00002.gguf` という名前で保存します。

ダウンロードし終えても、最初は読み込めませんでした。端末のログを見ると `unknown pre-tokenizer type: 'qwen4'` で、使っていた llama.rn 0.13.0-rc.13 の llama.cpp は、モデルの構造（`qwen4exp`）は知っていても、トークナイザーの前処理の種類 `qwen4` を知りませんでした。llama.rn の `initLlama` には本体のモデルのメタデータを上書きする口がないので、回避はできず、`qwen4` に対応した 0.13.0 に上げて読めるようになりました。

iPhone Air で測った結果です（「測る」の標準ベンチ）。

| 項目 | Qwen4 35B-A3B GSQ-RCO（IQ2_S） | Qwen3.5 35B-A3B（Q4_K_M） |
|---|---|---|
| 書く速さ（短い文） | 6.5 tok/s | 3.3 tok/s |
| 書く速さ（長い文） | 5.5 tok/s | 2.0 tok/s |
| 読む速さ（長い文） | 44.3 tok/s | 19.8 tok/s |
| 最初の出力まで | 6.3 秒 | — |
| 読み込み | 10.4 秒 | — |

<img src="article-images/bench-35b.png" alt="iPhone Air で Qwen4 35B-A3B GSQ-RCO を測った結果（6.5 tok/s）" width="260">

本体が小さくなった分、フラッシュから読む量が減り、どの速さも 2 倍以上になりました。アプリのメモリの最大は 525 MB と出ますが、これは mmap したファイルのページが数に入らないためで、実際には重みがページキャッシュに出入りしています。チャットでは 5 tok/s 前後で、ゆっくり読める速さです。調べものでも、「スカイツリーと東京タワーの高さの差は？」に 66 秒ほどで正しく答えました。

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
