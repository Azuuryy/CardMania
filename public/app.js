import { minimum, limit, required, format, sizes, available, spaces, label } from './teams.js'
import { ordered } from './desk.js'
import { logo, icon, hero, tile, avatar, colors } from './art.js'
import { presets, items, upgrade, blank } from './games.js'
import { canBot } from './rules.js'
import { studio } from './studio.js'
import { ruleBook, toggleCard, sandbox, styles } from './table.js'
import { esc, btn, appended } from './html.js'
import { mount } from './scene/scene.js'
import { motion } from './scene/motion.js'
import { audio } from './scene/effects.js'
import { pack, freeTitle, fileName } from './gamefile.js'
import { importForm, bindImport } from './importer.js'
let ordering = localStorage.getItem('handOrder') || ''
let style = localStorage.getItem('tableTheme') || 'club',
  practice = null,
  robotTimer = null,
  returnEditor = null
if (!Object.hasOwn(styles, style)) style = 'club'
const params = new URLSearchParams(location.search)
const prototype = params.get('proto')

const $ = (s) => document.querySelector(s)
const modal = $('dialog')
const read = (key, fallback) => JSON.parse(localStorage.getItem(key) || 'null') ?? fallback
const save = (key, v) => localStorage.setItem(key, JSON.stringify(v))
let profile = read('profile', { name: 'Joueur' + Math.floor(100 + Math.random() * 900), avatar: 1 })
let sound = read('sound', true),
  scene = null,
  heard = [],
  unread = 0,
  library = read('games', []).map(({ key, cfg }) => ({ key, cfg: upgrade(key, cfg) })),
  saved = false
let room = null,
  ws,
  selected = [],
  reconnect,
  toastTimer,
  ctx,
  draft = '',
  pending = false
audio.on = sound
const invite = params.get('salon')
const fields = (f) => Object.fromEntries(new FormData(f))
const tool = (action, symbol, title) =>
  btn(action, icon(symbol), 'tool', `title="${title}" aria-label="${title}"`)
const submit = (label, cls = 'primary') => `<button class="${cls}" type="submit">${label}</button>`
const nameInput = () =>
  `<label>Pseudo<input name="name" maxlength="18" value="${esc(profile.name)}" required pattern=".*\\S.*"></label>`
let undo = null
function toast(message, back) {
  const notice = $('#toast') || Object.assign(document.createElement('div'), { id: 'toast' })
  notice.setAttribute('role', 'status')
  ;(modal.open ? modal : document.body).append(notice)
  notice.textContent = message
  undo = back
  if (back) notice.insertAdjacentHTML('beforeend', btn('undo', 'Annuler'))
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (notice.textContent = ''), back ? 8000 : 3500)
}
function clickSound(high = false) {
  if (!sound || !window.AudioContext) return
  ctx ??= new AudioContext()
  const tone = ctx.createOscillator(),
    gain = ctx.createGain(),
    t = ctx.currentTime
  tone.frequency.setValueAtTime(high ? 740 : 400, t)
  tone.frequency.exponentialRampToValueAtTime(high ? 900 : 160, t + 0.065)
  gain.gain.setValueAtTime(0.035, t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08)
  tone.connect(gain).connect(ctx.destination)
  tone.start()
  tone.stop(t + 0.08)
}
// The list only changes once the browser has really stored it.
function storeGames(next) {
  try {
    save('games', next)
  } catch {
    toast('Enregistrement impossible. Exporte le jeu pour ne pas le perdre.')
    return false
  }
  library = next
  return true
}
function keepGame({ key, cfg }, index = -1) {
  if (index >= 0) return storeGames(library.with(index, { key, cfg })) ? index : -1
  const title = freeTitle(
    cfg.title,
    library.map((g) => g.cfg.title),
  )
  return storeGames([...library, { key, cfg: { ...cfg, title } }]) ? library.length - 1 : -1
}
function download(game) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([pack(game)], { type: 'application/json' }))
  link.download = fileName(game.cfg.title)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
async function copyGame(game) {
  try {
    await navigator.clipboard.writeText(pack(game))
    toast('Jeu copié. Colle-le dans un message.')
  } catch {
    toast('Copie refusée par le navigateur. Exporte plutôt un fichier.')
  }
}
function openImport(onGame) {
  show('Importer un jeu', importForm)
  bindImport(modal.querySelector('form'), (game) => {
    const i = keepGame(game)
    if (i < 0) return
    onGame(i)
    toast('« ' + library[i].cfg.title + ' » ajouté à Mes jeux.')
  })
}
function show(title, html, form, wide = false) {
  modal.className = wide ? 'wide' : ''
  modal.innerHTML =
    `<div class="row"><h2 id="modal-title">${title}</h2>${tool('close', 'close', 'Fermer')}</div>` + html
  if (form)
    modal.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      form(fields(e.target), e.target)
    }
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  modal.querySelector('[autofocus]')?.focus()
  syncConnection()
}
const settingsButton = () =>
  btn(
    'settings',
    icon('gear') + '<span>Paramètres</span>',
    'preferences-button',
    'aria-label="Paramètres" title="Paramètres"',
  )
