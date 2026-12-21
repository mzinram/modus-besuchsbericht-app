import { useEffect, useRef, useState } from 'react';
import { LocationArrowRegular, ChevronDownRegular, CheckmarkRegular } from '@fluentui/react-icons';
import type { Account } from '../domain/types';
import { navAppLabels, startNavigation, type NavApp } from '../lib/geo';
import { Button } from './ui';

const PREF_KEY = 'bb.navApp';

/**
 * Navigations-Button wie in Field Service: Klick startet die bevorzugte Navigations-App,
 * über den Pfeil kann eine andere App gewählt werden (wird gemerkt).
 */
export function NavigateButton({ account, compact, variant = 'primary' }: { account: Account; compact?: boolean; variant?: 'primary' | 'secondary' }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [preferred, setPreferred] = useState<NavApp>(() => (localStorage.getItem(PREF_KEY) as NavApp | null) ?? 'system');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const go = (app: NavApp) => {
    localStorage.setItem(PREF_KEY, app);
    setPreferred(app);
    setOpen(false);
    startNavigation(account, app);
  };

  if (compact) {
    return (
      <Button size="sm" variant="ghost" icon={<LocationArrowRegular />} aria-label={`Navigation zu ${account.name}`} onClick={(e) => { e.stopPropagation(); go(preferred); }} />
    );
  }

  return (
    <div className="split" ref={ref}>
      <Button variant={variant} icon={<LocationArrowRegular />} onClick={() => go(preferred)}>Navigieren</Button>
      <Button variant={variant} icon={<ChevronDownRegular />} aria-label="Navigations-App wählen" aria-expanded={open} onClick={() => {
        // Menü nach oben öffnen, wenn unten nicht genug Platz ist (z. B. Karte, Fußleiste)
        const r = ref.current?.getBoundingClientRect();
        setUp(!!r && window.innerHeight - r.bottom < 280);
        setOpen((o) => !o);
      }} />
      {open && (
        <div className={up ? 'menu up' : 'menu'} role="menu">
          {(Object.keys(navAppLabels) as NavApp[]).map((app) => (
            <button key={app} role="menuitem" type="button" onClick={() => go(app)}>
              <span>{navAppLabels[app]}</span>
              {app === preferred && <CheckmarkRegular />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
