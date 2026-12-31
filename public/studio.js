import { workshop } from './workshop.js'
import { icon } from './art.js'
import {
  actionAllowed,
  testAllowed,
  parsePoints,
  items,
  events,
  tests,
  actions,
  types,
  roles,
  allRanks,
  allSuits,
  deckSize,
  reserveSize,
  validate,
  canBot,
} from './rules.js'
import { esc, card, summary } from './table.js'

const options = (dict, selected) =>
  Object.entries(dict)
    .map(
      ([v, label]) =>
        `<option value="${esc(v)}" ${String(selected) === v ? 'selected' : ''}>${esc(Array.isArray(label) ? label[0] : label)}</option>`,
    )
    .join('')
const button = (cmd, label, cls = 'soft', title = '') =>
  `<button type="button" class="${cls}" data-cmd="${cmd}" ${title ? `title="${title}" aria-label="${title}"` : ''}>${label}</button>`
const step = (type, index, kind = 'remove') =>
  button(kind + ':' + type + ':' + index, icon('close'), 'tool', 'Supprimer')
const blankAction = () => ({ op: 'nextDraw', value: 2 })
const blankRule = (cfg) => ({
  name: 'Nouvelle règle',
  on: 'play',
  when: [{ test: 'value', value: items(cfg.ranks)[0] || '' }],
  then: [blankAction(cfg)],
  off: false,
  any: false,
})
const labels = {
  rules: 'Règles',
  phases: 'Phases',
  deck: 'Cartes',
  setup: 'Partie',
  contracts: 'Contrats',
}
const modes = { blocks: 'Blocs', list: 'Liste', flow: 'Flux' }
const choices = (values) => Object.fromEntries(values.map((v) => [v, v]))
export function studio(modal, initial, { label, commit, test, toast }) {
  const cfg = {
    phases: [],
    opening: [],
    limit: 0,
    trumpRanks: '',
    trumpPoints: '',
    ...structuredClone(initial),
  }
  const prices = [...parsePoints(cfg.points)].map(([key, v]) => ({
    key,
    points: v.points,
    role: v.key ? '*' : v.protected ? '!' : '',
  }))
  const updatePrices = () => {
    cfg.points = prices.map((p) => p.key + '=' + p.points + p.role).join(' ')
  }
  const priceOptions = () =>
    Object.fromEntries([
      ['*', 'Par défaut'],
      ...allRanks(cfg).map((v) => [v, 'Valeur ' + v]),
      ...[...items(cfg.suits).map((symbol) => ({ symbol, ranks: cfg.ranks })), ...cfg.extras].flatMap(
        (g) => items(g.ranks).map((value) => [g.symbol + value, g.symbol + ' ' + value]),
      ),
    ])
  let tab = cfg.phases.length ? 'phases' : 'rules',
    active = Math.max(
      0,
      cfg.rules.findIndex((r) => r.on === 'play' && r.when.some((v) => v.test === 'value')),
    ),
    layout = localStorage.getItem('layout') || 'list'
  if (!Object.hasOwn(modes, layout)) layout = 'blocks'
  const rule = () => cfg.rules[active]
  const lookup = (path) => {
    const parts = path.split('.'),
      key = parts.pop()
    const obj = parts.reduce((o, k) => o[k], parts[0] === 'prices' ? { prices } : cfg)
    return [obj, key]
  }
  const val = (path) => {
    const [obj, k] = lookup(path)
    return obj[k]
  }
  const field = (path, name, kind = 'text', limit = 100, attrs = '') => {
    const v = val(path),
      a = `data-field="${path}" name="${path}" aria-label="${esc(name || (path === 'title' ? 'Nom du jeu' : { test: 'Condition', op: 'Action', value: 'Valeur', any: 'Combinaison des conditions' }[path.split('.').at(-1)] || path))}" ${attrs}`
    if (kind === 'toggle')
      return `<label class="toggle"><input type="checkbox" ${a} ${v ? 'checked' : ''}>${name}</label>`
    let input
    if (typeof kind === 'object')
      input = `<select ${a}>${Object.hasOwn(kind, String(v)) ? '' : '<option selected disabled value="">Choisir…</option>'}${options(kind, v)}</select>`
    else if (kind === 'area') input = `<textarea rows="3" maxlength="${limit}" ${a}>${esc(v)}</textarea>`
    else
      input = `<input type="${kind}" value="${esc(v ?? '')}" ${a} ${kind === 'number' ? 'min="0" max="' + limit + '"' : 'maxlength="' + limit + '"'}>`
    return name ? `<label>${name}${input}</label>` : input
  }
  const num = (path, name, max) => field(path, name, 'number', max)
  const phaseOptions = () => Object.fromEntries(cfg.phases.map((p) => [p.id, p.name]))
  const pair = (...els) => '<div class="grid-fields">' + els.join('') + '</div>'
  const toggle = (k, n) => field(k, n, 'toggle')
  function preview() {
    const size = deckSize(cfg),
      ranks = items(cfg.ranks),
      suits = items(cfg.suits)
    const examples = [0, 1, 2]
      .map((j) => {
        const suit = [1, 0, 2][j] % Math.max(1, suits.length)
        return card(
          {
            suit,
            symbol: suits[suit] || '?',
            value: ranks[[0, ranks.length - 2, Math.floor(ranks.length / 2)][j]] || ranks[0] || '?',
          },
          cfg,
        )
      })
      .join('')
    const issue = problem()
    return `<div class="illustration"><div class="demo-cards">${examples}</div></div>
     <div class="facts"><span>${icon('cards')}${size} cartes</span><span>${icon('users')}${cfg.min}–${cfg.max} joueurs</span></div>
     <div class="diagnostic ${issue ? 'warn' : ''}" role="status">${icon(issue ? 'help' : 'check')}<div>${esc(issue || 'Configuration valide')}</div></div>
     ${test ? button('test', icon('play') + 'Tester la partie', 'outline test') : ''}`
  }
  function problem() {
    try {
      validate(cfg)
      const pricesAllowed = priceOptions()
      if (prices.some((p) => !Object.hasOwn(pricesAllowed, p.key)))
        return 'Une carte du barème manque dans le paquet.'
      {
        const n = cfg.min
        const available = deckSize(cfg) - reserveSize(cfg, n) - Number(cfg.flip)
        if (available < n * (cfg.hand || 1)) return 'Paquet trop petit pour ' + n + ' joueurs.'
      }
    } catch (e) {
      return e.message
    }
    return ''
  }
  function row(r, i) {
    const mark = r.on === 'guard' ? '✓' : r.on === 'play' ? 'ϟ' : '↻'
    return `<article class="rule-row ${i === active ? 'open' : ''} ${r.off ? 'off' : ''}">
    <button type="button" data-cmd="pick:${i}" aria-expanded="${active === i}" class="rule-head">
      <span class="rule-dot ${r.on}">${mark}</span><span><b>${esc(r.name || 'Sans titre')}</b><small>${summary(r)}</small></span>${icon('down')}</button>
      ${layout !== 'list' && active === i ? detail(r) : ''}</article>`
  }
  function parts(r, group) {
    const isIf = group === 'when',
      key = isIf ? 'test' : 'op'
    const dict = Object.fromEntries(
      Object.entries(isIf ? tests : actions).filter(
        ([id]) =>
          (isIf ? testAllowed : actionAllowed)(r.on, id) &&
          (isIf ||
            cfg.phases.length ||
            !['go', 'advance'].includes(id) ||
            r.then.some((a) => a.op === id)),
      ),
    )
    return r[group]
      .map((part, i) => {
        const path = 'rules.' + active + '.' + group + '.' + i + '.',
          kind = dict[part[key]][1]
        const param =
          kind === 'phase'
            ? phaseOptions()
            : kind === 'rank'
              ? choices(allRanks(cfg))
              : kind === 'suit'
                ? choices(allSuits(cfg))
                : null
        return `<div class="part">${isIf ? button('not:' + i, part.not ? 'Sauf' : 'Si', 'polarity ' + (part.not ? 'negative' : ''), 'Inverser la condition') : ''}
    ${field(path + key, '', dict)}
    ${param ? field(path + 'value', '', param) : kind ? num(path + 'value', '', kind === 'amount' ? 99 : 9999) : ''}
    ${step(group, i)}</div>`
      })
      .join('')
  }
  function detail(r) {
    const path = 'rules.' + active + '.',
      guard = r.on === 'guard'
    return `<div class="rule-edit">
  ${pair(field(path + 'name', 'Nom de la règle', 'text', 56), field(path + 'on', 'Quand', events))}
  ${cfg.phases.length || r.phase ? field(path + 'phase', 'Pendant', { '': 'Toutes les phases', ...phaseOptions() }) : ''}
  <section class="logic"><div class="row"><strong>${guard ? 'Autoriser si' : 'Si'}</strong>${field(path + 'any', '', { false: 'Toutes les conditions', true: 'Au moins une condition' })}</div>
  ${parts(r, 'when') || '<small>À chaque déclenchement</small>'}
  ${button('more:when', icon('plus') + 'Condition', 'add')}</section>
  ${guard ? '<small>Chaque règle active « Avant de jouer » doit être respectée pour autoriser le coup.</small>' : `<section class="logic then"><strong>Alors</strong>${parts(r, 'then')}${button('more:then', icon('plus') + 'Action', 'add')}</section>`}
  <div class="rule-tools">${toggle(path + 'off', 'Désactiver')}${button('up', '↑', 'tool', 'Monter')}${button('down', '↓', 'tool', 'Descendre')}${button('clone', icon('copy'), 'tool', 'Dupliquer')}${button('delete', icon('close'), 'tool danger', 'Supprimer la règle')}</div>
  </div>`
  }
  function rules() {
    return `<div class="row strip"><div class="layout">${Object.entries(modes)
      .map(([m, name]) => button('layout:' + m, name, m === layout ? 'active' : ''))
      .join('')}</div>
   ${button('add', icon('plus') + 'Règle', 'soft')}</div>
   <div class="rule-list"><div class="rows">${cfg.rules.map(row).join('') || '<div class="no-rules"><h3>Ta première règle</h3><p>Choisis un événement, une condition et ce qui se passe ensuite.</p>' + button('add', icon('plus') + 'Ajouter une règle') + '</div>'}</div>
    ${layout === 'list' && rule() ? detail(rule()) : ''}</div>`
  }
  function deck() {
    return `<div class="sheet"><h3>Paquet de base</h3>${field('ranks', 'Valeurs, de la plus faible à la plus forte', 'text', 250)}
  <small>Sépare les valeurs et les familles par des espaces.</small>
  ${pair(field('suits', 'Familles ou symboles', 'text', 100), num('copies', 'Exemplaires', 6))}
  ${toggle('colors', 'Colorer chaque famille')}
  <div class="row"><h3>Familles spéciales</h3>${button('more:extras', icon('plus') + 'Ajouter')}</div>
  ${cfg.extras
    .map(
      (
        g,
        i,
      ) => `<div class="box">${pair(field('extras.' + i + '.symbol', 'Symbole', 'text', 10), field('extras.' + i + '.type', 'Rôle', types), num('extras.' + i + '.copies', 'Copies', 6))}
    <div class="row">${field('extras.' + i + '.ranks', 'Valeurs', 'text', 250)}${step('extras', i)}</div></div>`,
    )
    .join('')}
  <small>Un atout bat les familles ordinaires. L’excuse dispense de fournir. Un joker peut déclencher une règle de ton choix.</small></div>`
  }
  function setup() {
    return `<div class="sheet"><h3>Seuil commun</h3>
    ${num('limit', 'Valeur du seuil', 999)}
    <small>Une quantité liée au seuil change avec cette valeur. Les phases peuvent aussi la comparer au score, au total de la main ou au nombre de plis.</small>
    <h3>Distribution</h3>
   ${pair(num('min', 'Joueurs min.', 8), num('max', 'Joueurs max.', 8))}
   ${pair(num('hand', 'Cartes par joueur', 50), num('tokens', 'Jetons par joueur', 9999))}
   <small>Avec 0 carte par joueur, tout le paquet est distribué après mise en réserve.</small>
   ${pair(num('reserve', 'Cartes en réserve', 30), num('reduceAt', 'Diviser par deux dès (joueurs)', 8))}
   ${num('exchange', 'Échanges selon le classement précédent', 5)}
   <small>0 désactive l’option. Avec 2, le premier et le dernier échangent deux cartes, le deuxième et l’avant-dernier une.</small>
   <h3>Déroulement</h3>${field('pass', 'Passer son tour', { none: 'Interdit', turn: 'Pour un tour', round: 'Jusqu’à la relance' })}
   ${toggle('turns', 'Jouer à tour de rôle')}${toggle('flip', 'Retourner une première carte')}${toggle('replace', 'Remplacer la pile à chaque pose')}${toggle('draw', 'Autoriser la pioche')}${toggle('recycle', 'Recycler la défausse')}${toggle('collect', 'Laisser les joueurs ramasser les plis')}
   ${field('notes', 'Consignes pour les joueurs', 'area', 900)}<small>Ce texte est informatif. Les phases et les règles de l’atelier gèrent les actions.</small></div>`
  }
  function contracts() {
    return `<div class="sheet"><div class="row"><h3>Enchères</h3>${button('more:auction', icon('plus') + 'Contrat')}</div>
  <small>Ajoute des contrats dans l’ordre croissant pour ouvrir les enchères avant la première pose.</small>
  ${cfg.auction.map((a, i) => `<div class="box">${pair(field('auction.' + i + '.name', 'Contrat', 'text', 24), num('auction.' + i + '.factor', 'Multiplicateur', 50))}<div class="row">${field('auction.' + i + '.stock', 'Réserve', roles)}${step('auction', i)}</div></div>`).join('')}
  ${num('partnerAt', 'Appeler un partenaire dès (joueurs, 0 désactive)', 8)}
  ${field('trumpRanks', 'Ordre à l’atout (contrats par famille, 4 joueurs)', 'text', 250)}
  ${field('trumpPoints', 'Points spécifiques à l’atout', 'text', 500)}
  <div class="row"><h3>Points par carte</h3>${button('price', icon('plus') + 'Valeur')}</div>
  <small>Une carte précise a priorité sur une valeur générale. Les cartes clés modifient le seuil du contrat et sont protégées de l’écart.</small>
  ${prices
    .map(
      (p, i) => `<div class="price">${field('prices.' + i + '.key', 'Carte', priceOptions())}
  ${field('prices.' + i + '.points', 'Points', 'number', 999, 'step="0.5"')}
  ${field('prices.' + i + '.role', 'Rôle', { '': 'Ordinaire', '!': 'Protégée', '*': 'Clé' })}
  ${button('erase:' + i, icon('close'), 'tool', 'Retirer du barème')}</div>`,
    )
    .join('')}
  ${pair(field('goals', 'Seuils pour 0, 1, 2… clés', 'text', 120), num('baseScore', 'Prime de contrat', 500))}
  <small>Ajoute l’action « Décompter les scores » pour terminer la manche avec ce barème.</small></div>`
  }
  const flow = workshop(cfg, field, toast)
  function render() {
    const scroll = modal.querySelector('.workspace')?.scrollTop || 0
    modal.className = 'studio ' + layout
    modal.innerHTML = `<form class="editor"><div class="studio-head">${button('exit', icon('back'), 'tool', 'Fermer l’atelier')}<h2 id="modal-title">Atelier</h2>
  ${field('title', '', 'text', 40, 'placeholder="Nom du jeu"')}
  <button type="submit" class="primary">${icon('check')}${label}</button></div>
  <div class="editor-body"><div class="preview">${preview()}</div>
  <div class="workspace"><div class="tabs">${Object.entries(labels)
    .map(([key, title]) =>
      button(
        'tab:' + key,
        title + (key === 'rules' ? ' <b>' + cfg.rules.length + '</b>' : ''),
        tab === key ? 'active' : '',
      ),
    )
    .join('')}</div>
  ${{ rules, phases: flow.render, deck, setup, contracts }[tab]()}</div></div></form>`
    const space = modal.querySelector('.workspace')
    space.scrollTop = scroll
    modal.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      if (problem()) return toast(problem())
      commit(structuredClone(cfg))
    }
    modal.querySelector('form').oninput = (e) => {
      const el = e.target,
        path = el.dataset.field
      if (el.classList.contains('find-op')) return flow.filter(el)
      if (!path) return
      const [obj, k] = lookup(path)
      obj[k] =
        el.type === 'checkbox'
          ? el.checked
          : el.type === 'number'
            ? el.valueAsNumber
            : k === 'any'
              ? el.value === 'true'
              : el.value
      if (path.startsWith('prices.')) updatePrices()
      if (path.startsWith('phases.') && k === 'name') {
        const selected = modal.querySelector(
          path.includes('.moves.') ? '.move-tabs .active' : '.phase-nav .active span',
        )
        if (selected) selected.textContent = el.value
      }
      if (k === 'on') {
        if (el.value === 'guard') {
          obj.then = []
          if (!obj.when.length) obj.when.push({ test: 'same' })
        } else if (!obj.then.length) obj.then = [blankAction(cfg)]
        for (const c of obj.when)
          if (!testAllowed(obj.on, c.test)) {
            c.test = 'left'
            c.value = 0
          }
        for (const a of obj.then)
          if (!actionAllowed(obj.on, a.op)) {
            a.op = 'points'
            a.value = 1
          }
      }
      if (k === 'test' || k === 'op') {
        delete obj.value
        const type = (k === 'op' ? actions : tests)[obj[k]][1]
        if (type)
          obj.value =
            type === 'phase'
              ? cfg.phases[0]?.id
              : type === 'rank'
                ? allRanks(cfg)[0]
                : type === 'suit'
                  ? allSuits(cfg)[0]
                  : 1
      }
      if (['test', 'op', 'on'].includes(k)) {
        render()
        modal.querySelector('[data-field="' + path + '"]')?.focus({ preventScroll: true })
      } else {
        modal.querySelector('.preview').innerHTML = preview()
        if (tab === 'rules' && rule()) {
          const head = modal.querySelector('.open .rule-head')
          if (head) {
            head.querySelector('b').textContent = rule().name
            head.querySelector('small').innerHTML = summary(rule())
            head.closest('article').classList.toggle('off', rule().off)
          }
        }
      }
    }
    modal.querySelector('form').onclick = (e) => {
      const el = e.target.closest('[data-cmd]')
      if (!el) return
      const [cmd, arg, index] = el.dataset.cmd.split(':'),
        r = rule()
      if (cmd === 'flow') {
        flow.click(arg, index, modal)
        render()
        const target = modal.querySelector('.find-op')
        if (target) {
          target.focus({ preventScroll: true })
          target.closest('.palette').scrollIntoView({ block: 'nearest' })
        } else if (['phase', 'more', 'copy', 'duplicate'].includes(arg)) {
          const edit = modal.querySelector(
            ['more', 'copy'].includes(arg) ? '.move-panel input' : '.phase-head input',
          )
          edit?.select()
        } else if (['button', 'select', 'import'].includes(arg))
          modal.querySelector('.workspace').scrollTop = 0
        else if (arg === 'use') modal.querySelector('.add-op')?.scrollIntoView({ block: 'nearest' })
        return
      }
      switch (cmd) {
        case 'price': {
          const k = ['*', ...Object.keys(priceOptions())].find((v) => !prices.some((p) => p.key === v))
          if (!k) return toast('Toutes les cartes ont un barème.')
          prices.push({ key: k, points: 1, role: '' })
          updatePrices()
          break
        }
        case 'erase':
          prices.splice(+arg, 1)
          updatePrices()
          break
        case 'exit':
          return modal.close()
        case 'tab':
          flow.cancel()
          tab = arg
          space.scrollTop = 0
          break
        case 'layout':
          layout = arg
          localStorage.setItem('layout', arg)
          if (active < 0) active = 0
          break
        case 'test': {
          const issue = problem()
          if (issue) return toast(issue)
          if (!canBot(cfg) && cfg.min > 1)
            return toast('Ce format se joue entre amis. Crée un salon pour le tester à plusieurs.')
          return test(structuredClone(cfg))
        }
        case 'pick':
          active = active === +arg && layout !== 'list' ? -1 : +arg
          break
        case 'add':
          cfg.rules.push(blankRule(cfg))
          active = cfg.rules.length - 1
          break
        case 'delete':
          cfg.rules.splice(active, 1)
          active = Math.max(0, active - 1)
          break
        case 'clone':
          cfg.rules.splice(active + 1, 0, structuredClone(r))
          active++
          break
        case 'not':
          r.when[+arg].not = !r.when[+arg].not
          break
        case 'up':
        case 'down': {
          const to = active + (cmd === 'up' ? -1 : 1)
          if (!cfg.rules[to]) return
          cfg.rules.splice(active, 1)
          cfg.rules.splice(to, 0, r)
          active = to
          break
        }
        case 'remove':
          ;(cfg[arg] || r[arg]).splice(+index, 1)
          break
        case 'more': {
          const entries = {
            when: { test: testAllowed(r?.on, 'count') ? 'count' : 'left', value: 1 },
            then: blankAction(cfg),
            extras: { symbol: '✧', ranks: 'J', type: 'wild', copies: 1 },
            auction: { name: 'Contrat', factor: 1, stock: 'take' },
          }
          const list = cfg[arg] || r[arg]
          if (list.length >= 8) return toast('Maximum huit éléments.')
          list.push(entries[arg])
          break
        }
      }
      render()
      if (['pick', 'add', 'clone', 'up', 'down', 'layout'].includes(cmd))
        modal.querySelector('.open')?.scrollIntoView({ block: 'nearest' })
      if (cmd === 'price')
        [...modal.querySelectorAll('.price')].at(-1)?.scrollIntoView({ block: 'nearest' })
      if (cmd === 'add') modal.querySelector('[name="rules.' + active + '.name"]')?.select()
    }
  }
  render()
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
