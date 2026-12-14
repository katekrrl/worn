/** Tiny hash router: #/path?query. Hash routing keeps the app working from any folder. */
import { useEffect, useState } from 'react';

export type Route = { path: string; parts: string[]; query: URLSearchParams };

function parse(): Route {
  const raw = location.hash.replace(/^#/, '') || '/today';
  const [path, qs = ''] = raw.split('?');
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(qs) };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => {
      setRoute(parse());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function go(to: string, opts: { replace?: boolean } = {}) {
  const hash = '#' + to;
  if (opts.replace) location.replace(hash);
  else location.hash = hash;
}

export function back(fallback = '/today') {
  if (history.length > 1) history.back();
  else go(fallback, { replace: true });
}
