/* End-to-end test: inject src/matcher.js + src/content.js into a real Chrome page
   (with a stubbed chrome.* API) and check detection, filling, the review panel, undo
   and the AI path.

   Needs: node 18+, `npm i puppeteer-core`, and a Chrome/Chromium binary.
   Run:   CHROME_PATH=/path/to/chrome node test/e2e.js
   (CHROME_PATH defaults to /usr/local/bin/chromium, then google-chrome on PATH.) */

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, 'fixture.html');
const SRC = path.join(__dirname, '..', 'src');
const PORT = 8765;

const PROFILE = {
  fullName: 'Prithish Misra', firstName: 'Prithish', lastName: 'Misra',
  email: 'prithish@example.com', phone: '9876543210',
  address: '12 MG Road', city: 'Chennai', state: 'Tamil Nadu', zip: '600001', country: 'India',
  dob: '2005-04-12', gender: 'Male',
  linkedin: 'https://linkedin.com/in/prithish', github: 'https://github.com/prithish', website: 'https://codecapitalcoffee.com',
  company: 'None', jobTitle: 'Student', yearsExperience: '1',
  school: 'SRM Institute of Science and Technology', degree: 'B.Tech', major: 'Computer Science',
  gradYear: '2029', gpa: '9.1', salary: '50000', startDate: '2027-06-01',
  summary: 'Second-year B.Tech student who builds small web apps.', coverLetter: 'Dear team, I build things.'
};
const CUSTOM = [{ question: 'How did you hear about us?', answer: 'LinkedIn' }];
const RULES = [{ keyword: 'roll number', value: 'RA2311003010001' }];
const RESUME = { name: 'Prithish_Misra_Resume.pdf', type: 'application/pdf', size: 1200, data: 'data:application/pdf;base64,JVBERi0xLjQKJcOkw7zDtsOfCg==' };
const COVER = { name: 'Prithish_Misra_Cover_Letter.pdf', type: 'application/pdf', size: 900, data: 'data:application/pdf;base64,JVBERi0xLjQKJcOkw7zDtsOfCg==' };

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      fs.readFile(ROOT, (e, buf) => {
        if (e) { res.writeHead(404); res.end('nf'); return; }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(buf);
      });
    });
    srv.listen(PORT, '127.0.0.1', () => resolve(srv));
  });
}

async function prep(page, store, aiOn) {
  await page.evaluateOnNewDocument((store, hasAi) => {
    window.__fpStore = store;
    window.chrome = {
      storage: { local: { get: () => Promise.resolve(window.__fpStore), set: () => Promise.resolve() } },
      runtime: {
        onMessage: { addListener: () => {} },
        sendMessage: (msg) => {
          if (!hasAi) return Promise.resolve({ ok: false, error: 'AI disabled' });
          const data = {};
          (msg.payload.fields || []).forEach((f) => { data[String(f.i)] = 'AI answer for field ' + f.i; });
          return Promise.resolve({ ok: true, data });
        }
      }
    };
  }, store, aiOn);
}

function readValues(page) {
  return page.evaluate(() => {
    const v = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
    return {
      fn: v('fn'), ln: v('ln'), em: v('em'), ph: v('ph'), ad: v('ad'), ct: v('ct'), st: v('st'), zp: v('zp'),
      co: v('co'), db: v('db'), li: v('li'), un: v('un'), dg: v('dg'), mj: v('mj'), gy: v('gy'), gp: v('gp'),
      ye: v('ye'), sl: v('sl'), sm: v('sm'), why: v('why'), hear: v('hear'), rn: v('rn'),
      resumeName: (document.getElementById('resume').files[0] || {}).name || '',
      coverName: (document.getElementById('cover').files[0] || {}).name || '',
      shgh: (document.getElementById('shadow-host').shadowRoot.getElementById('shgh') || {}).value || '',
      shco: (document.getElementById('shadow-host').shadowRoot.getElementById('shco') || {}).value || '',
      agree: document.getElementById('agree').checked, pw: v('pw'),
      gender: Array.from(document.querySelectorAll('input[name=gender]')).filter((r) => r.checked).map((r) => r.value).join(',')
    };
  });
}

