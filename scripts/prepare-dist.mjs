import fs from 'node:fs';
import path from 'node:path';

fs.mkdirSync('dist/src', { recursive: true });
fs.copyFileSync('index.html', 'dist/index.html');
fs.cpSync('src/assets', 'dist/src/assets', { recursive: true, force: true });

const htmlPath = path.resolve('dist/index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
html = html.replace(
  '<script type="module" src="/src/main.tsx"></script>',
  '<link rel="stylesheet" href="/styles.css"><script type="module" src="/assets/main.js"></script>'
);
fs.writeFileSync(htmlPath, html);
