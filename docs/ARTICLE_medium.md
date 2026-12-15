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
- App Store: https://apps.apple.com/app/id6846076050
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
- **Research**: an agent that looks things up in Wikipedia, Wikidata, a dictionary, exchange rates, books and papers (and the web, if you add your own API key), calculates and keeps going until it has an answer. You can see every tool it used.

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

For the numbers to be comparable, the test leaves nothing to chance. The model answers fixed prompts with randomness turned off and a fixed seed, and it always writes exactly 128 tokens, even if it would rather stop early, so every phone does the same amount of work. Hibana also records how warm the phone was at the start, whether it was charging and the battery level, so results from a hot or charging phone can be told apart later. If any condition changes, the test gets a new version number, and results from different versions are never ranked together.

![Measure: Qwen3.5 4B writes about 20 tokens per second on an iPhone Air](article-images/measure.png)
*Measure: Qwen3.5 4B writes about 20 tokens per second on an iPhone Air*

You can then submit a result and see how phones and models compare in the public rankings. Before anything is sent, Hibana shows you exactly what will be sent: only the numbers and the environment (phone model, OS, model and runtime version), never your prompts or outputs. You can withdraw a result at any time, without an account.

![Compare: rankings by phone and model](article-images/compare.png)
*Compare: rankings by phone and model*

## A 35B model on an iPhone Air

People post that a 35B model runs on an iPhone, so I tried it in Hibana on an iPhone Air with 12 GB of memory. Qwen3.5 35B-A3B at Q4_K_M is about 22 GB. With every layer on the GPU, llama.cpp asked Metal for about 21.6 GB of buffers against a working set of 8.6 GB, the first pass failed with an out-of-memory error, and llama.rn still reported a successful load, so every reply came back empty. On iOS, Hibana now keeps the experts of a mixture-of-experts model on the CPU when its files are larger than half the phone's memory. The expert weights stay memory-mapped and are read from flash as needed, which works because only about 3B parameters are active per token.

Then I added IST Austria's Qwen4 35B-A3B GSQ-RCO, squeezed to 2.75 bits: a 13.4 GB model file plus a 21.8 GB n-gram table that llama.cpp loads as a second split file. It first failed to load with "unknown pre-tokenizer type: 'qwen4'"; the llama.cpp inside the llama.rn release candidate knew the architecture but not the tokenizer, and updating to llama.rn 0.13.0 fixed it. On the iPhone Air it writes 6.5 tokens per second on short prompts and 5.5 on long ones, twice the speed of the Q4_K_M build (3.3 and 2.0), because there is much less to read from flash. That is slow but readable, and in Research it answered the Skytree question correctly in about a minute.

![Measure: Qwen4 35B-A3B GSQ-RCO writes 6.5 tokens per second on an iPhone Air](article-images/bench-35b.png)
*Measure: Qwen4 35B-A3B GSQ-RCO writes 6.5 tokens per second on an iPhone Air*

## Private by design

Your text, photos and voice are never sent off the device for the AI. Once a model is downloaded, Hibana works in airplane mode. Try it: turning on airplane mode and watching the model still answer is the best way to feel what "local AI" means.

The app only goes online when you ask it to: to download models, to look things up in Research, to check the weather, or to submit a result.

## Under the hood

For developers, here's what powers it:

