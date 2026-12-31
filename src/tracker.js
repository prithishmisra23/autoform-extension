/* FormPilot — job application tracker page. */
var VERSION = '1.10.0';
var BUILD = '2026-12-31';

var $ = function (id) { return document.getElementById(id); };
var A = window.FormPilotApps;

var state = { apps: [], tab: 'all', query: '' };

function load() {
  return chrome.storage.local.get('fp_apps').then(function (r) {
    state.apps = Array.isArray(r.fp_apps) ? r.fp_apps : [];
    render();
  });
}

function save() {
  return chrome.storage.local.set({ fp_apps: state.apps });
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function renderSummary() {
  var c = A.counts(state.apps);
  $('summary').textContent = c.total === 0
    ? 'No applications yet.'
    : c.total + ' application' + (c.total === 1 ? '' : 's') + ' · ' + c.interview + ' interview · ' + c.offer + ' offer · ' + c.rejected + ' rejected';
}

function renderTabs() {
  var c = A.counts(state.apps);
  var tabs = [['all', 'All', c.total]].concat(A.STATUSES.map(function (s) { return [s, A.LABELS[s], c[s]]; }));
  var host = $('tabs');
  host.innerHTML = '';
  tabs.forEach(function (t) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab' + (state.tab === t[0] ? ' on' : '');
    b.textContent = t[1] + ' ' + t[2];
    b.addEventListener('click', function () { state.tab = t[0]; render(); });
    host.appendChild(b);
  });
}

