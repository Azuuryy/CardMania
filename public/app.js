import { limit, required, format, available } from './teams.js'
import { glyph, ordered } from './desk.js'
import { logo, icon, hero, tile, avatar, colors } from './art.js'
import { presets, items, upgrade, blank } from './games.js'
import { disputeText, consequence } from './rulemap.js'
import { nextReaction } from './engine.js'
import { canBot } from './rules.js'
import { studio } from './studio.js'
import { ruleBook, toggleCard, sandbox, styles, disputeExample } from './table.js'
import { esc, btn, appended } from './html.js'
import { mount } from './scene/scene.js'
import { mountLobby } from './scene/lobby.js'
import { motion } from './scene/motion.js'
import { tracks, validTrack } from './music.js'
import { setAudio, clickSound, cardSound } from './scene/effects.js'
import { pack, unpack, freeTitle, fileName } from './gamefile.js'
import { importForm, bindImport } from './importer.js'

// Keep the old browser keys as a fallback and import them once on this origin.
function cachedSettings() {
  const values = {}
  for (const key of [
    'profile',
    'sound',
    'music',
    'musicTrack',
    'musicVolume',
    'effectsVolume',
    'tableTheme',
    'motion',
    'motionNotice',
    'handOrder',
  ]) {
    try {
      const raw = localStorage.getItem(key)
      if (raw === null) continue
      const value = ['profile', 'sound', 'music', 'musicVolume', 'effectsVolume'].includes(key)
        ? JSON.parse(raw)
        : raw
      if (key === 'profile') {
        if (
          typeof value?.name !== 'string' ||
          !value.name.trim() ||
          value.name.length > 18 ||
          !Number.isInteger(value.avatar) ||
          value.avatar < 0 ||
          value.avatar >= colors.length
        )
          continue
        values.profile = { name: value.name, avatar: value.avatar }
      } else if (key === 'motionNotice') values.motionNotice = true
      else if ((key === 'sound' || key === 'music') && typeof value === 'boolean') values[key] = value
      else if (
        ['musicVolume', 'effectsVolume'].includes(key) &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= 100
      )
        values[key] = value
      else if (key === 'musicTrack' && validTrack(value)) values.musicTrack = value
      else if (key === 'tableTheme' && Object.hasOwn(styles, value)) values.tableTheme = value
      else if (key === 'motion' && ['system', 'full', 'reduced'].includes(value)) values.motion = value
      else if (key === 'handOrder' && ['', 'rank', 'suit'].includes(value)) values.handOrder = value
    } catch {
      // One corrupt local preference must not prevent the rest from loading.
    }
  }
  return values
}

function cacheSettings(patch) {
  for (const [key, value] of Object.entries(patch)) {
    try {
      localStorage.setItem(
        key,
        key === 'motionNotice' ? '1' : typeof value === 'string' ? value : JSON.stringify(value),
      )
    } catch {
      // SQLite can still save the change when local storage is full.
    }
  }
}

let writes = Promise.resolve()
function saveSettings(patch) {
  if (!Object.keys(patch).length) return
  Object.assign(preferences, patch)
  cacheSettings(patch)
  // Only retry unsent fields, so a stale tab cannot replace unrelated preferences.
  const entries = Object.entries(patch)
  try {
    for (const [key, value] of entries) localStorage.setItem('pending:' + key, JSON.stringify(value))
  } catch {}
  writes = writes.then(async () => {
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
        keepalive: true,
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) return
      for (const [key, value] of entries) {
        if (localStorage.getItem('pending:' + key) === JSON.stringify(value))
          localStorage.removeItem('pending:' + key)
      }
    } catch {
      // A later visit retries the cached changes.
    }
  })
}

const preferences = cachedSettings()
try {
  const res = await fetch('/api/settings', { signal: AbortSignal.timeout(2000) })
  if (res.ok) {
    const remote = await res.json()
    const unsent = {}
    for (const [key, value] of Object.entries(preferences)) {
      if (
        !Object.hasOwn(remote, key) ||
        localStorage.getItem('pending:' + key) === JSON.stringify(value)
      )
        unsent[key] = value
    }
    Object.assign(preferences, remote, unsent)
    cacheSettings(preferences)
    saveSettings(unsent)
  }
} catch {
  // The game is also playable with just the local cache.
}
motion.set(preferences.motion ?? 'system')
let ordering = preferences.handOrder || ''
let style = preferences.tableTheme || 'club',
  practice = null,
  robotTimer = null,
  reactionTimer = null,
  armed = false,
  returnEditor = null
if (!Object.hasOwn(styles, style)) style = 'club'
const params = new URLSearchParams(location.search)
const prototype = params.get('proto')

