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

  function addDays(dateStr, n) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!m) return '';
    var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n));
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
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
      followUpAt: String(input.followUpAt || '').slice(0, 10) || addDays(input.appliedAt || today(), 7),
      interviewAt: String(input.interviewAt || '').slice(0, 10),
      notes: String(input.notes || '').slice(0, 500)
    };
  }

  // Change a few fields of one application. Only known fields are accepted.
  var EDITABLE = ['company', 'role', 'url', 'status', 'appliedAt', 'followUpAt', 'interviewAt', 'notes'];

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

  // Applications still waiting for an answer whose follow-up date has come.
  function dueFollowUps(apps, onDate) {
    var day = onDate || today();
    return apps.filter(function (a) {
      return a.status === 'applied' && a.followUpAt && a.followUpAt <= day;
    });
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
      return (String(a.company) + ' ' + String(a.role) + ' ' + String(a.notes) + ' ' + String(a.interviewAt) + ' ' + String(a.followUpAt)).toLowerCase().indexOf(q) !== -1;
    });
  }

  function nextDay(yyyymmdd) {
    var y = Number(yyyymmdd.slice(0, 4)), m = Number(yyyymmdd.slice(4, 6)), d = Number(yyyymmdd.slice(6, 8));
    var dt = new Date(Date.UTC(y, m - 1, d + 1));
    return String(dt.getUTCFullYear()) + ('0' + (dt.getUTCMonth() + 1)).slice(-2) + ('0' + dt.getUTCDate()).slice(-2);
  }

  function eventTitle(app) {
    return 'Interview — ' + (app.company || 'Application') + (app.role ? ' (' + app.role + ')' : '');
  }

  function eventDetails(app) {
    var parts = [];
    if (app.url) parts.push('Job link: ' + app.url);
    if (app.notes) parts.push('Notes: ' + app.notes);
    parts.push('Added from FormPilot');
    return parts.join('\n');
  }

  // One-click "Add to Google Calendar" link (no sign-in needed — Google fills the event).
  function dateStamp(v) {
    var raw = String(v || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '';
    return raw.replace(/-/g, '');
  }

  function googleCalendarUrl(app) {
    if (!app || !app.interviewAt) return '';
    var d = dateStamp(app.interviewAt);
    if (!d) return '';
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
      '&text=' + encodeURIComponent(eventTitle(app)) +
      '&dates=' + d + '/' + nextDay(d) +
      '&details=' + encodeURIComponent(eventDetails(app)) +
      (app.company ? '&location=' + encodeURIComponent(app.company) : '');
  }

  // Outlook.com / Office 365 "add event" deeplink (no sign-in step beyond Outlook itself).
  function outlookCalendarUrl(app) {
    if (!app || !app.interviewAt) return '';
    var d = dateStamp(app.interviewAt);
    if (!d) return '';
    var end = nextDay(d);
    var iso = function (x) { return x.slice(0, 4) + '-' + x.slice(4, 6) + '-' + x.slice(6, 8); };
    return 'https://outlook.live.com/calendar/0/deeplink/compose' +
      '?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent' +
      '&subject=' + encodeURIComponent(eventTitle(app)) +
      '&startdt=' + iso(d) + '&enddt=' + iso(end) + '&allday=true' +
      '&body=' + encodeURIComponent(eventDetails(app)) +
      (app.company ? '&location=' + encodeURIComponent(app.company) : '');
  }

  function icsEscape(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  }

  // Same event as a .ics file, for Apple Calendar / Outlook.
  function ics(app) {
    if (!app || !app.interviewAt) return '';
    var d = dateStamp(app.interviewAt);
    if (!d) return '';
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//FormPilot//Applications//EN',
      'BEGIN:VEVENT',
      'UID:' + app.id + '@formpilot',
      'DTSTART;VALUE=DATE:' + d,
      'DTEND;VALUE=DATE:' + nextDay(d),
      'SUMMARY:' + icsEscape(eventTitle(app)),
      'DESCRIPTION:' + icsEscape(eventDetails(app)),
      app.company ? 'LOCATION:' + icsEscape(app.company) : null,
      'END:VEVENT',
      'END:VCALENDAR'
    ].filter(Boolean).join('\r\n');
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function csv(apps) {
    var rows = [['Company', 'Role', 'Status', 'Applied', 'Follow-up', 'Interview', 'Link', 'Notes'].join(',')];
    for (var i = 0; i < apps.length; i++) {
      var a = apps[i];
      rows.push([a.company, a.role, LABELS[a.status] || a.status, a.appliedAt, a.followUpAt || '', a.interviewAt || '', a.url, a.notes].map(csvCell).join(','));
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
    dueFollowUps: dueFollowUps,
    addDays: addDays,
    googleCalendarUrl: googleCalendarUrl,
    outlookCalendarUrl: outlookCalendarUrl,
    ics: ics,
    csv: csv
  };
})(typeof window !== 'undefined' ? window : globalThis);
