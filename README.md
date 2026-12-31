# FormPilot — autofill any form

A Chrome (Manifest V3) extension that finds the fields on any web form, fills them from a profile you save once, and asks an AI for the essay-style questions you leave blank. You review the highlighted fields and submit the form yourself. It never clicks submit.

## Install (load unpacked)

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick this folder (`formpilot/`).
3. Click the FormPilot icon → **Edit profile →**, fill in your details, **Save changes**.
4. Open any form, click the icon, press **Fill this page**.

Works in Chrome, Edge, Brave and any Chromium browser with Manifest V3. Firefox needs a small manifest tweak (not covered here).

## What it does

- **Detects fields** on any page: inputs, textareas, selects, radios, checkboxes, contenteditable boxes, inside iframes too.
- **Understands the label** from `<label>`, `aria-label`, `aria-labelledby`, `placeholder`, `name`, `id`, `autocomplete`, nearby label text and `<fieldset><legend>`.
- **Matches 30+ profile keys** (name, email, phone, address, city, state, PIN, country, DOB, LinkedIn, GitHub, website, company, role, school, degree, major, graduation year, GPA, experience, salary, start date, bio, cover letter, gender) with rules plus the HTML `autocomplete` attribute.
- **Reusable answers**: save your answer to a question once (e.g. "Why do you want this role?") and FormPilot reuses it whenever the question text matches.
- **AI (optional)**: anything still empty goes to your OpenAI-compatible endpoint in one batch. You set the endpoint, key and model in options. Off by default.
- **Review before submit**: filled fields get a blue outline (amber for AI answers), a panel lists what went in, and **Undo** puts every field back the way it was.
- **Never touches**: password fields, hidden inputs, file uploads, buttons, and any field that already has a value (unless you turn on "Overwrite").
- **Auto-fill on page load** is a toggle, off by default.

## Permissions it asks for

| Permission | Why |
| --- | --- |
| `storage` | Save your profile, saved answers and settings in this browser only. |
| `scripting` / `activeTab` | Count fields and fill the page you clicked on. |
| `contextMenus` | Right-click → "FormPilot: fill this form". |
| `<all_urls>` | Forms live on every site, so the content script must run everywhere. It only reads the page to find fields and never sends anything anywhere unless you press Fill. |

## Privacy

- Profile and saved answers live in `chrome.storage.local` in your own browser. Nothing is sent to any server by the extension.
- The only outbound request is to the AI endpoint **you** configure, made from the background worker, and only when AI is enabled and you press Fill. The API key stays in the worker; page scripts never see it.
- The extension never submits a form, never logs keystrokes and never reads password fields.

## AI setup (optional)

Options → AI:
- **Endpoint**: a chat-completions URL that accepts the OpenAI request shape, e.g. `https://api.openai.com/v1/chat/completions`.
- **API key**: your provider key.
- **Model**: the model name from your provider's dashboard.
- Press **Test AI connection** to check.

## Files

```
formpilot/
  manifest.json          MV3 manifest
  icons/                 16 / 48 / 128 px
  src/
    matcher.js           field classification rules (hint -> profile key)
    content.js           detection, filling, highlighting, review panel, undo
    background.js        context menu + AI proxy (holds the key)
    popup.html/.css/.js  toolbar popup
    options.html/.css/.js  profile, saved answers, AI, behaviour, backup
  README.md
```

## Publishing to the Chrome Web Store

1. Zip the `formpilot/` folder (the folder itself is the extension root — `manifest.json` at its top level).
2. Chrome Web Store Developer Dashboard → **New item** → upload the zip.
3. Fill the listing; the privacy tab asks what data you collect: say **none** (the profile never leaves the device) and that the extension does not sell or transfer user data.
4. Justify the `<all_urls>` permission with the text above ("forms exist on every website; the content script only detects fields").
5. Submit for review.

## Known limits

- A form rendered entirely inside a closed shadow root cannot be read.
- Cross-origin iframes are handled (content script runs in all frames), but a frame the browser blocks from extension scripts is not.
- The AI returns a best guess for unknown questions — check amber-outlined fields before submitting.
- No Firefox build yet.

## Version

v1.0.0 · build 2026-12-31 (shown in the popup and options footer).