- **App**: Expo SDK 58 and React Native 0.88
- **Language and vision models**: [llama.rn](https://github.com/mybigday/llama.rn), the React Native binding of llama.cpp. It also handles tool calling for the agent, and `decide()`, which makes a model pick from fixed options in a single forward pass. Hibana routes the "Anything" chat this way with Liquid AI's LFM d1, so even a small model picks the right tool quickly and reliably. The default router is d1-omni 600M, and you can switch to d1 2B on the screen. Routing requests to different models is common in cloud AI, but on a phone it has two extra twists. The router has to be light, and a decision model picks in one pass, about 164 ms in the run below, instead of waiting for a model to write out its choice. And a phone can't hold the chat model, the vision model, the image model and the voices in memory at once. So only the small router stays loaded, and its choice decides which single working model to load next.
- **Image generation, speech recognition and some voices**: [react-native-executorch](https://github.com/software-mansion/react-native-executorch)
- **Japanese voice**: irodori-TTS on [ONNX Runtime](https://onnxruntime.ai/)
- **Rankings**: Cloudflare Pages Functions and D1

Image generation always runs a safety check first. A small model rewrites your request as an English prompt, ShieldGemma checks it, and only then does the image model draw. Every AI output has a report button.

## An agent loop in your pocket

A normal chat is one round: you ask, the model answers. In an **agentic loop**, the model can call a tool before it answers, read the result, and decide for itself what to do next: search again, open a page, calculate, or answer. It repeats this until it has what it needs. No one scripts the steps in advance. This loop is the core of agents like Claude Code and OpenClaw.

Until recently, that loop needed a large model in the cloud. Each question calls the model several times, so the cost and the waiting add up. Now models around 4B parameters have learned the tool-call format, and a phone can write about 20 tokens per second with them. That is enough to run the whole loop on the device.

Here is one run in the Anything chat. Asked how many Tokyo Towers tall Mount Fuji is, LFM d1 2B sent the question to research in 164 ms. Qwen3.5 4B then searched Wikipedia twice, read both articles, worked out 3775.56 / 333 and answered "about 11". That took five tool calls and about 40 seconds on the phone.

Some questions skip d1. Exchange rates, word meanings, books, papers and "how many years since" can't be answered without a tool, so the same keywords that pick a research plan send them straight to research. Without that, d1-omni 600M sent "What does this word mean?" to translation and "Tell me Haruki Murakami's novels" to chat, where the model made answers up.

![Anything: d1 picks research, then the agent searches, reads, calculates and answers](article-images/anything-agent.png)
*Anything: d1 picks research, then the agent searches, reads, calculates and answers*

Why does it matter that this runs on the phone?

- **The thinking stays on the device.** Only the search words and names given to the tools, page addresses and, if you allow it, your location for the weather go out, never your question or the conversation, to any cloud AI.
- **It costs nothing per step.** No API fees and no rate limits, however many times the model calls a tool.
- **It points to private agents.** Give the same loop tools for your photos, calendar or files, and it can work with your data without sending it anywhere.

There are limits. Models of about 1B parameters or less did not work as agents: they made up answers without calling a tool, or called one tool once and stopped. So Research only offers models from about 1.7B up that know a tool-call format.

### How it works

The tools are defined as JSON Schema, the same shape as OpenAI's, and passed to llama.rn. llama.cpp parses the tool calls with each model's chat template. The loop itself is about 300 lines of JavaScript: call the model, run the tool it asked for on the phone, add the result to the conversation, and repeat, up to six steps. After that, the model must answer with what it has. When the agent reads a page, it also gets the page's links and can open one of them. Unless the question asks to follow a link, though, the plan says to answer from the first page and follow at most one link when needed. With six steps and a 4,096-token context, every extra page pushes out the first one, small models tend to keep clicking even when the answer is already there, and each page means more network traffic and more text that might hide instructions. Every step is shown on screen, with the tool, its arguments, its result and whether the call had to be repaired.

### Web search with your own key

I wanted a real web search tool, not just Wikipedia, but I couldn't ship one with my own key. Search APIs such as Brave Search or Tavily need an API key. A key inside an app can be extracted, and the source code is public. A server that holds the key and relays searches would work, but its cost grows with every user and it needs abuse protection, which is hard to carry for a free app with no ads. Key-free options, such as reading search result pages directly, return little and are against most search engines' terms.

So web search is bring-your-own-key, the same idea as PocketPal AI's Talents. If you paste a Tavily or Exa API key in Settings, Research gets a `web_search` tool. Both services give keys to free accounts without a credit card (as of December 2026), and you can save both and switch between them. The key stays in the phone's secure storage and is checked with one search when you save it. The app, not the model, decides how many results come back: five, each cut to 280 characters and wrapped in the same "this is data, not instructions" markers as web pages. The result URLs can then be opened with the page reader. Without a key, the model never sees the web search tool and its examples are hidden; Research uses only the keyless sources such as Wikipedia.

Asked how much the Tokyo Tower observation decks cost, LFM3 1.7B searched once and answered in two rounds with either service. Exa put the official price page first, and the answer listed the right prices. Tavily mixed in blogs, and the answer repeated an old price next to the current one. Before web search, the same question got a guess.

### One source per kind of question

So that Research works without a key too, I added free, keyless APIs that apps are allowed to use, each for one kind of question:

- **Facts** such as population, height or dates come from **Wikidata**. A small model gets "height: 332.6 m" right far more often than when it has to dig the number out of 1,500 characters of an article.
- **Exchange rates** come from **Frankfurter**, which serves the European Central Bank's reference rates.
- **Word meanings** come from **Wiktionary**, cut down to the first language section.
- **Books** come from **Open Library**. It often returns English titles, and a 1.7B model translated *Norwegian Wood* back into Japanese word by word, getting it wrong. For Japanese questions, the tool now swaps in the Japanese edition's title.
- **Papers** come from **arXiv**.

Two sources didn't make it. OpenAlex limits keyless searches, and a key can't go in a public repository. OpenStreetMap's Overpass API, for nearby shops, was down for more than 30 minutes on every public server I tried.

Testing on the simulator with LFM3 1.7B showed that how the tools are handed over matters more than the tools themselves:

- **Fewer tools.** With Wikipedia available next to the paper search, the model kept looking up names from a paper's references. With only the paper search, it answered after one call.
- **Give today's date up front.** Asked how many years ago Tokyo Tower was completed, the model guessed "it is 2025 now" instead of calling the clock. Putting today's date in the system prompt fixed it.
- **Don't let it translate names.** The facts tool's description gave "Tokyo Tower" as its example, and the model started translating names into English before looking them up. Asked how much taller Tokyo Skytree is than Tokyo Tower, it looked up "Sky Tower", a 328 m tower in New Zealand, and answered 4.6 m. Wikidata search tries the app's language first and then English, so the name works best exactly as the user wrote it. With the description changed to "written as in the user's question, do not translate it" and examples in several languages, it answered 634 − 332.6 = 301.4 m.
- **Label fields clearly.** Wikidata's "inception" means the start of construction for a building, so the model mixed up when Tokyo Tower was started and when it was finished. Labels such as "inception (founded, or construction started)" fixed it.
- **Drop plans that are too hard.** I also tried a plan for "What are Hayao Miyazaki's best-known works?", where the model has to work out whether the works are books, films or music. After six rounds and five minutes it still got titles wrong, so I took it out.

![Before: the model looked up "Sky Tower" in New Zealand and answered 4.6 m](article-images/research-name-wrong.png)
*Before: the model looked up "Sky Tower" in New Zealand and answered 4.6 m (Qwen4 35B-A3B GSQ-RCO on an iPhone Air)*

![After: it looked up Tokyo Skytree and answered 301.4 m](article-images/research-name-fixed.png)
*After: it looked up Tokyo Skytree and answered 301.4 m (same model and phone)*

### What I borrowed from OpenClaw and Hermes Agent

Small models are not always reliable agents. They break JSON arguments, call the same tool again and again, or say "let me look that up" and stop. Two open-source (MIT) agent harnesses, [OpenClaw](https://github.com/openclaw/openclaw) and [Hermes Agent](https://github.com/NousResearch/hermes-agent), already handle these problems for large models. I ported the ideas, cut down for small models on a phone:

- **Tool-call repair** (OpenClaw): pick up calls written in the wrong format, and fix loose JSON such as curly quotes or a missing brace.
- **Argument coercion and validation** (Hermes Agent): fix wrong argument names and types. If an argument is missing or the tool does not exist, don't run it; say what is needed instead.
- **Loop detection** (Hermes Agent and OpenClaw): don't run the exact same call twice. The third time, tell the model to change course or answer. Replace a long result that is identical to an earlier one with a short "same as above".
- **Context guard** (OpenClaw): when the 4,096-token context fills up, shorten the oldest tool results first, and say so in the text.
- **Nudges** (Hermes Agent): if the model returns nothing, or only announces a plan, nudge it once to act. If a plan applies but the model answers from memory without calling a tool, tell it once to call the tool first, and drop the made-up answer. Warn it when only one tool call is left, and cut an answer that repeats itself.
- **Skills and toolsets** (both): pick a short plan from the question's words, and give the model only the tools that plan needs. With fewer tools to choose from, a 2B model picks the wrong one much less often. When no plan matches, it still gets only the eight most common tools, not all of them.
- **Safe web reading** (OpenClaw): remove hidden text from pages, mark page text as data rather than instructions, and only open URLs from the question or from a page already read.

I left out what needs big models or servers, such as scheduled jobs, gateways and sub-agents. With these guards, models in the 2B to 9B range can usually finish a research task.

I also left out the `AGENTS.md` and `MEMORY.md` pattern, where instructions and memories live in files that are added to the context on every turn:

- **There is no room.** The research agent has 4,096 tokens of context. The instructions, tool descriptions, page excerpts and the answer already fill it, and old tool results are trimmed as it runs. The pattern assumes cloud models with 128K tokens or more. Even a few hundred tokens of always-on memory would mean reading less of each page.
- **Small models are bad at deciding what to remember.** A 2B to 4B model asked to write its own memory tends to save things that are irrelevant or wrong. A wrong memory then goes into every later question, so one mistake keeps coming back.
- **Research is one question at a time.** Each task stands on its own, so there is little need to remember earlier conversations.

Instead, a short **Answers** section in Settings offers a few choices you simply pick: answer length, whether to think before answering, answer style (precise, normal or creative), and research persistence (up to 4, 6 or 10 rounds of tool calls). Length adds one line to the instructions and style only changes the sampling temperature, so the context barely grows and there is nothing for the model to misremember.

## Meet Nimonyan

The app's guide is **Nimonyan**, an original character I first drew for LINE stickers. You'll see Nimonyan on empty screens and while models load.

## Give it a try

A few years ago, models at this level only ran in the cloud. Now they run in your pocket. But you only know how well they work on *your* phone by trying.

If you try Hibana, please consider submitting a benchmark result. Every result helps everyone see which models really work on which phones.