const $ = (s) => document.querySelector(s)
const modal = $('dialog')
const read = (key, fallback) => JSON.parse(localStorage.getItem(key) || 'null') ?? fallback
// Another tab may write too: a game is known by its id, never by its place. Older entries had none.
const readGames = () =>
  read('games', []).map(({ id, key, cfg }, i) => ({ id: id || 'old-' + i, key, cfg: upgrade(key, cfg) }))
const save = (key, v) => localStorage.setItem(key, JSON.stringify(v))
let profile = preferences.profile ?? {
  name: 'Joueur' + Math.floor(100 + Math.random() * 900),
  avatar: 1,
}
let mix = {
  sound: preferences.sound ?? true,
  music: preferences.music ?? true,
  musicTrack: validTrack(preferences.musicTrack) ? preferences.musicTrack : 'playlist',
  effectsVolume: preferences.effectsVolume ?? 75,
  musicVolume: preferences.musicVolume ?? 30,
}
let scene = null,
  lobby = null,
  heard = [],
  unread = 0,
  library = readGames(),
  saved = false
let room = null,
  ws,
  selected = [],
  reconnect,
  toastTimer,
  draft = '',
  pending = false
setAudio(mix)
const invite = params.get('salon')
const fields = (f) => Object.fromEntries(new FormData(f))
const tool = (action, symbol, title) =>
  btn(action, icon(symbol), 'tool', `title="${title}" aria-label="${title}"`)
const submit = (label, cls = 'primary') => `<button class="${cls}" type="submit">${label}</button>`
const nameInput = () =>
  `<label>Pseudo<input name="name" maxlength="18" value="${esc(profile.name)}" required pattern=".*\\S.*"></label>`
let undo = null
function toast(message, back, label = 'Annuler') {
  const notice = $('#toast') || Object.assign(document.createElement('div'), { id: 'toast' })
  notice.setAttribute('role', 'status')
  ;(modal.open ? modal : document.body).append(notice)
  notice.textContent = message
  undo = back
  if (back) notice.insertAdjacentHTML('beforeend', btn('undo', label))
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (notice.textContent = ''), back ? 8000 : 3500)
}
// The list only changes once the browser has really stored it.
function storeGames(change) {
  const next = change(readGames())
  try {
    save('games', next)
  } catch {
    toast('Enregistrement impossible. Exporte le jeu pour ne pas le perdre.')
    return false
  }
  library = next
  return true
}
// Updates the game known by `id`, or adds a new one. Returns what was stored, or null.
function keepGame({ key, cfg }, id) {
  let kept
  const stored = storeGames((list) => {
    const i = list.findIndex((g) => g.id === id)
    if (i >= 0) return list.with(i, (kept = { id, key, cfg }))
    const title = freeTitle(
      cfg.title,
      list.map((g) => g.cfg.title),
    )
    const fresh = Array.from(crypto.getRandomValues(new Uint32Array(2)), (x) => x.toString(36)).join('')
    kept = { id: fresh, key, cfg: { ...cfg, title } }
    return [...list, kept]
  })
  return stored ? kept : null
}
// Returns what puts the game back, or null.
function dropGame(id) {
  const i = library.findIndex((g) => g.id === id),
    game = library[i]
  if (!storeGames((list) => list.filter((g) => g.id !== id))) return null
  return () => storeGames((list) => list.toSpliced(i, 0, game))
}
addEventListener('storage', (e) => {
  if (e.key !== 'games') return
  library = readGames()
  if (saved && !room && !practice) home()
})
function download(game) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([pack(game)], { type: 'application/json' }))
  link.download = fileName(game.cfg.title)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
