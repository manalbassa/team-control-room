/*
 * Team control room: the page scripts used during setup. Run ONE block at a time with the browser tool's JavaScript
 * runner, in the order SETUP.md gives. The runner accepts "await" at the top level: keep the leading "await" of
 * blocks B to G, or they return before they finish. Change only the line marked "<- change".
 * They never touch the clipboard, never send anything, and read nothing but the files you upload into the file box.
 *
 *   H  in the new Google Sheet: make Extensions > Apps Script open the editor in the same tab
 *   A  add the file box to the page, then upload files into it with the browser tool's file upload
 *   B  list what was loaded, each code file checked against SHA256SUMS.txt
 *   C  put one code file into the file open in the Apps Script editor (refuses if another file is open)
 *   D  after saving and reloading: check every file in the Apps Script editor
 *   E  fill the temporary "Details" script file from the private details file
 *   F  fill the temporary "Seed" script file from the table downloaded from Salesforce (optional)
 *   G  CRM Analytics: paste the daily feed dashboard into the dashboard designer's JSON editor
 *
 * Tested on 11 Dec 2026 in a new Apps Script project (blocks H, A to E: all five files matched after saving and
 * reloading) and in a new CRM Analytics dashboard (blocks A and G: the table filled with the team's rows).
 */

// ------------------------------------------------------------------------------------------------------------------
// H. In the new Google Sheet's tab, BEFORE clicking Extensions > Apps Script. That menu opens the editor in a new tab,
//    which may land outside your tab group. This block keeps the address instead; after the click, wait 3 seconds and
//    run:   location.href = window.__cap[0]; 'opening the editor'
//    Never print window.__cap: the address carries a one-time token.
(() => {
  window.__cap = [];
  window.open = function (u) {
    if (u) window.__cap.push(String(u));
    const fake = { closed: false, focus() {}, close() {}, document: { write() {}, close() {} } };
    Object.defineProperty(fake, 'location', {
      get() { return { set href(v) { window.__cap.push(String(v)); }, replace(v) { window.__cap.push(String(v)); }, assign(v) { window.__cap.push(String(v)); } }; },
      set(v) { window.__cap.push(String(v)); }
    });
    return fake;
  };
  return 'Ready: click Extensions > Apps Script now.';
})();

// ------------------------------------------------------------------------------------------------------------------
// A. Add the file box (run once after each page load). Then upload files into it with the browser tool's file upload:
//    find the element named "Team control room files" and give the absolute paths. Every file is kept by its name in
//    window.__kit.files; SHA256SUMS.txt is also read into window.__kit.want.
(() => {
  window.__kit = window.__kit || { files: {}, want: {} };
  let box = document.getElementById('__kitInput');
  if (!box) {
    box = document.createElement('input');
    box.type = 'file';
    box.multiple = true;
    box.id = '__kitInput';
    box.setAttribute('aria-label', 'Team control room files');
    box.title = 'Team control room files';
    Object.assign(box.style, { position: 'fixed', top: '4px', left: '4px', zIndex: '2147483647', background: '#ffffff',
      border: '2px solid #243168', padding: '4px', font: '13px Tahoma, Verdana, sans-serif' });
    document.body.appendChild(box);
    box.addEventListener('change', async () => {
      for (const f of box.files) {
        const text = await f.text();
        window.__kit.files[f.name] = text;
        if (f.name === 'SHA256SUMS.txt') {
          text.split('\n').forEach((line) => {
            const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line.trim());
            if (m) window.__kit.want[m[2]] = m[1];
          });
        }
      }
      window.__kit.loadedAt = new Date().toISOString();
    });
  }
  return 'File box ready: upload the files into "Team control room files".';
})();

// ------------------------------------------------------------------------------------------------------------------
// B. What was loaded. Run it a few seconds after the upload. Every code file must say "fingerprint OK".
await (async () => {
  const sha = async (t) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))))
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const k = window.__kit || { files: {}, want: {} };
  const out = {};
  for (const name of Object.keys(k.files)) {
    const h = await sha(k.files[name]);
    out[name] = k.files[name].length + ' characters, ' +
      (k.want[name] ? (k.want[name] === h ? 'fingerprint OK' : 'FINGERPRINT DIFFERENT') : 'no fingerprint to compare');
  }
  return Object.keys(out).length ? out : 'Nothing loaded yet: run block A, upload, wait a few seconds, run B again.';
})();

