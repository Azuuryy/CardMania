export const esc = (t) =>
  String(t)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
// Lists sent by the server are cut to their last lines: what is new follows the longest overlap.
export function appended(before, after) {
  const a = before.map((v) => JSON.stringify(v)),
    b = after.map((v) => JSON.stringify(v))
  let n = Math.min(a.length, b.length)
  while (n && a.slice(-n).some((v, i) => v !== b[i])) n--
  return after.slice(n)
}
export const btn = (action, label, cls = '', attrs = '') =>
  `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`
