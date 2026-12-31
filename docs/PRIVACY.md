# FormPilot privacy policy

Last updated: 31 December 2026

FormPilot is a browser extension that fills web forms from a profile you save in your own browser.

## What FormPilot stores

Everything is stored on your device in `chrome.storage.local`:

- your profile fields (name, email, phone, address, links, work and education details, bio, cover letter)
- your saved answers and custom keyword fields
- your AI settings (endpoint, API key, model) and preferences (auto-fill, overwrite, sites you skipped)
- the names of sites you turned FormPilot off for

## What leaves your device

Nothing — unless you turn AI on and press Fill (or "Extract with AI").

- **AI answers**: the text of the form fields that are still empty, plus your profile, is sent to the AI endpoint **you** configured (for example your own OpenAI-compatible provider). That request goes from the extension's background worker.
- **Resume import**: the resume text you paste in the options page is sent to the same endpoint.

The extension does not operate any server of its own, has no analytics, no telemetry, no ads and no tracking. It does not read keystrokes, does not touch password fields, and never submits a form.

## Who it is shared with

Nobody. Data is not sold, not transferred to third parties, and not used for advertising or creditworthiness.

## Your controls

- Edit or delete your profile at any time in the options page.
- Export a backup (the API key is never included).
- Turn AI off: the extension then works fully offline from your saved profile.
- Remove the extension: its local storage is deleted with it.

## Contact

Open an issue at https://github.com/prithishmisra23/autoform/issues
