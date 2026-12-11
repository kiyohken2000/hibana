// 思考の部分（<think>…</think>）は見せない。閉じていない途中のものも隠す。
// テンプレートが <think> を先に入れるモデルでは、出力に閉じタグだけが出るので、その前を捨てる。
export const stripThinking = (text) => {
  const cut = text.lastIndexOf('</think>')
  const rest = cut >= 0 ? text.slice(cut + '</think>'.length) : text
  return rest.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trimStart()
}