document
  .querySelector('main')
  .insertAdjacentHTML(
    'afterend',
    btn(
      'collapse',
      icon('shrink'),
      'exit-screen',
      'title="Quitter le plein écran" aria-label="Quitter le plein écran"',
    ),
  )
let oldScroll = 0
const expanded = () => document.body.classList.contains('full-table')
function closeTable() {
  if (!expanded()) return
  document.body.classList.remove('full-table')
  if (document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {})
  window.scrollTo(0, oldScroll)
  $('header [data-action=fullscreen]')?.focus({ preventScroll: true })
}
async function expandTable() {
  if (!$('#play')) return
  oldScroll = window.scrollY
  document.body.classList.add('full-table')
  window.scrollTo(0, 0)
  $('.exit-screen').focus({ preventScroll: true })
  try {
    if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
  } catch {
    // Embedded browsers can keep the same layout without native fullscreen.
  }
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) closeTable()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.open && !document.body.classList.contains('holding')) closeTable()
})
const screenButton = () => tool('fullscreen', 'expand', 'Plein écran')
function preferences() {
  show(
    'Paramètres',
    `<form class="preferences">
    <fieldset><legend>Style de table</legend>
     <small>Ce choix s’applique uniquement à ton écran.</small>
     <div class="theme-options">${Object.entries(styles)
       .map(
         ([v, label]) => `
       <label class="theme-option">
        <input type="radio" name="theme" value="${v}" ${style === v ? 'checked' : ''}>
        <span aria-hidden="true" class="sample sample-${v}"><i>♠</i><i>♥</i></span>
        <span class="theme-name">${label}${icon('check')}</span>
       </label>`,
       )
       .join('')}</div>
    </fieldset>
    <fieldset><legend>Animations</legend><div class="motion-options">${[
      [
        'system',
        'Système',
        motion.systemReduced ? 'Réduites sur cet appareil' : 'Complètes sur cet appareil',
      ],
      ['full', 'Complètes', 'Toujours, dans ce jeu'],
      ['reduced', 'Réduites', 'Presque aucun mouvement'],
    ]
      .map(
        ([v, name, note]) =>
          `<label><input type="radio" name="movement" value="${v}" ${motion.mode === v ? 'checked' : ''}><span>${name}<small>${note}</small></span></label>`,
      )
      .join('')}</div></fieldset>
    <label class="audio-pref">${icon('sound')} Effets sonores<input type="checkbox" name="sounds" ${sound ? 'checked' : ''}></label>
    ${submit('Appliquer')}
   </form>`,
    ({ theme, movement, sounds }) => {
      if (!Object.hasOwn(styles, theme)) return
      style = theme
      sound = audio.on = !!sounds
      motion.set(movement)
      $('.notice')?.remove()
      save('sound', sound)
      localStorage.setItem('tableTheme', style)
      if (practice?.fixture) history.replaceState(null, '', '/?proto=' + style)
      modal.close()
      paintTable()
      $('header [data-action=settings]')?.focus({ preventScroll: true })
    },
  )
}
function header() {
  $('header').written = null
  $('header').innerHTML = `<div class="wrap row">
    ${btn(room ? 'exit' : 'home', logo + 'CardMania', 'brand')}
    ${room ? '' : `<nav>${btn('home', 'Jouer', saved ? '' : 'active')}${btn('saved', 'Mes jeux', saved ? 'active' : '')}${btn('compare', 'Essayer une table', 'compare')}</nav>`}
    <div class="end">${settingsButton()}${tool('help', 'help', 'Aide')}
    ${room ? btn('exit', icon('back') + 'Quitter', 'soft') : btn('profile', avatar(profile.avatar) + '<span>' + esc(profile.name) + '</span>' + icon('down'), 'profile')}</div>
  </div>`
}
const meta = (cfg) =>
  `${icon('users')} ${required(cfg) ? format(cfg) + ' · ' + required(cfg) : cfg.min === cfg.max ? cfg.min : cfg.min + '–' + cfg.max} joueurs`
