// Shared by the settings validator, the static file list and the player's mixer.
export const tracks = {
  'derniere-donne': 'Dernière donne · Jazz de bar',
  terrasse: 'Terrasse · Bossa nova',
  minuit: 'Minuit · Jazz feutré',
}
export const validTrack = (id) =>
  typeof id === 'string' && (id === 'playlist' || Object.hasOwn(tracks, id))
