/* FormPilot — job application tracker logic, shared by the tracker page and the popup.
   Pure functions over an array of applications; storage lives in chrome.storage.local (fp_apps). */
(function (global) {
  'use strict';

  var STATUSES = ['applied', 'interview', 'offer', 'rejected'];
  var LABELS = { applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected' };

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function newId() {
    return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  // Build a clean record from whatever the caller has (company/role/url/status/date).
  function newApp(input) {
    input = input || {};
    return {
      id: newId(),
      company: String(input.company || '').trim().slice(0, 120),
      role: String(input.role || '').trim().slice(0, 160),
      url: String(input.url || '').trim().slice(0, 500),
      status: STATUSES.indexOf(input.status) !== -1 ? input.status : 'applied',
      appliedAt: input.appliedAt || today(),
      interviewAt: String(input.interviewAt || '').slice(0, 10),
      notes: String(input.notes || '').slice(0, 500)
    };
  }

  // Change a few fields of one application. Only known fields are accepted.
  var EDITABLE = ['company', 'role', 'url', 'status', 'appliedAt', 'interviewAt', 'notes'];

  function updateApp(apps, id, patch) {
    patch = patch || {};
    for (var i = 0; i < apps.length; i++) {
      if (apps[i].id !== id) continue;
      for (var k = 0; k < EDITABLE.length; k++) {
        var f = EDITABLE[k];
        if (patch[f] === undefined) continue;
        if (f === 'status' && STATUSES.indexOf(patch[f]) === -1) continue;
        apps[i][f] = String(patch[f] == null ? '' : patch[f]).slice(0, f === 'notes' ? 500 : (f === 'url' ? 500 : 160));
      }
      return true;
    }
    return false;
  }

  function addApp(apps, input) {
    var app = newApp(input);
    apps.unshift(app);
    return app;
  }

  function setStatus(apps, id, status) {
    if (STATUSES.indexOf(status) === -1) return false;
    for (var i = 0; i < apps.length; i++) {
      if (apps[i].id === id) { apps[i].status = status; return true; }
    }
    return false;
  }

  function removeApp(apps, id) {
    for (var i = 0; i < apps.length; i++) {
      if (apps[i].id === id) { apps.splice(i, 1); return true; }
    }
    return false;
  }

  // { applied: n, interview: n, offer: n, rejected: n, total: n }
  function counts(apps) {
    var out = { applied: 0, interview: 0, offer: 0, rejected: 0, total: 0 };
    for (var i = 0; i < apps.length; i++) {
      var s = apps[i].status;
      if (out[s] == null) s = 'applied';
      out[s]++;
      out.total++;
    }
    return out;
  }

  function filterApps(apps, status, query) {
    var q = String(query || '').trim().toLowerCase();
    return apps.filter(function (a) {
      if (status && status !== 'all' && a.status !== status) return false;
      if (!q) return true;
      return (String(a.company) + ' ' + String(a.role) + ' ' + String(a.notes) + ' ' + String(a.interviewAt)).toLowerCase().indexOf(q) !== -1;
    });
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function csv(apps) {
    var rows = [['Company', 'Role', 'Status', 'Applied', 'Interview', 'Link', 'Notes'].join(',')];
    for (var i = 0; i < apps.length; i++) {
      var a = apps[i];
      rows.push([a.company, a.role, LABELS[a.status] || a.status, a.appliedAt, a.interviewAt || '', a.url, a.notes].map(csvCell).join(','));
    }
    return rows.join('\n');
  }

  global.FormPilotApps = {
    STATUSES: STATUSES,
    LABELS: LABELS,
    today: today,
    newApp: newApp,
    addApp: addApp,
    updateApp: updateApp,
    setStatus: setStatus,
    removeApp: removeApp,
    counts: counts,
    filterApps: filterApps,
    csv: csv
  };
})(window);
