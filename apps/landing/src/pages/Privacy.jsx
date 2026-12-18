// プライバシーポリシー。アプリが外と通信するところを変えたら、ここも直す
// （モデルの取得、計測結果の登録、通報、位置情報、調べもの、地図、ウェブ検索、ニュース、アプリの更新）
import { lang } from '../i18n'
import { LINKS } from '../site'
import { SiteFooter } from './Home'

const UPDATED = { ja: '2026 年 12 月 19 日', en: 'December 19, 2026' }

function Ja() {
  return (
    <>
      <h1>プライバシーポリシー</h1>
      <p className="meta">最終更新日: {UPDATED.ja}</p>
      <p>
        Hibana（以下「本アプリ」）は、オープンな AI モデルを端末の中で動かして試すアプリです。本ポリシーでは、本アプリがどの情報をどこに送り、どう扱うかを説明します。
      </p>

      <h2>1. 基本方針</h2>
      <ul>
        <li>AI モデルの推論はすべて端末の中で行います。入力した文、写真、録音した声、AI の出力を、推論のために外部へ送ることはありません。</li>
        <li>アカウント登録はありません。</li>
        <li>広告 SDK とクラッシュレポート SDK は組み込んでいません。利用者数を数えるためにだけ RevenueCat を使います（3 を参照）。</li>
        <li>外部と通信するのは、次の「3. 外部との通信」に書いた場面だけです。</li>
      </ul>

      <h2>2. 端末の中に保存する情報</h2>
      <ul>
        <li>ダウンロードした AI モデル</li>
        <li>アプリの設定（表示、マスコット、使うモデルの選択など）</li>
        <li>計測の履歴</li>
        <li>登録した計測結果を取り下げるための乱数（端末の安全な保存領域に保存）</li>
        <li>ウェブ検索のために入力した検索サービスの API キー（端末の安全な保存領域に保存。本アプリのサーバには送りません）</li>
      </ul>
      <p>これらはアプリを削除すると消えます（写真ライブラリに保存した画像などを除く）。</p>

      <h2>3. 外部との通信</h2>
      <h3>AI モデルのダウンロード</h3>
      <p>
        モデルを選んでダウンロードすると、配布元（主に Hugging Face）からファイルを取得します。通信の性質上、配布元には IP アドレスなどが届きます。
      </p>
      <h3>計測結果の登録（任意）</h3>
      <p>
        「測る」の結果を登録すると、送る中身を画面に表示し、同意を得てから本アプリの運営するサーバへ送ります。送るのは、機種名、OS、メモリ量、モデル名、実行環境、計測の条件（端末の温度の状態、充電中かどうかなど）と計測値、および取り下げ用の乱数です。文や写真など、計測に使った中身や AI の出力は含みません。登録した結果は本サイトで公開され、ランキングに使われます。アプリからいつでも取り下げられます。
      </p>
      <h3>AI の出力の通報（任意）</h3>
      <p>
        AI の出力を通報すると、通報した画面、理由、任意のコメント、その出力とそのときの入力、使ったモデル、アプリのバージョン、OS を本アプリの運営するサーバへ送ります。端末の識別子や IP アドレスは保存しません。通報は、不適切な出力への対策とモデル選びの見直しにだけ使います。
      </p>
      <h3>位置情報（許可した場合のみ）</h3>
      <p>
        位置情報は、設定で許可した場合に限り、天気や近くの場所を尋ねたとき、または「これ何？」で 📍 を有効にしたときだけ使います。そのとき、座標（または写真に記録された撮影場所）を、天気のために MET Norway に、近くの記事を探すために Wikipedia に送ります。住所への変換には端末の OS の機能を使います。バックグラウンドでの位置の取得はしません。
      </p>
      <h3>調べもの</h3>
      <p>「調べもの」では、質問に応じて、検索する言葉や調べる名前を Wikipedia、Wikidata、Wiktionary、Open Library（本）、arXiv（論文）に、通貨と金額を Frankfurter（為替）に送ります。URL を渡した場合は、そのページを取得します。</p>
      <h3>地図</h3>
      <p>
        天気や近くの場所を調べた答えの下に、その場所の地図を出すことがあります。地図は、iPhone では Apple、Android では Google のサービスから取得し、表示する範囲と IP アドレスなどが届きます。Android では、Google の地図の部品が、端末の機種と OS、この部品のための匿名の ID、地図の操作、部品の中で起きた不具合の情報を Google に送ります。
      </p>
      <h3>ウェブ検索（設定した場合のみ）</h3>
      <p>
        設定で検索サービス（Tavily または Exa）の API キーを入力した場合に限り、「調べもの」で検索する言葉を、そのキーとともに選んだ検索サービスへ送ります。保存するときにも、キーが使えるかを確かめるため 1 回検索します。検索サービスとの契約や利用料金は、利用者と各サービスとのあいだのものです。キーは設定からいつでも消せます。
      </p>
      <h3>ニュースの見出し</h3>
      <p>「訳す」でニュースを表示するときは、各報道機関の RSS を取得します。</p>
      <h3>利用者数の把握（RevenueCat）</h3>
      <p>
        アプリを何人が使っているかを数えるため、起動時に RevenueCat（RevenueCat, Inc.）に、RevenueCat がアプリ内で作る匿名の ID、端末の機種と OS、アプリのバージョン、地域と言語の設定を送ります。名前やメールアドレスなど、個人を特定する情報は送りません。本アプリにアプリ内課金はありません。広告やトラッキングには使いません。
      </p>
      <h3>アプリの更新</h3>
      <p>起動時に、本アプリの更新があるかを Expo のアップデートサーバに問い合わせます。</p>

      <h3>カレンダー、リマインダー、タイマー（外部には送りません）</h3>
      <p>
        「なんでも」で頼んだときに限り、許可を得て、端末のカレンダーの予定を読んだり、予定やリマインダーを追加したりします。追加する前に、毎回内容を確かめてもらいます。タイマーは端末の通知で知らせます。本アプリがこれらの内容を外部に送ることはありません。カレンダーを iCloud や Google などと同期している場合は、その設定に従って同期されます。
      </p>

      <h2>4. サーバと第三者への提供</h2>
      <p>
        計測結果と通報は、Cloudflare のサービス上にある本アプリのサーバに保存します。法令に基づく場合を除き、これらを第三者に提供・販売することはありません。上記の通信先（Hugging Face、MET Norway、Wikipedia、Wikidata、Wiktionary、Open Library、arXiv、Frankfurter、Tavily、Exa、Apple、Google、各報道機関、RevenueCat、Expo）での情報の扱いは、それぞれのプライバシーポリシーに従います。
      </p>

      <h2>5. 子供のプライバシー</h2>
      <p>本アプリは 13 歳未満の方を対象としていません。13 歳未満の方が利用する場合は、保護者の管理のもとでご利用ください。</p>

      <h2>6. 本ポリシーの変更</h2>
      <p>本ポリシーは変更されることがあります。重要な変更は、本ページでお知らせします。</p>

      <h2>7. お問い合わせ</h2>
      <p>
        本ポリシーに関するお問い合わせは、
        <a href={LINKS.support}>{LINKS.supportEmail}</a>
        までご連絡ください。
      </p>
    </>
  )
}

