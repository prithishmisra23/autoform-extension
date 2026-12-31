/* Chrome/Edge/Brave/Opera: classic service worker. Firefox loads src/compat.js first. */
try { importScripts('compat.js'); } catch (e) {}
try { importScripts('apps.js'); } catch (e) {}

/* FormPilot background service worker: context menu + AI proxy.
   The API key never leaves this extension's storage; the content script only
   asks the worker for answers, it never sees the key. */

var DEFAULT_AI = { enabled: false, endpoint: '', apiKey: '', model: '' };

chrome.runtime.onInstalled.addListener(function (details) {
  chrome.contextMenus.removeAll(function () {
    chrome.contextMenus.create({
      id: 'fp-fill',
      title: 'FormPilot: fill this form',
      contexts: ['page', 'editable']
    });
  });
  // First install: open a short welcome page that can be skipped in one click.
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/welcome.html') }).catch(function () {});
  }
  ensureFollowUpAlarm();
});

// ---- follow-up reminders: once a day, tell the user which applications are due ----

function ensureFollowUpAlarm() {
  try {
    chrome.alarms.get('fp-followup').then(function (a) {
      if (!a) chrome.alarms.create('fp-followup', { periodInMinutes: 60 * 12, delayInMinutes: 1 });
    }).catch(function () {});
  } catch (e) {}
}

chrome.alarms.onAlarm.addListener(function (alarm) {
  if (alarm.name !== 'fp-followup') return;
  checkFollowUps();
});

chrome.runtime.onStartup.addListener(ensureFollowUpAlarm);

function checkFollowUps() {
  var Apps = self.FormPilotApps;
  if (!Apps) return;
  return chrome.storage.local.get('fp_apps').then(function (r) {
    var apps = Array.isArray(r.fp_apps) ? r.fp_apps : [];
    var due = Apps.dueFollowUps(apps);
    due.slice(0, 3).forEach(function (a) {
      chrome.notifications.create('fp-fu-' + a.id + '-' + a.followUpAt, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/icon128.png'),
        title: 'FormPilot: follow-up due',
        message: (a.company || 'Application') + (a.role ? ' - ' + a.role : '') + ' | applied ' + (a.appliedAt || '')
      }).catch(function () {});
    });
    return due.length;
  }).catch(function () {});
}

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId !== 'fp-fill' || !tab || tab.id == null) return;
  chrome.tabs.sendMessage(tab.id, { type: 'FP_FILL', opts: { useAI: true } }).catch(function () {});
});

// Keyboard shortcut (Alt+Shift+F by default) fills the page in the active tab.
chrome.commands.onCommand.addListener(function (command) {
  if (command !== 'fill-page') return;
  chrome.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
    var tab = tabs[0];
    if (!tab || tab.id == null) return;
    chrome.tabs.sendMessage(tab.id, { type: 'FP_FILL', opts: { useAI: true } }).catch(function () {});
  });
});

// Toolbar badge: how many fields the page has. The highest count of the tab's
// frames wins, and it resets when the tab navigates.
var badgeByTab = {};

function setBadge(tabId, count) {
  if (tabId == null) return;
  var prev = badgeByTab[tabId] || 0;
  var next = Math.max(prev, count || 0);
  badgeByTab[tabId] = next;
  chrome.action.setBadgeText({ tabId: tabId, text: next > 0 ? String(next) : '' }).catch(function () {});
  chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: '#4f8cff' }).catch(function () {});
}

chrome.tabs.onUpdated.addListener(function (tabId, info) {
  if (info.status === 'loading') {
    badgeByTab[tabId] = 0;
    chrome.action.setBadgeText({ tabId: tabId, text: '' }).catch(function () {});
  }
});

chrome.tabs.onRemoved.addListener(function (tabId) {
  delete badgeByTab[tabId];
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'FP_AI_FILL') {
    askAI(msg.payload).then(function (data) {
      sendResponse({ ok: true, data: data });
    }).catch(function (err) {
      sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
    });
    return true;
  }
  if (msg.type === 'FP_BADGE') {
    if (sender.tab && sender.tab.id != null) setBadge(sender.tab.id, msg.count);
    return;
  }
  if (msg.type === 'FP_AI_EXTRACT') {
    extractProfile(msg.text).then(function (data) { sendResponse({ ok: true, data: data }); })
      .catch(function (e) { sendResponse({ ok: false, error: e && e.message ? e.message : String(e) }); });
    return true;
  }
  if (msg.type === 'FP_AI_TEST') {
    pingAI().then(function (r) { sendResponse(r); }).catch(function (e) {
      sendResponse({ ok: false, error: e && e.message ? e.message : String(e) });
    });
    return true;
  }
});

