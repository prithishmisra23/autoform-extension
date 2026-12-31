/* Build the Firefox package: dist/firefox/ — copy the extension with the
   Firefox manifest (background.scripts + gecko id instead of a service worker).
   Run: node scripts/build-firefox.js */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist', 'firefox');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    const from = path.join(src, name);
    const to = path.join(dest, name);
    if (fs.statSync(from).isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// manifest.json for Firefox
fs.copyFileSync(path.join(ROOT, 'manifest.firefox.json'), path.join(OUT, 'manifest.json'));
copyDir(path.join(ROOT, 'src'), path.join(OUT, 'src'));
copyDir(path.join(ROOT, 'icons'), path.join(OUT, 'icons'));
fs.copyFileSync(path.join(ROOT, 'README.md'), path.join(OUT, 'README.md'));
fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(OUT, 'LICENSE'));

console.log('Built dist/firefox (load it with about:debugging → This Firefox → Load Temporary Add-on, or zip it for addons.mozilla.org).');