function renderList() {
  var host = $('list');
  var apps = A.filterApps(state.apps, state.tab, state.query);
  if (!apps.length) {
    host.innerHTML = '<p class="empty">' + (state.apps.length ? 'Nothing matches that filter.' : 'No applications yet. Add one above, or press “Save this page” in the FormPilot popup on a job page.') + '</p>';
    return;
  }
  host.innerHTML = '';
  apps.forEach(function (a) {
    var row = document.createElement('div');
    var isDue = a.status === 'applied' && a.followUpAt && a.followUpAt <= A.today();
    row.className = 'app' + (isDue ? ' due-row' : '');

    var main = document.createElement('div');
    main.className = 'main';
    var title = document.createElement('div');
    title.className = 'company';
    title.textContent = a.company || '(no company)';
    var role = document.createElement('div');
    role.className = 'role';
    role.textContent = a.role || '(no role)';
    var meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = 'Applied ' + (a.appliedAt || '');
    if (a.followUpAt) {
      var fu = document.createElement('span');
      fu.textContent = ' · Follow-up ' + a.followUpAt;
      meta.appendChild(fu);
    }
    if (isDue) {
      var due = document.createElement('span');
      due.className = 'due';
      due.textContent = 'follow up now';
      meta.appendChild(due);
    }
    if (a.interviewAt) {
      var iv = document.createElement('span');
      iv.className = 'iv';
      iv.textContent = ' · Interview ' + a.interviewAt;
      meta.appendChild(iv);
    }
    if (a.url) {
      meta.appendChild(document.createTextNode(' · '));
      var link = document.createElement('a');
      link.href = a.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'open link';
      meta.appendChild(link);
    }
    main.appendChild(title);
    main.appendChild(role);
    main.appendChild(meta);

    // inline edit: interview date + notes
    var more = document.createElement('div');
    more.className = 'more';

    var ivLabel = document.createElement('label');
    ivLabel.textContent = 'Interview date';
    var ivInput = document.createElement('input');
    ivInput.type = 'date';
    ivInput.value = a.interviewAt || '';
    ivInput.addEventListener('change', function () {
      A.updateApp(state.apps, a.id, { interviewAt: ivInput.value });
      save().then(render);
    });
    ivLabel.appendChild(ivInput);

    var fuLabel = document.createElement('label');
    fuLabel.textContent = 'Follow-up date';
    var fuInput = document.createElement('input');
    fuInput.type = 'date';
    fuInput.value = a.followUpAt || '';
    fuInput.addEventListener('change', function () {
      A.updateApp(state.apps, a.id, { followUpAt: fuInput.value });
      save().then(render);
    });
    fuLabel.appendChild(fuInput);

    var nLabel = document.createElement('label');
    nLabel.textContent = 'Notes';
    var nInput = document.createElement('input');
    nInput.type = 'text';
    nInput.placeholder = 'Referral, contact name, next step…';
    nInput.value = a.notes || '';
    nInput.addEventListener('change', function () {
      A.updateApp(state.apps, a.id, { notes: nInput.value.trim() });
      save().then(render);
    });
    nLabel.appendChild(nInput);

    more.appendChild(ivLabel);
    more.appendChild(fuLabel);
    more.appendChild(nLabel);
    main.appendChild(more);

    // interview date set -> add it to a calendar in one click
    if (a.interviewAt) {
      var calRow = document.createElement('div');
      calRow.className = 'cal';

      var gLink = document.createElement('a');
      gLink.className = 'calbtn';
      gLink.href = A.googleCalendarUrl(a);
      gLink.target = '_blank';
      gLink.rel = 'noopener';
      gLink.textContent = 'Add to Google Calendar';
      calRow.appendChild(gLink);

      var oLink = document.createElement('a');
      oLink.className = 'calbtn';
      oLink.href = A.outlookCalendarUrl(a);
      oLink.target = '_blank';
      oLink.rel = 'noopener';
      oLink.textContent = 'Add to Outlook';
      calRow.appendChild(oLink);

      var icsBtn = document.createElement('button');
      icsBtn.type = 'button';
      icsBtn.className = 'calbtn ghost';
      icsBtn.textContent = 'Download .ics';
      icsBtn.addEventListener('click', function () {
        var blob = new Blob([A.ics(a)], { type: 'text/calendar' });
        var link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'interview-' + (a.company || 'application').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.ics';
        link.click();
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
      });
      calRow.appendChild(icsBtn);

      main.appendChild(calRow);
    }

    var sel = document.createElement('select');
    A.STATUSES.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s;
      o.textContent = A.LABELS[s];
      if (s === a.status) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      A.setStatus(state.apps, a.id, sel.value);
      save().then(render);
    });

    var rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'rm';
    rm.title = 'Delete';
    rm.textContent = '×';
    rm.addEventListener('click', function () {
      A.removeApp(state.apps, a.id);
      save().then(render);
    });

    row.appendChild(main);
    row.appendChild(sel);
    row.appendChild(rm);
    host.appendChild(row);
  });
}

function render() {
  renderSummary();
  renderTabs();
  renderList();
}

function addFromForm() {
  var company = $('company').value.trim();
  var role = $('role').value.trim();
  if (!company && !role) {
    $('msg').textContent = 'Add at least a company or a role.';
    return;
  }
  A.addApp(state.apps, {
    company: company,
    role: role,
    url: $('url').value.trim(),
    status: $('status').value,
    appliedAt: $('date').value || A.today(),
    followUpAt: $('followUp').value,
    interviewAt: $('interviewAt').value,
    notes: $('notes').value.trim()
  });
  $('company').value = '';
  $('role').value = '';
  $('url').value = '';
  $('interviewAt').value = '';
  $('followUp').value = '';
  $('notes').value = '';
  $('msg').textContent = 'Added.';
  save().then(render);
}

function exportCsv() {
  var blob = new Blob([A.csv(state.apps)], { type: 'text/csv' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'formpilot-applications.csv';
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
}

document.addEventListener('DOMContentLoaded', function () {
  $('date').value = A.today();
  $('ver').textContent = 'v' + VERSION + ' · build ' + BUILD;
  $('add').addEventListener('click', addFromForm);
  $('exportCsv').addEventListener('click', exportCsv);
  $('search').addEventListener('input', function () {
    state.query = $('search').value;
    renderList();
  });
  load();
});