/* ------------------------------------------------------------------ */
/* AI                                                                 */
/* ------------------------------------------------------------------ */

function getAIConfig() {
  return chrome.storage.local.get('fp_ai').then(function (r) {
    return Object.assign({}, DEFAULT_AI, r.fp_ai || {});
  });
}

function systemPrompt() {
  return [
    'You fill website forms on behalf of a user.',
    'You receive the user profile as JSON and a list of form fields.',
    'For each field, return the single best value to type.',
    'Rules:',
    '- Use only facts present in the profile. If the answer is not there, return "".',
    '- Never invent personal data, phone numbers, dates, numbers or credentials.',
    '- For essay or "why" questions, write 2-4 clear sentences in first person, grounded in the profile, no fluff.',
    '- For a select or radio field, the value must be exactly one of the given options.',
    '- For a text field, return just the value, never the label.',
    'Reply with JSON only: an object mapping each field index (as a string) to its value string.'
  ].join('\n');
}

function callAI(messages) {
  return getAIConfig().then(function (cfg) {
    if (!cfg.enabled) throw new Error('AI is turned off. Turn it on in FormPilot options.');
    if (!cfg.endpoint || !cfg.apiKey || !cfg.model) {
      throw new Error('AI settings are incomplete: add the endpoint, API key and model in FormPilot options.');
    }
    return fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
      body: JSON.stringify({ model: cfg.model, messages: messages, temperature: 0.2 })
    }).then(function (res) {
      return res.text().then(function (text) {
        if (!res.ok) {
          var detail = text;
          try {
            var j = JSON.parse(text);
            detail = (j && j.error && (j.error.message || j.error)) || text;
          } catch (e) {}
          throw new Error('AI request failed (' + res.status + '): ' + String(detail).slice(0, 300));
        }
        var json;
        try { json = JSON.parse(text); } catch (e) { throw new Error('AI endpoint returned non-JSON: ' + text.slice(0, 200)); }
        var content = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
        if (!content) throw new Error('AI response had no message content.');
        return content;
      });
    });
  });
}

function parseJSONObject(text) {
  var t = String(text).trim();
  t = t.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  var start = t.indexOf('{');
  var end = t.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('AI did not return a JSON object.');
  var obj = JSON.parse(t.slice(start, end + 1));
  var out = {};
  Object.keys(obj).forEach(function (k) {
    var v = obj[k];
    if (typeof v === 'string') out[k] = v;
    else if (v != null) out[k] = String(v);
  });
  return out;
}

function askAI(payload) {
  return callAI([
    { role: 'system', content: systemPrompt() },
    { role: 'user', content: JSON.stringify(payload) }
  ]).then(parseJSONObject);
}

var PROFILE_KEYS = ['fullName', 'firstName', 'lastName', 'email', 'phone', 'dob', 'gender', 'address', 'address2',
  'city', 'state', 'zip', 'country', 'linkedin', 'github', 'website', 'company', 'jobTitle', 'yearsExperience',
  'school', 'degree', 'major', 'gradYear', 'gpa', 'salary', 'startDate', 'summary', 'coverLetter'];

// Resume text -> profile fields (options page "Import from resume").
function extractProfile(text) {
  return callAI([
    {
      role: 'system',
      content: 'You read resume text and return a JSON object with any of these keys that the text supports: ' +
        PROFILE_KEYS.join(', ') +
        '. Use only facts in the text; omit keys you cannot fill. Values are short strings; summary is 1-2 sentences. Reply with JSON only.'
    },
    { role: 'user', content: String(text).slice(0, 12000) }
  ]).then(parseJSONObject);
}

function pingAI() {
  return callAI([
    { role: 'system', content: 'Reply with JSON only.' },
    { role: 'user', content: 'Reply with {"ok":"yes"} and nothing else.' }
  ]).then(function (content) {
    var obj = parseJSONObject(content);
    return { ok: true, reply: obj };
  });
}