// ------------------------------------------------------------------------------------------------------------------
// C. Put one code file into the Apps Script editor. First click the file's name in the Files list so it is open, then
//    run this block with NAME set to that name. It refuses if another file is open, replaces the whole text of the
//    open file with the uploaded one (the editor's undo keeps the old text) and checks the SHA-256 fingerprint.
await (async () => {
  const NAME = 'Code.gs';   // <- change: appsscript.json, Code.gs, Index.html, Styles.html or App.html
  const sha = async (t) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))))
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const k = window.__kit;
  if (!k || !k.files[NAME]) return 'Not loaded: ' + NAME + '. Run block A and upload the files first.';
  if (!k.want[NAME]) return 'No fingerprint for ' + NAME + ': upload SHA256SUMS.txt too.';
  const open = [...new Set(Array.from(document.querySelectorAll(
    '[role="listbox"][aria-label="Project files"] [role="option"][aria-selected="true"]'))
    .map((o) => o.textContent.replace(/more_vert\s*$/, '').trim()))];
  if (open.length !== 1 || open[0] !== NAME) {
    return 'Refused: the open file is ' + (open.join(', ') || 'unknown') + ', not ' + NAME + '. Click ' + NAME + ' in the Files list first.';
  }
  const eds = monaco.editor.getEditors().filter((e) => e.getModel() && e.getDomNode() && e.getDomNode().offsetParent !== null);
  if (eds.length !== 1) return 'Refused: ' + eds.length + ' visible editors, expected 1. Close any other panel and try again.';
  const model = eds[0].getModel();
  const want = NAME.endsWith('.gs') ? 'js' : NAME.split('.').pop();
  const got = String(model.uri).split('.').pop();
  if (want !== got) return 'Refused: the editor on screen holds a .' + got + ' file, not ' + NAME + '.';
  model.setEOL(monaco.editor.EndOfLineSequence.LF);
  model.pushEditOperations([], [{ range: model.getFullModelRange(), text: k.files[NAME] }], () => null);
  const h = await sha(model.getValue(monaco.editor.EndOfLinePreference.LF));
  return NAME + ': ' + (h === k.want[NAME] ? 'MATCH' : 'DIFFERENT (got ' + h.slice(0, 12) + ', want ' + k.want[NAME].slice(0, 12) + ')');
})();

// ------------------------------------------------------------------------------------------------------------------
// D. After saving (wait for "Saved to Drive") and reloading the editor page: run block A again, upload SHA256SUMS.txt
//    only, then run this. Every code file must be found exactly once, with the right file type.
await (async () => {
  const sha = async (t) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))))
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const want = (window.__kit && window.__kit.want) || {};
  const byHash = {};
  Object.keys(want).forEach((name) => { byHash[want[name]] = name; });
  if (!Object.keys(byHash).length) return 'Upload SHA256SUMS.txt into the file box first (block A).';
  const found = {}, other = [];
  for (const m of monaco.editor.getModels()) {
    const h = await sha(m.getValue(monaco.editor.EndOfLinePreference.LF));
    const name = byHash[h];
    const ext = String(m.uri).split('.').pop();
    if (name && (name.endsWith('.gs') ? 'js' : name.split('.').pop()) === ext) found[name] = (found[name] || 0) + 1;
    else other.push(ext + ' file of ' + m.getValueLength() + ' characters');
  }
  const missing = Object.keys(want).filter((n) => found[n] !== 1);
  const files = [...new Set(Array.from(document.querySelectorAll('[role="listbox"][aria-label="Project files"] [role="option"]'))
    .map((o) => o.textContent.replace(/more_vert\s*$/, '').trim()))];
  return { result: missing.length ? 'NOT ALL MATCH: ' + missing.join(', ') : 'ALL ' + Object.keys(want).length + ' FILES MATCH',
           filesInProject: files, otherModels: other };
})();

