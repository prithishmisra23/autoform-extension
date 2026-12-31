# FormPilot

**Autofill any web form from one saved profile — and let AI answer the essay questions. You review the highlights, then submit yourself.**

Chrome Manifest V3 extension · no build step · no tracking · everything stays in your browser.

![FormPilot filling a form](docs/screenshot-fill.png)

## What it does

- **Finds the fields on any page** — inputs, textareas, selects, radio groups, checkboxes and contenteditable boxes, including inside iframes.
- **Understands what each field wants** from its `<label>`, `aria-label`, `aria-labelledby`, `placeholder`, `name`, `id`, `autocomplete` attribute, nearby label text and `<fieldset><legend>`.
- **Fills from your profile** with 28 rules (name, email, phone, address, city, state, PIN, country, date of birth, LinkedIn, GitHub, website, company, role, school, degree, major, graduation year, GPA, years of experience, salary, start date, bio, cover letter, gender).
- **Multiple profiles** — keep Work and Personal (or more) and switch which one fills; the popup shows the active one and can pin a different profile to one website ("Profile on this site").
- **Test mode** — one toggle fills the form with sample data instead of your real details (handy for testing a form).
- **Job application tracker** — press "Save to tracker" in the popup on a job page; the Applications page keeps company, role, link, applied date, **interview date and notes**, with statuses (Applied → Interview → Offer / Rejected), search, filters and CSV export. Interview date and notes can be edited right on each row.
- **Calendar links, no sign-in** — set an interview date and the row shows **Add to Google Calendar**, **Add to Outlook** and **Download .ics** (Apple Calendar / any other app). Each opens a pre-filled all-day event; nothing is stored on any server.
- **Follow-up reminders** — every application gets a follow-up date (applied date + 7 days by default, editable). A due row is marked "follow up now", the popup shows the count, and a browser notification reminds you once a day for applications still waiting for an answer.
- **Tracker summary in the popup** — applications, interviews, offers, due follow-ups and the next interview date at a glance.
- **Resume + cover letter files** — upload each once in options; on job forms FormPilot attaches them to the resume / CV and cover letter upload fields, including the hidden file inputs that sites put behind a "Choose file" button. A labeled field gets its own file; two unlabeled file inputs on a job form get the resume first, then the cover letter.
- **Learn what you typed** — type an answer by hand, press "Learn what I typed" in the panel, and the same field is filled automatically next time.
- **Regex rules** — write a keyword as `/roll\s*(no|number)/i` in Custom fields for power matching.
- **Works inside open shadow DOM** — forms rendered by modern web components are found too, not just plain HTML.
- **Import from resume** — paste resume text and AI pulls the profile fields out for you (needs AI on).
- **Reuses your saved answers** — write "Why do you want this role?" once, and FormPilot matches the question text next time.
- **Custom fields** — your own keyword → value pairs for anything the profile doesn't cover ("roll number" → your roll number).
- **Asks AI for the rest** (optional, your own OpenAI-compatible endpoint) — one batch for the fields left empty.
- **Shows a review panel** — a dot per value shows where it came from (profile, saved answer, keyword rule, AI), blue outline for profile values, amber for AI answers, with **Undo** to put everything back.
- **Skips the tutorial** — a one-page welcome screen on install with a "Skip" button; nothing to click through.
- **Works on multi-step forms** — with auto-fill on, new fields that appear on the next step are filled too.
- **Keyboard shortcut** — `Alt+Shift+F` fills the page; the toolbar badge shows how many fields the page has.
- **Per-site switch** — "Skip this site" in the popup turns FormPilot off for one website.
- **Never submits a form**, never touches password fields or hidden text inputs, and never changes a field that already has a value (unless you switch on *Overwrite*). The only files it ever attaches are the resume and cover letter you saved.

## Install (load unpacked)

1. Download this repo — **Code → Download ZIP**, or `git clone https://github.com/prithishmisra23/autoform.git`
2. Open `chrome://extensions` and turn on **Developer mode**
3. **Load unpacked** → pick the `autoform` folder (the one with `manifest.json`)
4. Click the FormPilot icon → **Edit profile →** → fill your details → **Save changes**
5. Open any form, click the icon, press **Fill this page**

Works in Chrome, Edge, Brave, Opera, Vivaldi, Arc and any Chromium browser with Manifest V3. A Firefox build is included too.

## Browsers and stores

| Browser | How to install | Store |
| --- | --- | --- |
| Chrome | `chrome://extensions` -> Load unpacked -> this folder | Chrome Web Store (developer account, one-time $5) |
| Edge | `edge://extensions` -> Load unpacked -> this folder | Microsoft Edge Add-ons - accepts the same zip, free |
| Brave | `brave://extensions` -> Load unpacked, or install from the Chrome Web Store | Chrome Web Store |
| Opera | `opera://extensions` -> Load unpacked, or install from the Chrome Web Store | Opera add-ons - accepts the same zip |
| Vivaldi / Arc | `vivaldi://extensions` -> Load unpacked, or Chrome Web Store | Chrome Web Store |
| Firefox 121+ | `about:debugging` -> This Firefox -> Load Temporary Add-on -> `dist/firefox/manifest.json` | addons.mozilla.org with the `dist/firefox` zip |
| Android | Chrome for Android has no extensions; Kiwi Browser / Firefox Android can load the same build | - |
| Safari | Needs Apple's converter on macOS (`xcrun safari-web-extension-converter`) - not built yet | - |

**Firefox build:** `npm run build:firefox` writes `dist/firefox/` - the same extension with `manifest.firefox.json` (background `scripts` instead of a service worker, plus a gecko id). `src/compat.js`, loaded first everywhere, points `chrome` at Firefox's promise-based `browser` API, so the rest of the code is unchanged. This build is **not tested in this repo's CI** - the tests run on Chrome/Chromium.

