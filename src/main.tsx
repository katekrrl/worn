import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/300-italic.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/jost/300.css';
import '@fontsource/jost/400.css';
import './styles.css';
import { App } from './App';

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

if (import.meta.env.MODE === 'preview') {
  // Hosted preview: no service worker, storage may be in memory, sample data.
  import('./preview').then(async ({ ensureStorage, seedSample }) => {
    await ensureStorage();
    render();
    seedSample().catch((e) => console.error('sample data', e));
  });
} else {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));
  render();
}