const games = () => (saved ? library : Object.entries(presets).map(([key, cfg]) => ({ key, cfg })))
function home() {
  leaveTable()
  header()
  $('main').innerHTML = `<div class="wrap">
    ${
      saved
        ? ''
        : `<section class="hero">
      <div class="intro"><h1>Vos cartes,<br><em>vos règles.</em></h1>
      <p>Créez un salon, invitez vos amis et personnalisez les règles de vos jeux de cartes.</p>
      <div class="actions">${btn('create', icon('plus') + 'Créer un salon', 'primary')}${btn('join', icon('enter') + 'Rejoindre', 'outline')}</div></div>
      <div class="drawing">${hero()}</div>
    </section>`
    }
    <section class="catalog"><div class="row"><h2>${saved ? 'Mes jeux' : 'Choisir un jeu'}</h2>
      <div class="actions">${saved ? btn('import', icon('enter') + 'Importer', 'soft') : btn('compare', 'Essayer', 'mobile-proto soft')}${btn('new', icon('plus') + 'Créer un jeu', 'soft')}</div></div>
      ${saved ? '' : '<div class="filters" aria-label="Filtrer les jeux">' + ['Tous', 'À deux', 'Avec robots', 'Sans robots', 'Jetons'].map((name, i) => btn('filter-' + i, name, '', 'aria-pressed="' + (i === 0) + '"')).join('') + '</div>'}
      <div class="tiles">${games()
        .map(
          ({ key, cfg }, i) => `<div class="entry">
        ${btn('game-' + i, `<strong>${esc(cfg.title)}</strong><small>${meta(cfg)}</small><b>${icon('arrow')}</b>${tile(key)}`, 'tile ' + key)}
        ${saved ? `<div class="row">${btn('edit-' + i, icon('edit') + 'Modifier')}${btn('export-' + i, 'Exporter')}${btn('text-' + i, 'Copier')}${btn('delete-' + i, 'Supprimer')}</div>` : ''}</div>`,
        )
        .join('')}</div>
      ${saved && !library.length ? '<p class="empty">Tes variantes enregistrées sur ce navigateur apparaîtront ici. Crée un jeu à partir d’un modèle ou importe un fichier pour commencer.</p>' : ''}
    </section></div>`
}
function openSalon() {
  show(
    'Créer un salon',
    `<form data-salon><p>Invite tes amis avec le lien du salon. Vous pourrez choisir le jeu ensemble.</p>${nameInput()}${submit(icon('plus') + 'Créer le salon')}</form>`,
    ({ name }) => {
      updateProfile(name)
      send({ op: 'create', ...profile })
    },
  )
}
function choose(edit) {
  const options = Object.keys(presets)
    .map((key) => ({ key, cfg: presets[key] }))
    .concat(edit ? [] : library)
    .filter(
      ({ cfg }) =>
        edit || (limit(cfg) >= room.players.length && (canBot(cfg) || !room.players.some((p) => p.bot))),
    )
  if (edit) options.splice(4, 0, { key: 'libre', cfg: blank })
  show(
    edit ? 'Choisir un modèle' : 'Choisir un jeu',
    `<p>${edit ? 'Adapte les cartes et les règles, puis enregistre ta variante.' : 'Jeux compatibles avec les participants du salon. Tu pourras ensuite modifier les règles.'}</p><div class="stack">` +
      options
        .map(({ key, cfg }, i) =>
          btn(
            'pick-' + i,
            `<span class="mini ${key}">${tile(key)}</span><span>${esc(cfg.title)}<small>${meta(cfg)}</small></span>${icon('arrow')}`,
            'choice',
          ),
        )
        .join('') +
      '</div>',
  )
  modal.querySelectorAll('.choice').forEach(
    (el, i) =>
      (el.onclick = () => {
        const { key, cfg } = options[i]
        if (edit) editor(key, { ...cfg, title: cfg === blank ? 'Nouveau jeu' : 'Mon ' + cfg.title })
        else send({ op: 'config', key, cfg })
      }),
  )
}
function updateProfile(name, index = profile.avatar) {
  profile = { name: name.trim(), avatar: Number(index) }
  save('profile', profile)
  header()
}
function create(key, cfg) {
  show(
    esc(cfg.title),
    `<form><div class="banner ${key}">${tile(key)}</div>
    <div class="row"><small>${meta(cfg)}</small>${btn('custom', icon('settings') + 'Règles', 'soft')}</div>
    <p>${esc(cfg.notes)}</p><small>${canBot(cfg) ? 'Arbitrage automatique · robots disponibles' : cfg.phases?.length ? 'Arbitrage automatique · entre amis uniquement' : 'Arbitrage entre joueurs'}</small>${nameInput()}${submit(icon('plus') + 'Créer le salon')}${canBot(cfg) ? btn('try', icon('play') + 'Essayer avec des robots', 'outline') : ''}</form>`,
    ({ name }) => {
      updateProfile(name)
      send({ op: 'create', key, cfg, ...profile })
    },
  )
  const trial = modal.querySelector('[data-action=try]')
  if (trial)
    trial.onclick = () => {
      returnEditor = null
      beginPractice(key, cfg, false)
    }
  modal.querySelector('[data-action=custom]').onclick = () => editor(key, cfg, 'create')
}
function join(code = '') {
  show(
    'Rejoindre un salon',
    `<form><label>Code du salon<input name="code" class="code" placeholder="ABC123" required minlength="6" maxlength="6" autocomplete="off" autofocus value="${esc(code.slice(0, 6))}"></label>
    ${nameInput()}${submit(icon('enter') + 'Rejoindre')}</form>`,
    ({ name, code }) => {
      updateProfile(name)
      send({ op: 'join', code: code.trim().toUpperCase(), ...profile })
    },
  )
}
function editor(key, cfg, target = 'save', index = -1) {
  const commit = (next) => {
    if (target === 'create') {
      clearTimeout(robotTimer)
      practice = null
      selected = []
      home()
      return create(key, next)
    }
    if (target === 'room') return send({ op: 'config', key, cfg: next })
    if (keepGame({ key, cfg: next }, index) < 0) return
    saved = true
    modal.close()
    practice = null
    clearTimeout(robotTimer)
    history.replaceState(null, '', '/')
    home()
  }
  const test = room
    ? null
    : (next) => {
        returnEditor = () => editor(key, next, target, index)
        beginPractice(key, next, false)
      }
  studio(modal, cfg, {
    commit,
    test,
    toast,
    label: target === 'save' ? 'Enregistrer' : target === 'room' ? 'Appliquer' : 'Continuer',
  })
}

