export type Dir = 'left' | 'right' | 'up' | 'down';
export interface GridPos { row: number; col: number }

/** Convertit une touche de télécommande/clavier en direction (null si ce n'en est pas une).
 *  Certains navigateurs de télé n'envoient pas `key` (« Unidentified ») : on retombe alors sur le code de touche 37-40. */
export function keyToDir(key: string, keyCode?: number): Dir | null {
  switch (key) {
    case 'ArrowLeft': case 'Left': return 'left';
    case 'ArrowRight': case 'Right': return 'right';
    case 'ArrowUp': case 'Up': return 'up';
    case 'ArrowDown': case 'Down': return 'down';
    default: break;
  }
  switch (keyCode) {
    case 37: return 'left';
    case 38: return 'up';
    case 39: return 'right';
    case 40: return 'down';
    default: return null;
  }
}

/**
 * Touches « retour » des télécommandes : clavier (Échap), VIDAA/Hisense (Retour = Backspace, code 8, parfois 461),
 * Tizen (10009), webOS (461), Android TV (GoBack / BrowserBack).
 * Le retour arrière dans un champ de saisie reste une suppression : l'appelant l'ignore dans les champs.
 */
export function isBackKey(e: { key: string; keyCode?: number }): boolean {
  return e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'GoBack' || e.key === 'XF86Back'
    || e.key === 'Backspace' || e.keyCode === 8 || e.keyCode === 10009 || e.keyCode === 461;
}

export type MediaKeyAction = 'toggle' | 'play' | 'pause' | 'seekBack' | 'seekForward' | 'channelUp' | 'channelDown';

/** Touches multimédia et chaînes des télécommandes (VIDAA, Tizen, webOS, Android TV). */
/** Page haut / Page bas (clavier ou télécommande). */
export const isPageKey = (e: Pick<KeyboardEvent, 'key' | 'keyCode'>): boolean =>
  e.key === 'PageUp' || e.key === 'PageDown' || e.keyCode === 33 || e.keyCode === 34;

export function mediaKeyAction(e: { key: string; keyCode?: number }): MediaKeyAction | null {
  switch (e.key) {
    case 'MediaPlayPause': return 'toggle';
    case 'MediaPlay': return 'play';
    case 'MediaPause': return 'pause';
    case 'MediaRewind': return 'seekBack';
    case 'MediaFastForward': case 'MediaTrackNext': return 'seekForward';
    case 'ChannelUp': case 'PageUp': return 'channelUp';
    case 'ChannelDown': case 'PageDown': return 'channelDown';
    default: break;
  }
  switch (e.keyCode) {
    case 179: case 10252: return 'toggle';
    case 415: return 'play';
    case 19: return 'pause';
    case 412: return 'seekBack';
    case 417: return 'seekForward';
    case 427: case 33: return 'channelUp';
    case 428: case 34: return 'channelDown';
    default: return null;
  }
}

/**
 * Déplacement dans une grille de rangées de longueurs variables (bannière = 1 élément, puis rangées de cartes).
 * Gauche/droite restent dans la rangée ; haut/bas gardent la colonne, bornée à la taille de la rangée visée.
 * Renvoie la même position quand on est au bord (rien ne bouge).
 */
export function moveInGrid(rowLengths: readonly number[], pos: GridPos, dir: Dir): GridPos {
  const len = rowLengths[pos.row] ?? 0;
  if (len === 0) return pos;
  const col = Math.min(pos.col, len - 1);
  if (dir === 'left') return { row: pos.row, col: Math.max(0, col - 1) };
  if (dir === 'right') return { row: pos.row, col: Math.min(len - 1, col + 1) };
  const step = dir === 'up' ? -1 : 1;
  let row = pos.row + step;
  while (row >= 0 && row < rowLengths.length && (rowLengths[row] ?? 0) === 0) row += step;
  if (row < 0 || row >= rowLengths.length) return { row: pos.row, col };
  return { row, col: Math.min(col, (rowLengths[row] ?? 1) - 1) };
}
