import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { applyTheme } from './theme';

// Colours come from src/theme.ts; write them as CSS custom properties before the first render.
applyTheme();

// Ask the browser to keep IndexedDB even when storage runs low: tags live there until synced.
navigator.storage?.persist?.().catch(() => undefined);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
