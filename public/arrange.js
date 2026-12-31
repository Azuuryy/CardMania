import { allRanks, allSuits, tests, actions } from './rules.js'
import { definitions, universal } from './policy.js'

// Recompute on each edit. Typing a multi-character rank must never delete a rule.
export function syncLinks(cfg) {
  const ranks = allRanks(cfg),
    suits = allSuits(cfg)
  const ids = definitions(cfg)
    .filter((a) => !a.face || ranks.includes(a.face))
    .map((a) => a.id)
  const keys = { rank: ranks, suit: suits, card: ids }
  for (const rule of cfg.rules) {
    const missing = [...rule.when, ...rule.then].some((p) => {
      const kind = (p.test ? tests[p.test] : actions[p.op])?.[1]
      return keys[kind] && !keys[kind].includes(p.value)
    })
    if (missing && !rule.off) {
      rule.off = true
      rule.detached = true
    } else if (!missing && rule.detached) {
      rule.off = false
      delete rule.detached
    }
  }
}
export function moveRule(rules, from, to) {
  const slots = rules.map((r, i) => (universal(r) ? -1 : i)).filter((i) => i >= 0)
  if (!slots.includes(from) || !slots.includes(to)) return from
  const ordered = slots.map((i) => rules[i])
  ordered.splice(slots.indexOf(to), 0, ...ordered.splice(slots.indexOf(from), 1))
  slots.forEach((s, i) => (rules[s] = ordered[i]))
  return to
}
export function bindDrag(root, move) {
  const handles = [...root.querySelectorAll('.grip')]
  const rows = handles.map((el) => el.closest('.rule-row'))
  const index = (el) => Number(el.dataset.index)
  for (const [i, grip] of handles.entries()) {
    grip.onkeydown = (e) => {
      const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (!step) return
      e.preventDefault()
      if (handles[i + step]) move(index(grip), index(handles[i + step]))
    }
    grip.onpointerdown = (e) => {
      if (e.button !== 0 || !e.isPrimary) return
      e.preventDefault()
      grip.setPointerCapture(e.pointerId)
      let target = i
      const list = grip.closest('.rows')
      const horizontal =
        list.scrollWidth > list.clientWidth + 2 && getComputedStyle(list).display === 'flex'
      const scroller = horizontal ? list : root.querySelector('.workspace')
      rows[i].classList.add('lifting')
      grip.onpointermove = (event) => {
        const pos = horizontal ? event.clientX : event.clientY
        const bounds = scroller.getBoundingClientRect()
        const start = horizontal ? bounds.left : bounds.top,
          end = horizontal ? bounds.right : bounds.bottom
        const d = pos < start + 42 ? -24 : pos > end - 42 ? 24 : 0
        if (d) scroller.scrollBy(horizontal ? d : 0, horizontal ? 0 : d)
        let distance = Infinity
        rows.forEach((row, j) => {
          row.classList.remove('before-drop', 'after-drop')
          const r = row.querySelector('.rule-head').getBoundingClientRect()
          const delta = Math.abs(pos - (horizontal ? r.x + r.width / 2 : r.y + r.height / 2))
          if (delta < distance) {
            target = j
            distance = delta
          }
        })
        if (target !== i) rows[target].classList.add(target > i ? 'after-drop' : 'before-drop')
      }
      const finish = (event) => {
        rows.forEach((r) => r.classList.remove('lifting', 'before-drop', 'after-drop'))
        grip.onpointermove = grip.onpointerup = grip.onpointercancel = grip.onlostpointercapture = null
        if (event.type === 'pointerup' && target !== i) move(index(grip), index(handles[target]))
      }
      grip.onpointercancel = grip.onpointerup = grip.onlostpointercapture = finish
    }
  }
}
