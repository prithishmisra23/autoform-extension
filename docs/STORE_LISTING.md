# Chrome Web Store listing — copy/paste

## Name

FormPilot — Autofill Any Form

## Short description (132 chars max)

Finds the fields on any web form, fills them from your saved profile, and uses AI for essay questions. You review first.

## Detailed description

FormPilot fills web forms for you — from a profile you save once.

Open any form, click the FormPilot icon and press "Fill this page". It finds the fields, understands what each one is asking for, and types your details in: name, email, phone, address, date of birth, LinkedIn, GitHub, company, role, school, degree, major, graduation year, GPA, salary, bio, cover letter and more.

Every filled field gets a coloured outline, a small panel lists what went in, and one click on "Undo" puts everything back. FormPilot never presses Submit — you review the form and submit it yourself.

WHAT IT DOES
• Works on any website — job applications, college and scholarship forms, surveys, sign-ups, Google Forms
• Reads labels, placeholders, aria attributes and the autocomplete attribute to understand a field
• 28 built-in profile fields
• Multiple profiles (Work, Personal …) — pick which one fills, or pin one to a site
• Test mode: fill a form with sample data
• Learn what you typed: save a hand-typed answer as a rule
• Regex keyword rules for power users
• Job application tracker: save a job page, track Applied / Interview / Offer / Rejected, add an interview date and notes, search and export CSV
• Add an interview to Google Calendar, Outlook, or download an .ics — one click, no sign-in
• Follow-up reminders: a follow-up date per application, a "follow up now" mark and a daily browser notification
• Attach your saved resume and cover letter to their upload fields, including hidden file inputs
• Works inside open shadow DOM forms
• Import your profile from resume text with AI
• Per-value source dots: profile, saved answer, keyword rule, AI
• Reusable saved answers: write an answer once, it is reused when the same question appears again
• Optional AI answers for essay questions, using your own OpenAI-compatible endpoint and API key
• Right-click menu: "FormPilot: fill this form"
• Optional auto-fill when a page loads
• Works inside iframes
• Never touches password fields, file uploads or fields that already have a value (unless you turn on Overwrite)

PRIVACY
Your profile and saved answers stay in your browser (chrome.storage.local). Nothing is sent anywhere. The only outbound request is to the AI endpoint you configure, and only when AI is switched on and you press Fill. No analytics, no tracking, no keystrokes.

PERMISSIONS
• storage — save your profile and settings in this browser
• scripting / activeTab — read and fill the page you clicked
• contextMenus — the right-click menu item
• all sites — forms exist on every website, so the field-finding script must run everywhere. It only reads the page to find form fields.

## Other stores

The same zip works for **Microsoft Edge Add-ons** and **Opera add-ons** (both accept a Chrome MV3 package).
**Firefox (addons.mozilla.org)**: run `npm run build:firefox` and upload the zip of `dist/firefox` (its own manifest with background scripts and a gecko id).

## Category

Productivity

## Language

English

## Single purpose

Fill web forms on any website from a profile the user saves once.

## Permission justification (privacy tab)

- **storage**: stores the user's profile, saved answers and settings in chrome.storage.local on their own device.
- **scripting**: counts and fills the form fields on the active tab when the user clicks Fill.
- **activeTab**: access to the active tab only, after the user clicks the extension icon.
- **contextMenus**: adds a right-click "FormPilot: fill this form" item.
- **host permissions (<all_urls>)**: forms exist on every website, so the content script that finds form fields must be able to run on any page. It reads only form fields and never sends page content anywhere except to the AI endpoint the user configured, when AI is enabled and the user presses Fill.

## Data collected (privacy practices)

- Does the extension collect user data? **No** — profile data is stored locally (chrome.storage.local) and never transmitted by the extension.
- Not sold, not transferred to third parties, not used for creditworthiness or lending.

## Screenshots (1280×800)

- docs/screenshot-fill.png — the fill result with the review panel
- docs/screenshot-options.png — the options page
- docs/screenshot-popup.png — the popup

## Store icon

icons/icon128.png
