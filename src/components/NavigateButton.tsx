import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, SplitButton, type MenuButtonProps } from '@fluentui/react-components';
import { NavigationRegular } from '@fluentui/react-icons';
import type { Account } from '../domain/types';
import { navAppLabels, startNavigation, type NavApp } from '../lib/geo';

const PREF_KEY = 'bb.navApp';

/**
 * Navigations-Button wie in Field Service: Klick startet die bevorzugte Navigations-App,
 * über das Menü kann eine andere App gewählt werden (wird gemerkt).
 */
export function NavigateButton({ account, compact }: { account: Account; compact?: boolean }) {
  const preferred = (localStorage.getItem(PREF_KEY) as NavApp | null) ?? 'system';
  const go = (app: NavApp) => {
    localStorage.setItem(PREF_KEY, app);
    startNavigation(account, app);
  };

  if (compact) {
    return (
      <Button appearance="subtle" icon={<NavigationRegular />} aria-label="Navigation starten" onClick={(e) => { e.stopPropagation(); go(preferred); }} />
    );
  }

  return (
    <Menu positioning="below-end">
      <MenuTrigger disableButtonEnhancement>
        {(triggerProps: MenuButtonProps) => (
          <SplitButton
            appearance="primary"
            icon={<NavigationRegular />}
            menuButton={triggerProps}
            primaryActionButton={{ onClick: () => go(preferred) }}
          >
            Navigieren
          </SplitButton>
        )}
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {(Object.keys(navAppLabels) as NavApp[]).map((app) => (
            <MenuItem key={app} onClick={() => go(app)}>
              {navAppLabels[app]}{app === preferred ? ' ✓' : ''}
            </MenuItem>
          ))}
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}
