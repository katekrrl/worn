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
  import('virtual:pwa-register').then(({ registerSW }) => {
    // When a new version takes over, reload once so the phone runs the latest app.
    let reloaded = false;
    navigator.serviceWorker?.addEventListener('controllerchange', () => {
      if (reloaded) return;
      reloaded = true;
      location.reload();
    });
    registerSW({
      immediate: true,
      onRegisteredSW(_url, reg) {
        if (!reg) return;
        // Look for a new version whenever the app comes back to the front, and hourly while it stays open.
        const check = () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        };
        document.addEventListener('visibilitychange', check);
        setInterval(check, 60 * 60 * 1000);
      },
    });
  });
  render();
}
