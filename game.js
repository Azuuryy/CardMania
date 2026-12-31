import { check } from './public/engine.js'
import { presets } from './public/games.js'
import { validate } from './public/rules.js'
export * from './public/engine.js'

// The key selects artwork only. Rules and the deck are supplied as data.
export function settings(key, input) {
  check(typeof key === 'string' && Object.hasOwn(presets, key), 'Modèle inconnu.')
  return validate(structuredClone(input ?? presets[key]))
}
