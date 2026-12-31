/* FormPilot options page */
var VERSION = '1.10.0';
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

var state = { custom: [], rules: [], profiles: [], activeId: '' };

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

/* ---------- profiles ---------- */

function loadProfiles(r) {
  var profiles = Array.isArray(r.fp_profiles) ? r.fp_profiles.slice() : [];
  if (!profiles.length) profiles = [{ id: 'default', name: 'Default', data: r.fp_profile || {} }];
  state.profiles = profiles;
  state.activeId = (r.fp_active && profiles.some(function (p) { return p.id === r.fp_active; })) ? r.fp_active : profiles[0].id;
}

function activeProfile() {
  for (var i = 0; i < state.profiles.length; i++) if (state.profiles[i].id === state.activeId) return state.profiles[i];
  return state.profiles[0];
}

function renderProfileSelect() {
  var sel = $('profileSelect');
  sel.innerHTML = '';
  state.profiles.forEach(function (p) {
    var o = document.createElement('option');
    o.value = p.id;
    o.textContent = p.name;
    sel.appendChild(o);
  });
  sel.value = state.activeId;
}

function stashCurrentProfile() {
  var p = activeProfile();
  if (p) p.data = readProfile();
}

function switchProfile(id) {
  stashCurrentProfile();
  state.activeId = id;
  renderProfileSelect();
  renderProfile(activeProfile().data);
}

function addProfile() {
  stashCurrentProfile();
  var name = 'Profile ' + (state.profiles.length + 1);
  state.profiles.push({ id: 'p' + Date.now().toString(36), name: name, data: {} });
  state.activeId = state.profiles[state.profiles.length - 1].id;
  renderProfileSelect();
  renderProfile({});
  setSaveMsg('New profile added — press "Save changes" to keep it.');
}

function renameProfile() {
  var p = activeProfile();
  if (!p) return;
  var name = window.prompt('Profile name', p.name);
  if (name && name.trim()) {
    p.name = name.trim();
    renderProfileSelect();
    setSaveMsg('Renamed — press "Save changes".');
  }
}

