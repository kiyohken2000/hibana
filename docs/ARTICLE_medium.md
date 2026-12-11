<!--
Draft for Medium.
Title: I built an app to try local AI on your own phone
Subtitle: Hibana runs open AI models entirely on the device, and lets you measure and compare them.
Tags: AI, LLM, React Native, Mobile Development, Privacy
Replace the store links below with the real URLs before publishing.
Images are in docs/article-images/. Medium does not import them from Markdown: upload each one where it appears, and put the italic line under it as the caption.
-->

# I built an app to try local AI on your own phone

*Hibana runs open AI models entirely on the device, and lets you measure and compare them.*

![Hibana: try local AI on your own phone](article-images/feature-graphic-en.png)
*Hibana: try local AI on your own phone*

Every few weeks someone posts that a 35-billion-parameter model now runs on a phone. It's exciting, but most people have no easy way to check it on their own phone. Which models actually work on yours? How fast are they? What can they really do?

So I built **Hibana**, a free app for iPhone and Android that runs open AI models on your own phone and shows you what they can do. Everything runs on the device. There are no accounts, no ads and no in-app purchases.

- Website: https://hibana.pages.dev/
- App Store: (link after release)
- Google Play: (link after release)
- Source code (MIT): https://github.com/kiyohken2000/hibana

## Try it in one tap

The hardest part of trying a new AI model is often knowing what to type. So every screen in Hibana starts with ready-made examples: tap one and see the result. You can still use your own text and photos; that box is folded just below.

![The Try tab. Each screen starts from one-tap examples. (Screenshots show the Japanese UI; the app is also in English.)](article-images/try.png)
*The Try tab. Each screen starts from one-tap examples. (Screenshots show the Japanese UI; the app is also in English.)*

Here's what you can try:

- **Chat** with language models such as Qwen 3.5, Gemma 4 and LFM.
- **Anything**: one chat box that can talk, answer questions about photos, draw, read aloud and listen.
- **Translate** text and foreign news headlines with small translation models.
- **What is this?** Ask questions about a photo.
- **Extract** tables and fields from receipts and business cards.
- **Decide**: give one question and many texts or photos, and get an answer for each at once, using Liquid AI's decision models LFM d1 2B (text) and d1-omni 600M (photos).
- **Speak** and **Transcribe**: text to voice, voice to text.
- **Draw** images from text.
- **Research**: an agent that searches Wikipedia, reads pages, calculates and keeps going until it has an answer. You can see every tool it used.

![Chat: the model checks the weather before it answers](article-images/chat.png)
*Chat: the model checks the weather before it answers*

![What is this?: Gemma 4 E2B describes a photo on the device](article-images/vision.png)
*What is this?: Gemma 4 E2B describes a photo on the device*

![Research: the agent searches Wikipedia, reads the articles and calculates the answer](article-images/research.png)
*Research: the agent searches Wikipedia, reads the articles and calculates the answer*

![Draw: SDXS-512 DreamShaper draws an image in under a second](article-images/draw.png)
*Draw: SDXS-512 DreamShaper draws an image in under a second*

## Measure, then compare

Seeing a model answer is one thing. Knowing how well it runs on *your* phone is another. Hibana's **Measure** tab runs the same test under the same conditions on every phone:

- reading speed and writing speed (tokens per second)
- time to the first output
- how much the speed drops after five minutes, as the phone warms up
- memory use

![Measure: Qwen3.5 4B writes about 20 tokens per second on an iPhone Air](article-images/measure.png)
*Measure: Qwen3.5 4B writes about 20 tokens per second on an iPhone Air*

You can then submit a result and see how phones and models compare in the public rankings. Before anything is sent, Hibana shows you exactly what will be sent: only the numbers and the environment (phone model, OS, model and runtime version), never your prompts or outputs. You can withdraw a result at any time, without an account.

![Compare: rankings by phone and model](article-images/compare.png)
*Compare: rankings by phone and model*

## Private by design

Your text, photos and voice are never sent off the device for the AI. Once a model is downloaded, Hibana works in airplane mode. Try it: turning on airplane mode and watching the model still answer is the best way to feel what "local AI" means.

The app only goes online when you ask it to: to download models, to search Wikipedia in Research, to check the weather, or to submit a result.

## Under the hood

For developers, here's what powers it:

- **App**: Expo SDK 58 and React Native 0.88
- **Language and vision models**: [llama.rn](https://github.com/mybigday/llama.rn), the React Native binding of llama.cpp. It also handles tool calling for the agent, and `decide()`, which makes a model pick from fixed options in a single forward pass. Hibana routes the "Anything" chat this way with Liquid AI's LFM d1, so even a small model picks the right tool quickly and reliably. The default router is d1-omni 600M, and you can switch to d1 2B on the screen.
- **Image generation, speech recognition and some voices**: [react-native-executorch](https://github.com/software-mansion/react-native-executorch)
- **Japanese voice**: irodori-TTS on [ONNX Runtime](https://onnxruntime.ai/)
- **Rankings**: Cloudflare Pages Functions and D1

Small models are not always reliable agents. They break JSON arguments and call the same tool again and again. Borrowing ideas from open-source agent frameworks, Hibana repairs loose tool calls, catches loops and nudges the model to answer. With these, models in the 2B to 9B range can usually finish a research task.

Here is one run in the Anything chat. Asked how many Tokyo Towers tall Mount Fuji is, LFM d1 2B sent the question to research in 164 ms. Qwen3.5 4B then searched Wikipedia twice, read both articles, worked out 3775.56 / 333 and answered "about 11". That took five tool calls and about 40 seconds on the phone.

![Anything: d1 picks research, then the agent searches, reads, calculates and answers](article-images/anything-agent.png)
*Anything: d1 picks research, then the agent searches, reads, calculates and answers*

Image generation always runs a safety check first. A small model rewrites your request as an English prompt, ShieldGemma checks it, and only then does the image model draw. Every AI output has a report button.

## Meet Nimonyan

The app's guide is **Nimonyan**, an original character I first drew for LINE stickers. You'll see Nimonyan on empty screens and while models load.

## Give it a try

A few years ago, models at this level only ran in the cloud. Now they run in your pocket. But you only know how well they work on *your* phone by trying.

If you try Hibana, please consider submitting a benchmark result. Every result helps everyone see which models really work on which phones.