function beginPractice(key = 'prisme', cfg = presets.prisme, fixture = true) {
  ordering = localStorage.getItem('handOrder') || ''
  clearTimeout(robotTimer)
  if (fixture) returnEditor = null
  try {
    practice = sandbox(cfg, key, fixture)
  } catch (e) {
    return toast(e.message)
  }
  practice.fixture = fixture
  modal.close()
  selected = []
  if (fixture) history.replaceState(null, '', '/?proto=' + style)
  renderPractice(true)
}
function orderFor(view) {
  if (Array.isArray(ordering)) ordering = ordered(view.hand, ordering).map((c) => c.id)
  return ordering
}
/* ---------- Table page: mounted once, then updated ---------- */
function paintTable() {
  document.body.dataset.table = style
  const root = $('#play')
  if (root) for (const name of Object.keys(styles)) root.classList.toggle(name, name === style)
}
function openTable() {
  if (scene) return
  $('main').innerHTML = `<div class="table-page">
    <section id="play" class="scene"></section>
    <aside id="panel" class="panel" aria-label="Activité et discussion" hidden>
      <div class="row"><h3>Activité</h3>${tool('panel', 'close', 'Fermer le panneau')}</div>
      <div class="feed" aria-live="polite"></div>
      ${
        practice
          ? ''
          : `<h3>Discussion</h3><div class="chat" aria-live="polite"></div>
      <form id="chat"><input id="msg" aria-label="Message" maxlength="180" required placeholder="Écrire un message…" autocomplete="off" value="${esc(draft)}"><button class="tool send" aria-label="Envoyer le message">${icon('send')}</button></form>
      <div class="panel-end"></div>`
      }
    </aside>
    ${
      motion.mode === 'system' && motion.systemReduced && !localStorage.getItem('motionNotice')
        ? `<div class="notice" role="region" aria-label="Animations"><p>Ton système réduit les animations.</p>${btn('motion-full', 'Activer dans le jeu', 'main')}${btn('motion-system', 'Laisser ainsi')}</div>`
        : ''
    }</div>`
  document.body.classList.add('at-table')
  heard = room?.chat || []
  unread = 0
  if (!practice) bindChat()
  scene = mount($('#play'), {
    act,
    toast,
    select(id) {
      selected = toggleCard(practice ? practice.view() : room, selected, id)
      displayPlay()
    },
    sort(order) {
      ordering = order
      displayPlay()
    },
  })
  paintTable()
}
function leaveTable() {
  closeTable()
  scene?.destroy()
  scene = null
  document.body.classList.remove('at-table')
}
function write(node, html) {
  if (!node || node.written === html) return
  const focused = node.contains(document.activeElement) && document.activeElement.dataset.action
  node.innerHTML = node.written = html
  if (focused) node.querySelector(`[data-action="${focused}"]`)?.focus({ preventScroll: true })
}
function displayPlay(fresh = false) {
  const view = practice ? practice.view() : room
  const order = ordered(view.hand, orderFor(view)).map((c) => c.id)
  const mode = Array.isArray(ordering) ? '' : ordering
  scene.update(view, { selected, order, mode, fresh })
}
const panelOpen = () => !$('#panel')?.hidden
function tableHeader(title, middle, end) {
  const news = practice ? 0 : unread
  write(
    $('header'),
    `<div class="table-bar"><div class="where">${middle}<h2>${esc(title)}</h2></div><div class="end">${end}
    ${btn('panel', icon('chat') + (news > 0 ? '<b class="unread">' + news + '</b>' : ''), 'tool', `aria-expanded="${panelOpen()}" aria-controls="panel" aria-label="${practice ? 'Activité' : 'Discussion et activité'}${news > 0 ? ' · ' + news + ' non lu' + (news > 1 ? 's' : '') : ''}" title="${practice ? 'Activité' : 'Discussion'}"`)}
    ${tool('settings', 'gear', 'Paramètres')}${screenButton()}</div></div>`,
  )
}
const feed = (log) =>
  log
    .slice(-10)
    .map((t) => '<p>' + esc(t) + '</p>')
    .join('')
function togglePanel() {
  const panel = $('#panel')
  panel.hidden = !panel.hidden
  unread = 0
  practice ? practiceHeader() : roomHeader()
  if (!panel.hidden) {
    const chat = panel.querySelector('.chat')
    if (chat) chat.scrollTop = chat.scrollHeight
    ;(panel.querySelector('#msg') || panel.querySelector('button')).focus({ preventScroll: true })
  } else $('header [data-action=panel]')?.focus({ preventScroll: true })
}
const practiceHeader = () =>
  tableHeader(
    practice.r.cfg.title,
    tool('stop', 'back', 'Accueil'),
    tool('restart', 'redo', practice.fixture ? 'Réinitialiser' : 'Redistribuer') +
      tool('book', 'help', 'Règles') +
      tool('work', 'edit', 'Atelier'),
  )
