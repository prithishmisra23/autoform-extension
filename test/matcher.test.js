/* Unit tests for src/matcher.js — no dependencies.
   Run: node test/matcher.test.js */

global.window = global;
require('../src/matcher.js');
const M = global.FormPilotMatcher;

let failures = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) {
    failures++;
    console.log('  FAIL ' + name + ' -> got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
  }
}

/* ---- classify: hint text -> profile key ---- */
const cases = [
  ['First name', null, 'firstName'],
  ['first_name', null, 'firstName'],
  ['Last name', null, 'lastName'],
  ['Full name', null, 'fullName'],
  ['Your name', null, 'fullName'],
  ['name', null, 'fullName'],
  ['Enter your name', null, 'fullName'],
  ['Email address', null, 'email'],
  ['E-mail', null, 'email'],
  ['Email', 'email', 'email'],
  ['Phone number', null, 'phone'],
  ['Mobile', null, 'phone'],
  ['Address line 1', null, 'address'],
  ['Address line 2', null, 'address2'],
  ['City', null, 'city'],
  ['State', null, 'state'],
  ['PIN code', null, 'zip'],
  ['Zip code', null, 'zip'],
  ['Country', null, 'country'],
  ['Date of birth', null, 'dob'],
  ['LinkedIn profile URL', null, 'linkedin'],
  ['GitHub', null, 'github'],
  ['Portfolio website', null, 'website'],
  ['Company name', null, 'company'],
  ['Current company', null, 'company'],
  ['Job title', null, 'jobTitle'],
  ['University', null, 'school'],
  ['Degree', null, 'degree'],
  ['Field of study', null, 'major'],
  ['Graduation year', null, 'gradYear'],
  ['CGPA', null, 'gpa'],
  ['Years of experience', null, 'yearsExperience'],
  ['Expected salary', null, 'salary'],
  ['Start date', null, 'startDate'],
  ['Tell us about yourself', null, 'summary'],
  ['Cover letter', null, 'coverLetter'],
  ['Gender', null, 'gender'],
  ['What is your email?', null, 'email'],
  ['Describe a project you built', null, null],
  ['Why do you want this role?', null, null],
  ['How did you hear about us?', null, null],
  ['', null, null],
  ['Phone', 'tel', 'phone'],
  ['X', 'address-line1', 'address'],
  ['X', 'billing postal-code', 'zip']
];

for (const [hint, ac, want] of cases) {
  check('classify ' + JSON.stringify(hint), M.classify(hint, ac).key, want);
}

/* ---- isEssayLike ---- */
const essays = [
  ['Why do you want this role?', 'text', true],
  ['City', 'text', false],
  ['Years of experience', 'text', false],
  ['Anything at all', 'textarea', true],
  ['Tell us about a project', 'text', true]
];
for (const [h, kind, want] of essays) {
  check('isEssayLike ' + JSON.stringify(h), M.isEssayLike(h, kind), want);
}

/* ---- matchCustom ---- */
const customs = [
  { question: 'Why do you want this role?', answer: 'I love building.' },
  { question: 'How did you hear about us?', answer: 'LinkedIn' }
];
check('custom: partial question match', !!M.matchCustom('Why do you want to join our team', customs), true);
check('custom: exact question match', !!M.matchCustom('How did you hear about us', customs), true);
check('custom: unrelated field', M.matchCustom('First name', customs), null);
check('custom: empty list', M.matchCustom('Why do you want this role?', []), null);

/* ---- matchRule: custom keyword -> value ---- */
const rules = [
  { keyword: 'roll number', value: 'RA2311003010001' },
  { keyword: 'roll', value: 'SHORT' },
  { keyword: 'blood group', value: 'O+' }
];
check('rule: longest keyword wins', (M.matchRule('Roll number | roll | rn', rules) || {}).value, 'RA2311003010001');
check('rule: shorter keyword alone', (M.matchRule('Roll', rules) || {}).value, 'SHORT');
check('rule: exact phrase', (M.matchRule('What is your blood group?', rules) || {}).value, 'O+');
check('rule: no match', M.matchRule('First name', rules), null);
check('rule: empty rules', M.matchRule('Roll number', []), null);
check('rule: incomplete rule skipped', M.matchRule('Roll number', [{ keyword: 'roll number', value: '' }]), null);

/* ---- matchRule: /regex/ keyword ---- */
const reRules = [{ keyword: '/^roll\\s*(no|number)$/i', value: 'R-77' }, { keyword: 'roll number', value: 'PLAIN' }];
check('regex rule matches', (M.matchRule('Roll No', reRules) || {}).value, 'R-77');
check('regex rule does not match other field', M.matchRule('First name', reRules), null);
check('plain rule works when the regex does not match', (M.matchRule('roll number please', reRules) || {}).value, 'PLAIN');
check('longest match wins between regex and plain', (M.matchRule('Roll Number', [{ keyword: '/roll\\s*number/i', value: 'REGEX' }, { keyword: 'roll number', value: 'PLAIN' }]) || {}).value, 'REGEX');
check('broken regex is ignored', M.matchRule('roll number', [{ keyword: '/(/i', value: 'X' }]), null);

console.log(failures === 0 ? 'ALL MATCHER TESTS PASSED (' + (cases.length + essays.length + 4) + ' checks)' : failures + ' FAILURES');
process.exit(failures ? 1 : 0);
