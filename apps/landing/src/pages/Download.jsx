// モデルのダウンロードの案内。ダウンロード中にしてよいことと、失敗するとき。
// 中身は apps/mobile/src/ai/llama/download.js（expo-file-system の DownloadResumable）の動きに合わせてある。
// - iOS: OS のバックグラウンド転送。裏でも続くが、アプリが終了するとそのファイルは最初から
// - Android: アプリの中で通信する。裏に回ると止まることがある
// - 続きから落とせるのは「一時停止」を押したときだけ。失敗したファイルは最初から
// ダウンロードの仕組みを変えたら、ここも直す
import { lang } from '../i18n'
import { SiteFooter } from './Home'

function Table({ head, rows }) {
  return (
    <div className="tableWrap">
      <table className="table">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              {r.map((c, i) => (
                <td key={head[i]}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Ja() {
  return (
    <>
      <h1>モデルのダウンロード</h1>
      <p>
        Hibana は、AI モデルを端末に入れてから使います。大きさは数百 MB から数 GB が中心で、いちばん大きいものは 40 GB を超えます。ダウンロード中にしてよいことと、失敗しやすい場面をまとめました。
      </p>
      <div className="card">
        <h2>迷ったら</h2>
        <ul>
          <li>Wi-Fi と充電器につなぎ、Hibana を開いたまま待つのがいちばん確実です。ダウンロード中は、画面が自動で消えません。</li>
          <li>途中でやめるときは「一時停止」を押します。次は続きから始められます。</li>
          <li>アプリの一覧から Hibana を上にスワイプして終了しないでください。</li>
        </ul>
      </div>

      <h2>ダウンロード中にしてよいこと</h2>
      <Table
        head={['したいこと', 'iPhone', 'Android']}
        rows={[
          ['Hibana のほかの画面を使う', '○ 続きます', '○ 続きます'],
          ['画面を消す', '○ 続きます', '△ 止まることがあります'],
          ['動画や音楽など、ほかのアプリを使う', '○ 続きます', '△ 止まることがあります'],
          ['持って出かける', '○ モバイル通信でも続くので、通信量に注意', '△ 一時停止してから出かけてください'],
          ['アプリを上にスワイプして終了する', '× 止まります', '× 止まります'],
          ['端末を再起動する', '× 止まります', '× 止まります'],
        ]}
      />
      <p>
        iPhone では、ダウンロードを iOS が受け持つので、アプリを閉じて画面を消しても進みます。ただし、いくつかのファイルに分かれたモデルは 1 つずつ落とすため、次のファイルに進まず待っていることがあります。ときどき Hibana を開いてください。
      </p>
      <p>Android では、Hibana を開いて画面をつけたままにしてください。</p>

      <h2>失敗したり、最初からになったりするとき</h2>
      <ul>
        <li>
          <strong>アプリが終了した:</strong> 自分で終了したときのほか、重いゲームやカメラを使ってメモリが足りなくなり、OS が Hibana を終了することもあります。
        </li>
        <li>
          <strong>通信が切れた:</strong> iPhone では、多くの場合、つながると自動で続きます。Android では、電波が途切れたり、Wi-Fi とモバイル通信が切り替わったりすると失敗することがあります。
        </li>
        <li>
          <strong>空き容量が足りない:</strong> モデルの大きさに数 GB の余裕を足した空きを用意してください。空き容量は「モデル」の画面で見られます。
        </li>
        <li>
          <strong>配布元につながらない:</strong> モデルは主に Hugging Face から取得します。混雑や障害のときは、時間をおいてください。
        </li>
      </ul>
      <p>
        「一時停止」を押さずに止まったときは、落としている途中のファイルが最初からになります。落とし終えたファイルと、ほかのモデルはそのまま残ります。
      </p>

      <h2>一時停止と再開</h2>
      <ol>
        <li>「モデル」の画面で「一時停止」を押します。</li>
        <li>続けるときは、同じ場所の「再開」か「ダウンロード」を押します。iPhone では進み具合がいったん減って見えることがありますが、始めると続きから進みます。</li>
      </ol>
      <p>長い時間を空けると、続きから始められないことがあります。</p>

      <h2>モバイル通信を使うとき</h2>
      <p>
        Wi-Fi が切れると、モバイル通信でダウンロードが続くことがあります。データ量に上限があるプランでは、出かける前に一時停止してください。それぞれの大きさは<a href="/models">モデル一覧</a>で確かめられます。
      </p>

      <h2>うまくいかないとき</h2>
      <ul>
        <li>空き容量と通信を確かめて、もう一度「ダウンロード」を押してください。</li>
        <li>ダウンロードが終わったのに読み込めないときは、「モデル」の画面で削除して、入れ直してください。</li>
        <li>はじめは 1 GB 前後の小さいモデルで試すのがおすすめです。</li>
      </ul>
      <p>モデルを入れたあとは、通信なしで動きます。調べものやニュースなど、ネットの情報を使う機能には通信が必要です。</p>
    </>
  )
}

function En() {
  return (
    <>
      <h1>Downloading models</h1>
      <p>
        Hibana runs AI models that you first download to your phone. Most are a few hundred MB to a few GB, and the largest are over 40 GB. Here is what you can do while one downloads, and what can make it fail.
      </p>
      <div className="card">
        <h2>The safe way</h2>
        <ul>
          <li>Connect to Wi-Fi and a charger, and leave Hibana open. The screen stays on by itself during a download.</li>
          <li>To stop partway, tap Pause. You can pick up where you left off.</li>
          <li>Don’t swipe Hibana away in the app switcher.</li>
        </ul>
      </div>

      <h2>What you can do during a download</h2>
      <Table
        head={['Action', 'iPhone', 'Android']}
        rows={[
          ['Use other screens in Hibana', '○ Continues', '○ Continues'],
          ['Turn the screen off', '○ Continues', '△ May stop'],
          ['Use other apps, such as video or music', '○ Continues', '△ May stop'],
          ['Go out with your phone', '○ Continues on mobile data too, so watch your usage', '△ Pause before you leave'],
          ['Swipe the app away', '× Stops', '× Stops'],
          ['Restart the phone', '× Stops', '× Stops'],
        ]}
      />
      <p>
        On iPhone, iOS handles the download, so it continues after you leave the app or turn the screen off. Models made of several files download one file at a time, and the next file may wait until you return. Open Hibana now and then.
      </p>
      <p>On Android, keep Hibana open with the screen on.</p>

      <h2>When a download fails or starts over</h2>
      <ul>
        <li>
          <strong>The app was closed:</strong> by you, or by the system when a heavy game or the camera needs the memory.
        </li>
        <li>
          <strong>The connection dropped:</strong> iPhone usually continues once you are back online. On Android, a lost signal or a switch between Wi-Fi and mobile data can make the download fail.
        </li>
        <li>
          <strong>Not enough storage:</strong> have room for the model plus a few GB. The Models screen shows your free space.
        </li>
        <li>
          <strong>The host can’t be reached:</strong> models come mostly from Hugging Face. If it is busy or down, try again later.
        </li>
      </ul>
      <p>
        If a download stops without Pause, the file in progress starts over. Files that already finished, and your other models, are kept.
      </p>

      <h2>Pause and resume</h2>
      <ol>
        <li>On the Models screen, tap Pause.</li>
        <li>To continue, tap Resume or Download in the same place. On iPhone the progress may look lower at first, but it continues from where it stopped once it starts.</li>
      </ol>
      <p>After a long break, it may not be able to continue from where it stopped.</p>

      <h2>Mobile data</h2>
      <p>
        If Wi-Fi drops, the download may continue on mobile data. If your plan has a limit, pause before you go out. See the <a href="/models">model list</a> for sizes.
      </p>

      <h2>If it doesn’t work</h2>
      <ul>
        <li>Check your free space and connection, then tap Download again.</li>
        <li>If a model finished downloading but won’t load, delete it on the Models screen and download it again.</li>
        <li>For your first try, we suggest a small model of around 1 GB.</li>
      </ul>
      <p>Once downloaded, models run without a connection. Features that use online information, such as Research and news, still need one.</p>
    </>
  )
}

export default function Download() {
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
