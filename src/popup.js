/* FormPilot popup */
var VERSION = '1.10.0';
var BUILD = '2026-12-31';

var $ = function (id) { return document.getElementById(id); };

function currentTab() {
  return chrome.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
    return tabs[0] || null;
  });
}

function setStatus(html, warn) {
  var el = $('status');
  el.innerHTML = html;
  el.className = 'status' + (warn ? ' warn' : '');
}

function setMsg(text) {
  var el = $('msg');
  if (!text) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = text;
}

var DEFAULTS = { autoFill: false, useAI: true, overwrite: false, tickConsent: false, disabledSites: [], testMode: false, siteProfiles: {} };

function loadProfileName() {
  return chrome.storage.local.get(['fp_profiles', 'fp_active']).then(function (r) {
    var profiles = r.fp_profiles || [];
    var p = null;
    for (var i = 0; i < profiles.length; i++) if (profiles[i].id === r.fp_active) p = profiles[i];
    if (!p && profiles.length) p = profiles[0];
    if (p) $('openOptions').textContent = 'Edit profile · ' + p.name + ' →';
  });
}

function loadTrackerSummary() {
  return chrome.storage.local.get('fp_apps').then(function (r) {
    var apps = Array.isArray(r.fp_apps) ? r.fp_apps : [];
    var line = $('trackerLine');
    if (!apps.length) { line.hidden = true; return; }
    var c = window.FormPilotApps.counts(apps);
    var due = window.FormPilotApps.dueFollowUps(apps).length;
    var next = apps.filter(function (a) { return a.interviewAt; }).sort(function (x, y) { return x.interviewAt < y.interviewAt ? -1 : 1; })[0];
    var html = '<b>' + c.total + '</b> application' + (c.total === 1 ? '' : 's');
    if (c.interview) html += ' · ' + c.interview + ' interview';
    if (c.offer) html += ' · ' + c.offer + ' offer';
    if (due) html += ' · <b>' + due + ' follow-up due</b>';
    if (next) html += ' · next interview ' + next.interviewAt;
    line.innerHTML = html;
    line.hidden = false;
  });
}

function loadPrefs() {
  return chrome.storage.local.get(['fp_prefs', 'fp_ai']).then(function (r) {
    var prefs = Object.assign({}, DEFAULTS, r.fp_prefs || {});
    $('useAI').checked = prefs.useAI !== false;
    $('autoFill').checked = !!prefs.autoFill;
    $('overwrite').checked = !!prefs.overwrite;
    $('testMode').checked = !!prefs.testMode;
    $('ver').textContent = 'v' + VERSION + ' · ' + BUILD;
    return prefs;
  });
}

function hostOf(tab) {
  try { return new URL(tab.url).hostname.toLowerCase(); } catch (e) { return ''; }
}

function loadProfileOptions(tab, prefs) {
  return chrome.storage.local.get('fp_profiles').then(function (r) {
    var sel = $('siteProfile');
    var host = hostOf(tab);
    sel.innerHTML = '';
    var auto = document.createElement('option');
    auto.value = '';
    auto.textContent = 'Auto (active profile)';
    sel.appendChild(auto);
    (r.fp_profiles || []).forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.name;
      sel.appendChild(o);
    });
    sel.value = (host && prefs.siteProfiles && prefs.siteProfiles[host]) || '';
    sel.disabled = !host;
  });
}

function setSiteProfile(tab, profileId) {
  var host = hostOf(tab);
  if (!host) return Promise.resolve();
  return chrome.storage.local.get('fp_prefs').then(function (r) {
    var prefs = Object.assign({}, DEFAULTS, r.fp_prefs || {});
    var map = Object.assign({}, prefs.siteProfiles || {});
    if (profileId) map[host] = profileId; else delete map[host];
    prefs.siteProfiles = map;
    return chrome.storage.local.set({ fp_prefs: prefs });
  });
}

function setSkipSite(tab, prefs) {
  var host = hostOf(tab);
  if (!host) { $('skipSite').disabled = true; $('skipSiteLabel').textContent = 'Skip this site'; return; }
  $('skipSiteLabel').textContent = 'Skip ' + host;
  $('skipSite').checked = (prefs.disabledSites || []).indexOf(host) !== -1;
}

function toggleSite(tab, on) {
  var host = hostOf(tab);
  if (!host) return Promise.resolve();
  return chrome.storage.local.get('fp_prefs').then(function (r) {
    var prefs = Object.assign({}, DEFAULTS, r.fp_prefs || {});
    var list = (prefs.disabledSites || []).slice();
    var i = list.indexOf(host);
    if (on && i === -1) list.push(host);
    if (!on && i !== -1) list.splice(i, 1);
    prefs.disabledSites = list;
    return chrome.storage.local.set({ fp_prefs: prefs });
  });
}

