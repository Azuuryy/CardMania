import { format, formats, available, possible, minimum, required, modeName } from './teams.js'
import { unit } from './score.js'
import { syncLinks, moveRule } from './arrange.js'
import {
  palette,
  universal,
  stackId,
  canStack,
  disputeConditions,
  criteriaOf,
  targetedEffect,
  outcomeOps,
} from './policy.js'
import { emblems } from './desk.js'
import { workshop } from './workshop.js'
import { icon } from './art.js'
import { toolbar } from './toolbar.js'
import { packview } from './packview.js'
import { wireTokens } from './tokens.js'
import { priceKeys } from './pack.js'
import {
  actionAllowed,
  passes,
  interrupts,
  cutMatches,
  testAllowed,
  items,
  events,
  tests,
  actions,
  allRanks,
  allSuits,
  deckSize,
  reserveSize,
  validate,
  canBot,
} from './rules.js'
import { disputeText, subLabel, sentence, orderOf, zoneOf, zones, cardOf } from './rulemap.js'
import { mapHtml, drawLinks, freeZones, sampleCard, choiceBadge } from './mapview.js'
import { esc } from './html.js'

const richSelect = CSS.supports('appearance', 'base-select') && 'HTMLSelectedContentElement' in window
const options = (dict, selected, visual) =>
  Object.entries(dict)
    .map(([v, label]) => {
      const text = esc(Array.isArray(label) ? label[0] : label)
      const content = visual ? visual(v) + '<span class="action-name">' + text + '</span>' : text
      return `<option value="${esc(v)}" ${String(selected) === v ? 'selected' : ''}>${content}</option>`
    })
    .join('')
const button = (cmd, label, cls = 'soft', title = '') =>
  `<button type="button" class="${cls}" data-cmd="${cmd}" ${title ? `title="${title}" aria-label="${title}"` : ''}>${label}</button>`
const step = (type, index, kind = 'remove') =>
  button(kind + ':' + type + ':' + index, icon('close'), 'tool', 'Supprimer')
const blankAction = () => ({ op: 'nextDraw', value: 2 })
const blankRule = (cfg, zone = 'play') => ({
  name: 'Nouvelle règle',
  on: zone === 'end' ? 'play' : zone,
  when:
    {
      guard: [{ test: 'count', value: 1 }],
      play: [{ test: 'value', value: items(cfg.ranks)[0] || '' }],
      end: [{ test: 'left', value: 0 }],
      auctionEnd: [{ test: 'noTaker' }],
    }[zone] || [],
  then: {
    guard: [],
    play: [blankAction()],
    end: [{ op: 'win' }],
    auctionEnd: [{ op: 'redeal' }],
  }[zone] || [{ op: 'points', value: 1 }],
  off: false,
  any: false,
})
const choices = (values) => Object.fromEntries(values.map((v) => [v, v]))
// Links follow the size of the map: one observer for the whole page, moved to the studio in use.
const watch = new ResizeObserver(([entry]) => drawLinks(entry.target))
/* `host` is what the page offers: play, save, exit, exportGame, copyGame, importGame, forget, toast, and trial
   when the game can be tried alone. `id` is the game in Mes jeux, if any. `base` is the last saved state, when
   coming back to a draft. */