function deleteProfile() {
  if (state.profiles.length <= 1) { setSaveMsg('Keep at least one profile.', true); return; }
  var p = activeProfile();
  if (!window.confirm('Delete profile "' + p.name + '"?')) return;
  state.profiles = state.profiles.filter(function (x) { return x.id !== p.id; });
  state.activeId = state.profiles[0].id;
  renderProfileSelect();
  renderProfile(state.profiles[0].data);
  setSaveMsg('Profile deleted — press "Save changes".');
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

function renderRules() {
  var host = $('ruleList');
  host.innerHTML = '';
  state.rules.forEach(function (r, i) {
    var row = document.createElement('div');
    row.className = 'custom-row';

    var k = document.createElement('input');
    k.type = 'text';
    k.placeholder = 'Keyword, e.g. roll number';
    k.value = r.keyword || '';
    k.dataset.field = 'keyword';

    var v = document.createElement('input');
    v.type = 'text';
    v.placeholder = 'Value';
    v.value = r.value || '';
    v.dataset.field = 'value';

    var rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'rm';
    rm.title = 'Remove';
    rm.textContent = '×';
    rm.addEventListener('click', function () {
      state.rules.splice(i, 1);
      renderRules();
    });

    row.appendChild(k);
    row.appendChild(v);
    row.appendChild(rm);
    host.appendChild(row);
  });
  if (!state.rules.length) {
    var empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = 'No custom fields yet.';
    host.appendChild(empty);
  }
}

function readRules() {
  var rows = document.querySelectorAll('#ruleList .custom-row');
  var out = [];
  rows.forEach(function (row) {
    var k = row.querySelector('[data-field="keyword"]').value.trim();
    var v = row.querySelector('[data-field="value"]').value.trim();
    if (k && v) out.push({ keyword: k, value: v });
  });
  return out;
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

/* ---------- resume file ---------- */

var FILES = {
  resume: { input: 'resumeFile', remove: 'removeResume', status: 'resumeStatus', key: 'fp_resume', label: 'resume' },
  cover: { input: 'coverFile', remove: 'removeCover', status: 'coverStatus', key: 'fp_coverletter', label: 'cover letter' }
};

function showSavedFile(cfg, res) {
  var el = $(cfg.status);
  if (res && res.name) {
    var kb = Math.round((res.size || 0) / 1024);
    el.textContent = 'Saved: ' + res.name + (kb ? ' (' + kb + ' KB)' : '');
  } else {
    el.textContent = 'No ' + cfg.label + ' saved.';
  }
}

function onFilePicked(cfg) {
  var input = $(cfg.input);
  var file = input.files && input.files[0];
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) {
    showSavedFile(cfg, null);
    $(cfg.status).textContent = 'That file is over 4 MB — pick a smaller ' + cfg.label + '.';
    return;
  }
  var reader = new FileReader();
  reader.onload = function () {
    var res = { name: file.name, type: file.type || 'application/pdf', size: file.size, data: String(reader.result) };
    chrome.storage.local.set({ [cfg.key]: res }).then(function () {
      showSavedFile(cfg, res);
      input.value = '';
    });
  };
  reader.onerror = function () { $(cfg.status).textContent = 'Could not read that file.'; };
  reader.readAsDataURL(file);
}

function removeFile(cfg) {
  chrome.storage.local.remove(cfg.key).then(function () {
    $(cfg.input).value = '';
    showSavedFile(cfg, null);
  });
}

/* ---------- load / save ---------- */

function load() {
  return chrome.storage.local.get(['fp_profiles', 'fp_active', 'fp_profile', 'fp_custom', 'fp_rules', 'fp_resume', 'fp_coverletter', 'fp_ai', 'fp_prefs']).then(function (r) {
    showSavedFile(FILES.resume, r.fp_resume || null);
    showSavedFile(FILES.cover, r.fp_coverletter || null);
    loadProfiles(r);
    renderProfileSelect();
    renderProfile(activeProfile().data);
    state.custom = Array.isArray(r.fp_custom) ? r.fp_custom.slice() : [];
    renderCustom();
    state.rules = Array.isArray(r.fp_rules) ? r.fp_rules.slice() : [];
    renderRules();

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
  stashCurrentProfile();
  var profile = activeProfile() ? activeProfile().data : {};
  var custom = readCustom();
  state.custom = custom;
  renderCustom();
  var rules = readRules();
  state.rules = rules;
  renderRules();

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
    return chrome.storage.local.set({
      fp_profiles: state.profiles,
      fp_active: state.activeId,
      fp_profile: profile,
      fp_custom: custom,
      fp_rules: rules,
      fp_ai: ai,
      fp_prefs: merged
    });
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
  stashCurrentProfile();
  var data = { profile: readProfile(), custom: readCustom(), rules: readRules() };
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
    if (data && Array.isArray(data.rules)) {
      state.rules = data.rules;
      renderRules();
    }
    setSaveMsg('Imported. Press “Save changes” to keep it.');
  } catch (e) {
    setSaveMsg('That is not valid JSON: ' + e.message, true);
  }
}

/* ---------- resume -> profile ---------- */

function extractResume() {
  var text = $('resumeText').value.trim();
  var msg = $('resumeMsg');
  if (text.length < 40) { msg.className = 'msg err'; msg.textContent = 'Paste a bit more resume text first.'; return; }
  msg.className = 'msg';
  msg.textContent = 'Reading…';
  chrome.runtime.sendMessage({ type: 'FP_AI_EXTRACT', text: text }).then(function (res) {
    if (!res || !res.ok) {
      msg.className = 'msg err';
      msg.textContent = (res && res.error) || 'No answer from the background.';
      return;
    }
    var data = res.data || {};
    var applied = 0;
    Object.keys(data).forEach(function (k) {
      var el = document.querySelector('#profileFields [data-key="' + k + '"]');
      if (el && String(data[k]).trim()) { el.value = String(data[k]).trim(); applied++; }
    });
    msg.className = 'msg';
    msg.textContent = applied
      ? ('Filled ' + applied + ' fields — check them, then press "Save changes".')
      : 'The AI found no profile fields in that text.';
  }).catch(function (e) {
    msg.className = 'msg err';
    msg.textContent = String(e && e.message ? e.message : e);
  });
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

  $('profileSelect').addEventListener('change', function () { switchProfile($('profileSelect').value); });
  $('profileAdd').addEventListener('click', addProfile);
  $('profileRename').addEventListener('click', renameProfile);
  $('profileDelete').addEventListener('click', deleteProfile);
  $('extractResume').addEventListener('click', extractResume);
  $('resumeFile').addEventListener('change', function () { onFilePicked(FILES.resume); });
  $('removeResume').addEventListener('click', function () { removeFile(FILES.resume); });
  $('coverFile').addEventListener('change', function () { onFilePicked(FILES.cover); });
  $('removeCover').addEventListener('click', function () { removeFile(FILES.cover); });

  $('addCustom').addEventListener('click', function () {
    state.custom = readCustom();
    state.custom.push({ question: '', answer: '' });
    renderCustom();
  });

  $('addRule').addEventListener('click', function () {
    state.rules = readRules();
    state.rules.push({ keyword: '', value: '' });
    renderRules();
  });

  $('save').addEventListener('click', save);
  $('exportBtn').addEventListener('click', exportJSON);
  $('importBtn').addEventListener('click', importJSON);
  $('testAI').addEventListener('click', testAI);
});
