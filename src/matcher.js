/* FormPilot — shared field classifier.
   Loaded before content.js in the same isolated world; exposes window.FormPilotMatcher. */
(function (global) {
  'use strict';

  // Normalise a hint string: camelCase -> spaced, lowercase, punctuation -> space.
  function normalize(s) {
    return String(s == null ? '' : s)
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Order matters: the first rule that matches wins.
  var RULES = [
    { key: 'email', re: /\b(e mail|email|email address|email id|mail id)\b/ },
    { key: 'phone', re: /\b(phone|mobile|telephone|tel|whatsapp|contact number|cell phone|phone number|mobile number)\b/ },
    { key: 'firstName', re: /\b(first name|given name|forename|fname|firstname)\b/ },
    { key: 'lastName', re: /\b(last name|family name|surname|lname|lastname)\b/ },
    { key: 'fullName', re: /\b(full name|your name|legal name|applicant name|fullname|display name)\b/ },
    { key: 'dob', re: /\b(date of birth|dob|birth date|birthdate|birthday)\b/ },
    { key: 'linkedin', re: /linked\s?in/ },
    { key: 'github', re: /github|git hub/ },
    { key: 'website', re: /\b(website|web site|portfolio|personal website|url|blog)\b/ },
    { key: 'zip', re: /\b(zip|zip code|postal code|postcode|pin code|pincode)\b/ },
    { key: 'city', re: /\b(city|town|district)\b/ },
    { key: 'state', re: /\b(state|province|region|county)\b/ },
    { key: 'country', re: /\bcountry\b/ },
    { key: 'address2', re: /\b(address line 2|address 2|address2|apt|apartment|suite|unit no|unit number)\b/ },
    { key: 'address', re: /\b(address line 1|address 1|address1|street address|street|mailing address|residential address|home address|address)\b/ },
    { key: 'company', re: /\b(company|employer|organization|organisation|firm|current company|company name)\b/ },
    { key: 'jobTitle', re: /\b(job title|position|designation|current role|current title|occupation|job role|role title)\b/ },
    { key: 'school', re: /\b(school|university|college|institution|institute|alma mater)\b/ },
    { key: 'degree', re: /\b(degree|qualification|education level|highest education)\b/ },
    { key: 'major', re: /\b(major|field of study|discipline|specialization|specialisation|branch|stream|course)\b/ },
    { key: 'gradYear', re: /\b(graduation|grad year|graduation year|year of passing|passing year|end year|completion year|year of graduation)\b/ },
    { key: 'gpa', re: /\b(gpa|cgpa|grade point|grade point average|percentage|marks)\b/ },
    { key: 'yearsExperience', re: /\b(years of experience|experience years|total experience|years experience|yoe)\b/ },
    { key: 'salary', re: /\b(salary|expected ctc|compensation|expected pay|expected salary|ctc|expected compensation)\b/ },
    { key: 'startDate', re: /\b(start date|available from|joining date|availability|earliest start|date available)\b/ },
    { key: 'summary', re: /\b(summary|about you|about yourself|bio|profile summary|introduce yourself|personal statement)\b/ },
    { key: 'coverLetter', re: /\b(cover letter|coverletter|motivation letter)\b/ },
    { key: 'gender', re: /\b(gender|sex)\b/ }
  ];

  // HTML autocomplete tokens -> profile key.
  var AUTOCOMPLETE = {
    'given-name': 'firstName',
    'family-name': 'lastName',
    'name': 'fullName',
    'email': 'email',
    'tel': 'phone',
    'tel-national': 'phone',
    'organization': 'company',
    'address-line1': 'address',
    'address-line2': 'address2',
    'address-level1': 'state',
    'address-level2': 'city',
    'postal-code': 'zip',
    'country': 'country',
    'country-name': 'country',
    'bday': 'dob',
    'url': 'website',
    'sex': 'gender'
  };

  var QUESTION_START_RE = /^(why|what|how|describe|explain|tell us|share|walk us|give us|can you|please describe|in your own words)\b/;

  // Classify a field hint (label + placeholder + name + id ...) into a profile key.
  function classify(hint, autocomplete) {
    if (autocomplete) {
      var tokens = String(autocomplete).trim().toLowerCase().split(/\s+/);
      var last = tokens[tokens.length - 1];
      if (AUTOCOMPLETE[last]) return { key: AUTOCOMPLETE[last], via: 'autocomplete' };
    }
    var h = normalize(hint);
    if (!h) return { key: null, via: null };
    if (h === 'name') return { key: 'fullName', via: 'rule' };
    for (var i = 0; i < RULES.length; i++) {
      if (RULES[i].re.test(h)) return { key: RULES[i].key, via: 'rule' };
    }
    return { key: null, via: null };
  }

  // Is this field likely a free-text question (essay) rather than a short fact?
  function isEssayLike(hint, kind) {
    if (kind === 'textarea') return true;
    var raw = String(hint == null ? '' : hint);
    if (raw.indexOf('?') !== -1) return true;
    return QUESTION_START_RE.test(normalize(raw));
  }

  // Custom keyword rules: [{ keyword, value }]. A field whose hint contains the
  // keyword gets that value. The longest matching keyword wins.
  // A keyword written as /regex/ or /regex/i is used as a regular expression.
  function matchRule(hint, rules) {
    if (!rules || !rules.length) return null;
    var raw = String(hint == null ? '' : hint);
    var h = normalize(raw);
    var best = null;
    var bestLen = 0;
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (!r || !r.keyword || !r.value) continue;
      var kw = String(r.keyword).trim();
      var m = kw.match(/^\/(.+)\/([a-z]*)$/);
      if (m) {
        var re = null;
        try { re = new RegExp(m[1], m[2]); } catch (e) { re = null; }
        if (re && re.test(raw) && kw.length > bestLen) { best = r; bestLen = kw.length; }
        continue;
      }
      var k = normalize(kw);
      if (!k) continue;
      if (h.indexOf(k) !== -1 && k.length > bestLen) { best = r; bestLen = k.length; }
    }
    return best;
  }

  // Find a saved reusable answer whose question matches this field's hint.
  function matchCustom(hint, customs) {
    if (!customs || !customs.length) return null;
    var h = normalize(hint);
    if (!h) return null;
    var ht = h.split(' ').filter(function (w) { return w.length > 2; });
    var best = null;
    var bestScore = 0;
    for (var i = 0; i < customs.length; i++) {
      var c = customs[i];
      if (!c || !c.question || !c.answer) continue;
      var q = normalize(c.question);
      if (!q) continue;
      if (h.length >= 8 && (h.indexOf(q) !== -1 || q.indexOf(h) !== -1)) return c;
      var qt = q.split(' ').filter(function (w) { return w.length > 2; });
      if (!qt.length) continue;
      var hit = 0;
      for (var j = 0; j < qt.length; j++) if (ht.indexOf(qt[j]) !== -1) hit++;
      var score = hit / qt.length;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return bestScore >= 0.6 ? best : null;
  }

  global.FormPilotMatcher = {
    normalize: normalize,
    classify: classify,
    isEssayLike: isEssayLike,
    matchCustom: matchCustom,
    matchRule: matchRule,
    RULES: RULES,
    AUTOCOMPLETE: AUTOCOMPLETE
  };
})(window);