function En() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="meta">Last updated: {UPDATED.en}</p>
      <p>
        Hibana (“the app”) lets you run and try open AI models on your own device. This policy explains what information the app sends, where, and how it is handled.
      </p>

      <h2>1. Our approach</h2>
      <ul>
        <li>All AI inference runs on your device. The text you type, your photos, your recorded voice and the AI’s output are never sent off the device for inference.</li>
        <li>There is no account.</li>
        <li>The app contains no advertising or crash-reporting SDKs. It uses RevenueCat only to count how many people use it (see section 3).</li>
        <li>The app only talks to the network in the cases listed in section 3.</li>
      </ul>

      <h2>2. Information stored on your device</h2>
      <ul>
        <li>AI models you download</li>
        <li>App settings (appearance, mascot, chosen models, and so on)</li>
        <li>Your measurement history</li>
        <li>A random token used to withdraw results you submitted (kept in the device’s secure storage)</li>
        <li>The search service API key you enter for web search (kept in the device’s secure storage and never sent to the app’s server)</li>
      </ul>
      <p>These are removed when you delete the app (except images you saved to your photo library).</p>

      <h2>3. Network use</h2>
      <h3>Downloading AI models</h3>
      <p>When you download a model, the app fetches its files from where it is published, mostly Hugging Face. As with any download, that host receives your IP address.</p>
      <h3>Submitting measurement results (optional)</h3>
      <p>
        When you submit a result from Measure, the app shows exactly what will be sent and asks for your consent first. It sends the device model, OS, memory size, model name, runtime, test conditions (such as thermal state and whether the device was charging), the measured numbers, and the withdrawal token. It does not include the prompts, photos or AI output used in the test. Submitted results are published on this site and used in the rankings. You can withdraw a result from the app at any time.
      </p>
      <h3>Reporting AI output (optional)</h3>
      <p>
        When you report an AI output, the app sends the screen, the reason, an optional comment, the output and the input that produced it, the model, the app version and the OS to the app’s server. Device identifiers and IP addresses are not stored. Reports are used only to deal with inappropriate output and to review which models the app offers.
      </p>
      <h3>Location (only if you allow it)</h3>
      <p>
        Location is used only if you allow it in Settings, and only when you ask about the weather or nearby places, or turn on 📍 in What is this?. The coordinates (or the location recorded in a photo) are then sent to MET Norway for the weather and to Wikipedia to find nearby articles. Turning coordinates into an address uses your device’s operating system. The app never reads your location in the background.
      </p>
      <h3>Research</h3>
      <p>Depending on the question, Research sends search terms or names to Wikipedia, Wikidata, Wiktionary, Open Library (books) and arXiv (papers), and currencies and amounts to Frankfurter (exchange rates). If you give it a URL, it fetches that page.</p>
      <h3>Maps</h3>
      <p>
        Answers about the weather or nearby places may show a map of the place. The map comes from Apple on iPhone and from Google on Android, which receive the area shown and your IP address. On Android, Google’s map component also sends Google the device model and OS, a pseudonymous ID for that component, how the map is used, and information about crashes inside it.
      </p>
      <h3>Web search (only if you set it up)</h3>
      <p>
        Only if you enter an API key for a search service (Tavily or Exa) in Settings, Research sends its search terms, together with that key, to the service you chose. When you save the key, the app also runs one search to check that it works. Any account or charges with the search service are between you and that service. You can remove the key in Settings at any time.
      </p>
      <h3>News headlines</h3>
      <p>When Translate shows news, the app fetches each publisher’s RSS feed.</p>
      <h3>Counting users (RevenueCat)</h3>
      <p>
        To count how many people use the app, at launch it sends RevenueCat (RevenueCat, Inc.) an anonymous ID that RevenueCat creates in the app, the device model and OS, the app version, and your region and language settings. It sends nothing that identifies you, such as your name or email address. The app has no in-app purchases. This is not used for advertising or tracking.
      </p>
      <h3>App updates</h3>
      <p>At launch, the app asks Expo’s update server whether an update is available.</p>

      <h3>Calendar, reminders and timers (not sent anywhere)</h3>
      <p>
        Only when you ask in Everything, and with your permission, the app reads events from your device’s calendar or adds events and reminders. You confirm each one before it is added. Timers use notifications on your device. The app does not send any of this off the device. If your calendar syncs with a service such as iCloud or Google, it syncs according to your own settings.
      </p>

      <h2>4. Our server and third parties</h2>
      <p>
        Submitted results and reports are stored on the app’s server, which runs on Cloudflare. We do not share or sell them to third parties except where required by law. Hugging Face, MET Norway, Wikipedia, Wikidata, Wiktionary, Open Library, arXiv, Frankfurter, Tavily, Exa, Apple, Google, the news publishers, RevenueCat and Expo handle information under their own privacy policies.
      </p>

      <h2>5. Children</h2>
      <p>The app is not directed at children under 13. Children under 13 should use it only under a parent’s supervision.</p>

      <h2>6. Changes</h2>
      <p>This policy may change. We will announce important changes on this page.</p>

      <h2>7. Contact</h2>
      <p>
        For questions about this policy, please email{' '}
        <a href={LINKS.support}>{LINKS.supportEmail}</a>
        .
      </p>
    </>
  )
}

export default function Privacy() {
  return (
    <>
      <main className="prose">
        <a className="crumbs" href="/">← Hibana</a>
        {lang === 'ja' ? <Ja /> : <En />}
      </main>
      <SiteFooter />
    </>
  )
}
