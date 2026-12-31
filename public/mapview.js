import { icon } from './art.js'
import { esc } from './html.js'
import { items, allSuits } from './rules.js'
import { universal } from './policy.js'
import { available } from './teams.js'
import { face } from './scene/faces.js'
import { zones, zoneOf, orderOf, cardOf, sentence, links, moveText, stepText } from './rulemap.js'

const add = (cmd, title) =>
  `<button type="button" class="ghost" data-cmd="${cmd}" aria-label="${esc(title)}" title="${esc(title)}">${icon('plus')}</button>`
const zone = (title, tools, body, cls = '', attrs = '') =>
  `<section class="zone ${cls}" ${attrs}><div class="inside"><div class="head"><h3>${title}</h3>${tools}</div>${body}</div></section>`

export function sampleCard(c, cfg) {
  const action = c.test === 'card' ? cfg.actionCards.find((a) => a.id === c.value) : null
  if (c.test === 'card' && !action) return ''
  const value = action ? action.face || action.name : c.value
  const special =
    !items(cfg.ranks).includes(value) && cfg.extras.find((g) => items(g.ranks).includes(value))
  const card = { value, suit: 0, symbol: special ? special.symbol : allSuits(cfg)[0] || '?' }
  if (special) Object.assign(card, { suit: items(cfg.suits).length, type: special.type })
  if (action && !action.face)
    Object.assign(card, {
      actionId: action.id,
      type: action.neutral ? 'wild' : 'action',
      symbol: action.neutral ? '' : card.symbol,
    })
  return face(card, cfg)
}
function ruleCard(cfg, i, on) {
  const r = cfg.rules[i],
    n = orderOf(cfg.rules, i),
    c = cardOf(r),
    text = sentence(r, cfg)
  const picture = c && sampleCard(c, cfg)
  const mark = n ? `<span class="rank" aria-label="Ordre ${n}">${n}</span>` : ''
  const phase = r.phase && cfg.phases.find((p) => p.id === r.phase)
  const notes = [
    phase && 'Pendant ' + phase.name,
    r.scope === 'first' && 'Prioritaire',
    r.scope === 'global' && 'Universelle',
    r.detached ? 'Carte retirée' : r.off && 'Désactivée',
  ].filter(Boolean)
  const chips = notes.map((t) => `<span class="chip">${esc(t)}</span>`).join('')
  const place = zoneOf(r) === 'end' && r.on !== 'play' ? zones[r.on] + ' : ' : ''
  const attrs = `type="button" data-cmd="pick:${i}" data-rule="${i}" title="${esc(r.name)}" aria-pressed="${on}"`
  if (picture)
    return `<button class="card-rule ${r.off ? 'off' : ''}" ${attrs}>${mark}<span class="picture">${picture}</span><b>${esc(text.when.replace(/^Carte /, ''))}</b><span class="text">${esc(text.then)}</span>${chips}</button>`
  return `<button class="rule ${n ? 'ranked' : ''} ${r.off ? 'off' : ''}" ${attrs}>${mark}<span class="text">${esc(place + text.when)}${text.then ? `<b>${esc(text.then)}</b>` : ''}</span>${chips}</button>`
}
function ruleZone(cfg, id, sel, empty) {
  const all = cfg.rules.map((r, i) => i).filter((i) => zoneOf(cfg.rules[i]) === id)
  const card = (i) => ruleCard(cfg, i, sel?.type === 'rule' && sel.i === i)
  const pictured = (i) => cardOf(cfg.rules[i]) && sampleCard(cardOf(cfg.rules[i]), cfg)
  const cards = all.filter(pictured),
    others = all.filter((i) => !pictured(i))
  const body =
    (cards.length ? `<div class="card-rules">${cards.map(card).join('')}</div>` : '') +
    others.map(card).join(id === 'guard' ? '<span class="and">et</span>' : '')
  return zone(
    zones[id],
    add('add:' + id, 'Ajouter une règle : ' + zones[id]),
    body || `<p>${empty}</p>`,
    '',
    `data-zone="${id}"`,
  )
}
const arrow = `<div class="arrow" aria-hidden="true">${icon('back')}</div>`
export const freeZones = (cfg) => {
  const used = new Set(cfg.rules.map(zoneOf))
  if (!cfg.phases.length) for (const id of ['guard', 'play', 'end']) used.add(id)
  return Object.keys(zones).filter((id) => !used.has(id))
}
function turn(cfg, sel) {
  const free = freeZones(cfg),
    shown = Object.keys(zones).filter((id) => !free.includes(id))
  const column = (list) =>
    list.length
      ? `<div class="column">${list
          .map((id) =>
            ruleZone(
              cfg,
              id,
              sel,
              {
                guard: 'Aucune limite : toute carte peut être posée.',
                end: 'Personne ne gagne encore. Ajoute une règle de victoire.',
              }[id] || 'Rien de spécial ne se passe.',
            ),
          )
          .join('')}</div>`
      : ''
  const more = free.length
    ? `<button type="button" class="key" data-cmd="moments" aria-haspopup="true">${icon('plus')}${cfg.phases.length ? 'Règle' : 'Autre moment'}</button>`
    : ''
  const columns = [
    column(shown.filter((id) => id === 'guard')),
    column(shown.filter((id) => !['guard', 'end'].includes(id))),
    column(shown.filter((id) => id === 'end')),
  ].filter(Boolean)
  const ordered = cfg.rules.filter((r) => !universal(r)).length
  return `${cfg.phases.length ? '<h3 class="title">Règles en plus des coups</h3>' : ''}
    ${ordered > 1 ? '<p class="lead">Les numéros donnent l’ordre d’application des effets.</p>' : ''}
    ${columns.length ? `<div class="turn" data-columns="${columns.length}">${columns.join(arrow)}</div>` : ''}
    <div class="map-tools">${more}${cfg.phases.length ? '' : `<button type="button" class="key" data-cmd="starter">${icon('plus')}Phases de jeu</button>`}</div>`
}
function flow(cfg, sel) {
  const ways = links(cfg.phases)
  const nameOf = (id) => cfg.phases.find((p) => p.id === id)?.name || 'phase retirée'
  const move = (p, k) => (m, j) => {
    const next = ways.filter((l) => l.from === p.id && l.move === m.id).map((l) => l.to)
    return `<button type="button" class="rule move" data-cmd="move:${k}:${j}" data-go="${esc(next.join(' '))}" aria-pressed="${sel?.type === 'move' && sel.i === k && sel.j === j}">
      <b>${esc(m.name || 'Sans nom')}</b><span class="text">${esc(moveText(m, cfg) || (next.length ? '' : 'Aucune étape'))}</span>${next.map((id) => `<span class="chip">Vers ${esc(nameOf(id))}</span>`).join('')}</button>`
  }
  const setup = cfg.opening.map((s) => esc(stepText(s, cfg)))
  return `<p class="lead">${cfg.phases.length > 1 ? '« Vers » indique la phase qui suit un coup. ' : ''}Chaque carte blanche est un coup possible.</p>
  <div class="graph"><svg class="links" aria-hidden="true"></svg>
    ${zone(
      'Préparation',
      '',
      `<button type="button" class="rule" data-cmd="opening" aria-pressed="${sel?.type === 'opening'}"><span class="text">${setup.length ? setup.join('<br>') : 'Rien après la distribution.'}</span></button>`,
      'opening',
    )}
    ${cfg.phases
      .map((p, k) =>
        zone(
          `<button type="button" data-cmd="phase:${k}" aria-pressed="${sel?.type === 'phase' && sel.i === k}">${k + 1}. ${esc(p.name || 'Phase')}${icon('edit')}</button>`,
          add('flow:more:' + k, 'Ajouter un coup dans ' + (p.name || 'cette phase')),
          (p.normal ? '<p>Jouer, piocher, passer et miser restent possibles.</p>' : '') +
            p.moves.map(move(p, k)).join('') +
            (p.normal || p.moves.length ? '' : '<p>Aucun coup possible.</p>'),
          'phase',
          `data-phase="${esc(p.id)}"`,
        ),
      )
      .join('')}
    <button type="button" class="key" data-cmd="flow:phase">${icon('plus')}Phase</button></div>`
}
export function mapHtml(cfg, sel) {
  const modes = Object.values(available(cfg))
  const teams = Object.keys(available(cfg)).some((m) => m !== 'solo')
  const people = cfg.min === cfg.max ? cfg.min : cfg.min + ' à ' + cfg.max
  return (
    zone(
      'Autour de la table',
      '',
      `<button type="button" class="rule around" data-cmd="table" aria-pressed="${sel?.type === 'table'}">
        <span>${icon('users')}${people} joueur${cfg.max > 1 ? 's' : ''}</span>
        <span>${modes.map((m) => `<i class="chip">${m}</i>`).join('') || 'Aucun format'}</span>
        ${teams ? `<span>${cfg.shareHands ? 'Mains visibles entre coéquipiers' : 'Mains privées'}</span>` : ''}
        <span>${cfg.turns ? 'Chacun son tour' : 'Tous en même temps'}</span></button>`,
    ) +
    (cfg.phases.length ? flow(cfg, sel) : '') +
    turn(cfg, sel)
  )
}