const roomHeader = () =>
  tableHeader(
    room.cfg.title,
    btn(
      'exit',
      icon('back') + '<span>Quitter</span>',
      'tool leave',
      'aria-label="Quitter" title="Quitter"',
    ),
    btn('copy', 'Salon <b>' + room.code + '</b>' + icon('copy'), 'code') +
      tool('rules', 'help', 'Règles'),
  )
function renderPractice(fresh = false) {
  clearTimeout(robotTimer)
  const view = practice.view(),
    { phase, turn, cfg } = view
  openTable()
  practiceHeader()
  write($('#panel .feed'), feed(view.log))
  displayPlay(fresh)
  if (phase === 'playing' && turn !== 0 && cfg.turns) {
    robotTimer = setTimeout(
      () => {
        if (!practice) return
        try {
          practice.robot()
          renderPractice()
        } catch (e) {
          toast(e.message)
        }
      },
      view.trace?.length ? 1350 : 1000,
    )
  }
}
function practiceMove(move) {
  try {
    practice.move(move)
    selected = []
    renderPractice()
  } catch (e) {
    toast(e.message)
    displayPlay()
  }
}
function renderTable(fresh, presenceOnly = false) {
  openTable()
  const { log, chat, code } = room
  unread = panelOpen() ? 0 : unread + appended(heard, chat).length
  heard = chat
  roomHeader()
  write($('#panel .feed'), feed(log))
  const box = $('#panel .chat')
  const text =
    chat.map((m) => `<p><b>${esc(m.name)}</b> ${esc(m.text)}</p>`).join('') || '<p>Aucun message.</p>'
  if (box.written !== text) {
    write(box, text)
    box.scrollTop = box.scrollHeight
  }
  write(
    $('.panel-end'),
    btn('copy', 'Inviter · ' + code + icon('copy'), 'soft') +
      (isHost() ? btn('reset', 'Retour au salon', 'soft') : ''),
  )
  // Chat and connection changes carry the same revision as the last move.
  if (presenceOnly) scene.refreshSeats(room)
  else displayPlay(fresh)
}
function bindChat() {
  $('#msg').oninput = (e) => {
    draft = e.target.value
  }
  $('#chat').onsubmit = (e) => {
    e.preventDefault()
    if (draft.trim()) {
      send({ op: 'chat', text: draft })
      draft = ''
      $('#msg').value = ''
    }
  }
}
function syncConnection() {
  const button = modal.querySelector('form:has(input[name=name]) button[type=submit]')
  if (!button || room || !modal.querySelector('input[name=code], .banner, [data-salon]')) return
  button.disabled = ws?.readyState !== WebSocket.OPEN
  if (!button.disabled) return modal.querySelector('.connection')?.remove()
  if (!modal.querySelector('.connection'))
    button.insertAdjacentHTML(
      'beforebegin',
      '<small role="status" class="connection">Connexion au serveur…</small>',
    )
}
function connect() {
  clearTimeout(reconnect)
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws')
  ws.onopen = () => {
    syncConnection()
    const session = JSON.parse(sessionStorage.getItem('seat') || 'null')
    if (session) send({ op: 'resume', ...session })
  }
  ws.onclose = () => {
    syncConnection()
    pending = false
    if (room) toast('Connexion perdue. Reconnexion…')
    reconnect = setTimeout(connect, 1200)
  }
  ws.onmessage = (e) => {
    const data = JSON.parse(e.data)
    if (data.error) {
      if (room) renderRoom()
      pending = false
      return toast(data.error)
    }
    if (data.session) sessionStorage.setItem('seat', JSON.stringify(data.session))
    if (data.left || data.expired) {
      sessionStorage.removeItem('seat')
      history.replaceState(null, '', '/')
      draft = ''
      selected = []
      room = null
      pending = false
      modal.close()
      home()
      if (data.expired) toast('Session expirée ou déjà ouverte.')
    }
    if (data.room) {
      const next = data.room
      if (practice) {
        clearTimeout(robotTimer)
        practice = null
        returnEditor = null
        leaveTable()
      }
      const fresh = !!room && room.phase !== 'playing' && next.phase === 'playing'
      if (!room || room.phase !== next.phase || (pending && room.revision !== next.revision)) {
        modal.close()
        pending = false
        selected = []
      }
      if (next.phase === 'playing' && next.turn === next.me && room?.turn !== next.turn) clickSound(true)
      if (!room) history.replaceState(null, '', '/?salon=' + next.code)
      const same = room?.revision === next.revision
      if (next.phase === 'playing' && room?.phase !== 'playing')
        ordering = localStorage.getItem('handOrder') || ''
      room = next
      if (!same)
        selected =
          next.phase === 'playing' && !next.cfg.turns && next.cfg.phases?.length
            ? selected.filter((id) => next.hand.some((c) => c.id === id))
            : []
      if (same && scene && next.phase !== 'lobby') renderTable(false, true)
      else renderRoom(fresh)
    }
  }
}
function send(msg) {
  if (ws.readyState !== WebSocket.OPEN)
    return toast('Connexion au serveur en cours. Réessaie dans un instant.')
  if (msg.op === 'config') pending = true
  ws.send(JSON.stringify({ ...msg, revision: room?.revision }))
}
const act = (action, extra = {}) =>
  practice ? practiceMove({ action, ...extra }) : send({ op: 'act', action, ...extra })
