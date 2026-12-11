<p align="center"><img src="apps/mobile/assets/images/icon/hibana-icon-ios-1024.png" width="128" alt="Hibana icon"></p>

# Hibana

Try open-weight AI models on your own phone, and see for yourself how fast and how smart they really are.

> Work in progress. Nothing is released yet.

Website: https://hibana.pages.dev · [Rankings](https://hibana.pages.dev/rankings)

- **Verify on your device**: load time, time to first token, tokens per second, slowdown over five minutes, memory.
- **Cloud equivalent**: places a local model on the timeline of cloud frontier models, using public scores from [Epoch AI](https://epoch.ai/benchmarks) (CC BY 4.0) plus fixed questions answered on your device.
- **Try each genre**: text, vision, translation, speech, transcription, decisions, image generation, and more.
- **Compare with others**: register standard benchmark results and compare devices and models.

Everything runs on the device. Prompts and outputs never leave it, unless you report an output as harmful. Submitted benchmark results contain only numbers and the environment.

The plan (in Japanese) is in [docs/PROPOSAL.md](docs/PROPOSAL.md).

## Repository layout

- `apps/mobile`: the iOS and Android app (Expo, React Native).
- `apps/landing`: the website at https://hibana.pages.dev (Cloudflare Pages): the landing page, the result pages and rankings, and the API the app uses (reports, benchmark results).
- `docs`: the plan and notes.

## Development

The app runs in a development build, not in Expo Go.

```sh
cd apps/mobile
yarn install
npx expo run:ios      # builds the dev client locally and starts it on a simulator
npx expo start        # starts Metro for an installed dev client
```

Android builds locally too. Gradle 9 does not run on the newest JDKs, so point `JAVA_HOME` at JDK 17 (Homebrew `openjdk@17`), and `ANDROID_HOME` at the Android SDK:

```sh
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=$HOME/Library/Android/sdk
cd apps/mobile
npx expo run:android  # prebuilds android/, builds the dev client for the running emulator or device, and installs it
```

To build the APK without installing it, run `npx expo prebuild -p android` once, then `./gradlew app:assembleDebug -PreactNativeArchitectures=arm64-v8a` in `apps/mobile/android`. Limiting the build to one ABI makes it much faster. With an emulator, run `adb reverse tcp:8081 tcp:8081` so the dev client reaches Metro on `127.0.0.1:8081`.

The list of downloadable models is `apps/mobile/src/ai/llama/catalog.json`. Edit `catalog.sources.json` next to it, then run `node scripts/build-model-catalog.mjs` in `apps/mobile` to pin each model's revision, sizes and SHA-256 from Hugging Face.

## License

The code is released under the [MIT License](LICENSE).

The name "Hibana" and the app icon are not covered by the MIT License. If you publish a fork, please use a different name and icon.

Model weights are not part of this repository. Each model is downloaded from its original source and is subject to its own license.
