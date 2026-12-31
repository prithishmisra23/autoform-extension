/* Manifest checks — no dependencies. Run: node test/manifest.test.js */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let failures = 0;

function check(name, cond) {
  if (!cond) { failures++; console.log('  FAIL ' + name); }
  else console.log('  ok   ' + name);
}

function readJson(p) { return JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')); }
function exists(p) { return fs.existsSync(path.join(ROOT, p)); }

const pkg = readJson('package.json');
const chrome = readJson('manifest.json');
const firefox = readJson('manifest.firefox.json');

for (const [label, m] of [['chrome', chrome], ['firefox', firefox]]) {
  check(label + ': manifest_version 3', m.manifest_version === 3);
  check(label + ': version matches package.json', m.version === pkg.version);
  check(label + ': name and description set', !!m.name && !!m.description);
  check(label + ': permissions', ['storage', 'scripting', 'activeTab', 'contextMenus', 'unlimitedStorage', 'alarms', 'notifications'].every((p) => m.permissions.includes(p)));
  check(label + ': host_permissions <all_urls>', m.host_permissions.includes('<all_urls>'));
  check(label + ': icons exist', ['16', '48', '128'].every((k) => exists(m.icons[k])));
  check(label + ': popup exists', exists(m.action.default_popup));
  check(label + ': options page exists', exists(m.options_page));
  check(label + ': command fill-page', !!(m.commands && m.commands['fill-page']));
  const js = m.content_scripts[0].js;
  check(label + ': content scripts load compat.js first', js[0] === 'src/compat.js');
  check(label + ': content scripts load matcher + content', js.includes('src/matcher.js') && js.includes('src/content.js'));
  check(label + ': content scripts exist', js.every(exists));
  check(label + ': content script on all urls, all frames', m.content_scripts[0].matches.includes('<all_urls>') && m.content_scripts[0].all_frames === true);
  check(label + ': pages load compat.js', ['src/popup.html', 'src/options.html', 'src/tracker.html', 'src/welcome.html']
    .every((p) => fs.readFileSync(path.join(ROOT, p), 'utf8').includes('src="compat.js"')));
}

check('chrome: background service worker', !!chrome.background.service_worker && exists(chrome.background.service_worker));
check('chrome: no browser_specific_settings', !chrome.browser_specific_settings);

check('firefox: background.scripts (no service_worker)', Array.isArray(firefox.background.scripts) && !firefox.background.service_worker);
check('firefox: background scripts exist', firefox.background.scripts.every(exists));
check('firefox: compat.js before background.js', firefox.background.scripts[0] === 'src/compat.js');
check('firefox: gecko id', !!(firefox.browser_specific_settings && firefox.browser_specific_settings.gecko.id));
check('firefox: min version', firefox.browser_specific_settings.gecko.strict_min_version >= '121.0');

console.log(failures === 0 ? 'ALL MANIFEST CHECKS PASSED' : failures + ' FAILURES');
process.exit(failures ? 1 : 0);