const isHost = () => room.players[room.me].host
function roster(r, seats) {
  const { cfg, players, me } = r,
    host = players[me].host
  const plain = '<div class="seats">' + seats.join('') + '</div>'
  if (!cfg) return plain
  const free = spaces(r)
  const options = Object.entries(available(cfg))
    .map(
      ([mode, text]) =>
        '<option value="' +
        mode +
        '" ' +
        (format(cfg) === mode ? 'selected' : '') +
        ' ' +
        (limit({ ...cfg, teamFormat: mode }) < players.length ? 'disabled' : '') +
        '>' +
        text +
        '</option>',
    )
    .join('')
  const bar =
    '<div class="team-bar">' +
    (host
      ? '<label>Équipes <select id="team-mode">' + options + '</select></label>'
      : '<strong>' +
        format(cfg).replaceAll('v', ' v ').replace('solo', 'Chacun pour soi') +
        '</strong>') +
    (free.length
      ? host
        ? '<label><input id="team-share" type="checkbox" ' +
          (cfg.shareHands ? 'checked' : '') +
          '> Voir les cartes des coéquipiers</label>' +
          btn('mix', icon('users') + ' Mélanger', 'soft')
        : '<small>' +
          (cfg.shareHands ? 'Mains visibles entre coéquipiers' : 'Mains privées') +
          '</small>'
      : '') +
    '</div>'
  if (!free.length) return bar + plain
  function controls(p, i) {
    if (!host && i !== me) return ''
    const moves = free
      .map((count, t) =>
        t !== p.team && count ? '<option value="' + t + '">Rejoindre · ' + label(t) + '</option>' : '',
      )
      .join('')
    const swaps = host
      ? players
          .map((other, j) =>
            other.team === p.team
              ? ''
              : '<option value="' +
                other.team +
                ':' +
                j +
                '">Échanger avec ' +
                esc(other.name) +
                ' · ' +
                'ABCD'[other.team] +
                '</option>',
          )
          .join('')
      : ''
    if (!moves && !swaps) return ''
    return (
      '<select aria-label="Déplacer ' +
      esc(p.name) +
      '" data-member="' +
      i +
      '"><option value="">Changer d’équipe</option>' +
      moves +
      swaps +
      '</select>'
    )
  }
  return (
    bar +
    '<div class="groups">' +
    free
      .map(
        (empty, t) =>
          '<section data-group="' +
          t +
          '"><h4>' +
          label(t) +
          '<small>' +
          (sizes(cfg)[t] - empty) +
          ' / ' +
          sizes(cfg)[t] +
          '</small></h4>' +
          players
            .map((p, i) =>
              p.team === t ? '<div class="member">' + seats[i] + controls(p, i) + '</div>' : '',
            )
            .join('') +
          '<div class="vacancy">Place libre</div>'.repeat(empty) +
          '</section>',
      )
      .join('') +
    '</div>'
  )
}
document.addEventListener('change', ({ target: el }) => {
  if (room?.phase !== 'lobby') return
  if (el.id === 'team-mode' || el.id === 'team-share') {
    const cfg = { ...room.cfg }
    if (el.id === 'team-share') cfg.shareHands = el.checked
    else {
      cfg.teamFormat = el.value
      if (el.value === 'solo') cfg.shareHands = false
    }
    send({ op: 'config', key: room.key, cfg })
  } else if (el.hasAttribute('data-member') && el.value) {
    const [team, swap] = el.value.split(':').map(Number)
    send({ op: 'team', index: +el.dataset.member, team, swap })
  }
})
function renderRoom(fresh = false) {
  if (room.phase !== 'lobby') return renderTable(fresh)
  leaveTable()
  header()
  const { cfg, players, me, code, key, log, chat } = room
  const host = isHost()
  const focus = document.activeElement?.id === 'msg'
  const seats = players.map(
    (p, i) => `<div class="seat">
    ${avatar(p.avatar)}<div><strong>${esc(p.name)}${i === me ? ' (toi)' : ''}</strong>
    <small>${!p.online ? 'Hors ligne' : p.host ? 'Hôte' : p.bot ? 'Robot' : 'Invité'}</small></div>
    ${p.bot && host ? tool('remove-' + i, 'close', 'Retirer le robot') : ''}</div>`,
  )

  $('main').innerHTML = `<div class="wrap room">
    <div class="row heading"><h2>${cfg ? esc(cfg.title) : 'Salon privé'}</h2><div class="actions">${btn('copy', 'Salon <b>' + code + '</b>' + icon('copy'), 'soft')}
      ${cfg ? btn('rules', icon('settings') + 'Règles', 'outline') : ''}</div></div>
    <div class="board"><section class="surface">
      <div class="salon-choice">
          <div class="banner ${key || 'libre'}">${tile(key || 'libre')}</div>
          <div><h3>${cfg ? esc(cfg.title) : 'À quoi on joue ?'}</h3>
          <p>${cfg ? meta(cfg) : host ? 'Invite tes amis ou choisis un jeu pour commencer.' : 'L’hôte va choisir un jeu.'}</p>
          ${host ? btn('choose', icon('cards') + (cfg ? 'Changer de jeu' : 'Choisir un jeu'), cfg ? 'soft' : 'primary') : ''}</div>
        </div>
      <div class="row"><h3>Joueurs · ${players.length}/${limit(cfg)}</h3>
      ${host && cfg && canBot(cfg) && players.length < limit(cfg) ? btn('bot', icon('plus') + 'Robot', 'soft') : ''}</div>
      ${roster(room, seats)}
      <p>${!cfg ? '' : players.length < minimum(cfg) ? 'Il faut au moins ' + minimum(cfg) + ' joueurs pour commencer.' : host ? 'Tout le monde est là ?' : 'En attente du lancement par l’hôte.'}</p>
      <div class="actions">${host && cfg ? btn('start', icon('play') + 'Lancer la partie', 'primary', players.length < minimum(cfg) || players.some((p) => !p.online) ? 'disabled' : '') : ''}${btn('copy', icon('copy') + 'Inviter par lien', 'outline')}</div>
    </section>
    <aside><h3>Activité</h3><div class="feed" aria-live="polite">${
      log
        .slice(-4)
        .map((t) => '<p>' + esc(t) + '</p>')
        .join('') || '<p>Salon ouvert · ' + code + '</p>'
    }</div>
      <h3>Discussion</h3><div class="chat" aria-live="polite">${chat.map((m) => `<p><b>${esc(m.name)}</b> ${esc(m.text)}</p>`).join('') || '<p>Aucun message.</p>'}</div>
      <form id="chat"><input id="msg" aria-label="Message" maxlength="180" required placeholder="Écrire un message…" autocomplete="off" value="${esc(draft)}"><button class="tool send" aria-label="Envoyer le message">${icon('send')}</button></form>
    </aside></div></div>`
  $('.chat').scrollTop = $('.chat').scrollHeight
  bindChat()
  if (focus) $('#msg').focus({ preventScroll: true })
}
function confirmAction(title, text, label, fn) {
  show(title, `<form><p>${text}</p>${submit(label)}</form>`, () => {
    modal.close()
    fn()
  })
}
document.addEventListener('click', async (e) => {
  const button = e.target.closest('button, .color-pick')
  if (!button) return
  clickSound()
  const a = button.dataset.action
  if (!a) return
  const [op, n] = a.split('-'),
    i = Number(n)
  const state = practice ? practice.view() : room
  switch (op) {
    case 'panel':
      return togglePanel()
    case 'motion':
      localStorage.setItem('motionNotice', '1')
      motion.set(n)
      return $('.notice').remove()
    case 'fullscreen':
      return expandTable()
    case 'collapse':
      return closeTable()
    case 'move':
      return act('move', { command: n, slot: Number(a.split('-')[2]), ids: selected })
    case 'compare':
      return beginPractice()
    case 'shoe':
      return act('draw')
    case 'settings':
      return preferences()
    case 'book':
      return show(esc(state.cfg.title), ruleBook(state.cfg))
    case 'work':
      return returnEditor
        ? returnEditor()
        : editor(state.key, { ...state.cfg, title: 'Mon ' + state.cfg.title })
    case 'stop':
      clearTimeout(robotTimer)
      practice = null
      returnEditor = null
      selected = []
      history.replaceState(null, '', '/')
      return home()
    case 'restart':
      return beginPractice(state.key, state.cfg, practice.fixture)
    case 'bid':
      return act('bid', { value: i })
    case 'decline':
      return act('bid', { value: -1 })
    case 'color':
      return act('color', { value: items(state.cfg.suits)[i] })
    case 'call':
      return act('call', { value: i })
    case 'close':
      return modal.close()
    case 'home':
    case 'saved':
      saved = op === 'saved'
      return home()
    case 'profile':
      return show(
        'Mon profil',
        `<form>${nameInput()}<div class="avatars">${colors.map((_, j) => `<label><input type="radio" name="avatar" value="${j}" aria-label="Avatar ${j + 1}" ${j === profile.avatar ? 'checked' : ''}>${avatar(j)}</label>`).join('')}</div>${submit('Enregistrer')}</form>`,
        (d) => {
          updateProfile(d.name, d.avatar)
          modal.close()
        },
      )
    case 'help':
      return show(
        'Comment jouer ?',
        `<p>Crée un salon et copie le lien pour tes amis. L’hôte peut choisir ou changer le jeu tant que la partie n’a pas commencé. Ils peuvent aussi saisir le code à six caractères.</p><p>Utilise le filtre « Avec robots » pour jouer seul. Les commandes changent selon le jeu. Glisse une carte pour ranger ta main ou dépose-la sur la table pour jouer. Si elle est sélectionnée, les autres cartes sélectionnées la suivent. Au Kems et au Speed, vise une carte au centre. Tu peux aussi cliquer puis utiliser les boutons.</p><p>Dans le salon, choisis les équipes avant de lancer la manche. Chacun peut rejoindre un groupe avec une place libre. L’hôte peut échanger deux joueurs et autoriser la consultation des mains entre coéquipiers. Les règles sont consultables à tout moment.</p><p>Pour créer une carte action, ouvre « Créer un jeu », sélectionne un modèle puis « Cartes » et « Carte action ». Nomme la carte, choisis son effet et son pictogramme. Dans « Cartes », tu peux régler la palette. Tu peux modifier la règle générée dans « Règles ».</p><p>Les variantes sont enregistrées dans ce navigateur. Les salons sont temporaires. Après une coupure, tu as une minute pour revenir.</p>`,
      )
    case 'new':
      return choose(true)
    case 'create':
      return openSalon()
    case 'choose':
      return choose(false)
    case 'join':
      return join()
    case 'filter':
      document
        .querySelectorAll('.filters button')
        .forEach((el) => el.setAttribute('aria-pressed', String(el === button)))
      document.querySelectorAll('.tiles .entry').forEach((el, j) => {
        const { cfg } = games()[j]
        el.hidden = ![true, cfg.min <= 2 && cfg.max >= 2, canBot(cfg), !canBot(cfg), cfg.tokens > 0][i]
      })
      return
    case 'game':
      return create(games()[i].key, games()[i].cfg)
    case 'edit':
      return editor(library[i].key, library[i].cfg, 'save', i)
    case 'delete': {
      const game = library[i]
      if (!storeGames(library.toSpliced(i, 1))) return
      home()
      return toast('« ' + game.cfg.title + ' » supprimé.', () => {
        if (storeGames(library.toSpliced(i, 0, game)) && saved && !room) home()
      })
    }
    case 'undo': {
      const back = undo
      $('#toast').textContent = ''
      return back?.()
    }
    case 'export':
      return download(library[i])
    case 'text':
      return copyGame(library[i])
    case 'import':
      return openImport(() => {
        modal.close()
        home()
      })
    case 'keep': {
      const k = keepGame(room)
      return k < 0 || toast('« ' + library[k].cfg.title + ' » ajouté à Mes jeux.')
    }
    case 'copy': {
      const url = location.origin + '/?salon=' + room.code
      try {
        await navigator.clipboard.writeText(url)
        toast('Lien d’invitation copié.')
      } catch {
        show('Inviter par lien', `<input readonly autofocus value="${esc(url)}">`)
        modal.querySelector('input').select()
      }
      return
    }
    case 'rules': {
      const { cfg, key, phase } = room
      if (isHost() && phase === 'lobby') return editor(key, cfg, 'room')
      return show(esc(cfg.title), ruleBook(cfg) + btn('keep', icon('save') + 'Garder ce jeu', 'soft'))
    }
    case 'exit':
      return confirmAction(
        'Quitter le salon ?',
        room.phase === 'playing'
          ? 'La manche prendra fin pour tout le monde.'
          : 'Tu quitteras cette table.',
        'Quitter',
        () => send({ op: 'leave' }),
      )
    case 'reset':
      return confirmAction(
        'Retour au salon ?',
        'La manche et les mises seront effacées.',
        'Retour au salon',
        () => send({ op: 'lobby' }),
      )
    case 'start':
      if (practice) {
        ordering = localStorage.getItem('handOrder') || ''
        practice.restart()
        selected = []
        return renderPractice(true)
      }
      return send({ op })
    case 'mix':
    case 'bot':
    case 'remove':
      return send({ op, index: i })
    case 'sort':
      ordering = ordering === n ? '' : n
      localStorage.setItem('handOrder', ordering)
      return displayPlay()
    case 'bet':
      return show(
        'Miser des jetons',
        `<form><label>Mise<input name="amount" type="number" autofocus min="1" max="${state.players[state.me].tokens}" value="1" required></label>${submit('Valider la mise')}</form>`,
        (d) => {
          modal.close()
          act('bet', { amount: +d.amount })
        },
      )
    case 'play':
    case 'discard':
      return act(op, { ids: selected })
    case 'collect':
    case 'draw':
    case 'pass':
    case 'trick':
      return act(op)
  }
})
home()
connect()
if (!sessionStorage.getItem('seat')) {
  if (invite) join(invite)
  else if (Object.hasOwn(styles, prototype)) {
    style = prototype
    beginPractice()
    const layout = params.get('atelier')
    if (['blocks', 'list', 'flow'].includes(layout)) {
      localStorage.setItem('layout', layout)
      editor(practice.r.key, { ...practice.r.cfg, title: 'Mon ' + practice.r.cfg.title })
    }
  }
}
