/* FormPilot options page */
var VERSION = '1.0.0';
var BUILD = '2026-12-31';

var $ = function (id) { return document.getElementById(id); };

var PROFILE_SCHEMA = [
  {
    title: 'Contact',
    fields: [
      { key: 'fullName', label: 'Full name', placeholder: 'Prithish Misra' },
      { key: 'firstName', label: 'First name' },
      { key: 'lastName', label: 'Last name' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'phone', label: 'Phone', type: 'tel' },
      { key: 'dob', label: 'Date of birth', type: 'date' },
      { key: 'gender', label: 'Gender' }
    ]
  },
  {
    title: 'Address',
    fields: [
      { key: 'address', label: 'Address line 1' },
      { key: 'address2', label: 'Address line 2' },
      { key: 'city', label: 'City' },
      { key: 'state', label: 'State / province' },
      { key: 'zip', label: 'PIN / postal code' },
      { key: 'country', label: 'Country' }
    ]
  },
  {
    title: 'Links',
    fields: [
      { key: 'linkedin', label: 'LinkedIn URL', type: 'url' },
      { key: 'github', label: 'GitHub URL', type: 'url' },
      { key: 'website', label: 'Website / portfolio', type: 'url' }
    ]
  },
  {
    title: 'Work & education',
    fields: [
      { key: 'company', label: 'Current company / employer' },
      { key: 'jobTitle', label: 'Current role' },
      { key: 'yearsExperience', label: 'Years of experience' },
      { key: 'school', label: 'School / university' },
      { key: 'degree', label: 'Degree' },
      { key: 'major', label: 'Major / field of study' },
      { key: 'gradYear', label: 'Graduation year' },
      { key: 'gpa', label: 'GPA / CGPA' },
      { key: 'salary', label: 'Expected salary / CTC' },
      { key: 'startDate', label: 'Earliest start date' }
    ]
  },
  {
    title: 'Long text',
    fields: [
      { key: 'summary', label: 'About you (short bio)', type: 'textarea' },
      { key: 'coverLetter', label: 'Cover letter', type: 'textarea' }
    ]
  }
];

var state = { custom: [] };

/* ---------- profile fields ---------- */

function renderProfile(profile) {
  var host = $('profileFields');
  host.innerHTML = '';
  PROFILE_SCHEMA.forEach(function (group) {
    var g = document.createElement('div');
    g.className = 'group';
    var h = document.createElement('h3');
    h.textContent = group.title;
    g.appendChild(h);
    var grid = document.createElement('div');
    grid.className = 'grid';

    group.fields.forEach(function (f) {
      var lab = document.createElement('label');
      lab.textContent = f.label;
      var input;
      if (f.type === 'textarea') {
        input = document.createElement('textarea');
        input.rows = 3;
      } else {
        input = document.createElement('input');
        input.type = f.type || 'text';
      }
      input.dataset.key = f.key;
      if (f.placeholder) input.placeholder = f.placeholder;
      input.value = profile && profile[f.key] != null ? String(profile[f.key]) : '';
      lab.appendChild(input);
      grid.appendChild(lab);
    });

    g.appendChild(grid);
    host.appendChild(g);
  });
}

function readProfile() {
  var out = {};
  document.querySelectorAll('#profileFields [data-key]').forEach(function (el) {
    out[el.dataset.key] = el.value.trim();
  });
  return out;
}

/* ---------- reusable answers ---------- */

function renderCustom() {
  var host = $('customList');
  host.innerHTML = '';
  state.custom.forEach(function (c, i) {
    var row = document.createElement('div');
    row.className = 'custom-row';

    var q = document.createElement('input');
    q.type = 'text';
    q.placeholder = 'Question, e.g. Why do you want this role?';
    q.value = c.question || '';
    q.dataset.field = 'question';

    var a = document.createElement('input');
    a.type = 'text';
    a.placeholder = 'Your answer';
    a.value = c.answer || '';
    a.dataset.field = 'answer';

    var rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'rm';
    rm.title = 'Remove';
    rm.textContent = '×';
    rm.addEventListener('click', function () {
      state.custom.splice(i, 1);
      renderCustom();
    });

    row.appendChild(q);
    row.appendChild(a);
    row.appendChild(rm);
    host.appendChild(row);
  });
  if (!state.custom.length) {
    var empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = 'No saved answers yet.';
    host.appendChild(empty);
  }
}

