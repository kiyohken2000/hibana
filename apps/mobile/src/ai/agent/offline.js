// 通信できないときの調べもの。検索は試さず、計算と日時の道具とモデルの記憶で答える（非常時にも使えるように、止めない）。
// いまの状況を聞く質問だけは、モデルに推測させず、アプリが「分からない」と答える。
import { NEAR, isCurrency, needsWeb } from './skills'

// 通信がなくても動く道具（tools.js の network が付いていないもの）
export const OFFLINE_TOOLS = ['calculator', 'now']

export const OFFLINE_SYSTEM = [
  'You are a helpful assistant on a phone that has no internet connection right now. You cannot look anything up.',
  '- Answer from what you know, in short and practical sentences. If you are not sure, say so. Do not make up numbers, names or sources.',
  '- You cannot know anything current: weather, news, prices, trains, evacuation orders, shelters or places nearby. Say it cannot be checked without a connection.',
  '- If someone may be hurt or in danger, first say to call for help or ask people nearby.',
  '- Keep it short: at most 3 short points, the most important first. Do not repeat yourself.',
  '- Always use calculator for arithmetic.',
].join('\n')

// やり方や知識を聞いている質問。「雨水は飲める？」「避難所での過ごし方は？」のように、状況の言葉が入っていても答える
const KNOWLEDGE =
  /どうすれば|どうしたら|どうやって|どうする|方法|やり方|仕方|対処|対策|手当|備え|準備|持ち物|過ごし方|防ぐ|防ぎ|守る|飲め|飲んで|食べ|作り方|ときは|時は|場合|したら|とは|意味|違い|なぜ|仕組み|\bhow (do|to|can|should)\b|what (should|to do)|\bwhy\b|what is an? |difference|prepare/i
const URL = /https?:\/\//i
const DISASTER =
  /避難(指示|情報|勧告|所|場所)|警報|注意報|運行|運転(再開|見合わせ|状況)|復旧|震度|震源|余震|津波|evacuat|shelter|tsunami|aftershock|(power|water|train).*(back|running)/i
const WEATHER =
  /天気|気温|降水|\bweather\b|\bforecast\b|(今日|明日|明後日|あさって|今夜|今週|週末|この後|これから).*(雨|雪|傘|暖か|寒|暑|晴).*([?？]|か。?$)|(today|tomorrow|tonight|this week).*(rain|snow|cold|warm|hot|umbrella)/i
const WHERE = /どこ|ある|場所|教えて|\bwhere\b|\bfind\b|what.*(near|around)/i

// 通信がないと分からない質問なら、その種類（research.offlineLive の鍵）。記憶と計算で答えてよければ null
export function liveTopic(question) {
  const q = String(question ?? '').trim()
  if (URL.test(q)) return 'page'
  if (KNOWLEDGE.test(q)) return null
  if (DISASTER.test(q)) return 'disaster'
  if (WEATHER.test(q)) return 'weather'
  if (NEAR.test(q) && WHERE.test(q)) return 'nearby'
  if (isCurrency(q) || needsWeb(q) || /論文|\bpapers?\b|arxiv/i.test(q)) return 'latest'
  return null
}
