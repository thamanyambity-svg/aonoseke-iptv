import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { useRef } from 'react';
import type { JSX } from 'react';
import { useMediaRemote } from '../useMediaRemote';
import type { MediaRemoteOptions } from '../useMediaRemote';

function Harness({ opts }: { opts?: MediaRemoteOptions | undefined }): JSX.Element {
  const ref = useRef<HTMLVideoElement>(null);
  useMediaRemote(() => ref.current, opts);
  return <div><video ref={ref} data-testid="v" /><button>ok</button><input aria-label="champ" /></div>;
}
const setup = (opts?: MediaRemoteOptions) => {
  const { container, getByLabelText } = render(<Harness opts={opts} />);
  const v = container.querySelector('video') as HTMLVideoElement;
  const play = vi.fn().mockResolvedValue(undefined);
  const pause = vi.fn();
  v.play = play;
  v.pause = pause;
  Object.defineProperty(v, 'paused', { value: true, configurable: true });
  Object.defineProperty(v, 'duration', { value: 600, configurable: true });
  v.currentTime = 100;
  return { v, play, pause, button: container.querySelector('button') as HTMLElement, input: getByLabelText('champ') };
};

describe('useMediaRemote', () => {
  it('touche Lecture (415) lance, Pause (19) met en pause', () => {
    const { play, pause } = setup();
    fireEvent.keyDown(window, { key: 'Unidentified', keyCode: 415 });
    expect(play).toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Unidentified', keyCode: 19 });
    expect(pause).toHaveBeenCalled();
  });
  it('ignore la télécommande quand le lecteur n’est pas au premier plan', () => {
    const { play, pause } = setup({ enabled: false });
    fireEvent.keyDown(window, { key: 'Unidentified', keyCode: 415 });
    fireEvent.keyDown(window, { key: 'Unidentified', keyCode: 19 });
    expect(play).not.toHaveBeenCalled();
    expect(pause).not.toHaveBeenCalled();
  });
  it('direct : l’avance rapide ne saute pas dans la vidéo', () => {
    const { v } = setup();
    fireEvent.keyDown(window, { key: 'Unidentified', keyCode: 417 });
    expect(v.currentTime).toBe(100);
  });
  it('films : avance/retour rapide et flèches font ±10 s', () => {
    const { v } = setup({ seek: true, arrowsSeek: true });
    fireEvent.keyDown(window, { key: 'Unidentified', keyCode: 417 });
    expect(v.currentTime).toBe(110);
    fireEvent.keyDown(window, { key: 'ArrowLeft', keyCode: 37 });
    expect(v.currentTime).toBe(100);
  });
  it('OK met en pause sans bouton focalisé, mais pas sur un bouton ni dans un champ', () => {
    const { play, button, input } = setup({ enterToggles: true });
    fireEvent.keyDown(button, { key: 'Enter', keyCode: 13 });
    expect(play).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
    expect(play).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'Enter', keyCode: 13 });
    expect(play).toHaveBeenCalled();
  });
});
