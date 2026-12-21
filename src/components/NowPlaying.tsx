import { useState } from 'react';
import type { JSX } from 'react';
import { CalendarClock, X } from 'lucide-react';
import { formatClock, formatRemaining, minutesLeft, useNowNext, useNowSec, useUpcoming } from '../lib/epg.ts';

/** Une ligne « à l'antenne » : titre du programme en cours et barre d'avancement. Rien si la chaîne n'a pas de guide. */
export function NowLine({ name, className = '' }: { name: string; className?: string }): JSX.Element | null {
  const { current, progress } = useNowNext(name);
  if (!current) return null;
  return (
    <span className={`epg-now ${className}`.trim()}>
      <span className="epg-now-title">{current[2]}</span>
      <span className="epg-bar" aria-hidden="true">
        <span className="epg-bar-fill" style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }} />
      </span>
    </span>
  );
}

/** Bandeau du lecteur : maintenant / ensuite, et la suite du programme dans un panneau (accessible à la télécommande). */
export function ProgramBar({ name }: { name: string }): JSX.Element | null {
  const { current, next } = useNowNext(name);
  const [open, setOpen] = useState(false);
  const list = useUpcoming(name, 8);
  const nowSec = useNowSec();
  if (!current && !next) return null;
  return (
    <div className="epg-bar-wrap">
      <button
        type="button"
        className="epg-pill"
        onClick={() => { setOpen((v) => !v); }}
        aria-expanded={open}
        aria-label={open ? 'Fermer le guide des programmes' : 'Ouvrir le guide des programmes'}
      >
        <CalendarClock size={14} aria-hidden="true" />
        <span className="epg-pill-text">
          {current ? (
            <>
              <strong>{current[2]}</strong>
              <span className="epg-pill-sub">{formatClock(current[0])}–{formatClock(current[1])} · reste {formatRemaining(minutesLeft(current, nowSec))}</span>
            </>
          ) : (
            <strong>Ensuite : {next?.[2]}</strong>
          )}
        </span>
      </button>
      {open && (
        <div className="epg-panel" role="region" aria-label="Guide des programmes">
          <div className="epg-panel-head">
            <span>Programme</span>
            <button type="button" className="epg-close" onClick={() => { setOpen(false); }} aria-label="Fermer le guide"><X size={14} /></button>
          </div>
          <ul className="epg-list">
            {list.map((p, i) => (
              <li key={`${p[0]}-${i}`} className={p[0] <= nowSec ? 'is-now' : ''}>
                <span className="epg-time">{formatClock(p[0])}</span>
                <span className="epg-title">{p[2]}</span>
                {p[0] <= nowSec && <span className="epg-live">En cours</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
