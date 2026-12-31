/* FormPilot content script: detect form fields, fill from the saved profile,
   optionally ask the AI for the leftover questions, highlight what changed and
   show a review panel with Undo. Never submits a form. */
(function () {
  'use strict';

  if (window.__formpilotLoaded) return;
  window.__formpilotLoaded = true;

  var M = window.FormPilotMatcher;
  var state = { ui: null, lastFill: null, filling: false };
  var STYLE_ID = 'formpilot-highlight-style';

  /* ------------------------------------------------------------------ */
  /* settings                                                           */
  /* ------------------------------------------------------------------ */

  // The profile picked in options; falls back to the old single fp_profile.
  function activeProfile(r) {
    var profiles = r.fp_profiles || [];
    if (profiles.length) {
      var found = null;
      for (var i = 0; i < profiles.length; i++) if (profiles[i].id === r.fp_active) { found = profiles[i]; break; }
      if (!found) found = profiles[0];
      if (found && found.data) return found.data;
    }
    return r.fp_profile || {};
  }

  function getSettings() {
    return chrome.storage.local.get(['fp_profiles', 'fp_active', 'fp_profile', 'fp_custom', 'fp_rules', 'fp_ai', 'fp_prefs']).then(function (r) {
      return {
        profile: activeProfile(r),
        custom: r.fp_custom || [],
        rules: r.fp_rules || [],
        ai: r.fp_ai || { enabled: false },
        prefs: r.fp_prefs || {}
      };
    });
  }

  /* ------------------------------------------------------------------ */
  /* small helpers                                                      */
  /* ------------------------------------------------------------------ */

  function siteHost() {
    return (location.hostname || '').toLowerCase();
  }

  // The user can switch FormPilot off for a site from the popup.
  function isSiteDisabled(prefs) {
    var list = (prefs && prefs.disabledSites) || [];
    return list.indexOf(siteHost()) !== -1;
  }

  // Tell the background how many fields this page has (toolbar badge).
  function reportBadge() {
    try {
      var p = chrome.runtime.sendMessage({ type: 'FP_BADGE', count: countFields() });
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }

  function textOf(el) {
    if (!el) return '';
    return String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    var rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    var st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
    return true;
  }

  // Text of a <label> without the text of any control wrapped inside it
  // (a <label>Country <select>…</select></label> would otherwise include the options).
  function labelOnlyText(label) {
    if (!label) return '';
    var clone = label.cloneNode(true);
    var ctrls = clone.querySelectorAll('input, select, textarea, button');
    for (var i = 0; i < ctrls.length; i++) ctrls[i].remove();
    return String(clone.textContent || '').replace(/\s+/g, ' ').trim();
  }

  // querySelectorAll that also walks into open shadow roots (many modern sites
  // render their form inside one).
  function deepQuery(root, selector, out) {
    out = out || [];
    var found = root.querySelectorAll(selector);
    for (var i = 0; i < found.length; i++) out.push(found[i]);
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    var n;
    while ((n = walker.nextNode())) {
      if (n.shadowRoot) deepQuery(n.shadowRoot, selector, out);
    }
    return out;
  }

  // The document or shadow root the element lives in (for id lookups).
  function rootOf(el) {
    var r = el.getRootNode ? el.getRootNode() : document;
    return (r && r.getElementById) ? r : document;
  }

  // Build the text we classify a field by.
  function labelText(el) {
    var parts = [];
    if (el.labels && el.labels.length) {
      for (var i = 0; i < el.labels.length; i++) parts.push(labelOnlyText(el.labels[i]));
    }
    var aria = el.getAttribute('aria-label');
    if (aria) parts.push(aria);
    var lb = el.getAttribute('aria-labelledby');
    if (lb) {
      lb.split(/\s+/).forEach(function (id) {
        var n = rootOf(el).getElementById(id);
        if (n) parts.push(textOf(n));
      });
    }
    var ph = el.getAttribute('placeholder');
    if (ph) parts.push(ph);
    var prev = el.previousElementSibling;
    // a bare <label>Text</label> right before the field, but not a label that
    // wraps some other control (that belongs to the field above).
    if (prev && prev.tagName === 'LABEL' && !prev.querySelector('input, select, textarea')) parts.push(labelOnlyText(prev));
    var wrap = el.closest('label');
    if (wrap) parts.push(labelOnlyText(wrap));
    var fs = el.closest('fieldset');
    if (fs) {
      var lg = fs.querySelector('legend');
      if (lg) parts.push(textOf(lg));
    }
    ['name', 'id', 'title'].forEach(function (a) {
      var v = el.getAttribute(a);
      if (v) parts.push(v);
    });
    return parts.filter(Boolean).join(' | ');
  }

  /* ------------------------------------------------------------------ */
  /* detection                                                          */
  /* ------------------------------------------------------------------ */

  function collectFields() {
    var fields = [];
    var nodes = deepQuery(document, 'input, textarea, select, [contenteditable="true"], [contenteditable=""]');
    var radioGroups = {};
    var radioOrder = [];

    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.closest('#formpilot-root')) continue;
      if (el.disabled || el.readOnly) continue;
      var tag = el.tagName;

      if (tag === 'INPUT') {
        var type = (el.getAttribute('type') || 'text').toLowerCase();
        if (type === 'hidden' || type === 'password' || type === 'submit' || type === 'button' ||
            type === 'reset' || type === 'image' || type === 'file' || type === 'search') continue;
        if (type === 'radio') {
          var gname = el.name || ('__unnamed_' + (el.form ? 'form' : 'doc'));
          if (!radioGroups[gname]) { radioGroups[gname] = []; radioOrder.push(gname); }
          radioGroups[gname].push(el);
          continue;
        }
        if (!isVisible(el)) continue;
        fields.push({
          el: el,
          kind: type === 'checkbox' ? 'checkbox' : 'text',
          type: type,
          hint: labelText(el),
          autocomplete: el.getAttribute('autocomplete') || ''
        });
        continue;
      }

      if (tag === 'TEXTAREA') {
        if (!isVisible(el)) continue;
        fields.push({ el: el, kind: 'textarea', type: 'textarea', hint: labelText(el), autocomplete: '' });
        continue;
      }

      if (tag === 'SELECT') {
        if (!isVisible(el)) continue;
        var opts = [];
        for (var j = 0; j < el.options.length; j++) {
          var o = el.options[j];
          opts.push({ value: o.value, text: textOf(o) });
        }
        fields.push({ el: el, kind: 'select', type: 'select', hint: labelText(el), autocomplete: el.getAttribute('autocomplete') || '', options: opts });
        continue;
      }

      // contenteditable
      if (!isVisible(el)) continue;
      fields.push({ el: el, kind: 'contenteditable', type: 'contenteditable', hint: labelText(el), autocomplete: '' });
    }

    // radio groups: one pseudo-field per group
    for (var k = 0; k < radioOrder.length; k++) {
      var name = radioOrder[k];
      var group = radioGroups[name].filter(isVisible);
      if (!group.length) continue;
      var options = group.map(function (r) {
        var lbl = (r.labels && r.labels[0]) ? labelOnlyText(r.labels[0]) : '';
        if (!lbl) { var w = r.closest('label'); if (w) lbl = labelOnlyText(w); }
        if (!lbl && r.id) {
          var l2 = rootOf(r).querySelector('label[for="' + (window.CSS && CSS.escape ? CSS.escape(r.id) : r.id) + '"]');
          if (l2) lbl = labelOnlyText(l2);
        }
        if (!lbl) lbl = r.getAttribute('aria-label') || '';
        return { el: r, label: lbl || r.value || '', value: r.value };
      });
      fields.push({
        el: group[0],
        kind: 'radio',
        type: 'radio',
        hint: [name, labelText(group[0])].join(' | '),
        autocomplete: '',
        options: options
      });
    }

    for (var n = 0; n < fields.length; n++) fields[n].idx = n;
    return fields;
  }

  function countFields() {
    return collectFields().length;
  }

  /* ------------------------------------------------------------------ */
  /* read / write values                                                */
  /* ------------------------------------------------------------------ */

  function readValue(f) {
    if (f.kind === 'checkbox') return f.el.checked;
    if (f.kind === 'radio') {
      for (var i = 0; i < f.options.length; i++) if (f.options[i].el.checked) return f.options[i].value;
      return null;
    }
    if (f.kind === 'select') return f.el.value;
    if (f.kind === 'contenteditable') return textOf(f.el);
    return f.el.value;
  }

  function isFilled(f) {
    if (f.kind === 'checkbox') return f.el.checked === true;
    var v = readValue(f);
    if (v === null) return false;
    return String(v).trim() !== '';
  }

  function setNativeValue(el, value) {
    var proto = Object.getPrototypeOf(el);
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, value); else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function toDateInputValue(v) {
    var m = String(v).match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
    if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    m = String(v).match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    var d = new Date(v);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    return '';
  }

  function optionLabel(o) {
    return String(o.text != null ? o.text : (o.label != null ? o.label : o.value)).toLowerCase().trim();
  }

  function isPlaceholderOption(o) {
    if (String(o.value).trim() === '') return true;
    return /^(select|choose|please|pick|--)/i.test(optionLabel(o));
  }

  function matchOption(options, value) {
    var v = String(value).toLowerCase().trim();
    if (!v) return -1;
    var i;
    for (i = 0; i < options.length; i++) {
      if (!isPlaceholderOption(options[i]) && String(options[i].value).toLowerCase() === v) return i;
    }
    for (i = 0; i < options.length; i++) {
      if (!isPlaceholderOption(options[i]) && optionLabel(options[i]) === v) return i;
    }
    for (i = 0; i < options.length; i++) {
      if (isPlaceholderOption(options[i])) continue;
      var t = optionLabel(options[i]);
      if (t && (t.indexOf(v) !== -1 || v.indexOf(t) !== -1)) return i;
    }
    return -1;
  }

  function applyValue(f, raw) {
    var value = String(raw == null ? '' : raw).trim();
    if (!value) return false;

    if (f.kind === 'text' || f.kind === 'textarea') {
      if (f.type === 'date' || f.type === 'month' || f.type === 'time' || f.type === 'datetime-local') {
        var iso = toDateInputValue(value);
        if (!iso) return false;
        if (f.type === 'month') iso = iso.slice(0, 7);
        if (f.type === 'time') iso = '00:00';
        setNativeValue(f.el, iso);
        return true;
      }
      if (f.type === 'number') {
        var num = value.replace(/[^0-9.\-]/g, '');
        if (!num || isNaN(Number(num))) return false;
        setNativeValue(f.el, num);
        return true;
      }
      if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return false;
      if (f.type === 'url' && !/^https?:\/\//i.test(value)) value = 'https://' + value;
      setNativeValue(f.el, value);
      return true;
    }

    if (f.kind === 'contenteditable') {
      f.el.textContent = value;
      f.el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }

    if (f.kind === 'select') {
      var idx = matchOption(f.options, value);
      if (idx < 0) return false;
      setNativeValue(f.el, f.options[idx].value);
      return true;
    }

    if (f.kind === 'radio') {
      var pick = null;
      for (var i = 0; i < f.options.length; i++) {
        var o = f.options[i];
        if (optionLabel(o) === value.toLowerCase().trim() || String(o.value).toLowerCase() === value.toLowerCase().trim()) { pick = o; break; }
      }
      if (!pick) {
        for (var j = 0; j < f.options.length; j++) {
          var lab = optionLabel(f.options[j]);
          if (lab && (lab.indexOf(value.toLowerCase().trim()) !== -1 || value.toLowerCase().trim().indexOf(lab) !== -1)) { pick = f.options[j]; break; }
        }
      }
      if (!pick) return false;
      if (!pick.el.checked) {
        pick.el.click();
        if (!pick.el.checked) { pick.el.checked = true; pick.el.dispatchEvent(new Event('change', { bubbles: true })); }
      }
      return true;
    }

    if (f.kind === 'checkbox') {
      var yes = /^(yes|true|1|agree|y|checked|ok|i agree)$/i.test(value);
      if (yes && !f.el.checked) f.el.click();
      return yes;
    }

    return false;
  }

  function capturePrev(f) {
    if (f.kind === 'checkbox') return { checked: f.el.checked };
    if (f.kind === 'radio') {
      var idx = -1;
      for (var i = 0; i < f.options.length; i++) if (f.options[i].el.checked) { idx = i; break; }
      return { radioIdx: idx };
    }
    if (f.kind === 'select') return { selectedIndex: f.el.selectedIndex, value: f.el.value };
    return { value: f.el.value };
  }

  function restorePrev(f, prev) {
    if (f.kind === 'checkbox') {
      if (f.el.checked !== prev.checked) f.el.click();
      return;
    }
    if (f.kind === 'radio') {
      // a radio cannot be unchecked by clicking, so set .checked directly
      for (var i = 0; i < f.options.length; i++) {
        var o = f.options[i].el;
        var want = i === prev.radioIdx;
        if (o.checked !== want) {
          o.checked = want;
          o.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      return;
    }
    if (f.kind === 'select') {
      f.el.selectedIndex = prev.selectedIndex;
      f.el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (f.kind === 'contenteditable') {
      f.el.textContent = prev.value;
      f.el.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    setNativeValue(f.el, prev.value);
  }

  /* ------------------------------------------------------------------ */
  /* highlight + panel (shadow DOM)                                     */
  /* ------------------------------------------------------------------ */

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = [
      '.fp-filled{outline:2px solid #4f8cff !important;outline-offset:1px !important;}',
      '.fp-filled-ai{outline:2px solid #f0a500 !important;outline-offset:1px !important;}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  function markField(f, source) {
    ensureStyle();
    var cls = source === 'ai' ? 'fp-filled-ai' : 'fp-filled';
    if (f.kind === 'radio') {
      f.options.forEach(function (o) { o.el.classList.add(cls); });
    } else {
      f.el.classList.add(cls);
    }
  }

  function clearHighlights() {
    var nodes = document.querySelectorAll('.fp-filled, .fp-filled-ai');
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.remove('fp-filled', 'fp-filled-ai');
  }

  var PANEL_CSS = [
    ':host{all:initial}',
    '.fp-panel{width:330px;max-height:70vh;display:flex;flex-direction:column;background:#fff;color:#111;border:1px solid #e3e3e8;border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,.18);font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;overflow:hidden}',
    '.fp-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #eee;font-weight:600}',
    '.fp-dot{width:9px;height:9px;border-radius:50%;background:#4f8cff}',
    '.fp-badge{margin-left:auto;font-size:11px;font-weight:600;color:#1c4ed8;background:#eaf0ff;padding:2px 7px;border-radius:99px}',
    '.fp-x{border:0;background:none;font-size:18px;line-height:1;color:#888;cursor:pointer;padding:0 2px}',
    '.fp-body{padding:10px 12px 12px;overflow:auto}',
    '.fp-note{margin:0 0 8px;color:#555;font-size:12px}',
    '.fp-list{list-style:none;margin:0 0 10px;padding:0;display:flex;flex-direction:column;gap:4px}',
    '.fp-list li{display:flex;gap:8px;justify-content:space-between;font-size:12px}',
    '.fp-k{color:#666;flex:0 0 42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.fp-v{color:#111;font-weight:600;flex:1;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.fp-src{width:6px;height:6px;border-radius:50%;flex:0 0 6px;margin-top:5px;background:#9aa}',
    '.fp-src-profile{background:#4f8cff}',
    '.fp-src-custom,.fp-src-rule{background:#16a34a}',
    '.fp-src-ai{background:#f0a500}',
    '.fp-more{color:#888}',
    '.fp-err{margin:0 0 8px;color:#b42318;font-size:12px;white-space:pre-wrap}',
    '.fp-actions{display:flex;gap:8px}',
    '.fp-btn{flex:1;border:1px solid #d5d5dd;background:#fff;border-radius:8px;padding:7px 10px;font:inherit;font-weight:600;cursor:pointer}',
    '.fp-btn:hover{background:#f5f5f8}',
    '.fp-undo{background:#111;color:#fff;border-color:#111}',
    '.fp-undo:hover{background:#2b2b2b}'
  ].join('');

  function ensurePanel() {
    if (state.ui) return state.ui;
    var host = document.createElement('div');
    host.id = 'formpilot-root';
    host.style.position = 'fixed';
    host.style.right = '16px';
    host.style.bottom = '16px';
    host.style.zIndex = '2147483647';
    var shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + PANEL_CSS + '</style>' +
      '<div class="fp-panel" hidden>' +
        '<div class="fp-head"><span class="fp-dot"></span><span>FormPilot</span><span class="fp-badge"></span><button class="fp-x" title="Close">×</button></div>' +
        '<div class="fp-body">' +
          '<p class="fp-note">Check the highlighted fields, then submit the form yourself.</p>' +
          '<ul class="fp-list"></ul>' +
          '<p class="fp-err" hidden></p>' +
          '<div class="fp-actions"><button class="fp-btn fp-undo">Undo</button><button class="fp-btn fp-again">Fill again</button></div>' +
        '</div>' +
      '</div>';
    (document.body || document.documentElement).appendChild(host);

    shadow.querySelector('.fp-x').addEventListener('click', function () {
      shadow.querySelector('.fp-panel').hidden = true;
    });
    shadow.querySelector('.fp-undo').addEventListener('click', undoFill);
    shadow.querySelector('.fp-again').addEventListener('click', function () {
      var opts = state.lastFill ? state.lastFill.opts : { useAI: true };
      fillPage(opts);
    });

    state.ui = { host: host, shadow: shadow };
    return state.ui;
  }

  function shortLabel(f) {
    var h = f.hint || '';
    var first = h.split(' | ')[0] || '';
    if (!first) first = f.el.getAttribute('name') || f.el.getAttribute('id') || f.kind;
    first = first.replace(/\s+/g, ' ').trim();
    return first.length > 48 ? first.slice(0, 45) + '…' : first;
  }

  function showPanel(summary) {
    var ui = ensurePanel();
    var panel = ui.shadow.querySelector('.fp-panel');
    panel.hidden = false;

    ui.shadow.querySelector('.fp-badge').textContent = summary.filled + ' filled';

    var list = ui.shadow.querySelector('.fp-list');
    var rows = summary.items.slice(0, 12).map(function (it) {
      return '<li><i class="fp-src fp-src-' + esc(it.source) + '"></i><span class="fp-k">' + esc(it.label) + '</span><span class="fp-v">' + esc(it.value) + '</span></li>';
    }).join('');
    if (summary.items.length > 12) {
      rows += '<li class="fp-more">+' + (summary.items.length - 12) + ' more field(s)</li>';
    }
    list.innerHTML = rows;

    var err = ui.shadow.querySelector('.fp-err');
    if (summary.error) { err.hidden = false; err.textContent = summary.error; }
    else { err.hidden = true; err.textContent = ''; }
  }

  function hidePanel() {
    if (!state.ui) return;
    state.ui.shadow.querySelector('.fp-panel').hidden = true;
  }

  /* ------------------------------------------------------------------ */
  /* AI                                                                 */
  /* ------------------------------------------------------------------ */

  function askAI(fields, profile) {
    var payload = {
      profile: cleanProfile(profile),
      fields: fields.slice(0, 24).map(function (f) {
        var o = { i: f.idx, hint: (f.hint || '').slice(0, 300), kind: f.kind === 'select' ? 'select' : (f.kind === 'radio' ? 'radio' : 'text') };
        if (f.options) o.options = f.options.map(function (x) { return x.text || x.label || x.value; }).slice(0, 30);
        return o;
      })
    };
    return chrome.runtime.sendMessage({ type: 'FP_AI_FILL', payload: payload }).then(function (res) {
      if (!res) throw new Error('No answer from the extension background.');
      if (!res.ok) throw new Error(res.error || 'AI request failed.');
      var map = {};
      var data = res.data || {};
      fields.forEach(function (f, k) {
        var v = data[String(f.idx)];
        if (v != null && String(v).trim() !== '') map[k] = v;
      });
      return map;
    });
  }

  function cleanProfile(p) {
    var out = {};
    Object.keys(p || {}).forEach(function (k) {
      var v = p[k];
      if (v != null && String(v).trim() !== '') out[k] = String(v).slice(0, 2000);
    });
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* fill                                                               */
  /* ------------------------------------------------------------------ */

  function fillPage(opts) {
    if (state.filling) return Promise.resolve({ filled: 0, total: 0 });
    state.filling = true;
    opts = opts || {};
    var useAI = opts.useAI !== false;

    return getSettings().then(function (s) {
      if (isSiteDisabled(s.prefs)) {
        state.filling = false;
        return { filled: 0, total: 0, disabled: true };
      }
      var fields = collectFields();
      if (!fields.length) {
        state.filling = false;
        toast('FormPilot: no form fields found on this page.');
        return { filled: 0, total: 0 };
      }

      var changes = [];
      var items = [];
      var filled = 0;
      var skipped = 0;
      var aiPending = [];

      function applyAndTrack(f, value, source) {
        var prev = capturePrev(f);
        if (!applyValue(f, value)) return false;
        changes.push({ f: f, prev: prev, source: source });
        markField(f, source);
        filled++;
        items.push({ label: shortLabel(f), value: String(value).slice(0, 70), source: source });
        return true;
      }

      // 1. profile + saved answers
      fields.forEach(function (f) {
        var cls = M.classify(f.hint, f.autocomplete);
        f.key = cls.key;

        if (f.kind === 'checkbox') {
          var cAns = M.matchCustom(f.hint, s.custom);
          if (cAns && /^(yes|no|true|false|1|0|agree)$/i.test(String(cAns.answer).trim())) {
            if (!opts.overwrite && isFilled(f)) { skipped++; return; }
            if (applyAndTrack(f, cAns.answer, 'custom')) return;
          } else if (s.prefs.tickConsent && /agree|terms|privacy|consent|acknowledge/i.test(f.hint)) {
            if (!opts.overwrite && isFilled(f)) { skipped++; return; }
            if (applyAndTrack(f, 'yes', 'custom')) return;
          }
          return;
        }

        if (!opts.overwrite && isFilled(f)) { skipped++; return; }

        var value = null;
        var source = null;
        // A question sentence ("Why do you want this role?") can hit a short-field
        // rule by accident; essay-like fields only take the two essay keys.
        var essayLike = M.isEssayLike(f.hint, f.kind);
        var essayKey = cls.key === 'summary' || cls.key === 'coverLetter';
        if (cls.key && (essayKey || !essayLike) && s.profile[cls.key] != null && String(s.profile[cls.key]).trim() !== '') {
          value = s.profile[cls.key];
          source = 'profile';
        } else {
          var rule = M.matchRule(f.hint, s.rules);
          if (rule) {
            value = rule.value;
            source = 'rule';
          } else {
            var c = M.matchCustom(f.hint, s.custom);
            if (c) { value = c.answer; source = 'custom'; }
          }
        }

        if (value != null) {
          if (applyAndTrack(f, value, source)) return;
          // value did not fit (e.g. select had no matching option) -> let AI try
        }
        aiPending.push(f);
      });

      // 2. AI for the leftovers
      var aiError = '';
      var aiCount = 0;
      if (useAI && s.ai && s.ai.enabled && aiPending.length) {
        return askAI(aiPending, s.profile).then(function (map) {
          Object.keys(map).forEach(function (k) {
            var f = aiPending[Number(k)];
            if (f && applyAndTrack(f, map[k], 'ai')) aiCount++;
          });
        }).catch(function (e) {
          aiError = 'AI: ' + (e && e.message ? e.message : String(e));
        }).then(function () {
          return finish();
        });
      }
      return finish();

      function finish() {
        state.lastFill = { changes: changes, opts: opts };
        state.filling = false;
        var summary = { filled: filled, total: fields.length, skipped: skipped, aiCount: aiCount, items: items, error: aiError };
        if (filled > 0) showPanel(summary);
        else if (aiError) showPanel(summary);
        return summary;
      }
    }).catch(function (e) {
      state.filling = false;
      toast('FormPilot: ' + (e && e.message ? e.message : String(e)));
      throw e;
    });
  }

  function undoFill() {
    if (!state.lastFill) return;
    state.lastFill.changes.forEach(function (rec) { restorePrev(rec.f, rec.prev); });
    state.lastFill = null;
    clearHighlights();
    hidePanel();
  }

  /* ------------------------------------------------------------------ */
  /* toast                                                              */
  /* ------------------------------------------------------------------ */

  function toast(msg) {
    var ui = ensurePanel();
    var el = ui.shadow.querySelector('.fp-panel');
    if (!el.hidden) return;
    ui.shadow.querySelector('.fp-badge').textContent = '';
    ui.shadow.querySelector('.fp-list').innerHTML = '';
    ui.shadow.querySelector('.fp-err').hidden = true;
    var note = ui.shadow.querySelector('.fp-note');
    note.textContent = msg;
    el.hidden = false;
    setTimeout(function () { if (el.hidden === false) el.hidden = true; }, 3000);
  }

  /* ------------------------------------------------------------------ */
  /* wiring                                                             */
  /* ------------------------------------------------------------------ */

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'FP_FILL') {
      fillPage(msg.opts || {}).then(function (s) {
        sendResponse({ ok: true, filled: s.filled, total: s.total });
      }).catch(function (e) {
        sendResponse({ ok: false, error: String(e && e.message ? e.message : e) });
      });
      return true;
    }
    if (msg.type === 'FP_COUNT') {
      sendResponse({ count: countFields() });
      return false;
    }
  });

  window.__formpilot = { count: countFields, fill: fillPage, undo: undoFill };

  // Auto-fill on load, and again when a multi-step form adds new fields.
  function startAutoFill(s) {
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (collectFields().length) {
        clearInterval(timer);
        fillPage({ useAI: s.prefs.useAI !== false, overwrite: false });
      } else if (tries >= 12) {
        clearInterval(timer);
      }
    }, 500);

    var pending = null;
    var mo = new MutationObserver(function (muts) {
      var added = false;
      for (var i = 0; i < muts.length && !added; i++) {
        var nodes = muts[i].addedNodes;
        for (var j = 0; j < nodes.length; j++) {
          var n = nodes[j];
          if (n.nodeType !== 1) continue;
          if (n.id === 'formpilot-root' || n.closest('#formpilot-root')) continue;
          added = true;
          break;
        }
      }
      if (!added) return;
      clearTimeout(pending);
      pending = setTimeout(function () {
        if (state.filling) return;
        var fs = collectFields();
        for (var k = 0; k < fs.length; k++) {
          if (!isFilled(fs[k])) { fillPage({ useAI: s.prefs.useAI !== false, overwrite: false }); return; }
        }
      }, 700);
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }

  getSettings().then(function (s) {
    reportBadge();
    if (s.prefs.autoFill && !isSiteDisabled(s.prefs)) startAutoFill(s);
  });
})();
