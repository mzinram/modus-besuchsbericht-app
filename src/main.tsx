import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FluentProvider, createLightTheme, type BrandVariants } from '@fluentui/react-components';
import './index.css';
import App from './App';
import { AppStateProvider } from './AppState';

// Markenfarbe (Blau) – kann an das Modus-CI angepasst werden
const brand: BrandVariants = {
  10: '#020305', 20: '#111723', 30: '#16263D', 40: '#193253', 50: '#1B3F6A', 60: '#1B4C82',
  70: '#18599B', 80: '#1267B4', 90: '#0F6CBD', 100: '#2B7FD0', 110: '#4A8FD6', 120: '#64A0DD',
  130: '#7DB1E3', 140: '#96C2E9', 150: '#AFD3EF', 160: '#C8E3F5',
};
const theme = { ...createLightTheme(brand), borderRadiusMedium: '8px', borderRadiusLarge: '12px' };

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FluentProvider theme={theme} className="fluent-root">
      <AppStateProvider>
        <App />
      </AppStateProvider>
    </FluentProvider>
  </StrictMode>,
);