(async () => {
  let puppeteer;
  try {
    puppeteer = require('puppeteer-core');
  } catch (e) {
    console.log('SKIP: puppeteer-core is not installed. Run: npm i puppeteer-core');
    process.exit(0);
  }
  const executablePath = process.env.CHROME_PATH || '/usr/local/bin/chromium';
  if (!fs.existsSync(executablePath)) {
    console.log('SKIP: no Chrome binary at ' + executablePath + '. Set CHROME_PATH.');
    process.exit(0);
  }

  const server = await startServer();
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  });

  let failures = 0;
  const check = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) { failures++; console.log('  FAIL ' + name + ' -> got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want)); }
    else console.log('  ok   ' + name);
  };

  try {
    /* ---- A: profile fill, no AI ---- */
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await prep(page, {
      fp_profile: PROFILE, fp_custom: CUSTOM, fp_rules: RULES, fp_resume: RESUME, fp_coverletter: COVER,
      fp_ai: { enabled: false }, fp_prefs: { autoFill: false, useAI: true, overwrite: false, tickConsent: false }
    }, false);
    await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'load' });
    await page.addScriptTag({ path: path.join(SRC, 'matcher.js') });
    await page.addScriptTag({ path: path.join(SRC, 'content.js') });

    const res = await page.evaluate(() => window.__formpilot.fill({ useAI: false }));
    console.log('A: fill summary ' + JSON.stringify({ filled: res.filled, total: res.total, skipped: res.skipped }));
    const vals = await readValues(page);

    check('first name', vals.fn, 'Prithish');
    check('last name (placeholder only)', vals.ln, 'Misra');
    check('email', vals.em, 'prithish@example.com');
    check('phone', vals.ph, '9876543210');
    check('address', vals.ad, '12 MG Road');
    check('city stays prefilled (skipped)', vals.ct, 'Mumbai');
    check('state', vals.st, 'Tamil Nadu');
    check('zip', vals.zp, '600001');
    check('country select', vals.co, 'IN');
    check('dob date input', vals.db, '2005-04-12');
    check('linkedin', vals.li, 'https://linkedin.com/in/prithish');
    check('university', vals.un, 'SRM Institute of Science and Technology');
    check('degree', vals.dg, 'B.Tech');
    check('major', vals.mj, 'Computer Science');
    check('graduation year', vals.gy, '2029');
    check('cgpa', vals.gp, '9.1');
    check('years of experience', vals.ye, '1');
    check('salary', vals.sl, '50000');
    check('summary textarea', vals.sm, PROFILE.summary);
    check('radio gender', vals.gender, 'male');
    check('saved answer', vals.hear, 'LinkedIn');
    check('custom keyword rule', vals.rn, 'RA2311003010001');
    check('resume attached to the file input', vals.resumeName, 'Prithish_Misra_Resume.pdf');
    check('cover letter attached to its file input', vals.coverName, 'Prithish_Misra_Cover_Letter.pdf');
    check('shadow DOM field: github', vals.shgh, 'https://github.com/prithish');
    check('shadow DOM field: company', vals.shco, 'None');
    check('essay left empty without AI', vals.why, '');
    check('consent checkbox NOT ticked', vals.agree, false);
    check('password untouched', vals.pw, '');
    check('form not submitted', await page.evaluate(() => !!window.__submitted), false);

    const panel = await page.evaluate(() => {
      const host = document.getElementById('formpilot-root');
      if (!host) return null;
      const sr = host.shadowRoot;
      return { hidden: sr.querySelector('.fp-panel').hidden, badge: sr.querySelector('.fp-badge').textContent, rows: sr.querySelectorAll('.fp-list li').length };
    });
    console.log('A: panel ' + JSON.stringify(panel));
    check('panel visible', panel && panel.hidden, false);
    check('highlights present', await page.evaluate(() => document.querySelectorAll('.fp-filled').length) > 10, true);
    check('no page errors', errs, []);

    const info = await page.evaluate(() => window.__formpilot.info());
    check('page info: company from hostname', info.company, '127.0.0.1');
    check('page info: role from h1', info.role, 'Apply for the internship');
    check('page info: url', /^http:\/\/127\.0\.0\.1:8765\//.test(info.url), true);

    await page.evaluate(() => document.getElementById('formpilot-root').shadowRoot.querySelector('.fp-undo').click());
    const after = await page.evaluate(() => ({
      fn: document.getElementById('fn').value,
      ct: document.getElementById('ct').value,
      co: document.getElementById('co').value,
      radio: Array.from(document.querySelectorAll('input[name=gender]')).some((r) => r.checked),
      hl: document.querySelectorAll('.fp-filled, .fp-filled-ai').length,
      resume: (document.getElementById('resume').files[0] || {}).name || '',
      cover: (document.getElementById('cover').files[0] || {}).name || ''
    }));
    check('undo clears first name', after.fn, '');
    check('undo clears the resume file', after.resume, '');
    check('undo clears the cover letter file', after.cover, '');
    check('undo keeps prefilled city', after.ct, 'Mumbai');
    check('undo clears select', after.co, '');
    check('undo unchecks radio', after.radio, false);
    check('undo clears highlights', after.hl, 0);
    await page.close();

    /* ---- B: AI fills the leftover essay ---- */
    const page2 = await browser.newPage();
    const errs2 = [];
    page2.on('pageerror', (e) => errs2.push(e.message));
    await prep(page2, {
      fp_profile: PROFILE, fp_custom: CUSTOM, fp_rules: RULES,
      fp_ai: { enabled: true }, fp_prefs: { autoFill: false, useAI: true, overwrite: false, tickConsent: false }
    }, true);
    await page2.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'load' });
    await page2.addScriptTag({ path: path.join(SRC, 'matcher.js') });
    await page2.addScriptTag({ path: path.join(SRC, 'content.js') });
    await page2.evaluate(() => window.__formpilot.fill({ useAI: true }));
    const v2 = await readValues(page2);
    check('AI filled the essay', /^AI answer for field \d+$/.test(v2.why), true);
    check('AI amber highlight exists', await page2.evaluate(() => document.querySelectorAll('.fp-filled-ai').length) >= 1, true);
    check('profile field still correct', v2.fn, 'Prithish');
    check('no page errors (AI run)', errs2, []);
    /* ---- D: the active profile is the one that fills ---- */
    const page4 = await browser.newPage();
    await prep(page4, {
      fp_profiles: [
        { id: 'work', name: 'Work', data: { firstName: 'Prithish', lastName: 'Misra', email: 'work@example.com', company: 'Acme' } },
        { id: 'personal', name: 'Personal', data: { firstName: 'Prithish', lastName: 'Misra', email: 'home@example.com', company: 'Home' } }
      ],
      fp_active: 'personal',
      fp_custom: CUSTOM, fp_rules: RULES,
      fp_ai: { enabled: false }, fp_prefs: { autoFill: false, useAI: true, overwrite: false, tickConsent: false }
    }, false);
    await page4.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'load' });
    await page4.addScriptTag({ path: path.join(SRC, 'matcher.js') });
    await page4.addScriptTag({ path: path.join(SRC, 'content.js') });
    await page4.evaluate(() => window.__formpilot.fill({ useAI: false }));
    const v4 = await readValues(page4);
    check('active profile fills (email)', v4.em, 'home@example.com');
    check('active profile fills (company)', v4.shco, 'Home');
    await page4.close();

    /* ---- E: test mode fills sample data, not the real profile ---- */
    const page5 = await browser.newPage();
    await prep(page5, {
      fp_profile: PROFILE, fp_custom: CUSTOM, fp_rules: RULES,
      fp_ai: { enabled: false },
      fp_prefs: { autoFill: false, useAI: true, overwrite: false, tickConsent: false, testMode: true }
    }, false);
    await page5.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'load' });
    await page5.addScriptTag({ path: path.join(SRC, 'matcher.js') });
    await page5.addScriptTag({ path: path.join(SRC, 'content.js') });
    await page5.evaluate(() => window.__formpilot.fill({ useAI: false }));
    const v5 = await readValues(page5);
    check('test mode: first name is sample data', v5.fn, 'Test');
    check('test mode: email is sample data', /@example\.com$/.test(v5.em), true);
    check('test mode: real email not used', v5.em !== PROFILE.email, true);
    await page5.close();

    /* ---- F: per-site profile overrides the active one ---- */
    const page6 = await browser.newPage();
    await prep(page6, {
      fp_profiles: [
        { id: 'work', name: 'Work', data: { firstName: 'Prithish', email: 'work@example.com', company: 'Acme' } },
        { id: 'personal', name: 'Personal', data: { firstName: 'Prithish', email: 'home@example.com', company: 'Home' } }
      ],
      fp_active: 'personal',
      fp_custom: CUSTOM, fp_rules: RULES,
      fp_ai: { enabled: false },
      fp_prefs: { autoFill: false, useAI: true, overwrite: false, tickConsent: false, siteProfiles: { '127.0.0.1': 'work' } }
    }, false);
    await page6.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'load' });
    await page6.addScriptTag({ path: path.join(SRC, 'matcher.js') });
    await page6.addScriptTag({ path: path.join(SRC, 'content.js') });
    await page6.evaluate(() => window.__formpilot.fill({ useAI: false }));
    const v6 = await readValues(page6);
    check('per-site profile wins (email)', v6.em, 'work@example.com');
    await page6.close();

    /* ---- G: learn what the user typed by hand ---- */
    const page7 = await browser.newPage();
    await prep(page7, {
      fp_profile: PROFILE, fp_custom: CUSTOM, fp_rules: RULES,
      fp_ai: { enabled: false }, fp_prefs: { autoFill: false, useAI: true, overwrite: false, tickConsent: false }
    }, false);
    await page7.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'load' });
    await page7.addScriptTag({ path: path.join(SRC, 'matcher.js') });
    await page7.addScriptTag({ path: path.join(SRC, 'content.js') });
    await page7.evaluate(() => window.__formpilot.fill({ useAI: false }));
    await page7.evaluate(() => {
      const el = document.getElementById('why');
      el.value = 'I want to build things that help people.';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const learned = await page7.evaluate(() => window.__formpilot.learn());
    check('learn picks up the hand-typed answer', learned.added >= 1, true);
    await page7.close();

    /* ---- C: the site is switched off ---- */
    const page3 = await browser.newPage();
    await prep(page3, {
      fp_profile: PROFILE, fp_custom: CUSTOM, fp_rules: RULES,
      fp_ai: { enabled: false },
      fp_prefs: { autoFill: false, useAI: true, overwrite: false, tickConsent: false, disabledSites: ['127.0.0.1'] }
    }, false);
    await page3.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'load' });
    await page3.addScriptTag({ path: path.join(SRC, 'matcher.js') });
    await page3.addScriptTag({ path: path.join(SRC, 'content.js') });
    const res3 = await page3.evaluate(() => window.__formpilot.fill({ useAI: false }));
    const v3 = await readValues(page3);
    check('disabled site: fill refuses', res3.disabled, true);
    check('disabled site: nothing filled', v3.fn, '');
    await page3.close();
  } catch (e) {
    console.error('TEST ERROR: ' + ((e && e.stack) || e));
    failures++;
  } finally {
    await browser.close();
    server.close();
    console.log(failures === 0 ? '\nALL E2E TESTS PASSED' : '\n' + failures + ' FAILURES');
    process.exit(failures ? 1 : 0);
  }
})();