## Using it

| Action | How |
| --- | --- |
| Fill the current page | Toolbar icon → **Fill this page** |
| Fill + AI essays | Tick **Use AI for essay questions** in the popup |
| Fill from the right-click menu | Right-click the page → **FormPilot: fill this form** |
| Fill automatically on page load | Popup toggle **Auto-fill when a page loads** |
| Undo a fill | **Undo** in the panel on the page |
| Fill from the keyboard | `Alt+Shift+F` (change it at `chrome://extensions/shortcuts`) |
| Overwrite fields that already have text | Popup toggle **Overwrite fields that already have a value** |
| Turn FormPilot off for one website | Popup toggle **Skip this site** |
| Fill with sample data (testing) | Popup toggle **Test mode** |
| Use a different profile on one website | Popup **Profile on this site** dropdown |
| Save an answer you typed by hand | **Learn what I typed** in the page panel |
| Track a job application | Popup **+ Save to tracker**, then **Applications** |
| Put an interview in your calendar | Set the interview date on a row → **Add to Google Calendar** |
| Get a follow-up reminder | Follow-up date on a row (default applied + 7 days) → browser notification when due |
| Attach your resume / cover letter to a form | Upload them once in options → **Resume & cover letter files** |
| Edit profile / saved answers / custom fields / AI | **Edit profile →** in the popup |

![Popup](docs/screenshot-popup.png)

![Options page](docs/screenshot-options.png)

## AI setup (optional)

Options → **AI**:

- **Endpoint** — a chat-completions URL that accepts the OpenAI request shape, e.g. `https://api.openai.com/v1/chat/completions`
- **API key** — your provider key
- **Model** — the model name from your provider's dashboard

Press **Test AI connection** to check. The key stays in the background worker; the content script never sees it. With AI off, FormPilot only uses your profile and saved answers.

## How a field gets its value

1. `autocomplete` attribute → profile key (fastest, most reliable).
2. Otherwise the label text is normalised and matched against 28 ordered rules in `src/matcher.js`.
3. No profile value → your custom keyword rules (`fp_rules`) are checked, then your saved answers (`fp_custom`) by question similarity.
4. Still empty and AI is on → the remaining fields go to the AI in one batch, as JSON.
5. Each value is written with the native setter and an `input`/`change` event, so React and Vue forms see it.

A question sentence ("Why do you want this role?") can hit a short-field rule by accident, so essay-like fields only accept the two essay keys (`summary`, `coverLetter`) — everything else goes to your saved answers or the AI.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Save your profile, saved answers and settings in this browser. |
| `scripting`, `activeTab` | Count the fields on the page you clicked and fill it. |
| `contextMenus` | Right-click → "FormPilot: fill this form". |
| `commands` | The `Alt+Shift+F` keyboard shortcut. |
| `unlimitedStorage` | Keep your resume file in local storage without the 10 MB cap. |
| `alarms` | A daily check for applications whose follow-up date has come. |
| `notifications` | The "follow-up due" reminder for those applications. |
| `<all_urls>` | Forms exist on every website, so the content script runs everywhere. It only reads the page to find fields. |

## Privacy

- Profile, saved answers and settings live in `chrome.storage.local` — nothing is uploaded anywhere.
- The only outbound request is to the AI endpoint **you** configure, made by the background worker, and only when AI is on and you press Fill.
- No analytics, no telemetry, no keystroke logging, no password fields.

## Project layout

```
manifest.json            MV3 manifest (Chrome, Edge, Brave, Opera, Vivaldi)
manifest.firefox.json    MV3 manifest for Firefox (background scripts + gecko id)
scripts/build-firefox.js builds dist/firefox with the Firefox manifest
src/compat.js            cross-browser shim (no-op in Chromium, points chrome at browser in Firefox)
icons/                   16 / 48 / 128 px
src/
  matcher.js             field classification rules (hint -> profile key), saved-answer + keyword matching
  content.js             detection, filling, highlights, review panel, undo
  background.js          context menu + AI proxy (holds the API key)
  popup.html/.css/.js    toolbar popup
  options.html/.css/.js  profiles, saved answers, custom fields, resume import, AI, behaviour, backup
  welcome.html/.css/.js  one-page welcome shown on install (skippable)
  apps.js                job application tracker logic (pure functions)
  tracker.html/.css/.js  the Applications page (list, statuses, filters, CSV)
test/
  matcher.test.js        unit tests for the matcher (no dependencies)
  apps.test.js           unit tests for the tracker logic (no dependencies)
  manifest.test.js       checks both manifests and every file they point at
  e2e.js                 real-Chrome test of the content script (puppeteer-core)
  fixture.html           the 23-field test form
docs/                    screenshots, privacy policy, Chrome Web Store listing text
```

## Development

```bash
npm test          # matcher unit tests, no dependencies
npm i             # installs puppeteer-core for the e2e test
CHROME_PATH=/path/to/chrome npm run test:e2e
```

After changing code, reload the extension at `chrome://extensions` (↻ on the card) and reload the page you are testing.

## Known limits

- A form rendered entirely inside a **closed shadow root** cannot be read (open shadow roots are handled).
- Cross-origin iframes are handled (the content script runs in all frames); a frame the browser blocks from extensions is not.
- AI answers are best guesses — check the amber-outlined fields before submitting.
- The Firefox build (`dist/firefox`) is provided but not tested here.
- Safari and Chrome-for-Android are not supported.

## License

MIT © 2026 Prithish Misra
