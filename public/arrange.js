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
