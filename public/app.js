import { logo, icon, hero, tile, avatar, colors } from './art.js'
import { presets, items, upgrade, blank } from './games.js'
import { canBot } from './rules.js'
import { studio } from './studio.js'
import { table, immersive, seat, ruleBook, toggleCard, sandbox, styles } from './table.js'
let style = localStorage.getItem('tableTheme') || 'club',
  practice = null,
  robotTimer = null,
  returnEditor = null
if (!Object.hasOwn(styles, style)) style = 'club'
const params = new URLSearchParams(location.search)
const prototype = params.get('proto')

const $ = (s) => document.querySelector(s)
const modal = $('dialog')
const esc = (t) =>
  String(t)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const read = (key, fallback) => JSON.parse(localStorage.getItem(key) || 'null') ?? fallback
const save = (key, v) => localStorage.setItem(key, JSON.stringify(v))
let profile = read('profile', { name: 'Joueur' + Math.floor(100 + Math.random() * 900), avatar: 1 })
let sound = read('sound', true),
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
const invite = params.get('salon')
const fields = (f) => Object.fromEntries(new FormData(f))
const btn = (action, label, cls = '', attrs = '') =>
  `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`
const tool = (action, symbol, title) =>
  btn(action, icon(symbol), 'tool', `title="${title}" aria-label="${title}"`)
const submit = (label, cls = 'primary') => `<button class="${cls}" type="submit">${label}</button>`
const nameInput = () =>
  `<label>Pseudo<input name="name" maxlength="18" value="${esc(profile.name)}" required pattern=".*\\S.*"></label>`
