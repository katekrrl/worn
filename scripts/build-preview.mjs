// Builds a hosted preview: the app (with sample data) inside a phone frame page.
// Output: dist-preview/index.html (frame) + app.html (the app) + its files.
import { execSync } from 'node:child_process';
import { cpSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';

const out = 'dist-preview';
rmSync(out, { recursive: true, force: true });
execSync('npx vite build --mode preview', { stdio: 'inherit' });
cpSync('preview/sample', `${out}/sample`, { recursive: true });
renameSync(`${out}/index.html`, `${out}/app.html`);
writeFileSync(`${out}/index.html`, readFileSync('preview/frame.html'));

// The app's fonts come from Google Fonts in the preview.
const fonts = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300&family=Jost:wght@300;400&display=swap">';
writeFileSync(`${out}/app.html`, readFileSync(`${out}/app.html`, 'utf8').replace('</head>', `  ${fonts}\n  </head>`));