function readCustom() {
  var rows = document.querySelectorAll('#customList .custom-row');
  var out = [];
  rows.forEach(function (row) {
    var q = row.querySelector('[data-field="question"]').value.trim();
    var a = row.querySelector('[data-field="answer"]').value.trim();
    if (q && a) out.push({ question: q, answer: a });
  });
  return out;
}

/* ---------- load / save ---------- */

function load() {
  return chrome.storage.local.get(['fp_profile', 'fp_custom', 'fp_ai', 'fp_prefs']).then(function (r) {
    renderProfile(r.fp_profile || {});
    state.custom = Array.isArray(r.fp_custom) ? r.fp_custom.slice() : [];
    renderCustom();

    var ai = r.fp_ai || {};
    $('aiEnabled').checked = !!ai.enabled;
    $('aiEndpoint').value = ai.endpoint || '';
    $('aiKey').value = ai.apiKey || '';
    $('aiModel').value = ai.model || '';

    var prefs = r.fp_prefs || {};
    $('prefOverwrite').checked = !!prefs.overwrite;
    $('prefConsent').checked = !!prefs.tickConsent;
    $('prefAutoFill').checked = !!prefs.autoFill;

    $('ver').textContent = 'v' + VERSION + ' · build ' + BUILD;
  });
}

function save() {
  var profile = readProfile();
  var custom = readCustom();
  state.custom = custom;
  renderCustom();

  var ai = {
    enabled: $('aiEnabled').checked,
    endpoint: $('aiEndpoint').value.trim(),
    apiKey: $('aiKey').value.trim(),
    model: $('aiModel').value.trim()
  };
  var prefs = {
    overwrite: $('prefOverwrite').checked,
    tickConsent: $('prefConsent').checked,
    autoFill: $('prefAutoFill').checked
  };

  return chrome.storage.local.get('fp_prefs').then(function (r) {
    var merged = Object.assign({ useAI: true }, r.fp_prefs || {}, prefs);
    return chrome.storage.local.set({ fp_profile: profile, fp_custom: custom, fp_ai: ai, fp_prefs: merged });
  }).then(function () {
    setSaveMsg('Saved.');
  });
}

function setSaveMsg(text, isErr) {
  var el = $('saveMsg');
  el.textContent = text;
  el.className = 'msg' + (isErr ? ' err' : '');
}

/* ---------- backup ---------- */

function exportJSON() {
  var data = { profile: readProfile(), custom: readCustom() };
  $('backup').value = JSON.stringify(data, null, 2);
  setSaveMsg('Exported to the text box above. Copy it to keep a backup.');
}

function importJSON() {
  var raw = $('backup').value.trim();
  if (!raw) { setSaveMsg('Paste a backup JSON into the box first.', true); return; }
  try {
    var data = JSON.parse(raw);
    if (data && data.profile) {
      renderProfile(data.profile);
    }
    if (data && Array.isArray(data.custom)) {
      state.custom = data.custom;
      renderCustom();
    }
    setSaveMsg('Imported. Press “Save changes” to keep it.');
  } catch (e) {
    setSaveMsg('That is not valid JSON: ' + e.message, true);
  }
}

/* ---------- AI test ---------- */

function testAI() {
  var el = $('aiTestMsg');
  el.className = 'msg';
  el.textContent = 'Testing…';
  // save the AI settings first so the background sees them
  save().then(function () {
    return chrome.runtime.sendMessage({ type: 'FP_AI_TEST' });
  }).then(function (res) {
    if (res && res.ok) {
      el.className = 'msg';
      el.textContent = 'Connected. The AI endpoint answered.';
    } else {
      el.className = 'msg err';
      el.textContent = (res && res.error) || 'No answer from the background.';
    }
  }).catch(function (e) {
    el.className = 'msg err';
    el.textContent = String(e && e.message ? e.message : e);
  });
}

/* ---------- wiring ---------- */

document.addEventListener('DOMContentLoaded', function () {
  load();

  $('addCustom').addEventListener('click', function () {
    state.custom = readCustom();
    state.custom.push({ question: '', answer: '' });
    renderCustom();
  });

  $('save').addEventListener('click', save);
  $('exportBtn').addEventListener('click', exportJSON);
  $('importBtn').addEventListener('click', importJSON);
  $('testAI').addEventListener('click', testAI);
});
