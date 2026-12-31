/* Unit tests for src/apps.js (job application tracker logic) — no dependencies.
   Run: node test/apps.test.js */

global.window = global;
require('../src/apps.js');
const A = global.FormPilotApps;

let failures = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { failures++; console.log('  FAIL ' + name + ' -> got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want)); }
}

const apps = [];
const a1 = A.addApp(apps, { company: 'Acme', role: 'Intern', url: 'https://acme.test/job', appliedAt: '2026-12-01' });
const a2 = A.addApp(apps, { company: 'Beta', role: 'Developer', status: 'interview' });

check('add: newest first', apps[0].id, a2.id);
check('add: default status', a1.status, 'applied');
check('add: keeps given status', a2.status, 'interview');
check('add: date given', a1.appliedAt, '2026-12-01');
check('add: date defaults to today', a2.appliedAt, A.today());
check('add: bad status falls back', A.newApp({ status: 'nope' }).status, 'applied');
check('add: notes kept', A.newApp({ notes: 'Referred by Asha' }).notes, 'Referred by Asha');
check('add: interview date kept', A.newApp({ interviewAt: '2027-01-10' }).interviewAt, '2027-01-10');
check('add: interview date defaults empty', A.newApp({}).interviewAt, '');

// updateApp: notes and interview date, plus the guard rails
const u = A.addApp(apps, { company: 'Gamma', role: 'Analyst' });
check('updateApp: notes', A.updateApp(apps, u.id, { notes: 'Round 2 on Monday' }), true);
check('updateApp: notes stored', apps.find((x) => x.id === u.id).notes, 'Round 2 on Monday');
check('updateApp: interview date stored', A.updateApp(apps, u.id, { interviewAt: '2027-01-12' }) && apps.find((x) => x.id === u.id).interviewAt, '2027-01-12');
check('updateApp: bad status ignored', A.updateApp(apps, u.id, { status: 'zzz' }) && apps.find((x) => x.id === u.id).status, 'applied');
check('updateApp: unknown id', A.updateApp(apps, 'nope', { notes: 'x' }), false);
check('filter finds notes text', A.filterApps(apps, 'all', 'round 2').length, 1);
check('filter finds interview date', A.filterApps(apps, 'all', '2027-01-12').length, 1);
A.removeApp(apps, u.id);

check('counts', A.counts(apps), { applied: 1, interview: 1, offer: 0, rejected: 0, total: 2 });
check('setStatus ok', A.setStatus(apps, a1.id, 'offer'), true);
check('setStatus applied', apps.find((x) => x.id === a1.id).status, 'offer');
check('setStatus rejects unknown', A.setStatus(apps, a1.id, 'zzz'), false);

check('filter by status', A.filterApps(apps, 'offer', '').length, 1);
check('filter all', A.filterApps(apps, 'all', '').length, 2);
check('filter by query (company)', A.filterApps(apps, 'all', 'beta').length, 1);
check('filter by query (role)', A.filterApps(apps, 'all', 'intern').length, 1);
check('filter no match', A.filterApps(apps, 'all', 'zzzz').length, 0);

check('remove ok', A.removeApp(apps, a1.id), true);
check('remove unknown', A.removeApp(apps, 'nope'), false);
check('counts after remove', A.counts(apps).total, 1);

const c = A.csv(apps);
check('csv header', c.split('\n')[0], 'Company,Role,Status,Applied,Follow-up,Interview,Link,Notes');
check('csv row', c.split('\n')[1].indexOf('"Beta","Developer","Interview"'), 0);

/* ---- follow-up date + due reminders ---- */
check('addDays', A.addDays('2026-12-20', 7), '2026-12-27');
check('addDays across month end', A.addDays('2026-12-28', 7), '2027-01-04');
check('addDays bad input', A.addDays('nope', 7), '');

const fu = A.addApp(apps, { company: 'Delta', role: 'Designer', appliedAt: '2026-12-20' });
check('followUp defaults to applied + 7 days', fu.followUpAt, '2026-12-27');
check('followUp given is kept', A.newApp({ appliedAt: '2026-12-20', followUpAt: '2027-01-02' }).followUpAt, '2027-01-02');
check('dueFollowUps: not due before the date', A.dueFollowUps(apps, '2026-12-25').length, 0);
check('dueFollowUps: due on the date', A.dueFollowUps(apps, '2026-12-27').length, 1);
check('updateApp: followUpAt stored', A.updateApp(apps, fu.id, { followUpAt: '2027-01-05' }) && apps.find((x) => x.id === fu.id).followUpAt, '2027-01-05');
check('dueFollowUps: moved date is no longer due', A.dueFollowUps(apps, '2026-12-27').length, 0);
check('filter finds follow-up date', A.filterApps(apps, 'all', '2027-01-05').length, 1);
check('dueFollowUps ignores non-applied', A.dueFollowUps([{ status: 'offer', followUpAt: '2026-01-01' }], '2027-01-01').length, 0);
A.removeApp(apps, fu.id);

/* ---- Google Calendar link + .ics ---- */
const cal = A.googleCalendarUrl({ id: 'a1', company: 'Acme', role: 'Intern', url: 'https://acme.test/job', interviewAt: '2027-01-10', notes: 'Round 2' });
check('calendar url base', cal.indexOf('https://calendar.google.com/calendar/render?action=TEMPLATE'), 0);
check('calendar all-day range', cal.indexOf('&dates=20270110/20270111') !== -1, true);
check('calendar title', decodeURIComponent(cal).indexOf('Interview — Acme (Intern)') !== -1, true);
check('calendar notes in details', decodeURIComponent(cal).indexOf('Round 2') !== -1, true);
check('calendar without interview date', A.googleCalendarUrl({ id: 'a1', interviewAt: '' }), '');
check('calendar bad date', A.googleCalendarUrl({ id: 'a1', interviewAt: '10-01-2027' }), '');

const ol = A.outlookCalendarUrl({ id: 'a1', company: 'Acme', role: 'Intern', url: 'https://acme.test/job', interviewAt: '2027-01-10', notes: 'Round 2' });
check('outlook url base', ol.indexOf('https://outlook.live.com/calendar/0/deeplink/compose'), 0);
check('outlook all-day dates', ol.indexOf('&startdt=2027-01-10&enddt=2027-01-11&allday=true') !== -1, true);
check('outlook title', decodeURIComponent(ol).indexOf('Interview — Acme (Intern)') !== -1, true);
check('outlook without date', A.outlookCalendarUrl({ id: 'a1', interviewAt: '' }), '');
check('outlook bad date', A.outlookCalendarUrl({ id: 'a1', interviewAt: '10-01-2027' }), '');

const ics = A.ics({ id: 'a1', company: 'Acme', role: 'Intern', interviewAt: '2027-01-10' });
check('ics starts with VCALENDAR', ics.indexOf('BEGIN:VCALENDAR'), 0);
check('ics has all-day start', ics.indexOf('DTSTART;VALUE=DATE:20270110') !== -1, true);
check('ics has all-day end', ics.indexOf('DTEND;VALUE=DATE:20270111') !== -1, true);
check('ics ends with VEND', ics.slice(-13), 'END:VCALENDAR');
check('ics without date', A.ics({ id: 'a1' }), '');

console.log(failures === 0 ? 'ALL TRACKER TESTS PASSED' : failures + ' FAILURES');
process.exit(failures ? 1 : 0);