const versionOf = (title) => title.slice(0, 26) + ' (ma version)'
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
    const kept = keepGame(game)
    if (!kept) return
    onGame()
    toast('« ' + kept.cfg.title + ' » ajouté à Mes jeux.')
  })
}
function show(title, html, form, look = '') {
  modal.onkeydown = modal.oncancel = null
  modal.className = look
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
function showPreferences() {
  const initial = { ...mix, tableTheme: style, motion: motion.mode }
  const channel = (name, label, volume) => `<div class="audio-pref">
    <label><input type="checkbox" name="${name === 'sound' ? 'sounds' : name}" ${mix[name] ? 'checked' : ''}>${label}</label>
    <div><input type="range" min="0" max="100" step="1" name="${volume}" aria-label="Volume · ${label}" value="${mix[volume]}"><output>${mix[volume]} %</output></div>
  </div>`
  const readMix = (data) => ({
    sound: !!data.sounds,
    music: !!data.music,
    musicTrack: data.musicTrack,
    effectsVolume: +data.effectsVolume,
    musicVolume: +data.musicVolume,
  })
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
    <fieldset class="audio-settings"><legend>Audio</legend>
     ${channel('sound', 'Effets sonores', 'effectsVolume')}
     ${channel('music', 'Musique', 'musicVolume')}
     <label>Musique des menus et des parties
      <select name="musicTrack">
        <option value="playlist">Tous les morceaux à la suite</option>
        ${Object.entries(tracks)
          .map(([id, title]) => `<option value="${id}" ${mix.musicTrack === id ? 'selected' : ''}>${esc(title)}</option>`)
          .join('')}
      </select>
     </label>
     <small>Choisis un morceau pour l’écouter en boucle.</small>
    </fieldset>
    ${submit('Appliquer')}
   </form>`,
    (data) => {
      const { theme, movement } = data
      if (!Object.hasOwn(styles, theme)) return
      style = theme
      mix = readMix(data)
      setAudio(mix)
      motion.set(movement)
      $('.notice')?.remove()
      const changes = { ...mix, tableTheme: style, motion: motion.mode }
      for (const key of Object.keys(changes)) if (initial[key] === changes[key]) delete changes[key]
      saveSettings(changes)
      if (practice?.fixture) history.replaceState(null, '', '/?proto=' + style)
      modal.close()
      paintTable()
      $('header [data-action=settings]')?.focus({ preventScroll: true })
    },
  )
  const form = modal.querySelector('.preferences')
  form.querySelector('.audio-settings').oninput = ({ target }) => {
    if (target.type === 'range') {
      target.nextElementSibling.textContent = target.value + ' %'
      if (+target.value) target.closest('.audio-pref').querySelector('[type=checkbox]').checked = true
    }
    setAudio(readMix(fields(form)))
    if (target.name === 'effectsVolume' || target.name === 'sounds') cardSound('up')
  }
  modal.addEventListener('close', () => setAudio(mix), { once: true })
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
  const options = Object.entries(presets).map(([key, cfg]) => ({ key, cfg }))
  if (edit) options.splice(4, 0, { key: 'libre', cfg: blank })
  else options.push(...library)
  const why = (cfg) =>
    edit
      ? ''
      : limit(cfg) < room.players.length
        ? `${limit(cfg)} joueurs au plus`
        : !canBot(cfg) && room.players.some((p) => p.bot)
          ? 'Se joue sans robot'
          : ''
  const current = ({ key, cfg }) => !edit && key === room.key && cfg.title === room.cfg.title
  const shelf = (from, to) =>
    '<div class="shelf">' +
    options
      .slice(from, to)
      .map(({ key, cfg }, i) =>
        btn(
          'pick-' + (from + i),
          `<span class="art ${key}">${tile(key)}</span><span class="about"><strong>${esc(cfg.title)}</strong><small>${why(cfg) || meta(cfg)}</small></span>`,
          'choice',
          (why(cfg) ? 'disabled ' : '') + (current(options[from + i]) ? 'aria-current="true"' : ''),
        ),
      )
      .join('') +
    '</div>'
  const models = edit ? options.length : Object.keys(presets).length
  show(
    edit ? 'Choisir un modèle' : 'Choisir un jeu',
    edit
      ? '<p>Adapte les cartes et les règles, puis enregistre ta version. Le modèle reste intact.</p>' +
          shelf(0, models)
      : `<div class="row"><h3>Mes jeux</h3>${btn('import', icon('enter') + 'Importer', 'soft')}</div>
        ${library.length ? shelf(models) : '<p>Tes jeux enregistrés ou importés apparaissent ici.</p>'}
        <h3>Modèles</h3>${shelf(0, models)}`,
    null,
    'picker',
  )
  modal.querySelectorAll('.choice').forEach((el) => {
    const { key, cfg } = options[el.dataset.action.split('-')[1]]
    el.onclick = () => {
      if (edit) editor(key, { ...cfg, title: cfg === blank ? 'Nouveau jeu' : versionOf(cfg.title) })
      else send({ op: 'config', key, cfg })
    }
  })
}
function updateProfile(name, index = profile.avatar) {
  profile = { name: name.trim(), avatar: Number(index) }
  saveSettings({ profile })
  header()
}
function create(key, cfg, from) {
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
  modal.querySelector('[data-action=custom]').onclick = () => editor(key, cfg, from)
}
function join(code = '') {
  show(
    'Rejoindre un salon',
    `<form><label>Code du salon<input name="code" class="code" placeholder="ABC123" required minlength="6" maxlength="6" autocomplete="off" autofocus value="${esc(code.slice(0, 6))}"></label>
    ${nameInput()}<label>Participer en tant que<select name="role"><option value="player">Joueur</option><option value="watch">Spectateur</option></select></label>
    <small>Si la table est complète ou la partie déjà lancée, tu rejoindras en spectateur.</small>
    ${submit(icon('enter') + 'Rejoindre')}</form>`,
    ({ name, code, role }) => {
      updateProfile(name)
      send({ op: 'join', code: code.trim().toUpperCase(), watch: role === 'watch', ...profile })
    },
  )
}
const sameRoom = () => {
  const code = room?.code
  return () => room?.code === code
}
// `from` tells where the draft comes from: its place in Mes jeux and its last saved state.
function editor(key, cfg, from = {}) {
  const here = sameRoom()
  const reopen = (draft) => here() && editor(key, draft.cfg, draft)
  const remember = (draft) => {
    if (practice) returnEditor = () => reopen(draft)
  }
  studio(modal, cfg, {
    ...from,
    model: presets[key],
    toast,
    remember,
    play(next, place) {
      if (room) return send({ op: 'config', key, cfg: next })
      clearTimeout(robotTimer)
      practice = null
      returnEditor = null
      selected = []
      history.replaceState(null, '', '/')
      home()
      create(key, next, place)
    },
    save(next, id) {
      const title = !id && next.title === presets[key]?.title ? versionOf(next.title) : next.title
      const kept = keepGame({ key, cfg: { ...next, title } }, id)
      if (kept && !room) saved = true
      return kept
    },
    trial: room
      ? null
      : (next, draft) => {
          beginPractice(key, next, false)
          remember(draft)
        },
    exit(draft) {
      modal.close()
      if (!room && !practice) home()
      if (draft) toast('Atelier fermé sans enregistrer.', () => reopen(draft), 'Reprendre')
    },
    exportGame(next) {
      download({ key, cfg: next })
      toast('Fichier exporté.')
    },
    copyGame: (next) => copyGame({ key, cfg: next }),
    importGame(draft) {
      const back = () => reopen(draft)
      modal.addEventListener('close', back, { once: true })
      openImport(() => {
        modal.removeEventListener('close', back)
        back()
      })
    },
    forget(id, back) {
      const restore = dropGame(id)
      if (!restore) return false
      toast('Jeu supprimé de Mes jeux.', () => restore() && back(id))
      return true
    },
  })
}

function beginPractice(key = 'prisme', cfg = presets.prisme, fixture = true, trial) {
  ordering = preferences.handOrder || ''
  clearTimeout(robotTimer)
  if (fixture) returnEditor = null
  try {
    practice = sandbox(cfg, key, fixture)
    if (trial) disputeExample(practice.r, trial === 'justifiee')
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
// The room and the round share one page: only the middle changes, never the conversation.
function openPage() {
  const fresh = Object.assign(document.createElement('section'), { id: 'play' })
  if ($('.table-page'))
    return $('#play') ? $('#play').replaceWith(fresh) : $('.table-page').prepend(fresh)
  $('main').innerHTML = `<div class="table-page">
    <section id="play"></section>
    <aside id="panel" class="panel" aria-label="Activité et discussion" hidden>
      <div class="row"><h3>Activité</h3>${tool('panel', 'close', 'Fermer le panneau')}</div>
      <div class="feed" aria-live="polite"></div>
      ${
        practice
          ? ''
          : `<h3>Discussion</h3><div class="chat" aria-live="polite"></div>
      <form id="chat"><input id="msg" aria-label="Message" maxlength="180" required placeholder="Écrire un message…" autocomplete="off" value="${esc(draft)}"><button class="tool send" aria-label="Envoyer le message">${icon('send')}</button></form>
      <div class="audience" tabindex="-1" hidden></div><div class="panel-end"></div>`
      }
    </aside></div>`
  document.body.classList.add('at-table')
  heard = room?.chat || []
  unread = 0
  if (!practice) bindChat()
  paintTable()
}
function openTable() {
  if (scene) return
  const from = lobby?.leave()
  lobby = null
  openPage()
  if (
    motion.mode === 'system' &&
    motion.systemReduced &&
    !preferences.motionNotice &&
    !localStorage.getItem('motionNotice')
  )
    $('.table-page').insertAdjacentHTML(
      'beforeend',
      `<div class="notice" role="region" aria-label="Animations"><p>Ton système réduit les animations.</p>${btn('motion-full', 'Activer dans le jeu', 'main')}${btn('motion-system', 'Laisser ainsi')}</div>`,
    )
  $('#play').className = 'scene'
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
  return from
}
// Everybody slides from the lobby seat to the seat of the round.
function glide(from) {
  if (!from || !motion.full) return
  room.players.forEach((p, i) => {
    const node = $(`.chair[data-seat="${i}"] .portrait`),
      was = from(p),
      now = node?.getBoundingClientRect()
    if (!was || !now?.width) return
    const x = was.x + was.width / 2 - now.x - now.width / 2,
      y = was.y + was.height / 2 - now.y - now.height / 2
    node.animate(
      [
        { transform: `translate(${x}px, ${y}px) scale(${was.width / now.width})` },
        { transform: 'none' },
      ],
      {
        duration: 520,
        easing: 'cubic-bezier(0.3, 1.2, 0.4, 1)',
      },
    )
  })
}
function closeScene() {
  clearTimeout(reactionTimer)
  armed = false
  closeTable()
  scene?.destroy()
  scene = null
  $('.notice')?.remove()
}
function leaveTable() {
  closeScene()
  lobby?.leave()
  lobby = null
  $('main').replaceChildren()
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
  const prompt = $('.table-page .notice')
  if (prompt) prompt.hidden = !!(view.notices?.length || view.debt || view.inspection)
  const order = ordered(view.hand, orderFor(view)).map((c) => c.id)
  const mode = Array.isArray(ordering) ? '' : ordering
  if (fresh || view.stage !== 'play' || view.phase !== 'playing') armed = false
  scene.update({ ...view, armed }, { selected, order, mode, fresh })
  sharePick(view)
}
// The others see a card rise while we choose. An older server does not announce `picked`.
let pickShown = '',
  pickTimer
function sharePick(view) {
  clearTimeout(pickTimer)
  if (practice || view.me < 0 || !view.players.some((p) => p.picked !== undefined)) return
  const live = view.phase === 'playing' && (!view.cfg.turns || view.turn === view.me)
  const ids = live ? [...selected] : []
  const key = ids.length ? view.revision + ':' + ids : ''
  if (key === pickShown) return
  pickTimer = setTimeout(() => {
    if (!room || ws.readyState !== WebSocket.OPEN) return
    pickShown = key
    ws.send(JSON.stringify({ op: 'pick', ids, revision: view.revision }))
  }, 70)
}
const panelOpen = () => !$('#panel')?.hidden
function tableHeader(title, middle, end) {
  const news = practice ? 0 : unread
  const audience = practice ? 0 : room?.spectators?.length
  write(
    $('header'),
    `<div class="table-bar"><div class="where">${middle}<h2>${title}</h2></div><div class="end">${audience ? btn('audience', glyph('eye') + audience, 'watch-count', 'aria-controls="panel" aria-label="Spectateurs (' + audience + ')" title="Voir les spectateurs"') : ''}${end}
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
    esc(practice.r.cfg.title),
    tool('stop', 'back', 'Accueil'),
    tool('restart', 'redo', practice.fixture ? 'Réinitialiser' : 'Redistribuer') +
      tool('book', 'help', 'Règles') +
      tool('work', 'edit', 'Atelier'),
  )
const roomHeader = () =>
  tableHeader(
    room.phase === 'lobby'
      ? 'Salon' + (room.cfg ? `<span class="title"> · ${esc(room.cfg.title)}</span>` : '')
      : esc(room.cfg.title),
    btn(
      'exit',
      icon('back') + '<span>Quitter</span>',
      'tool leave',
      'aria-label="Quitter" title="Quitter"',
    ),
    room.phase === 'lobby'
      ? btn(
          'copy',
          '<b>' + room.code + '</b>' + icon('copy') + '<span>Inviter</span>',
          'code invite',
          'aria-label="Copier le lien du salon ' + room.code + '"',
        )
      : btn('copy', 'Salon <b>' + room.code + '</b>' + icon('copy'), 'code') +
          tool('rules', 'help', 'Règles'),
  )
function renderPractice(fresh = false) {
  clearTimeout(robotTimer)
  clearTimeout(reactionTimer)
  const table = practice
  const wake = nextReaction(table.r, table.view().me)
  if (wake)
    reactionTimer = setTimeout(() => {
      if (practice !== table) return
      wake.fire()
      renderPractice()
    }, wake.delay)
  const view = practice.view(),
    { phase, turn, cfg } = view
  openTable()
  practiceHeader()
  write($('#panel .feed'), feed(view.log))
  displayPlay(fresh)
  if (phase === 'playing' && turn !== view.me && cfg.turns) {
    robotTimer = setTimeout(
      () => {
        if (!practice) return
        try {
          practice.robot()
          armed = false
          renderPractice()
        } catch (e) {
          toast(e.message)
        }
      },
      view.notices.some((n) => !n.said && !n.until) ? 3000 : view.trace?.length ? 1350 : 1000,
    )
  }
}
function practiceMove(move) {
  try {
    practice.move(move)
    if (move.action !== 'report') selected = []
    renderPractice()
  } catch (e) {
    toast(e.message)
    displayPlay()
  }
}
function drawPanel() {
  const { log, chat, code, phase, spectators = [] } = room
  const audience = $('.audience')
  audience.hidden = !spectators.length
  write(audience, '<b>Spectateurs (' + spectators.length + ')</b> · ' + spectators.map(esc).join(', '))
  unread = panelOpen() ? 0 : unread + appended(heard, chat).length
  heard = chat
  roomHeader()
  write($('#panel .feed'), feed(log))
  const box = $('#panel .chat')
  const text =
    chat
      .map((m) => `<p><b>${esc(m.name)}${m.watching ? ' · spectateur' : ''}</b> ${esc(m.text)}</p>`)
      .join('') || '<p>Aucun message.</p>'
  if (box.written !== text) {
    write(box, text)
    box.scrollTop = box.scrollHeight
  }
  write(
    $('.panel-end'),
    btn('copy', 'Inviter · ' + code + icon('copy'), 'soft') +
      (isHost() && phase === 'playing' ? btn('reset', 'Retour au salon', 'soft') : ''),
  )
}
function renderTable(fresh, presenceOnly = false) {
  const from = openTable()
  drawPanel()
  // Chat and connection changes carry the same revision as the last move.
  if (presenceOnly) {
    const prompt = $('.table-page .notice')
    if (prompt) prompt.hidden = !!(room.notices?.length || room.debt || room.inspection)
    scene.refreshSeats(room)
  } else displayPlay(fresh)
  glide(from)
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
function clearRoom() {
  sessionStorage.removeItem('seat')
  history.replaceState(null, '', '/')
  draft = ''
  selected = []
  room = null
  pending = false
  modal.close()
  home()
}
function connect() {
  clearTimeout(reconnect)
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws')
  ws.onopen = () => {
    pickShown = ''
    syncConnection()
    const session = JSON.parse(sessionStorage.getItem('seat') || 'null')
    if (session) send({ op: 'resume', ...session })
  }
  ws.onclose = (event) => {
    if (event.code === 4001) {
      clearRoom()
      toast('Le dernier joueur a quitté le salon.')
    }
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
      clearRoom()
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
      // Somebody else's news must not close the workshop while its game is on its way.
      const settled =
        pending &&
        room &&
        room.revision !== next.revision &&
        (JSON.stringify(next.cfg) !== JSON.stringify(room.cfg) || JSON.stringify(next.cfg) === pending)
      if (!room || room.phase !== next.phase || settled) {
        modal.close()
        pending = false
        selected = []
      }
      if (next.phase === 'playing' && next.turn === next.me && room?.turn !== next.turn) clickSound(true)
      if (!room) history.replaceState(null, '', '/?salon=' + next.code)
      const same = room?.revision === next.revision
      if (next.phase === 'playing' && room?.phase !== 'playing') ordering = preferences.handOrder || ''
      // A report or timeout can advance the revision during another
      // player's selection without changing the move they are preparing.
      const noticeOnly =
        room?.notices?.length &&
        next.phase === 'playing' &&
        room.turn === next.turn &&
        room.debt?.id === next.debt?.id &&
        room.pile.at(-1)?.id === next.pile.at(-1)?.id &&
        JSON.stringify(room.notices) !== JSON.stringify(next.notices) &&
        room.hand.length === next.hand.length &&
        selected.every((id) => next.hand.some((c) => c.id === id))
      room = next
      if (!same && !noticeOnly) {
        armed = false
        selected =
          next.phase === 'playing' && !next.cfg.turns && next.cfg.phases?.length
            ? selected.filter((id) => next.hand.some((c) => c.id === id))
            : []
      }
      if (same && scene && next.phase !== 'lobby') renderTable(false, true)
      else renderRoom(fresh)
    }
  }
}
function send(msg) {
  if (ws.readyState !== WebSocket.OPEN) {
    if (room) lobby?.update(room)
    return toast('Connexion au serveur en cours. Réessaie dans un instant.')
  }
  if (msg.op === 'config') pending = JSON.stringify(msg.cfg)
  ws.send(JSON.stringify({ ...msg, revision: room?.revision }))
}
function act(action, extra = {}) {
  const view = practice ? practice.view() : room
  const move = { action, ...extra }
  if (action === 'play') {
    if (armed && view.hand.length - extra.ids.length === view.cfg.announcement?.count) move.armed = true
    if (view.debt) move.reaction = view.debt.id
  }
  if (action !== 'report') armed = false
  return practice ? practiceMove(move) : send({ op: 'act', ...move })
}
const isHost = () => room.players[room.me]?.host
document.addEventListener('change', ({ target: el }) => {
  if (room?.phase !== 'lobby') return
  if (el.id !== 'team-mode') return
  // The choice of the moment never erases what the rules allow.
  const teamFormats = room.cfg.teamFormats || Object.keys(available(room.cfg))
  send({ op: 'config', key: room.key, cfg: { ...room.cfg, teamFormats, teamFormat: el.value } })
})
function renderRoom(fresh = false) {
  if (room.phase !== 'lobby') return renderTable(fresh)
  if (!lobby) {
    closeScene()
    openPage()
    lobby = mountLobby($('#play'))
  }
  drawPanel()
  lobby.update(room)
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
  if (!button.closest('.scene')) clickSound()
  const a = button.dataset.action
  if (!a) return
  const [op, n] = a.split('-'),
    i = Number(n)
  const state = practice ? practice.view() : room
  switch (op) {
    case 'audience':
      if (!panelOpen()) togglePanel()
      return $('.audience')?.focus()
    case 'panel':
      return togglePanel()
    case 'motion':
      motion.set(n)
      saveSettings({ motionNotice: true, motion: motion.mode })
      return $('.notice').remove()
    case 'fullscreen':
      return expandTable()
    case 'collapse':
      return closeTable()
    case 'move':
      return act('move', { command: n, slot: Number(a.split('-')[2]), ids: selected })
    case 'compare':
      return beginPractice()
    case 'arm':
      armed = !armed
      return displayPlay()
    case 'finish':
      return act('finish')
    case 'report':
    case 'pay':
      return act(op, { reaction: i })
    case 'dispute': {
      const debt = state.debt
      if (!debt?.dispute || debt.id !== i || debt.target !== state.me) return
      const { dispute, value, total } = debt
      return confirmAction(
        'Contester le dernier +' + value + ' ?',
        (total > value ? 'Cumul de ' + total + ' cartes. Seul le dernier ajout est contesté.<br><br>' : '') +
          'Est-ce que ' +
          esc(state.players[debt.actor].name) +
          ' avait ' +
          esc(disputeText(state.cfg, dispute, debt)) +
          ' avant la pose ?' +
          '<br><br><b>Si oui</b> · ' +
          esc(consequence(dispute.success, value, total)) +
          '<br><br><b>Sinon</b> · ' +
          esc(consequence(dispute.failure, value, total)),
        'Confirmer la contestation',
        () => {
          const latest = practice ? practice.view() : room
          // A report may update the table while the same penalty is still open.
          if (latest?.debt?.id !== i || latest.debt.target !== latest.me || latest.code !== state.code)
            return toast('Cette contestation a expiré.')
          act('dispute', { reaction: i })
        },
      )
    }
    case 'challenge': {
      const current = state.notices.find((n) => n.id === i)
      if (!current?.said || current.id !== i) return
      const revision = state.revision
      return confirmAction(
        'Confirmer le signalement ?',
        esc(state.players[current.seat].name) +
          ' a déjà annoncé. Tu risques de piocher ' +
          state.cfg.announcement.falsePenalty +
          ' carte(s).',
        'Signaler quand même',
        () => {
          const latest = practice ? practice.view() : room
          if (!latest?.notices.some((n) => n.id === i) || revision !== latest.revision)
            return toast('Ce signalement a expiré.')
          act('report', { reaction: i, confirmed: true })
        },
      )
    }
    case 'shoe':
      return state.debt ? act('pay', { reaction: state.debt.id }) : act('draw')
    case 'settings':
      return showPreferences()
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
        `<p>Crée un salon et copie le lien pour tes amis. L’hôte peut choisir ou changer le jeu tant que la partie n’a pas commencé. Ils peuvent aussi saisir le code à six caractères. Une partie en cours se rejoint en spectateur. À la fin, un joueur peut ramener tout le monde au salon avec le même lien. Les spectateurs peuvent alors prendre une place libre.</p><p>Utilise le filtre « Avec robots » pour jouer seul. Les commandes changent selon le jeu. Glisse une carte pour ranger ta main ou dépose-la sur la table pour jouer. Si elle est sélectionnée, les autres cartes sélectionnées la suivent. Au Kems et au Speed, vise une carte au centre. Tu peux aussi cliquer puis utiliser les boutons.</p><p>Dans le salon, clique sur une place libre pour t’y asseoir ou, si tu es l’hôte, pour ajouter un robot. L’hôte clique sur un joueur pour le déplacer ou le retirer. Dans « Règles », choisis les formats d’équipes dans « Autour de la table » et la visibilité des mains dans « Règles de table ».</p><p>Dans l’atelier, clique sur le titre en haut pour renommer le jeu. « Cartes » montre le paquet : tape une valeur puis Entrée pour l’ajouter, glisse sa case pour changer sa force, clique sur une couleur pour changer son nom ou sa teinte. « Carte action » crée une carte avec son effet et son pictogramme. « Partie » montre la table au début de la manche et « Contrats » les points et les enchères.</p><p>« Enregistrer » garde le jeu dans « Mes jeux », sur ce navigateur. Exporte-le en fichier ou en texte pour le donner à quelqu’un ou le retrouver ailleurs. Les salons sont temporaires. Après une coupure, tu as une minute pour revenir.</p>`,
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
      return create(games()[i].key, games()[i].cfg, { id: games()[i].id })
    case 'edit':
      return editor(library[i].key, library[i].cfg, { id: library[i].id })
    case 'delete': {
      const { id, cfg } = library[i]
      const restore = dropGame(id)
      if (!restore) return
      home()
      return toast('« ' + cfg.title + ' » supprimé.', () => {
        if (restore() && saved && !room) home()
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
        if (room) return choose(false)
        modal.close()
        home()
      })
    case 'keep': {
      const kept = keepGame(room)
      return kept && toast('« ' + kept.cfg.title + ' » ajouté à Mes jeux.')
    }
    case 'share':
      return download(room)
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
      if (isHost() && phase === 'lobby')
        return editor(key, cfg, {
          id: library.find((g) => JSON.stringify(g.cfg) === JSON.stringify(cfg))?.id,
        })
      return show(
        esc(cfg.title),
        ruleBook(cfg) +
          btn('keep', icon('save') + 'Garder ce jeu', 'soft') +
          btn('share', 'Exporter', 'soft'),
      )
    }
    case 'exit':
      return confirmAction(
        'Quitter le salon ?',
        room.phase === 'playing' && room.me >= 0
          ? 'La manche prendra fin pour tout le monde.'
          : 'Tu quitteras cette table.',
        'Quitter',
        () => send({ op: 'leave' }),
      )
    case 'watch': {
      if (!isHost()) return send({ op })
      const next = room.players.find((p) => !p.host && !p.bot && p.online)
      if (!next) return toast('Un autre joueur doit reprendre le salon.')
      const revision = room.revision
      return confirmAction(
        'Passer en spectateur ?',
        esc(next.name) + ' devient l’hôte. Tu pourras reprendre une place libre dans le salon.',
        'Passer en spectateur',
        () => {
          if (revision !== room.revision) return toast('Le salon a changé. Réessaie.')
          send({ op, successor: room.players.indexOf(next) })
        },
      )
    }
    case 'sit':
      return send({ op, team: n == null ? undefined : i })
    case 'back':
      return send({ op })
    case 'reset':
      return confirmAction(
        'Retour au salon ?',
        'La manche et les mises seront effacées.',
        'Retour au salon',
        () => send({ op: 'lobby' }),
      )
    case 'start':
      if (practice) {
        ordering = preferences.handOrder || ''
        practice.restart()
        selected = []
        return renderPractice(true)
      }
      return send({ op })
    case 'mix':
    case 'remove':
      return send({ op, index: i })
    case 'bot':
      return send(n ? { op, team: i } : { op })
    case 'team': {
      const [, index, team, swap] = a.split('-').map(Number)
      return send({ op, index, team, swap })
    }
    case 'sort':
      cardSound('slide')
      ordering = ordering === n ? '' : n
      saveSettings({ handOrder: ordering })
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
    case 'pass':
      if (state.cfg.pass === 'forfeit' || state.cfg.pass === 'hand') {
        const ff = state.cfg.pass === 'forfeit'
        return confirmAction(
          ff ? 'Déclarer forfait ?' : 'Se coucher ?',
          ff
            ? 'La manche prendra fin et les adversaires gagneront.'
            : 'Tu ne joueras plus avant la prochaine distribution.',
          ff ? 'Déclarer forfait' : 'Se coucher',
          () => act('pass'),
        )
      }
      return act('pass')
    case 'collect':
    case 'draw':
    case 'trick':
      return act(op)
  }
})
home()
connect()
if (!sessionStorage.getItem('seat')) {
  if (invite) join(invite)
  else if (params.get('exemple') === 'reactions') {
    try {
      const { key, cfg } = unpack(await (await fetch('/reactions.json')).text())
      if (!room && !modal.open) {
        const trial = params.get('contestation')
        if (['justifiee', 'refusee'].includes(trial)) beginPractice(key, cfg, false, trial)
        else if (params.has('jouer')) beginPractice(key, cfg, false)
        else editor(key, cfg)
      }
    } catch {
      toast('Exemple indisponible sur ce serveur.')
    }
  } else if (Object.hasOwn(styles, prototype)) {
    style = prototype
    beginPractice()
    if (params.has('atelier'))
      editor(practice.r.key, { ...practice.r.cfg, title: versionOf(practice.r.cfg.title) })
  }
}
