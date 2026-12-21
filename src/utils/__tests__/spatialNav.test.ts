import { describe, it, expect } from 'vitest';
import { moveInGrid, keyToDir, isBackKey, mediaKeyAction } from '../spatialNav';

const rows = [1, 24, 8, 0, 5]; // bannière, 3 rangées, une rangée vide, une dernière

describe('moveInGrid', () => {
  it('gauche/droite restent dans la rangée et s’arrêtent aux bords', () => {
    expect(moveInGrid(rows, { row: 1, col: 3 }, 'right')).toEqual({ row: 1, col: 4 });
    expect(moveInGrid(rows, { row: 1, col: 0 }, 'left')).toEqual({ row: 1, col: 0 });
    expect(moveInGrid(rows, { row: 2, col: 7 }, 'right')).toEqual({ row: 2, col: 7 });
  });
  it('haut/bas gardent la colonne, bornée à la taille de la rangée visée', () => {
    expect(moveInGrid(rows, { row: 1, col: 15 }, 'down')).toEqual({ row: 2, col: 7 });
    expect(moveInGrid(rows, { row: 2, col: 4 }, 'up')).toEqual({ row: 1, col: 4 });
    expect(moveInGrid(rows, { row: 1, col: 9 }, 'up')).toEqual({ row: 0, col: 0 });
  });
  it('saute les rangées vides et ne sort pas de la grille', () => {
    expect(moveInGrid(rows, { row: 2, col: 2 }, 'down')).toEqual({ row: 4, col: 2 });
    expect(moveInGrid(rows, { row: 4, col: 2 }, 'down')).toEqual({ row: 4, col: 2 });
    expect(moveInGrid(rows, { row: 0, col: 0 }, 'up')).toEqual({ row: 0, col: 0 });
  });
});

describe('touches', () => {
  it('reconnaît les flèches et les touches retour des télécommandes', () => {
    expect(keyToDir('ArrowDown')).toBe('down');
    expect(keyToDir('Enter')).toBeNull();
    expect(isBackKey({ key: 'Escape' })).toBe(true);
    expect(isBackKey({ key: 'Unidentified', keyCode: 10009 })).toBe(true);
    expect(isBackKey({ key: 'a' })).toBe(false);
  });
});

describe('télécommandes : VIDAA / Hisense et autres', () => {
  it('reconnaît la touche Retour de VIDAA (Backspace, code 8)', () => {
    expect(isBackKey({ key: 'Backspace', keyCode: 8 })).toBe(true);
    expect(isBackKey({ key: 'Unidentified', keyCode: 8 })).toBe(true);
    expect(isBackKey({ key: 'XF86Back' })).toBe(true);
    expect(isBackKey({ key: 'Unidentified', keyCode: 461 })).toBe(true);
  });
  it('retombe sur le code de touche quand `key` est absent', () => {
    expect(keyToDir('Unidentified', 37)).toBe('left');
    expect(keyToDir('Unidentified', 38)).toBe('up');
    expect(keyToDir('Unidentified', 39)).toBe('right');
    expect(keyToDir('Unidentified', 40)).toBe('down');
    expect(keyToDir('Unidentified', 13)).toBeNull();
  });
  it('reconnaît lecture, pause, avance/retour rapide et chaînes', () => {
    expect(mediaKeyAction({ key: 'Unidentified', keyCode: 415 })).toBe('play');
    expect(mediaKeyAction({ key: 'Unidentified', keyCode: 19 })).toBe('pause');
    expect(mediaKeyAction({ key: 'MediaPlayPause' })).toBe('toggle');
    expect(mediaKeyAction({ key: 'Unidentified', keyCode: 417 })).toBe('seekForward');
    expect(mediaKeyAction({ key: 'Unidentified', keyCode: 412 })).toBe('seekBack');
    expect(mediaKeyAction({ key: 'Unidentified', keyCode: 427 })).toBe('channelUp');
    expect(mediaKeyAction({ key: 'ChannelDown' })).toBe('channelDown');
    expect(mediaKeyAction({ key: 'a', keyCode: 65 })).toBeNull();
  });
});
