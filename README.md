<p align="center"><img src="apps/mobile/assets/images/icon/hibana-icon-ios-1024.png" width="128" alt="Hibana icon"></p>

# Hibana

Try open-weight AI models on your own phone, and see for yourself how fast and how smart they really are.

Free on the App Store and Google Play. No account, no ads, no in-app purchases.

**Download: https://hibana.pages.dev** · [Rankings](https://hibana.pages.dev/rankings) · [Models](https://hibana.pages.dev/models)

## What it does

- **Try**: chat, translate text and photos, ask about a photo, extract tables from receipts and cards, decide over many items at once, read aloud, transcribe, and draw. Every screen starts from one-tap examples.
- **Everything**: one chat that picks the right model for each request. It can chain steps ("tell me the height of Mt. Fuji in English, then read it aloud"), add calendar events and reminders, and start a timer. It shows a card first and adds or starts nothing until you tap it.
- **Research**: an agent loop on the phone. The model calls tools (Wikipedia, Wikidata, a dictionary, exchange rates, books, papers, weather, nearby places, pages you give it, and web search with your own Tavily or Exa key), reads the results, and shows every step. Places it looked up appear on a map.
- **Measure**: time to first token, tokens per second, slowdown over five minutes, memory, and a test of how well a model calls tools.
- **Compare**: submit a result and compare phones and models in the public rankings.

The code here can be newer than the version in the stores.

## Privacy

All inference runs on the device. Your text, photos and voice are not sent anywhere for the AI, and a downloaded model works in airplane mode. The app goes online for things such as model downloads, Research lookups, weather, maps and news, and for results or reports you choose to send. Submitted benchmark results contain only numbers and the environment. The [privacy policy](https://hibana.pages.dev/privacy) lists every case.

## Articles

How the app was built, what worked on a phone and what did not:

- English: [I built an app to try local AI on your own phone](https://medium.com/@votepurchase/i-built-an-app-to-try-local-ai-on-your-own-phone-c8626c353f56) (Medium)
- Japanese: [ローカル AI を自分のスマホで試して測るアプリ「Hibana」を作った](https://qiita.com/votepurchase/items/6a2fac42cdda6828cc80) (Qiita)

## Runtimes

| Runtime | Used for |
|---|---|
| [llama.rn](https://github.com/mybigday/llama.rn) (llama.cpp) | Language and vision models, translation, decisions, tool calling |
| [react-native-executorch](https://github.com/software-mansion/react-native-executorch) | Image generation, transcription, some voices |
| [onnxruntime-react-native](https://onnxruntime.ai/) | irodori-TTS v4.1 (Japanese speech) |
| [irodori-cpu](https://github.com/nyosegawa/irodori-cpu) | irodori-TTS v5 (Japanese speech) |

The irodori-cpu binding is also available as a separate package for other Expo apps: [expo-irodori-cpu](https://github.com/kiyohken2000/expo-irodori-cpu). Hibana itself still uses the copy in `apps/mobile/modules/irodori-cpu`.

## Repository layout

- `apps/mobile`: the iOS and Android app (Expo, React Native).
- `apps/landing`: the website at https://hibana.pages.dev (Cloudflare Pages): the landing page, the model list, the result pages and rankings, and the API the app uses (reports, benchmark results).
- `docs`: notes in Japanese. [PROPOSAL.md](docs/PROPOSAL.md) is the original plan, [PLAN_agent-context.md](docs/PLAN_agent-context.md) records the measurements behind the research agent, and the `ARTICLE_*` files are the sources of the articles above.

## Development

The app runs in a development build, not in Expo Go. It needs iOS 17 or later. On a Mac, `yarn install` also builds the irodori-cpu framework for iOS, so install Xcode and cmake first.

```sh
cd apps/mobile
yarn install
npx expo run:ios      # builds the dev client locally and starts it on a simulator
npx expo start        # starts Metro for an installed dev client
```

Android builds locally too. Gradle 9 does not run on the newest JDKs, so point `JAVA_HOME` at JDK 17 (Homebrew `openjdk@17`) or the JDK inside Android Studio, and `ANDROID_HOME` at the Android SDK:

```sh
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=$HOME/Library/Android/sdk
cd apps/mobile
npx expo run:android  # prebuilds android/, builds the dev client for the running emulator or device, and installs it
```

To build the APK without installing it, run `npx expo prebuild -p android` once, then `./gradlew app:assembleDebug -PreactNativeArchitectures=arm64-v8a` in `apps/mobile/android`. Limiting the build to one ABI makes it much faster. With an emulator, run `adb reverse tcp:8081 tcp:8081` so the dev client reaches Metro on `127.0.0.1:8081`.

Maps on Android need a Google Maps key (Maps SDK for Android). Put it in `apps/mobile/.env.local`, which is not committed, as `GOOGLE_MAPS_ANDROID_API_KEY`, before running prebuild. iOS uses Apple Maps and needs no key.

Release builds are also made locally, with `apps/mobile/scripts/build-ios-local.sh` and `build-android-local.sh` (`eas build --local`). They need access to the EAS project.

The list of downloadable models is `apps/mobile/src/ai/llama/catalog.json`. Edit `catalog.sources.json` next to it, then run `node scripts/build-model-catalog.mjs` in `apps/mobile` to pin each model's revision, sizes and SHA-256 from Hugging Face.

## License

The code is released under the [MIT License](LICENSE).

The name "Hibana" and the app icon are not covered by the MIT License. If you publish a fork, please use a different name and icon.

Model weights are not part of this repository. Each model is downloaded from its original source and is subject to its own license.