function toast(message) {
  const notice = $('#toast') || Object.assign(document.createElement('div'), { id: 'toast' })
  notice.setAttribute('role', 'status')
  ;(modal.open ? modal : document.body).append(notice)
  notice.textContent = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (notice.textContent = ''), 3500)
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
}
const settingsButton = () =>
  btn(
    'settings',
    icon('gear') + '<span>Paramètres</span>',
    'preferences-button',
    'aria-label="Paramètres" title="Paramètres"',
  )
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
    <label class="audio-pref">${icon('sound')} Effets sonores<input type="checkbox" name="audio" ${sound ? 'checked' : ''}></label>
    ${submit('Appliquer')}
   </form>`,
    ({ theme, audio }) => {
      if (!Object.hasOwn(styles, theme)) return
      const changed = style !== theme
      style = theme
      sound = !!audio
      save('sound', sound)
      localStorage.setItem('tableTheme', style)
      if (practice?.fixture) history.replaceState(null, '', '/?proto=' + style)
      modal.close()
      if (changed && practice) renderPractice()
      else if (changed && room && room.phase !== 'lobby') renderRoom()
      $('header [data-action=settings]')?.focus({ preventScroll: true })
    },
  )
}
function header() {
  $('header').innerHTML = `<div class="wrap row">
    ${btn(room ? 'exit' : 'home', logo + 'CardMania', 'brand')}
    ${room ? '' : `<nav>${btn('home', 'Jouer', saved ? '' : 'active')}${btn('saved', 'Mes jeux', saved ? 'active' : '')}${btn('compare', 'Essayer une table', 'compare')}</nav>`}
    <div class="end">${settingsButton()}${tool('help', 'help', 'Aide')}
    ${room ? btn('exit', icon('back') + 'Quitter', 'soft') : btn('profile', avatar(profile.avatar) + '<span>' + esc(profile.name) + '</span>' + icon('down'), 'profile')}</div>
  </div>`
}
const meta = (cfg) =>
  `${icon('users')} ${cfg.min === cfg.max ? cfg.min : cfg.min + '–' + cfg.max} joueurs`
const games = () => (saved ? library : Object.entries(presets).map(([key, cfg]) => ({ key, cfg })))
function home() {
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
      <div class="actions">${btn('compare', 'Essayer', 'mobile-proto soft')}${btn('new', icon('plus') + 'Créer un jeu', 'soft')}</div></div>
      ${saved ? '' : '<div class="filters" aria-label="Filtrer les jeux">' + ['Tous', 'À deux', 'Avec robots', 'Sans robots', 'Jetons'].map((name, i) => btn('filter-' + i, name, '', 'aria-pressed="' + (i === 0) + '"')).join('') + '</div>'}
      <div class="tiles">${games()
        .map(
          ({ key, cfg }, i) => `<div class="entry">
        ${btn('game-' + i, `<strong>${esc(cfg.title)}</strong><small>${meta(cfg)}</small><b>${icon('arrow')}</b>${tile(key)}`, 'tile ' + key)}
        ${saved ? `<div class="row">${btn('edit-' + i, icon('edit') + 'Modifier')}${btn('delete-' + i, 'Supprimer')}</div>` : ''}</div>`,
        )
        .join('')}</div>
      ${saved && !library.length ? '<p class="empty">Tes variantes enregistrées sur ce navigateur apparaîtront ici. Crée un jeu à partir d’un modèle pour commencer.</p>' : ''}
    </section></div>`
}
function choose(edit) {
  const options = Object.keys(presets)
    .map((key) => ({ key, cfg: presets[key] }))
    .concat(edit ? [] : library)
  if (edit) options.splice(4, 0, { key: 'libre', cfg: blank })
  show(
    edit ? 'Choisir un modèle' : 'Créer un salon',
    `<p>${edit ? 'Adapte les cartes et les règles, puis enregistre ta variante.' : 'Quel jeu veux-tu proposer à tes amis ?'}</p><div class="stack">` +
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
        else create(key, cfg)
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
    if (index >= 0) library[index] = { key, cfg: next }
    else library.push({ key, cfg: next })
    save('games', library)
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
  renderPractice()
}
function renderPractice() {
  const previous = rememberTable()
  clearTimeout(robotTimer)
  const view = practice.view(),
    { cfg, players, me, turn, phase } = view
  $('header').innerHTML =
    '<div class="wrap row">' +
    btn('stop', logo + 'CardMania', 'brand', 'aria-label="CardMania"') +
    '<div class="end">' +
    settingsButton() +
    btn('book', icon('help') + 'Règles', 'soft', 'aria-label="Règles"') +
    btn('work', icon('edit') + 'Atelier', 'soft') +
    btn('stop', icon('back') + 'Accueil', 'soft') +
    '</div></div>'
  $('main').innerHTML = `<div class="wrap room demo">
    <div class="row heading"><div><small>PARTIE LOCALE</small><h2>${esc(cfg.title)}</h2></div>
    ${btn('restart', practice.fixture ? 'Réinitialiser' : 'Redistribuer', 'outline')}</div>
    <section class="surface scene ${style}">
    ${immersive(style) ? '' : '<div class="seats">' + players.map((p, i) => seat(p, i, me, turn, cfg)).join('') + '</div>'}
    <div id="play">${table(view, selected, style)}</div></section>
    <div class="row demolog"><span>${esc(view.log.at(-1))}</span></div></div>`
  animateMoves(previous)
  if (phase === 'playing' && turn !== 0 && cfg.turns) {
    robotTimer = setTimeout(() => {
      if (!practice) return
      try {
        practice.robot()
        renderPractice()
      } catch (e) {
        toast(e.message)
      }
    }, 740)
  }
}
function practiceMove(move) {
  try {
    practice.move(move)
    selected = []
    renderPractice()
  } catch (e) {
    toast(e.message)
  }
}
function connect() {
  clearTimeout(reconnect)
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws')
  ws.onopen = () => {
    const session = JSON.parse(sessionStorage.getItem('seat') || 'null')
    if (session) send({ op: 'resume', ...session })
  }
  ws.onclose = () => {
    pending = false
    if (room) toast('Connexion perdue. Reconnexion…')
    reconnect = setTimeout(connect, 1200)
  }
  ws.onmessage = (e) => {
    const data = JSON.parse(e.data)
    if (data.error) {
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
      }
      if (!room || room.phase !== next.phase || (pending && room.revision !== next.revision)) {
        modal.close()
        pending = false
        selected = []
      }
      if (next.phase === 'playing' && next.turn === next.me && room?.turn !== next.turn) clickSound(true)
      if (!room) history.replaceState(null, '', '/?salon=' + next.code)
      const same = room?.revision === next.revision
      room = next
      if (!same)
        selected =
          !next.cfg.turns && next.cfg.phases?.length && next.phase === 'playing'
            ? selected.filter((id) => next.hand.some((c) => c.id === id))
            : []
      header()
      renderRoom()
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
function renderRoom() {
  const previous = rememberTable()
  const { cfg, players, me, code, phase, key, log, chat, turn } = room
  const host = isHost(),
    waiting = phase === 'lobby'
  const focus = document.activeElement?.id === 'msg'
  const seats = players
    .map((p, i) =>
      !waiting
        ? seat(p, i, me, turn, cfg)
        : `<div class="seat ${!waiting && cfg.turns && turn === i ? 'current' : ''}">
    ${avatar(p.avatar)}<div><strong>${esc(p.name)}${i === me ? ' (toi)' : ''}</strong>
    <small>${!p.online ? 'Hors ligne' : p.host ? 'Hôte' : p.bot ? 'Robot' : 'Invité'}</small></div>
    ${waiting && p.bot && host ? tool('remove-' + i, 'close', 'Retirer le robot') : ''}</div>`,
    )
    .join('')
  $('main').innerHTML = `<div class="wrap room">
    <div class="row heading"><h2>${esc(cfg.title)}</h2><div class="actions">${btn('copy', 'Salon <b>' + code + '</b>' + icon('copy'), 'soft')}
      ${btn('rules', icon('settings') + 'Règles', 'outline')}</div></div>
    <div class="board"><section class="surface ${waiting ? '' : 'scene ' + style}">
    ${
      waiting
        ? `<div class="banner ${key}">${tile(key)}</div>
      <div class="row"><h3>Joueurs · ${players.length}/${cfg.max}</h3>
      ${host && canBot(cfg) && players.length < cfg.max ? btn('bot', icon('plus') + 'Robot', 'soft') : ''}</div>
      <div class="seats">${seats}</div>
      <p>${players.length < cfg.min ? 'Il faut au moins ' + cfg.min + ' joueurs pour commencer.' : host ? 'Tout le monde est là ?' : 'En attente du lancement par l’hôte.'}</p>
      <div class="actions">${host ? btn('start', icon('play') + 'Lancer la partie', 'primary', players.length < cfg.min || players.some((p) => !p.online) ? 'disabled' : '') : ''}${btn('copy', icon('copy') + 'Inviter par lien', 'outline')}</div>`
        : `${immersive(style) ? '' : '<div class="seats">' + seats + '</div>'}<div id="play"></div>`
    }
    </section>
    <aside><h3>Activité</h3><div class="feed" aria-live="polite">${
      log
        .slice(-4)
        .map((t) => '<p>' + esc(t) + '</p>')
        .join('') || '<p>Salon ouvert · ' + code + '</p>'
    }</div>
      <h3>Discussion</h3><div class="chat" aria-live="polite">${chat.map((m) => `<p><b>${esc(m.name)}</b> ${esc(m.text)}</p>`).join('') || '<p>Aucun message.</p>'}</div>
      <form id="chat"><input id="msg" aria-label="Message" maxlength="180" required placeholder="Écrire un message…" autocomplete="off" value="${esc(draft)}"><button class="tool send" aria-label="Envoyer le message">${icon('send')}</button></form>
      ${host && !waiting ? btn('reset', 'Retour au salon', 'soft') : ''}
    </aside></div></div>`
  if (!waiting) {
    displayPlay()
    animateMoves(previous)
  }
  $('.chat').scrollTop = $('.chat').scrollHeight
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
  if (focus) $('#msg').focus({ preventScroll: true })
}
function displayPlay() {
  $('#play').innerHTML = table(practice ? practice.view() : room, selected, style)
}
function confirmAction(title, text, label, fn) {
  show(title, `<form><p>${text}</p>${submit(label)}</form>`, () => {
    modal.close()
    fn()
  })
}
// Card values and hit areas stay fixed while the decorative table tilts.
const motion = matchMedia('(prefers-reduced-motion: reduce)')
// Capture public cards only, immediately before replacing the table DOM.
// A WebSocket refresh without a card change must not replay the animation.
function rememberTable() {
  if (motion.matches || !immersive(style) || !$('#play .cloth')) return null
  const previous = new Map()
  for (const card of document.querySelectorAll('#play [data-piece]')) {
    previous.set(card.dataset.piece, {
      inHand: !!card.closest('.hand'),
      rect: card.getBoundingClientRect(),
    })
  }
  return previous
}
function animateMoves(before) {
  if (!before || motion.matches) return
  const flight = []
  for (const card of document.querySelectorAll('#play [data-piece]')) {
    const old = before.get(card.dataset.piece)
    const inHand = !!card.closest('.hand')
    if (old?.inHand === inHand) continue
    const other = $(`[data-seat="${card.dataset.from}"] .portrait`)
    const source = old?.rect || (inHand ? $('.plane .stock') : other)?.getBoundingClientRect()
    if (!source) continue
    const to = card.getBoundingClientRect()
    const x = source.x - to.x + (source.width - to.width) / 2
    const y = source.y - to.y + (source.height - to.height) / 2
    flight.push({ card, x, y })
  }
  for (const { card, x, y } of flight.slice(0, 8)) {
    card.animate(
      [
        {
          translate: x + 'px ' + y + 'px',
          rotate: (x < 0 ? -20 : 20) + 'deg',
          scale: '.65',
          opacity: 0.25,
        },
        {
          translate: x * 0.36 + 'px ' + (y * 0.36 - 25) + 'px',
          rotate: '5deg',
          scale: '1.06',
          opacity: 1,
          offset: 0.55,
        },
        { translate: '0px 0px', rotate: '0deg', scale: '1', opacity: 1 },
      ],
      { duration: 280, easing: 'ease-out' },
    )
  }
}
document.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || modal.open || motion.matches) return
  const felt = e.target.closest('.orbit .felt')
  if (!felt) return
  const rect = felt.getBoundingClientRect()
  felt.style.setProperty('--tilt', ((e.clientX - rect.x) / rect.width - 0.5) * 8 + 'deg')
  felt.style.setProperty('--pitch', ((e.clientY - rect.y) / rect.height - 0.5) * 10 + 'deg')
})
document.addEventListener('pointerout', (e) => {
  const felt = e.target.closest('.orbit .felt')
  if (felt && !felt.contains(e.relatedTarget)) {
    felt.style.removeProperty('--tilt')
    felt.style.removeProperty('--pitch')
  }
})
document.addEventListener('click', async (e) => {
  const button = e.target.closest('button')
  if (!button) return
  clickSound()
  const a = button.dataset.action
  if (!a) return
  const [op, n] = a.split('-'),
    i = Number(n)
  const state = practice ? practice.view() : room
  switch (op) {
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
        `<p>Choisis un jeu ou crée ta variante. Dans le salon, copie le lien pour tes amis. Ils peuvent aussi saisir le code à six caractères.</p><p>Utilise le filtre « Avec robots » pour jouer seul. Les commandes changent selon le jeu. Au Kems et au Speed, sélectionne une carte de ta main puis touche une carte au centre. Les règles sont consultables à tout moment.</p><p>Les variantes sont enregistrées dans ce navigateur. Les salons sont temporaires. Après une coupure, tu as une minute pour revenir.</p>`,
      )
    case 'new':
      return choose(true)
    case 'create':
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
    case 'delete':
      return confirmAction('Supprimer ce jeu ?', esc(library[i].cfg.title), 'Supprimer', () => {
        library.splice(i, 1)
        save('games', library)
        home()
      })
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
      return show(esc(cfg.title), ruleBook(cfg))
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
        practice.restart()
        selected = []
        return renderPractice()
      }
      return send({ op })
    case 'bot':
    case 'remove':
      return send({ op, index: i })
    case 'card':
      selected = toggleCard(state, selected, i)
      displayPlay()
      return $(`[data-action="card-${i}"]`)?.focus({ preventScroll: true })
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
