// 利用規約。Priveat の規約を下敷きに、AI の生成物、モデルのライセンス、計測結果の公開を足した
import { lang } from '../i18n'
import { LINKS } from '../site'
import { SiteFooter } from './Home'

const UPDATED = { ja: '2026 年 12 月 11 日', en: 'December 11, 2026' }

function Ja() {
  return (
    <>
      <h1>利用規約</h1>
      <p className="meta">最終更新日: {UPDATED.ja}</p>
      <p>
        本規約は、Hibana（以下「本アプリ」）の利用条件を定めるものです。ユーザーは本アプリを利用することにより、本規約に同意したものとみなします。
      </p>

      <h2>第 1 条（適用）</h2>
      <p>本規約は、ユーザーと本アプリの開発者（以下「開発者」）との間の、本アプリの利用に関わる一切の関係に適用されます。</p>

      <h2>第 2 条（利用条件）</h2>
      <ol>
        <li>本アプリは個人が開発・提供しており、無料で利用できます。</li>
        <li>本アプリの利用に伴う通信料（AI モデルのダウンロードを含む）は、ユーザーの負担となります。</li>
        <li>ユーザーは、自己の責任において本アプリを利用するものとします。</li>
      </ol>

      <h2>第 3 条（AI モデルのライセンス）</h2>
      <p>
        本アプリで使える AI モデルは、それぞれの配布元が定めるライセンスのもとで提供されています。ユーザーは、モデルとその出力を、各ライセンスと利用規定の範囲で利用するものとします。
      </p>

      <h2>第 4 条（禁止事項）</h2>
      <p>ユーザーは、本アプリの利用にあたり、次の行為をしてはなりません。</p>
      <ul>
        <li>法令または公序良俗に違反する行為</li>
        <li>性的な画像、実在の人物を性的に描いた画像、その他他人を傷つける内容を生成しようとする行為</li>
        <li>他人の著作権、肖像権、プライバシーその他の権利を侵害する行為</li>
        <li>計測結果を偽って登録する行為、本アプリのサーバに過度の負荷をかける行為その他運営を妨害する行為</li>
        <li>本アプリのリバースエンジニアリング、逆コンパイル、改変（法令で認められる範囲を除く）</li>
        <li>その他、開発者が不適切と判断する行為</li>
      </ul>

      <h2>第 5 条（AI の出力と通報）</h2>
      <ol>
        <li>AI の出力は確率的に作られるため、誤り、偏り、不適切な内容を含むことがあります。ユーザーは、出力を自身で確かめたうえで利用するものとします。</li>
        <li>本アプリの出力は、医療、法律、金融その他の専門的な判断の代わりになるものではありません。</li>
        <li>不適切な出力を見つけた場合は、アプリ内の通報機能から知らせることができます。開発者は通報を確認し、必要に応じてモデルの提供の見直しなどの対応を行います。</li>
      </ol>

      <h2>第 6 条（計測結果の公開）</h2>
      <p>
        ユーザーが登録した計測結果は、本サイトで公開され、ランキングに使われます。ユーザーは、アプリからいつでも登録を取り下げることができます。開発者は、不正と判断した結果を予告なく削除できます。
      </p>

      <h2>第 7 条（免責事項）</h2>
      <ol>
        <li>開発者は、本アプリの完全性、正確性、有用性などについて保証しません。</li>
        <li>大きな AI モデルの実行により、端末が熱くなる、電池を多く消費する、動作が遅くなることがあります。これらにより生じた損害について、開発者は責任を負いません。</li>
        <li>本アプリの不具合、更新、端末の故障などによりデータが失われた場合でも、開発者は責任を負いません。</li>
      </ol>

      <h2>第 8 条（サービスの変更・終了）</h2>
      <p>開発者は、ユーザーへの事前の通知なく、本アプリの内容を変更し、または提供を終了することがあります。</p>

      <h2>第 9 条（本規約の変更）</h2>
      <p>開発者は、必要に応じて本規約を変更できます。変更後に本アプリを利用した場合、ユーザーは変更後の規約に同意したものとみなします。</p>

      <h2>第 10 条（準拠法・管轄裁判所）</h2>
      <ol>
        <li>本規約の解釈には、日本法を準拠法とします。</li>
        <li>本アプリに関して紛争が生じた場合は、開発者の住所地を管轄する裁判所を専属的合意管轄とします。</li>
      </ol>

      <h2>お問い合わせ</h2>
      <p>
        <a href={LINKS.support}>{LINKS.supportEmail}</a>
        までご連絡ください。
      </p>
    </>
  )
}

function En() {
  return (
    <>
      <h1>Terms of Use</h1>
      <p className="meta">Last updated: {UPDATED.en}</p>
      <p>These terms set out the conditions for using Hibana (“the app”). By using the app, you agree to these terms.</p>

      <h2>1. Scope</h2>
      <p>These terms apply to all matters concerning the use of the app between you and the app’s developer (“the developer”).</p>

      <h2>2. Use of the app</h2>
      <ol>
        <li>The app is developed by an individual and is free to use.</li>
        <li>You are responsible for any data charges, including for downloading AI models.</li>
        <li>You use the app at your own risk.</li>
      </ol>

      <h2>3. AI model licenses</h2>
      <p>The AI models available in the app are provided under the licenses set by their publishers. You agree to use the models and their output within those licenses and usage policies.</p>

      <h2>4. Prohibited conduct</h2>
      <ul>
        <li>Anything that breaks the law or offends public order and morals</li>
        <li>Trying to generate sexual images, sexual images of real people, or other content that harms others</li>
        <li>Infringing copyright, likeness, privacy or any other rights of others</li>
        <li>Submitting false measurement results, putting excessive load on the app’s server, or otherwise interfering with its operation</li>
        <li>Reverse engineering, decompiling or modifying the app, except as permitted by law</li>
        <li>Anything else the developer considers inappropriate</li>
      </ul>

      <h2>5. AI output and reporting</h2>
      <ol>
        <li>AI output is generated probabilistically and may contain errors, bias or inappropriate content. Check it yourself before relying on it.</li>
        <li>The app’s output is not a substitute for medical, legal, financial or other professional advice.</li>
        <li>You can report inappropriate output with the report button in the app. The developer reviews reports and acts on them, for example by reconsidering which models are offered.</li>
      </ol>

      <h2>6. Published results</h2>
      <p>Measurement results you submit are published on this site and used in the rankings. You can withdraw a submission from the app at any time. The developer may remove results it considers fraudulent without notice.</p>

      <h2>7. Disclaimer</h2>
      <ol>
        <li>The developer makes no warranty as to the completeness, accuracy or usefulness of the app.</li>
        <li>Running large AI models may make your device warm, use more battery or slow it down. The developer is not liable for any resulting damage.</li>
        <li>The developer is not liable for data lost through bugs, updates or device failure.</li>
      </ol>

      <h2>8. Changes to and end of the service</h2>
      <p>The developer may change the app or stop providing it without prior notice.</p>

      <h2>9. Changes to these terms</h2>
      <p>The developer may change these terms when needed. If you keep using the app after a change, you agree to the new terms.</p>

      <h2>10. Governing law and jurisdiction</h2>
      <ol>
        <li>These terms are governed by the laws of Japan.</li>
        <li>Any dispute concerning the app shall be subject to the exclusive jurisdiction of the court with jurisdiction over the developer’s place of residence.</li>
      </ol>

      <h2>Contact</h2>
      <p>
        Please email{' '}
        <a href={LINKS.support}>{LINKS.supportEmail}</a>
        .
      </p>
    </>
  )
}

export default function Terms() {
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