/* The links are measured on screen: a forward link curves, a backward one runs under the phases. */
export function drawLinks(root) {
  const svg = root.querySelector('.links')
  if (!svg || getComputedStyle(svg).display === 'none') return
  const o = svg.getBoundingClientRect(),
    phases = [...root.querySelectorAll('.phase')]
  const box = (el) => {
    const b = el.getBoundingClientRect()
    return { left: b.left - o.x, right: b.right - o.x, top: b.top - o.y, bottom: b.bottom - o.y }
  }
  const floor = Math.max(...phases.map((p) => box(p).bottom))
  const paths = []
  let lane = 0
  for (const move of root.querySelectorAll('.move'))
    for (const id of move.dataset.go.split(' ').filter(Boolean)) {
      const target = phases.find((p) => p.dataset.phase === id),
        home = move.closest('.phase')
      if (!target || target === home) continue
      const a = box(move),
        b = box(target),
        x1 = a.right,
        y1 = (a.top + a.bottom) / 2
      if (b.left > box(home).left) {
        const x2 = b.left - 8,
          y2 = b.top + 44
        paths.push(
          `M${x1} ${y1}C${x1 + 50} ${y1} ${x2 - 50} ${y2} ${x2} ${y2}M${x2 - 13} ${y2 - 10}L${x2} ${y2}L${x2 - 13} ${y2 + 10}`,
        )
      } else {
        const y = floor + 34 + lane++ * 16,
          x = box(home).right + 24,
          x2 = (b.left + b.right) / 2,
          y2 = b.bottom + 16
        paths.push(
          `M${x1} ${y1}H${x - 14}Q${x} ${y1} ${x} ${y1 + 14}V${y - 14}Q${x} ${y} ${x - 14} ${y}H${x2 + 14}Q${x2} ${y} ${x2} ${y - 14}V${y2}M${x2 - 10} ${y2 + 13}L${x2} ${y2}L${x2 + 10} ${y2 + 13}`,
        )
      }
    }
  root.querySelector('.graph').style.paddingBottom = lane ? 50 + lane * 16 + 'px' : ''
  svg.innerHTML = ['under', 'over']
    .map((cls) => paths.map((d) => `<path class="${cls}" d="${d}"/>`).join(''))
    .join('')
}