export function studio(modal, initial, { id, base, model, ...host }) {
  const { toast } = host
  const complete = (source) => ({
    teamFormat: format(source),
    shareHands: false,
    winAt: 0,
    phases: [],
    opening: [],
    limit: 0,
    trumpRanks: '',
    trumpPoints: '',
    actionCards: [],
    ...structuredClone(source),
    palette: palette.map((h, i) => source.palette?.[i] || h),
  })
  const cfg = complete(initial)
  const linked = () => cfg.actionCards.filter((a) => !a.face || allRanks(cfg).includes(a.face))
  const output = () => {
    const result = structuredClone(cfg)
    const modes = Object.keys(available(cfg))
    if (modes.length && !modes.includes(cfg.teamFormat)) result.teamFormat = modes[0]
    if (!modes.some((m) => m !== 'solo')) result.shareHands = false
    // Shared hands need the team formats to be named when solo is proposed first.
    else if (result.shareHands && result.teamFormat === 'solo') result.teamFormats ??= modes
    const allowed = priceKeys(cfg)
    result.points = items(result.points)
      .filter((term) => allowed.includes(term.split('=')[0]))
      .join(' ')
    return result
  }
  let tab = 'rules',
    sel = null
  const rule = () => (sel?.type === 'rule' ? cfg.rules[sel.i] : null)
  const lookup = (path) => {
    const parts = path.split('.'),
      key = parts.pop()
    const obj = parts.reduce((o, k) => o[k], cfg)
    return [obj, key]
  }
  const val = (path) => {
    const [obj, k] = lookup(path)
    return obj[k]
  }
  const field = (path, name, kind = 'text', limit = 100, attrs = '') => {
    const [part, key] = lookup(path)
    const defaults = {
      scope: 'ordered',
      icon: '',
      if: 'always',
      target: 'next',
      who: 'challenger',
      any: false,
      interrupt: 'off',
      cutMatch: 'face',
    }
    const v = key === 'op' && part[key] === 'stackDraw' ? 'nextDraw' : (part[key] ?? defaults[key]),
      a = `data-field="${path}" name="${path}" aria-label="${esc(name || (path === 'title' ? 'Nom du jeu' : { test: 'Condition', op: 'Action', value: 'Valeur', effect: 'Conséquence de la contestation', any: 'Combinaison des conditions' }[path.split('.').at(-1)] || path))}" ${attrs}`
    if (kind === 'toggle')
      return `<label class="toggle"><input type="checkbox" ${a} ${v ? 'checked' : ''}>${name}</label>`
    let input
    if (typeof kind === 'object') {
      const mode =
        key === 'op' || key === 'effect'
          ? key
          : attrs === 'data-criterion'
            ? 'condition'
            : key === 'value' && part.test === 'card'
              ? 'card'
              : null
      const visual = richSelect && mode ? (id) => choiceBadge(mode, id, part, cfg) : null
      const placeholder = Object.hasOwn(kind, String(v))
        ? ''
        : '<option selected disabled value="">Choisir…</option>'
      const current = visual ? '<button type="button"><selectedcontent></selectedcontent></button>' : ''
      input = `<select ${a} ${visual ? 'class="action-choice"' : ''}>${current}${placeholder}${options(kind, v, visual)}</select>`
    } else if (kind === 'area')
      input = `<textarea rows="3" maxlength="${limit}" ${a}>${esc(v)}</textarea>`
    else
      input = `<input type="${kind}" value="${esc(v ?? '')}" ${a} ${kind === 'number' ? `min="${part.op === 'peek' ? 1 : 0}" max="` + limit + '"' : 'maxlength="' + limit + '"'}>`
    return name ? `<label>${name}${input}</label>` : input
  }
  const num = (path, name, max) => field(path, name, 'number', max)
  const phaseOptions = () => Object.fromEntries(cfg.phases.map((p) => [p.id, p.name]))
  const pair = (...els) => '<div class="grid-fields">' + els.join('') + '</div>'
  const toggle = (k, n) => field(k, n, 'toggle')
  function problem() {
    if (cfg.teamFormats && !possible(cfg).some((m) => cfg.teamFormats.includes(m)))
      return 'Autorise au moins un format de jeu possible avec ce nombre de joueurs.'
    try {
      validate(output())
      {
        const n = minimum(output())
        const available = deckSize(cfg) - reserveSize(cfg, n) - Number(cfg.flip)
        if (available < n * (cfg.hand || 1)) return 'Paquet trop petit pour ' + n + ' joueurs.'
      }
    } catch (e) {
      return e.message
    }
    return ''
  }
  function announcementEditor() {
    const a = cfg.announcement
    if (!a)
      return (
        '<p>Demande une annonce quand une pose laisse exactement le nombre de cartes choisi.</p>' +
        button('callOn', 'Activer l’annonce', 'key')
      )
    return `<section class="block">
      <small>Prépare l’annonce avant de poser. Elle part seulement si tu atteins le seuil. Piocher annule la préparation.</small>
      ${field('announcement.label', 'Texte à annoncer', 'text', 32)}
      ${num('announcement.count', 'Cartes restantes après la pose', 50)}
      ${field('announcement.audience', 'Qui peut signaler ?', { opponents: 'Les adversaires', others: 'Tous les autres joueurs' })}
      <label>Fin du délai<select name="callDeadline" data-deadline>${options({ next: 'Au prochain coup', timer: 'Après un délai' }, a.seconds ? 'timer' : 'next')}</select></label>
      ${a.seconds ? num('announcement.seconds', 'Secondes', 120) : '<small>Une coupe ou une pioche acceptée compte comme un coup. Le choix de couleur laisse le délai ouvert.</small>'}
    </section><section class="block"><h3>Cartes à piocher</h3>
      ${num('announcement.penalty', 'En cas d’oubli signalé', 99)}
      ${num('announcement.falsePenalty', 'Pour un faux signalement', 99)}
      <small>À zéro, impossible de contester une annonce déjà faite.</small>
      ${button('callOff', 'Désactiver l’annonce', 'key')}
    </section>`
  }

  // Keep the drawer state on the effect, independently of its position in the rules.
  const expanded = new WeakMap()
  function setOpen(step, key, open) {
    expanded.set(step, { ...expanded.get(step), [key]: open })
  }
  function fold(path, key, label, content, preview = '') {
    const [step] = lookup(path + 'op')
    const index = Number(path.split('.').at(-2))
    const main = key === 'effect' || key === 'sub'
    const open = expanded.get(step)?.[key] ?? (key === 'effect' && index === 0)
    const id = 'panel-' + path.replaceAll('.', '-') + key
    return `<div class="${main ? 'effect-row' : 'effect-option'}">
      <button type="button" class="fold-control" data-fold="${key}" data-effect-path="${path}op" aria-expanded="${open}" aria-controls="${id}">
        ${main ? '<span class="effect-index"> ' + (index + 1) + '</span>' : ''}
        <span class="fold-text"><strong>${esc(label)}</strong>${preview ? '<small>' + esc(preview) + '</small>' : ''}</span>
        ${icon('down')}
      </button>
      <div id="${id}" class="fold-content" ${open ? '' : 'hidden'}>${content}</div>
    </div>`
  }
  function effectLabel(step) {
    if (['nextDraw', 'stackDraw'].includes(step.op))
      return 'Faire piocher au suivant' + (Number.isFinite(step.value) ? ' · +' + step.value : '')
    return sentence({ then: [step], when: [] }, cfg).then
  }
  function effectRow(step, path, fields) {
    const summary = [
      canStack(step) && 'Cumulable',
      step.dispute && 'Contestable',
      step.op === 'stackDraw' && !step.keep && 'Tour sauté',
    ]
      .filter(Boolean)
      .join(' · ')
    const extra =
      step.op === 'peek'
        ? field(path + 'target', 'Main du joueur', { next: 'Suivant', previous: 'Précédent' }) +
          duration(path)
        : stackFields(step, path)
    return fold(path, 'effect', effectLabel(step), fields + extra, summary)
  }
  const duration = (path) =>
    field(path + 'value', 'Durée en secondes', 'number', 99, 'inputmode="numeric"')
  function subEffects(outcome, path) {
    const list = outcome.then ?? []
    const catalog = Object.fromEntries(outcomeOps.map((id) => [id, actions[id]]))
    const rows = list.map((s, i) => {
      const prefix = path + 'then.' + i + '.'
      const who =
        s.op === 'peek'
          ? { challenger: 'Tu vois la main de l’auteur', actor: 'L’auteur voit ta main' }
          : { challenger: 'Toi', actor: 'L’auteur de la carte' }
      const body =
        field(prefix + 'op', 'Action', catalog) +
        (targetedEffect(s.op)
          ? field(prefix + 'who', s.op === 'peek' ? 'Qui regarde ?' : 'Joueur concerné', who)
          : '') +
        (s.op === 'peek'
          ? duration(prefix)
          : actions[s.op][1]
            ? num(prefix + 'value', 'Quantité', 99)
            : '') +
        button(
          'sub:' + path.slice(0, -1) + ':' + i,
          icon('close') + 'Retirer',
          'remove-sub',
          'Retirer la sous-action ' + (i + 1),
        )
      return fold(prefix, 'sub', subLabel(s), body)
    })
    if (list.length < 8)
      rows.push(button('sub:' + path.slice(0, -1) + ':add', icon('plus') + 'Sous-action', 'add'))
    return rows.join('')
  }
  function disputeFields(d, path) {
    const labels = disputeConditions(cfg),
      keys = criteriaOf(d)
    const prefix = 'criterion:' + path.slice(0, -1) + ':'
    const criteria = keys
      .map((key, i) => {
        const choices = Object.fromEntries(
          Object.entries(labels).filter(([id]) => id === key || !keys.includes(id)),
        )
        const name = i ? 'more.' + (i - 1) : 'condition'
        return `<div class="criterion">${field(path + name, '', choices, 100, 'data-criterion')}${keys.length > 1 ? button(prefix + i, icon('close'), 'tool', 'Retirer la condition ' + (i + 1)) : ''}</div>`
      })
      .join('')
    const branch = (key, title) => {
      const prefix = path + key + '.'
      return `<fieldset class="consequence ${key}"><legend>${title}</legend>
        ${subEffects(d[key], prefix)}
        ${field(prefix + 'effect', 'Règlement de la pioche', { return: 'L’auteur pioche l’ajout', accept: 'Tu pioches le total', cancel: 'Annuler la dernière pioche' })}
        ${d[key].effect === 'cancel' ? '' : num(prefix + 'extra', 'Cartes en plus', 99)}
        ${toggle(prefix + 'keep', 'Tu gardes ton tour')}
      </fieldset>`
    }
    return `<section class="stack-options dispute">
      <strong>Contestation justifiée si l’auteur avait…</strong>
      ${keys.length > 1 ? field(path + 'any', '', { false: 'Toutes les conditions', true: 'Au moins une condition' }) : ''}
      ${criteria}
      ${keys.length < Object.keys(labels).length ? button(prefix + 'add', icon('plus') + 'Condition', 'add') : ''}
      <small>Vérification avant la pose, hors carte jouée. Plusieurs cartes peuvent remplir les conditions. Les sous-actions précèdent le règlement. Le cumul précédent reste dû.</small>
      ${branch('success', 'Si elle est justifiée')}
      ${branch('failure', 'Si elle est refusée')}
    </section>`
  }

  function stackFields(s, path) {
    const active = s.op === 'stackDraw'
    const rule = cfg.rules[Number(path.split('.')[1])]
    if (!active && (s.op !== 'nextDraw' || rule.on !== 'play' || cfg.phases.length)) return ''
    if (
      !active &&
      (!cfg.turns ||
        !cfg.replace ||
        cfg.min < 2 ||
        rule.when.length !== 1 ||
        rule.when[0].test !== 'card' ||
        rule.when[0].not)
    )
      return '<small>Pour cumuler ou contester, utilise une seule condition « Carte action », le tour par tour, une défausse remplacée et au moins deux joueurs.</small>'
    const option = (key, label, checked) =>
      `<label class="toggle"><input type="checkbox" name="${path}${key}" data-reaction="${key}" data-path="${path}op" ${checked ? 'checked' : ''}>${label}</label>`
    const count = canStack(s) ? s.replies.length + Number(s.same) : 0
    return `<div class="reaction-switches">${option('cumulative', 'Cumulable', canStack(s))}${option('dispute', 'Contestable', !!s.dispute)}</div>
      ${canStack(s) ? fold(path, 'cumulative', 'Réponses autorisées', replyFields(s, path, rule.when[0]?.value), count ? count + (count === 1 ? ' action' : ' actions') + (s.optional ? ' · au choix' : ' · réponse obligatoire') : 'Aucune') : ''}
      ${active ? toggle(path + 'keep', 'Pouvoir jouer après la pénalité') : ''}
      ${s.dispute ? fold(path, 'dispute', 'Contestation', disputeFields(s.dispute, path + 'dispute.'), disputeText(cfg, s.dispute)) : ''}`
  }
  function replyFields(s, path, source) {
    const eligible = new Set(cfg.rules.filter((r) => !r.off && r.then.some(canStack)).map(stackId))
    const none = !s.same && !s.replies.length
    const cards = cfg.actionCards.filter(
      (c) => (c.id !== source && eligible.has(c.id)) || s.replies.includes(c.id),
    )
    const rows = cards
      .map((c) => {
        const checked = s.replies.includes(c.id)
        const ok = eligible.has(c.id) && c.id !== source
        return `<label class="toggle reply-card"><input type="checkbox" name="${path}reply-${esc(c.id)}" data-reply="${esc(c.id)}" data-path="${path}replies" ${checked ? 'checked' : ''} ${!ok && !checked ? 'disabled' : ''}>
        <span class="reply-preview">${sampleCard({ test: 'card', value: c.id }, cfg)}</span>
        <span>${esc(c.name)}${ok ? '' : '<small>Activer le cumul sur cette carte</small>'}</span></label>`
      })
      .join('')
    const missing = s.replies
      .filter((id) => !cards.some((c) => c.id === id))
      .map(
        (id) =>
          `<label class="toggle alert"><input type="checkbox" checked name="${path}reply-${esc(id)}" data-reply="${esc(id)}" data-path="${path}replies">Carte retirée · décocher</label>`,
      )
      .join('')
    return `<section class="stack-options">
      ${none ? '<small>Aucune réponse autorisée. Cette carte peut finir un cumul.</small>' : ''}
      ${toggle(path + 'same', 'Même action')}
      ${missing}${rows}<small>Pour proposer une autre carte ici, coche aussi « Cumulable » sur sa pioche.</small>
      ${none ? '' : toggle(path + 'optional', 'Réponse facultative') + '<small>Si tu décoches, le joueur doit répondre quand il le peut.</small>'}
    </section>`
  }
  function resetReaction(s) {
    for (const k of ['same', 'replies', 'keep', 'optional', 'noStack', 'dispute']) delete s[k]
  }
  function changeReaction(el) {
    // Undo restores both the draw and other cards that allowed it as a reply.
    const { path, reaction } = el.dataset
    const rule = cfg.rules[Number(path.split('.')[1])]
    const [s] = lookup(path)
    const old = structuredClone(rule.then)
    const source = stackId(rule)
    const cumulative = reaction === 'cumulative' ? el.checked : canStack(s)
    const contestable = reaction === 'dispute' ? el.checked : !!s.dispute
    if (!cumulative && !contestable) {
      if (!s.keep) {
        if (rule.then.length >= 8) {
          el.checked = true
          return toast('Libère une place pour rétablir le saut de tour.')
        }
        rule.then.splice(rule.then.indexOf(s) + 1, 0, { op: 'skip' })
      }
      resetReaction(s)
      s.op = 'nextDraw'
    } else {
      if (s.op === 'nextDraw') {
        const skip = rule.then.findIndex((t) => t.op === 'skip')
        if (skip >= 0) rule.then.splice(skip, 1)
        Object.assign(s, { op: 'stackDraw', same: true, replies: [], optional: true, keep: skip < 0 })
      }
      if (!cumulative) Object.assign(s, { noStack: true, same: false, replies: [], optional: true })
      else if (s.noStack) {
        delete s.noStack
        s.same = true
      }
      if (contestable)
        s.dispute ??= {
          condition: 'suit',
          success: { effect: 'return', extra: 0, keep: true },
          failure: { effect: 'accept', extra: 2, keep: false },
        }
      else delete s.dispute
    }
    if (el.checked) setOpen(s, reaction, true)
    else {
      const removed = []
      if (
        source &&
        reaction === 'cumulative' &&
        !cfg.rules.some((r) => !r.off && stackId(r) === source && r.then.some(canStack))
      ) {
        for (const other of cfg.rules)
          for (const t of other.then) {
            if (!canStack(t) || !t.replies.includes(source)) continue
            removed.push([t, t.replies])
            t.replies = t.replies.filter((id) => id !== source)
          }
      }
      notice = [
        removed.length ? 'Cumul désactivé · carte retirée des réponses' : 'Option désactivée',
        () => {
          if (cfg.rules.includes(rule)) {
            rule.then = old
            for (const [t, replies] of removed) t.replies = replies
            render()
          }
        },
      ]
    }
    render()
  }

  function parts(r, group) {
    const isIf = group === 'when',
      key = isIf ? 'test' : 'op'
    const dict = Object.fromEntries(
      Object.entries(isIf ? tests : actions).filter(
        ([id]) =>
          (isIf ? testAllowed : actionAllowed)(r.on, id) &&
          id !== 'stackDraw' &&
          (id !== 'matchNext' || !cfg.phases.length || r.then.some((a) => a.op === id)) &&
          (id !== 'repeatRank' || !cfg.phases.length || r.when.some((c) => c.test === id)) &&
          (isIf ||
            cfg.phases.length ||
            !['go', 'advance'].includes(id) ||
            r.then.some((a) => a.op === id)),
      ),
    )
    if (cfg.colors)
      for (const [key, [name, type]] of Object.entries(dict))
        dict[key] = [name.replace('famille', 'couleur').replace('Famille', 'Couleur'), type]
    return r[group]
      .map((part, i) => {
        const path = 'rules.' + sel.i + '.' + group + '.' + i + '.',
          kind = dict[part[key] === 'stackDraw' ? 'nextDraw' : part[key]][1]
        const param =
          kind === 'card'
            ? Object.fromEntries(linked().map((a) => [a.id, a.name]))
            : kind === 'phase'
              ? phaseOptions()
              : kind === 'rank'
                ? choices(allRanks(cfg))
                : kind === 'suit'
                  ? choices(allSuits(cfg))
                  : null
        const row = `<div class="part">${isIf ? button('not:' + i, part.not ? 'Sauf' : 'Si', 'polarity ' + (part.not ? 'negative' : ''), 'Inverser la condition') : ''}
    ${field(path + key, '', dict)}
    ${param ? field(path + 'value', '', param) : kind && part.op !== 'peek' ? num(path + 'value', '', kind === 'amount' ? 99 : 9999) : ''}
    ${step(group, i)}</div>`
        return isIf ? row : effectRow(part, path, row)
      })
      .join('')
  }
  function ruleEditor(r) {
    const path = 'rules.' + sel.i + '.',
      guard = r.on === 'guard'
    return `${r.detached ? '<p class="alert">Une carte liée a été retirée. Restaure-la ou choisis une autre cible pour réactiver cette règle.</p>' : ''}
  <section class="moment">${field(path + 'on', 'Quand', events)}
  ${cfg.phases.length || r.phase ? field(path + 'phase', 'Pendant', { '': 'Toutes les phases', ...phaseOptions() }) : ''}</section>
  <section class="logic"><div class="row"><h3>${guard ? 'Autoriser si' : 'Si'}</h3>${r.when.length > 1 ? field(path + 'any', '', { false: 'Toutes les conditions', true: 'Au moins une condition' }) : ''}</div>
  ${parts(r, 'when') || '<p>À chaque fois.</p>'}
  ${button('more:when', icon('plus') + 'Condition', 'add')}</section>
  ${guard ? '<p>Toutes les limites actives doivent être respectées pour poser.</p>' : `<section class="logic then"><h3>Alors</h3>${parts(r, 'then')}${button('more:then', icon('plus') + 'Action', 'add')}</section>`}
  ${guard ? '' : `<section class="block">${field(path + 'scope', 'Et après cette règle', { ordered: 'Continuer avec les suivantes', first: 'S’arrêter là : règle prioritaire', global: 'Toujours l’appliquer, hors de l’ordre' })}</section>`}
  <section class="block"><h3>Présentation</h3>${field(path + 'name', 'Nom', 'text', 56)}
  ${r.on === 'play' && !r.when.some((v) => v.test === 'card') ? field(path + 'icon', 'Pictogramme', { '': 'Automatique', ...emblems }) : ''}</section>`
  }
  function ruleTools(r) {
    const at = orderOf(cfg.rules, sel.i),
      total = cfg.rules.filter((x) => !universal(x)).length
    return toolbar({
      order: at && { at, total, less: 'up', more: 'down', names: ['Avancer', 'Reculer'] },
      power: { cmd: 'power', on: !r.off },
      copy: 'clone',
      drop: 'delete',
    })
  }
  const teamOptions = () => {
    const open = possible(cfg),
      modes = available(cfg),
      chosen = cfg.teamFormats || open
    const seats = (m) => required({ teamFormat: m })
    return `<fieldset><legend>Formats autorisés</legend>${['solo', ...formats]
      .map((m) => {
        const fits = open.includes(m)
        const why = fits ? '' : m === 'solo' ? ' (ce jeu exige des équipes)' : ` (${seats(m)} joueurs)`
        return `<label class="toggle"><input type="checkbox" name="format-${m}" data-format="${m}" ${fits && chosen.includes(m) ? 'checked' : ''} ${fits ? '' : 'disabled'}>${modeName(m)}${why}</label>`
      })
      .join('')}</fieldset>
    ${Object.keys(modes).length > 1 ? `<label>Format proposé d’abord<select name="teamFormat" data-field="teamFormat">${options(modes, output().teamFormat)}</select></label><p>L’hôte peut choisir un autre format autorisé dans le salon.</p>` : ''}`
  }
  function turnsEditor() {
    const enabled = cfg.interrupt && cfg.interrupt !== 'off'
    const retiring = ['hand', 'forfeit'].includes(cfg.pass)
    if (!enabled && !retiring && cfg.phases.length && !cfg.phases.some((p) => p.normal))
      return '<p>Les coups de chaque phase déterminent qui passe ou se couche. Utilise « Se retirer de la manche » pour exclure un joueur des mises suivantes.</p>'
    if (!cfg.turns && !enabled && !retiring) return '<p>En jeu simultané, tout le monde peut jouer.</p>'
    const standard = cfg.replace && !cfg.phases.length && cfg.min >= 2
    const modes =
      standard || retiring
        ? { ...passes, forfeit: 'Déclarer forfait' }
        : { none: passes.none, turn: passes.turn, round: passes.round }
    return (
      field('pass', 'Passer ou se coucher', modes) +
      (cfg.pass === 'forfeit'
        ? '<small>Le forfait donne immédiatement la victoire aux adversaires.</small>'
        : cfg.pass === 'hand'
          ? '<small>Tu restes dans le salon et reviens à la prochaine distribution.</small>'
          : '') +
      (standard || enabled
        ? field('interrupt', 'Coupe hors tour', {
            off: interrupts.off,
            cutter: 'Après le joueur qui coupe',
            origin: 'Après la première pose',
          }) +
          (enabled
            ? field('cutMatch', 'Quelle carte peut couper ?', cutMatches) +
              field('selfCut', 'Autoriser la coupe sur sa propre carte', 'toggle') +
              '<small>' +
              esc(interrupts[cfg.interrupt]) +
              '. Pose une seule carte avant la réponse du joueur suivant. Les conditions de pose restent actives.' +
              (cfg.cutMatch !== 'rank'
                ? ' Pour une carte identique, prévois plusieurs exemplaires dans Cartes.'
                : '') +
              '</small>'
            : '')
        : '<small>Pour couper, utilise le tour par tour avec au moins deux joueurs et une pile remplacée à chaque pose, sans phases.</small>')
    )
  }
  const tableEditor = () => `${pair(num('min', 'Joueurs min.', 8), num('max', 'Joueurs max.', 8))}
    <div class="formats">${teamOptions()}</div>`
  const heading = () =>
    (view.owns(sel)
      ? view.panel(sel)[0]
      : {
          turns: () => 'Tours, passes et coupes',
          finish: () => 'Fin de partie',
          hands: () => 'Mains des coéquipiers',
          announcement: () => 'Annonce obligatoire',
          table: () => 'Autour de la table',
          rule: () => rule().name,
          starter: () => 'Phases de jeu',
          opening: () => 'Préparation',
          phase: () => cfg.phases[sel.i].name,
          move: () => cfg.phases[sel.i].moves[sel.j].name,
        }[sel.type]()) || 'Sans nom'
  function drawer() {
    const r = rule()
    const picture = r && cardOf(r) && sampleCard(cardOf(r), cfg)
    const body = view.owns(sel)
      ? view.panel(sel)[1]
      : {
          turns: () => toggle('turns', 'Jouer chacun son tour') + turnsEditor(),
          finish: () =>
            num('winAt', unit(cfg) + ' à atteindre', 100000) +
            '<p>À 0, les manches s’enchaînent sans limite. Sinon, la partie s’arrête à la fin de la manche où un joueur ou une équipe atteint ce score. En cas d’égalité en tête, une manche de plus départage.</p>',
          hands: () =>
            toggle('shareHands', 'Voir les cartes de ses coéquipiers') +
            '<p>Les mains jouées à l’aveugle restent cachées. Les scores d’une équipe s’additionnent.</p>',
          announcement: announcementEditor,
          table: tableEditor,
          rule: () => ruleEditor(r),
          ...flow.editors,
        }[sel.type](sel)
    const tools = view.owns(sel)
      ? view.panel(sel)[2]
      : { rule: () => ruleTools(r), ...flow.tools }[sel.type]?.(sel)
    return `<button type="button" class="scrim" data-cmd="close" tabindex="-1" aria-label="Fermer l’éditeur"></button>
    <aside class="drawer" aria-label="Modifier"><header>${picture ? `<span class="picture">${picture}</span>` : ''}<h2 tabindex="-1">${esc(heading())}</h2>${button('close', icon('close'), 'ghost', 'Fermer')}</header>${tools || ''}${body}</aside>`
  }
  let notice = null
  // Undo puts the element back without touching what changed since.
  function removed(list, i, text) {
    const { opening } = cfg
    const [item] = list.splice(i, 1)
    sel = null
    notice = [
      text,
      () => {
        list.splice(Math.min(i, list.length), 0, item)
        if (list === cfg.phases && !cfg.opening.length) cfg.opening = opening
        sel = null
        render()
      },
    ]
  }
  function undoable(text, undo, keep) {
    if (!keep) sel = null
    notice = [
      text,
      () => {
        undo()
        sel = null
        render()
      },
    ]
  }
  const view = packview(cfg, {
    field,
    button,
    turns: turnsEditor,
    effectRow,
    toast,
    undoable,
    open: (next, focus) => open(next, focus),
    render: (focus) => render(focus),
    find: (s) => $(s),
  })
  const page = () => (tab === 'rules' ? mapHtml(cfg, sel) : view.pages[tab](sel))
  let settle = () => {}
  const flow = workshop(cfg, field, { toast, removed })
  const $ = (s) => modal.querySelector(s)
  const state = () => JSON.stringify(output())
  syncLinks(cfg)
  base ??= state()
  const untouched = JSON.stringify(initial) === JSON.stringify(model)
  // A value still being typed counts as a change.
  const typing = () => [...modal.querySelectorAll('[data-new]')].some((el) => el.value.trim())
  const dirty = () => typing() || state() !== base
  const status = () =>
    id
      ? dirty()
        ? 'Modifié, pas encore enregistré'
        : 'Dans Mes jeux'
      : untouched && !dirty()
        ? 'Modèle CardMania'
        : 'Ta version, pas encore enregistrée'
  function bar() {
    const key = (cmd, symbol, label, cls = '') =>
      `<button type="button" class="key ${cls}" data-cmd="${cmd}" aria-label="${label}" title="${label}">${icon(symbol)}<span>${label}</span></button>`
    return `${button('exit', icon('back'), 'ghost', 'Fermer l’atelier')}
    <h2 class="game-name">
      <button type="button" data-cmd="rename" title="Renommer le jeu" aria-labelledby="modal-title" aria-describedby="game-status">
        <span><span id="modal-title">${esc(cfg.title || 'Sans nom')}</span>${icon('edit')}</span>
        <small id="game-status"></small>
      </button>
    </h2>
    <div class="keys">${host.trial ? key('test', 'users', 'Tester', 'trial') : ''}${key('play', 'play', 'Jouer avec')}${key('save', 'save', 'Enregistrer', 'main')}
    <button type="button" class="ghost dots" data-cmd="menu" aria-haspopup="true" aria-label="Exporter, importer et autres actions" title="Autres actions">•••</button></div>`
  }
  function rename() {
    // Committing a new card value on blur schedules a redraw of its form.
    // Finish that redraw first so the new title field keeps focus.
    if ($('[data-new]')) render()
    const button = $('.game-name button')
    button.hidden = true
    button.insertAdjacentHTML(
      'afterend',
      field('title', '', 'text', 40, 'enterkeyhint="done" autocomplete="off"'),
    )
    const name = button.nextElementSibling
    name.onblur = () => {
      button.hidden = false
      button.querySelector('#modal-title').textContent = cfg.title || 'Sans nom'
      name.remove()
    }
    name.focus()
    name.select()
  }
  function finishRename(name, cancel) {
    if (cancel) {
      cfg.title = name.defaultValue
      diagnose()
    }
    const button = name.previousElementSibling
    name.blur()
    button.focus({ preventScroll: true })
  }
  function diagnose() {
    const el = $('.diagnostic'),
      issue = problem(),
      paused = cfg.rules.filter((r) => r.detached).length
    const text =
      issue ||
      (paused
        ? paused + (paused === 1 ? ' règle désactivée' : ' règles désactivées') + ' · carte retirée'
        : '')
    // Keep the title input and its selection intact as the draft changes.
    $('#game-status').textContent = status()
    for (const key of modal.querySelectorAll('.studio-bar .key'))
      key.disabled = !!issue || (key.dataset.cmd === 'save' && !!id && !dirty())
    el.classList.toggle('warn', !!text)
    if (el.textContent !== text) el.textContent = text
  }
  const tabs = () => ({
    rules: cfg.phases.length ? 'Phases et règles' : 'Règles',
    deck: 'Cartes',
    setup: 'Partie',
    contracts: 'Contrats',
  })
  // Rebuilds everything. Only for a click or a choice in a list: typing goes through refresh().
  function render(focus) {
    syncLinks(cfg)
    const active = modal.contains(document.activeElement) ? document.activeElement : null
    focus ??= active?.name
      ? `[name="${active.name}"]`
      : active?.dataset.cmd
        ? `[data-cmd="${CSS.escape(active.dataset.cmd)}"]`
        : active?.dataset.key
          ? `[data-key="${active.dataset.key}"]`
          : null
    const places = ['.map', '.drawer', '.tabs'].map((s) => [s, $(s)?.scrollTop, $(s)?.scrollLeft])
    const message = $('#toast')
    modal.className = 'studio'
    modal.innerHTML = `<form class="editor" novalidate><div class="studio-bar">${bar()}</div>
  <p class="diagnostic" role="status"></p>
  <div class="tabs">${Object.entries(tabs())
    .map(
      ([key, title]) =>
        `<button type="button" data-cmd="tab:${key}" ${key === tab ? 'class="active" aria-current="true"' : ''}>${title}</button>`,
    )
    .join('')}</div>
  <div class="editor-body"><div class="map">${page()}</div>${sel ? drawer() : ''}</div></form>`
    for (const [s, top, left] of places)
      if ($(s)) Object.assign($(s), { scrollTop: top || 0, scrollLeft: left || 0 })
    if (message) modal.append(message)
    diagnose()
    watch.disconnect()
    drawLinks($('.map'))
    watch.observe($('.map'))
    const form = $('form')
    form.onsubmit = (e) => e.preventDefault()
    form.oninput = input
    form.onclick = click
    form.onchange = (e) => view.change(e.target)
    settle = wireTokens(form, view.lists)
    if (focus) {
      const target = [focus]
        .flat()
        .map($)
        .find((el) => el && !el.disabled)
      const next = target || $('.drawer h2') || $('.tabs .active')
      next.focus({ preventScroll: true })
    }
    if (notice) toast(...notice)
    notice = null
  }
  // Typing never rebuilds the field in use, nor the button about to be clicked.
  function refresh() {
    syncLinks(cfg)
    diagnose()
    const map = $('.map')
    if (map.contains(document.activeElement)) renew(map, page())
    else map.innerHTML = page()
    drawLinks(map)
    if (!sel) return
    $('.drawer h2').textContent = heading()
    for (const control of modal.querySelectorAll('[data-fold="effect"], [data-fold="sub"]')) {
      const [step] = lookup(control.dataset.effectPath)
      control.querySelector('strong').textContent =
        control.dataset.fold === 'sub' ? subLabel(step) : effectLabel(step)
    }
    if (view.owns(sel)) renew($('.drawer'), view.panel(sel)[1])
  }
  // Only the parts that show a result change around the field in use.
  function renew(root, html) {
    const next = document.createElement('div')
    next.innerHTML = html
    const parts = next.querySelectorAll('[data-live]')
    root.querySelectorAll('[data-live]').forEach((el, i) => parts[i] && el.replaceWith(parts[i]))
  }
  function open(next, focus = '.drawer h2') {
    flow.cancel()
    sel = next
    render(focus)
    $('.drawer').scrollTop = 0
    $('.map [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    $([focus].flat()[0])?.select?.()
  }
  function close() {
    const back =
      sel.from ||
      {
        rule: 'pick:' + sel.i,
        phase: 'phase:' + sel.i,
        move: 'move:' + sel.i + ':' + sel.j,
      }[sel.type]
    flow.cancel()
    const target = `.map [data-cmd="${CSS.escape(back || sel.type)}"]`
    sel = null
    render(target)
  }
  function openMenu(from, list) {
    const menu = document.createElement('div')
    menu.className = 'more-menu'
    menu.from = from.dataset.cmd
    menu.innerHTML = list
      .filter(Boolean)
      .map(([cmd, symbol, label]) => button(cmd, icon(symbol) + esc(label), ''))
      .join('')
    const form = $('form')
    form.append(menu)
    const a = from.getBoundingClientRect(),
      b = form.getBoundingClientRect()
    const top = a.bottom - b.top + 8
    menu.style.left = Math.max(8, Math.min(a.left - b.left, b.width - menu.offsetWidth - 8)) + 'px'
    menu.style.top =
      (top + menu.offsetHeight > b.height - 8
        ? Math.max(8, a.top - b.top - menu.offsetHeight - 8)
        : top) + 'px'
    menu.querySelector('button').focus()
  }
  function input(e) {
    const el = e.target,
      path = el.dataset.field
    if (path === 'title') {
      cfg.title = el.value.trim() || el.defaultValue
      return diagnose()
    }
    if (el.classList.contains('find-op')) return flow.filter(el)
    if ('deadline' in el.dataset) {
      cfg.announcement.seconds = el.value === 'timer' ? 5 : 0
      return render()
    }
    if (el.dataset.reaction) return changeReaction(el)
    if (el.dataset.reply) {
      const [effect] = lookup(el.dataset.path)
      const ids = new Set(effect.replies)
      ids[el.checked ? 'add' : 'delete'](el.dataset.reply)
      effect.replies = [...ids]
      return render()
    }
    if ('drawSetting' in el.dataset) {
      const policy = (cfg.drawPolicy ??= { when: 'always', after: 'end', limit: 1 })
      const key = el.dataset.drawSetting
      policy[key] = key === 'limit' ? el.valueAsNumber : el.value
      if (key === 'after' && policy.after === 'until') {
        policy.when = 'blocked'
        policy.limit = 0
      }
      if (policy.after === 'end') policy.limit = 1
      if (policy.when === 'always' && policy.after === 'end') delete cfg.drawPolicy
      return key === 'limit' ? refresh() : render()
    }
    if (el.dataset.format) {
      const chosen = new Set(cfg.teamFormats || possible({ ...cfg, min: 1, max: 8 }))
      chosen[el.checked ? 'add' : 'delete'](el.dataset.format)
      cfg.teamFormats = ['solo', ...formats].filter((m) => chosen.has(m))
      return render()
    }
    const own = view.input(el)
    if (own === 'bar') diagnose()
    if (own === 'live') refresh()
    if (own === 'draw') render()
    if (own || !path) return
    const [obj, k] = lookup(path)
    const previous = obj[k]
    obj[k] =
      el.type === 'checkbox'
        ? el.checked
        : el.type === 'number'
          ? el.valueAsNumber
          : k === 'any'
            ? el.value === 'true'
            : el.value
    if (path === 'draw' && !obj.draw) delete cfg.drawPolicy
    if (k === 'op' && previous === 'stackDraw') resetReaction(obj)
    if (k === 'op') {
      delete obj.target
      if (obj.op === 'peek' && !path.includes('.dispute.')) obj.target = 'next'
      if (path.includes('.dispute.')) {
        if (targetedEffect(obj.op)) obj.who ??= 'challenger'
        else delete obj.who
      }
    }
    if (k === 'effect' && obj.effect === 'cancel') obj.extra = 0
    if (k === 'on') {
      if (el.value === 'guard') {
        obj.then = []
        delete obj.scope
        if (!obj.when.length) obj.when.push({ test: 'same' })
      } else if (!obj.then.length) obj.then = [blankAction()]
      for (const c of obj.when)
        if (!testAllowed(obj.on, c.test)) {
          c.test = 'left'
          c.value = 0
        }
      for (const a of obj.then)
        if (!actionAllowed(obj.on, a.op)) {
          if (a.op === 'stackDraw') resetReaction(a)
          a.op = 'points'
          a.value = 1
        }
    }
    if (k === 'test' || k === 'op') {
      delete obj.value
      const type = (k === 'op' ? actions : tests)[obj[k]][1]
      if (k === 'op' && obj.op === 'peek') {
        obj.value = 5
        return render()
      }
      if (type)
        obj.value =
          type === 'card'
            ? linked()[0]?.id || ''
            : type === 'phase'
              ? cfg.phases[0]?.id
              : type === 'rank'
                ? allRanks(cfg)[0]
                : type === 'suit'
                  ? allSuits(cfg)[0]
                  : 1
    }
    if (k === 'off') delete obj.detached
    if (el.type === 'checkbox' || el.tagName === 'SELECT') return render()
    if (['min', 'max'].includes(k)) $('.formats').innerHTML = teamOptions()
    refresh()
  }
  function replace(next) {
    for (const k of Object.keys(cfg)) delete cfg[k]
    Object.assign(cfg, next)
    sel = null
    render('[data-cmd=menu]')
  }
  function ready() {
    const issue = problem()
    if (issue) toast(issue)
    return !issue
  }
  // Everything needed to come back to this draft.
  const pause = () => ({ cfg: { ...cfg }, id, base })
  const leave = () => {
    host.remember(pause())
    host.exit(dirty() ? pause() : null)
  }
  modal.onkeydown = (e) => {
    if (e.isComposing) return
    if (e.target.name === 'title' && e.key === 'Enter') {
      e.preventDefault()
      return finishRename(e.target, false)
    }
    if (e.key === 'Escape') {
      if (richSelect && $('.action-choice:open')) return
      back(e)
    }
  }
  // The back gesture of a phone arrives here without any key.
  modal.oncancel = (e) => {
    if (e.target === modal) back(e)
  }
  function back(e) {
    e.preventDefault()
    const name = $('.game-name input')
    if (name) return finishRename(name, true)
    settle()
    const menu = $('.more-menu')
    if (menu) {
      menu.remove()
      $(`[data-cmd="${menu.from}"]`)?.focus()
    } else if (flow.choosing()) {
      flow.cancel()
      render('.drawer .add-op')
    } else if (sel) close()
    else leave()
  }
  function click(e) {
    const control = e.target.closest('[data-fold]')
    if (control) {
      const [step] = lookup(control.dataset.effectPath)
      const open = control.getAttribute('aria-expanded') !== 'true'
      setOpen(step, control.dataset.fold, open)
      control.setAttribute('aria-expanded', String(open))
      control.nextElementSibling.hidden = !open
      return
    }
    const el = e.target.closest('[data-cmd]'),
      menu = $('.more-menu')
    if (menu && (!el || !menu.contains(el))) menu.remove()
    if (!el || (menu && menu.from === el.dataset.cmd)) return
    menu?.remove()
    settle()
    if (view.click(el.dataset.cmd)) return
    const [cmd, arg, index2] = el.dataset.cmd.split(':'),
      r = rule()
    if (cmd === 'criterion' || cmd === 'sub') {
      const owner = val(arg)
      const index = Number(index2)
      if (cmd === 'criterion') {
        const keys = criteriaOf(owner)
        if (index2 === 'add') {
          const key = Object.keys(disputeConditions(cfg)).find((k) => !keys.includes(k))
          if (!key) return
          keys.push(key)
        } else keys.splice(index, 1)
        owner.condition = keys.shift()
        owner.more = keys
        owner.any ??= false
        if (!keys.length) delete owner.any
        const focus = keys.length ? 'more.' + (keys.length - 1) : 'condition'
        render('[name="' + arg + '.' + focus + '"]')
      } else {
        const list = (owner.then ??= [])
        if (index2 === 'add') {
          if (list.length >= 8) return
          const sub = { op: 'peek', value: 5, who: 'challenger' }
          list.push(sub)
          setOpen(sub, 'sub', true)
          render('[name="' + arg + '.then.' + (list.length - 1) + '.op"]')
        } else {
          list.splice(index, 1)
          render('[data-cmd="sub:' + arg + ':add"]')
        }
      }
      document.activeElement?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (cmd === 'flow') {
      const next = flow.click(arg, index2, sel, modal)
      const edit = '.drawer label input'
      if (!next) {
        sel = null
        render('.map button')
      } else if (next !== sel)
        open(
          next,
          ['phase', 'more', 'copy', 'duplicate'].includes(arg)
            ? edit
            : [arg, 'earlier', 'later'].map((x) => `[data-cmd="flow:${x}"]`),
        )
      else render(arg === 'use' ? '.add-op' : flow.choosing() ? '.find-op' : undefined)
      if (flow.choosing()) $('.palette').scrollIntoView({ block: 'nearest' })
      return
    }
    switch (cmd) {
      case 'rename':
        return rename()
      case 'exit':
        return leave()
      case 'close':
        return close()
      case 'turns':
      case 'hands':
      case 'finish':
      case 'announcement':
        return open({ type: cmd })
      case 'callOn':
        cfg.announcement = {
          label: 'Une carte !',
          count: 1,
          audience: 'opponents',
          seconds: 0,
          penalty: 2,
          falsePenalty: 0,
        }
        return render('[name="announcement.label"]')
      case 'callOff': {
        const old = cfg.announcement
        delete cfg.announcement
        notice = [
          'Annonce désactivée',
          () => {
            cfg.announcement = old
            render()
          },
        ]
        return render('[data-cmd=callOn]')
      }
      case 'table':
        tab = 'rules'
        return open({ type: 'table' })
      case 'opening':
      case 'starter':
        return open({ type: cmd })
      case 'phase':
        return open({ type: 'phase', i: +arg })
      case 'move':
        return open({ type: 'move', i: +arg, j: +index2 })
      case 'pick':
        return open({ type: 'rule', i: +arg })
      case 'linked':
        tab = 'rules'
        return open({ type: 'rule', i: +arg })
      case 'moments':
        return openMenu(
          el,
          freeZones(cfg).map((id) => ['add:' + id, 'plus', zones[id]]),
        )
      case 'add':
        if (cfg.rules.length >= 32) return toast('Maximum 32 règles.')
        cfg.rules.push(blankRule(cfg, arg))
        return open({ type: 'rule', i: cfg.rules.length - 1 })
      case 'menu':
        return openMenu(el, [
          host.trial && ['test', 'users', 'Tester avec des robots'],
          ['export', 'arrow', 'Exporter un fichier'],
          ['text', 'copy', 'Copier le jeu en texte'],
          ['import', 'enter', 'Importer un jeu'],
          model && ['model', 'redo', 'Revenir au modèle ' + model.title],
          id && ['forget', 'close', 'Supprimer de Mes jeux'],
        ])
      case 'play':
        return ready() && host.play(output(), { id, base })
      case 'test':
        if (!ready()) return
        if (!canBot(cfg) && cfg.min > 1)
          return toast('Ce format se joue entre amis. Crée un salon pour le tester à plusieurs.')
        return host.trial(output(), pause())
      case 'save': {
        if (!ready()) return
        const kept = host.save(output(), id)
        if (!kept) return
        id = kept.id
        cfg.title = kept.cfg.title
        base = state()
        host.remember(pause())
        render('[data-cmd=menu]')
        return toast('Enregistré dans Mes jeux.')
      }
      case 'export':
        return ready() && host.exportGame(output())
      case 'text':
        return ready() && host.copyGame(output())
      case 'import':
        return host.importGame(pause())
      case 'model': {
        const before = { ...cfg }
        replace({ ...complete(model), title: cfg.title })
        return toast('Règles du modèle rétablies.', () => replace(before))
      }
      case 'forget': {
        const restored = (old) => {
          id = old
          host.remember(pause())
          render()
        }
        if (!host.forget(id, restored)) return
        id = undefined
        host.remember(pause())
        return render('[data-cmd=menu]')
      }
      case 'tab':
        flow.cancel()
        tab = arg
        sel = null
        render()
        $('.map').scrollTop = 0
        return
      case 'delete':
        removed(cfg.rules, sel.i, 'Règle supprimée.')
        return render('.map button')
      case 'clone':
        if (cfg.rules.length >= 32) return toast('Maximum 32 règles.')
        cfg.rules.splice(sel.i + 1, 0, {
          ...structuredClone(r),
          name: r.name.slice(0, 48) + ' (copie)',
        })
        return open({ type: 'rule', i: sel.i + 1 })
      case 'power':
        r.off = !r.off
        delete r.detached
        break
      case 'not':
        r.when[+arg].not = !r.when[+arg].not
        break
      case 'up':
      case 'down': {
        const slots = cfg.rules.map((r, i) => (universal(r) ? -1 : i)).filter((i) => i >= 0)
        sel.i = moveRule(cfg.rules, sel.i, slots[slots.indexOf(sel.i) + (cmd === 'up' ? -1 : 1)])
        return render([`[data-cmd=${cmd}]`, '[data-cmd=up]', '[data-cmd=down]'])
      }
      case 'remove':
        r[arg].splice(+index2, 1)
        break
      case 'more': {
        const entries = {
          when: { test: testAllowed(r?.on, 'count') ? 'count' : 'left', value: 1 },
          then: blankAction(),
        }
        const list = r[arg]
        if (list.length >= 8) return toast('Maximum huit éléments.')
        list.push(entries[arg])
        if (arg === 'then') {
          setOpen(entries.then, 'effect', true)
          const target = `[name="rules.${sel.i}.then.${list.length - 1}.op"]`
          render(target)
          $(target).scrollIntoView({ block: 'center' })
          return
        }
        break
      }
    }
    render()
  }
  render()
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