// ------------------------------------------------------------------------------------------------------------------
// E. The temporary "Details" script file. Create it first (Files +, Script, type Details, Enter: it opens), with the
//    private details file uploaded through block A. This writes "var DETAILS = {...};" with the settings and the
//    forecasts only, for the function importDetails. Delete the Details file straight after importDetails has run.
await (async () => {
  const k = window.__kit;
  const name = k && Object.keys(k.files).find((n) => /\.json$/i.test(n) && /details/i.test(n));
  if (!name) return 'Upload the private details file (.json) through block A first.';
  let d;
  try { d = JSON.parse(k.files[name]); } catch (e) { return 'The details file is not valid JSON: ' + e.message; }
  if (!d.settings || !Array.isArray(d.forecasts)) return 'The details file has no "settings" or no "forecasts".';
  const open = [...new Set(Array.from(document.querySelectorAll(
    '[role="listbox"][aria-label="Project files"] [role="option"][aria-selected="true"]'))
    .map((o) => o.textContent.replace(/more_vert\s*$/, '').trim()))];
  if (open.length !== 1 || open[0] !== 'Details.gs') return 'Refused: open the script file Details.gs first (it is ' + (open.join(', ') || 'unknown') + ').';
  const model = monaco.editor.getEditors().filter((e) => e.getModel() && e.getDomNode() && e.getDomNode().offsetParent !== null)[0].getModel();
  const text = '// PRIVATE setup details. Run importDetails once, then delete this file.\nvar DETAILS = ' +
    JSON.stringify({ settings: d.settings, forecasts: d.forecasts }, null, 2) + ';\n';
  model.setEOL(monaco.editor.EndOfLineSequence.LF);
  model.pushEditOperations([], [{ range: model.getFullModelRange(), text: text }], () => null);
  const same = model.getValue(monaco.editor.EndOfLinePreference.LF) === text;
  return same ? 'Details.gs filled: ' + Object.keys(d.settings).length + ' settings and ' + d.forecasts.length +
    ' forecast rows. Save, then run importDetails from Code.gs.' : 'DIFFERENT: the editor changed the text; undo and try again.';
})();

// ------------------------------------------------------------------------------------------------------------------
// F. Same-day numbers (optional). Create the script file "Seed" (Files +, Script, type Seed, Enter), with the table's
//    .csv file (downloaded from the daily feed dashboard) uploaded through block A. This writes a function zzSeed
//    that loads it. Save, run zzSeed once (with Seed.gs open), read its result in the Execution log, then delete Seed.
await (async () => {
  const k = window.__kit;
  const name = k && Object.keys(k.files).find((n) => /\.csv$/i.test(n));
  if (!name) return 'Upload the .csv file through block A first.';
  const open = [...new Set(Array.from(document.querySelectorAll(
    '[role="listbox"][aria-label="Project files"] [role="option"][aria-selected="true"]'))
    .map((o) => o.textContent.replace(/more_vert\s*$/, '').trim()))];
  if (open.length !== 1 || open[0] !== 'Seed.gs') return 'Refused: open the script file Seed.gs first (it is ' + (open.join(', ') || 'unknown') + ').';
  const model = monaco.editor.getEditors().filter((e) => e.getModel() && e.getDomNode() && e.getDomNode().offsetParent !== null)[0].getModel();
  const text = '// Loads the table downloaded from Salesforce, once. Run zzSeed, then delete this file.\nfunction zzSeed() {\n' +
    '  var result = seedFromCsvText(' + JSON.stringify(k.files[name]) + ');\n  Logger.log(result);\n  return result;\n}\n';
  model.setEOL(monaco.editor.EndOfLineSequence.LF);
  model.pushEditOperations([], [{ range: model.getFullModelRange(), text: text }], () => null);
  return model.getValue(monaco.editor.EndOfLinePreference.LF) === text ?
    'Seed.gs filled from ' + name + ' (' + k.files[name].split('\n').length + ' lines). Save, then run zzSeed.' : 'DIFFERENT: undo and try again.';
})();

// ------------------------------------------------------------------------------------------------------------------
// G. CRM Analytics: the daily feed dashboard. In a new blank dashboard's designer, press Cmd+E (Mac) or Ctrl+E
//    (Windows) to open the JSON editor (the address ends in /json). Run block A on this page and upload the private
//    details file. Click into the JSON text, press Cmd+A or Ctrl+A to select it all, then run this block: it pastes
//    the whole dashboard (title, a note, the table and its query, and the three datasets it reads) in one go, through
//    a paste event made in the page (the clipboard is not used). Then click Done.
//    Do not build the query by hand: a query that loads several datasets only runs when the dashboard lists them.
await (async () => {
  const k = window.__kit;
  const name = k && Object.keys(k.files).find((n) => /\.json$/i.test(n) && /details/i.test(n));
  if (!name) return 'Upload the private details file (.json) through block A on this page first.';
  const sf = JSON.parse(k.files[name]).salesforce || {};
  if (!sf.dashboard_json) return 'The details file has no salesforce.dashboard_json.';
  const ta = document.activeElement;
  if (!ta || ta.tagName !== 'TEXTAREA') return 'Refused: click into the JSON text and select it all (Cmd+A or Ctrl+A) first.';
  const text = JSON.stringify(sf.dashboard_json, null, 2);
  const dt = new DataTransfer();
  dt.setData('text/plain', text);
  ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  return 'Dashboard pasted (' + text.length + ' characters). Check the first line shows "label": "' + sf.dashboard_json.label + '", then click Done.';
})();
