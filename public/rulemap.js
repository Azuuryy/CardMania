// Reads the rules as a map: where each rule belongs, and what it says. Never changes anything.
import { tests, actions } from './rules.js'
import { universal, disputeConditions, criteriaOf, targetedEffect } from './policy.js'
import { library } from './library.js'

export const zones = {
  guard: 'Je peux poser si',
  play: 'Quand je pose',
  draw: 'Après une pioche',
  pass: 'Après une passe',
  deal: 'Après la distribution',
  auctionEnd: 'Fin des enchères',
  collect: 'Après un ramassage',
  bet: 'Après une mise',
  manual: 'Après une commande',
  end: 'Fin et points',
}
const final = new Set(
  'forfeit win rank score teams end best longest shortest groups ranked winLast allies enemies results'.split(
    ' ',
  ),
)
export const zoneOf = (r) =>
  r.on === 'guard' ? 'guard' : r.then.some((a) => final.has(a.op)) ? 'end' : r.on
// Rank of a rule among the ordered ones, 0 when it applies outside the order.
export const orderOf = (rules, i) =>
  universal(rules[i]) ? 0 : rules.slice(0, i + 1).filter((r) => !universal(r)).length
// A rule about one single card reads best as that card.
export const cardOf = (r) => {
  const [c] = r.when
  return r.on === 'play' && r.when.length === 1 && !c.not && ['card', 'value'].includes(c.test)
    ? c
    : null
}

export const wording = (text, cfg) =>
  cfg.colors ? text.replace('famille', 'couleur').replace('Famille', 'Couleur') : text
const small = (text) => (/^\p{Lu}\p{Ll}/u.test(text) ? text[0].toLowerCase() + text.slice(1) : text)
const chain = (parts, link) => parts.map((t, i) => (i ? small(t) : t)).join(link)
const phaseName = (cfg, id) => cfg.phases?.find((p) => p.id === id)?.name ?? 'phase retirée'
function named(kind, value, cfg) {
  if (kind === 'card') return cfg.actionCards?.find((a) => a.id === value)?.name ?? 'retirée'
  if (kind === 'phase') return phaseName(cfg, value)
  return value === 'limit' ? 'seuil (' + cfg.limit + ')' : String(value ?? '?')
}
function condition(c, cfg) {
  const [label, kind] = tests[c.test]
  const value = kind && named(kind, c.value, cfg)
  const special = {
    left: c.value === 0 && 'Ma main est vide',
    count: c.value === 1 && 'Une seule carte',
    full: 'Chacun a posé une carte',
    card: 'Carte ' + value,
    value: 'Carte ' + value,
    matchRank: cfg.colors && 'Même numéro ou action',
  }[c.test]
  const text = special || wording(label, cfg) + (kind ? ' : ' + value : '')
  return c.not ? 'Sauf si ' + small(text) : text
}
export function disputeText(cfg, d, debt) {
  const labels = disputeConditions(cfg)
  return criteriaOf(d)
    .map((key) => {
      const ref = key === 'suit' ? debt?.reference : key === 'rank' ? debt?.rankReference : null
      return (
        labels[key].toLowerCase() + (ref ? ' (' + ref + ')' : '') + (key === 'playable' ? ' seule' : '')
      )
    })
    .join(d.any ? ' ou ' : ' et ')
}
export function subLabel(s) {
  const author = s.who === 'actor'
  if (s.op === 'peek')
    return (author ? 'L’auteur voit ta main' : 'Tu vois la main de l’auteur au moment de la pose') + ' · ' + s.value + ' s'
  return (
    (targetedEffect(s.op) ? (author ? 'Auteur' : 'Toi') + ' · ' : '') +
    actions[s.op][0] +
    (actions[s.op][1] ? ' · ' + s.value : '')
  )
}
export const peekLabel = (s) =>
  'Voir la main du joueur ' +
  (s.target === 'previous' ? 'précédent' : 'suivant') +
  ' · ' +
  s.value +
  ' s'
export function consequence(o, value, total = value) {
  const who =
    o.effect === 'return'
      ? 'L’auteur pioche ' + (value + o.extra)
      : o.effect === 'cancel'
        ? 'Dernière pioche annulée'
        : 'Tu pioches ' + (total + o.extra)
  const previous = o.effect !== 'accept' && total > value ? ', tu pioches ' + (total - value) : ''
  return (
    [...(o.then ?? []).map(subLabel), who + previous].join(' → ') +
    (o.keep
      ? o.effect === 'accept' || total > value
        ? ' · tu peux jouer si tu as une carte jouable'
        : ' · tu gardes ton tour'
      : ' · tu passes ton tour')
  )
}
export function stackText(a, cfg) {
  const replies = [
    ...(a.same ? ['même action'] : []),
    ...(a.replies || []).map((id) => cfg.actionCards.find((c) => c.id === id)?.name ?? 'retirée'),
  ]
  return (
    (a.noStack ? 'Pioche +' : 'Cumul +') +
    a.value +
    (replies.length ? ' · ' + replies.join(' ou ') + (a.optional ? '' : ' obligatoire') : '') +
    (a.keep ? ' · peut jouer' : ' · tour sauté') +
    (a.dispute
      ? ' · Contestable. ' +
        'L’auteur avait ' +
        disputeText(cfg, a.dispute) +
        ' ? Oui → ' +
        consequence(a.dispute.success, a.value) +
        '. Non → ' +
        consequence(a.dispute.failure, a.value)
      : '')
  )
}
function effect(a, cfg) {
  if (a.op === 'stackDraw') return stackText(a, cfg)
  if (a.op === 'peek') return peekLabel(a)
  const [label, kind] = actions[a.op]
  return wording(label, cfg) + (kind ? ' : ' + named(kind, a.value, cfg) : '')
}
export const sentence = (r, cfg) => ({
  when:
    chain(
      r.when.map((c) => condition(c, cfg)),
      r.any ? ' ou ' : ' et ',
    ) || 'À chaque fois',
  then: chain(
    r.then.map((a) => effect(a, cfg)),
    ', puis ',
  ),
})
export function stepText(s, cfg) {
  const { label, arg } = library[s.op]
  return wording(label, cfg) + (arg ? ' : ' + named(arg, s.value, cfg) : '')
}
// A few steps are enough on the map: the drawer lists them all.
export function moveText(m, cfg) {
  const steps = m.steps.filter((s) => !['go', 'advance'].includes(s.op)).map((s) => stepText(s, cfg))
  const rest = steps.length - 3
  return (
    chain(rest > 1 ? steps.slice(0, 3) : steps, ', puis ') +
    (rest > 1 ? ' et ' + rest + ' autres étapes' : '')
  )
}
// Where each move can lead. The last phase loops back to the first one.
export const links = (phases) =>
  phases.flatMap((p, k) =>
    p.moves.flatMap((m) => {
      const next = m.steps.map((s) =>
        s.op === 'go' ? s.value : s.op === 'advance' ? phases[(k + 1) % phases.length].id : null,
      )
      return [...new Set(next.filter(Boolean))].map((to) => ({ from: p.id, move: m.id, to }))
    }),
  )