function savePrefs(patch) {
  return chrome.storage.local.get('fp_prefs').then(function (r) {
    var prefs = Object.assign({}, DEFAULTS, r.fp_prefs || {}, patch);
    return chrome.storage.local.set({ fp_prefs: prefs }).then(function () { return prefs; });
  });
}

function countFields(tabId) {
  return chrome.scripting.executeScript({
    target: { tabId: tabId, allFrames: true },
    func: function () {
      if (window.__formpilot && typeof window.__formpilot.count === 'function') return window.__formpilot.count();
      return document.querySelectorAll('input:not([type=hidden]), textarea, select').length;
    }
  }).then(function (results) {
    return results.reduce(function (n, r) { return n + (typeof r.result === 'number' ? r.result : 0); }, 0);
  });
}

function refreshStatus(tab) {
  if (!tab || tab.id == null) { setStatus('No active tab.', true); return Promise.resolve(0); }
  if (/^(chrome|edge|about|chrome-extension):/i.test(tab.url || '')) {
    setStatus('FormPilot can’t run on this page. Open a normal website.', true);
    return Promise.resolve(0);
  }
  return countFields(tab.id).then(function (n) {
    if (n > 0) setStatus('<b>' + n + '</b> field' + (n === 1 ? '' : 's') + ' detected on this page.');
    else setStatus('No form fields found on this page yet.', true);
    return n;
  }).catch(function () {
    setStatus('Reload this page, then open FormPilot again.', true);
    return 0;
  });
}

function fill(tab, useAI, overwrite) {
  var msg = { type: 'FP_FILL', opts: { useAI: useAI, overwrite: !!overwrite } };
  return chrome.tabs.sendMessage(tab.id, msg).then(function () {
    setMsg('Filling… check the highlighted fields and the panel on the page.');
  }).catch(function () {
    // content script not there yet (page loaded before install) -> inject then retry
    return chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ['src/matcher.js', 'src/content.js']
    }).then(function () {
      return chrome.tabs.sendMessage(tab.id, msg);
    }).then(function () {
      setMsg('Filling… check the highlighted fields and the panel on the page.');
    }).catch(function (e) {
      setMsg('Can’t fill this page. Reload it and try again.');
    });
  });
}

function saveToTracker(tab) {
  if (!tab || tab.id == null) return Promise.resolve();
  var fallback = { company: hostOf(tab), role: (tab.title || '').slice(0, 120), url: tab.url || '' };
  return chrome.tabs.sendMessage(tab.id, { type: 'FP_PAGE_INFO' }).catch(function () { return null; }).then(function (info) {
    var data = info && info.company ? info : fallback;
    return chrome.storage.local.get('fp_apps').then(function (r) {
      var apps = Array.isArray(r.fp_apps) ? r.fp_apps : [];
      var app = window.FormPilotApps.addApp(apps, data);
      return chrome.storage.local.set({ fp_apps: apps }).then(function () {
        setMsg('Saved: ' + (app.company || 'page') + (app.role ? ' — ' + app.role : ''));
      });
    });
  });
}

document.addEventListener('DOMContentLoaded', function () {
  var tab = null;

  loadProfileName();
  loadTrackerSummary();
  loadPrefs().then(function (prefs) {
    return currentTab().then(function (t) {
      tab = t;
      setSkipSite(tab, prefs);
      loadProfileOptions(tab, prefs);
      return refreshStatus(tab);
    });
  });

  $('fill').addEventListener('click', function () {
    if (!tab || tab.id == null) return;
    var useAI = $('useAI').checked;
    $('fill').disabled = true;
    fill(tab, useAI, $('overwrite').checked).then(function () {
      $('fill').disabled = false;
    });
  });

  $('useAI').addEventListener('change', function () { savePrefs({ useAI: $('useAI').checked }); });
  $('autoFill').addEventListener('change', function () { savePrefs({ autoFill: $('autoFill').checked }); });
  $('overwrite').addEventListener('change', function () { savePrefs({ overwrite: $('overwrite').checked }); });
  $('testMode').addEventListener('change', function () { savePrefs({ testMode: $('testMode').checked }); });
  $('siteProfile').addEventListener('change', function () { setSiteProfile(tab, $('siteProfile').value); });
  $('skipSite').addEventListener('change', function () {
    toggleSite(tab, $('skipSite').checked).then(function () {
      refreshStatus(tab);
    });
  });

  $('openOptions').addEventListener('click', function (e) {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  $('openTracker').addEventListener('click', function () {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/tracker.html') });
  });

  $('trackerLine').addEventListener('click', function () {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/tracker.html') });
  });

  $('saveApp').addEventListener('click', function () {
    if (!tab || tab.id == null) return;
    $('saveApp').disabled = true;
    saveToTracker(tab).then(function () { $('saveApp').disabled = false; });
  });
});
