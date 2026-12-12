/**
 * Team control room (Google Apps Script), version 1.2. Author: Manal Rizq.
 * One file for the whole back end: the nine parts below, in this order: Config, Util, Csv, Payload, Plan, Store, Feed, Setup, Code.
 * The page files are Index.html, Styles.html and App.html; the manifest is appsscript.json.
 * No team values in the code: they live in the Settings and Forecasts tabs of the sheet.
 */

// ====================================================================================================
// Config
// ====================================================================================================

/**
 * Team control room, back end. Config.gs: fixed values, tab layouts and the defaults that setup() types once.
 * Plain literals only: Apps Script loads the files in any order, so nothing here may call a function.
 * Author: Manal Rizq.
 */
var CFG = {
  version: '1.2',
  tz: 'Europe/Madrid',      // Barcelona: the manager's time zone (Central European Time)
  tzLabel: 'Barcelona',
  tzBaseMinutes: 60,        // minutes ahead of UTC in winter; one more in summer (EU rule)
  teamName: 'Team',

  // The daily table (.csv attachment): 16 columns, found by header name, never by position.
  columns: ['kind', 'adr', 'ramp', 'day', 'account', 'opp', 'stage', 'status', 'scoped', 'approved',
            'dm', 'xdr', 'disc', 'scope', 'n', 'arr'],
  // Optional: "oid" = the Salesforce opportunity record ID on "opp" rows (text as given, never filled down).
  // Older files may not have it. Any other unknown column is ignored.
  optionalColumns: ['oid'],
  kinds: ['adr', 'meet', 'held', 'bkd', 'opp', 'xheld', 'qual'],
  textColumns: ['kind', 'adr', 'ramp', 'account', 'opp', 'stage', 'status'],
  dateColumns: ['day', 'scoped', 'approved'],
  countColumns: ['dm', 'xdr', 'disc', 'scope', 'n'],
  metrics: ['dm', 'xdr', 'disc', 'scope'],
  headerSearchRows: 20,

  // The morning run (Barcelona time)
  triggerHour: 5,          // the daily trigger runs between 5 and 6 am
  retryMinutes: 15,        // one-off retry while the email has not arrived
  cutoffMinutes: 435,      // 7:15 am: from then on, "Not updated today"
  lockWaitMs: 30000,

  // Payload and cache
  historyDays: 120,
  commitLeadDays: 6,       // commits: weeks whose Monday is in the quarter or up to 6 days before it
  cacheSeconds: 21600,     // 6 hours, the longest CacheService keeps a value
  cacheChunkChars: 30000,  // 30,000 UTF-16 units are at most 90 KB in UTF-8 (CacheService takes 100 KB a value)
  cacheKey: 'tcr_payload',
  logKeep: 500,
  logDetailMax: 45000,

  tabs: {
    settings: 'Settings', forecasts: 'Forecasts', latest: 'Latest', history: 'History',
    commits: 'Commits', log: 'Log', seed: 'Seed'
  },
  headers: {
    Settings: ['Key', 'Value', 'Note'],
    Forecasts: ['ADR', 'DMs', 'XDR DMs', 'Discovery NWLs', 'Scope NWLs'],
    History: ['date', 'name', 'dm', 'xdr', 'disc', 'scope', 'booked_ahead', 'opps'],
    Commits: ['week_start', 'adr', 'commit_total', 'commit_solo', 'results_typed', 'booked_typed'],
    Log: ['time', 'action', 'status', 'details']
  },

  // Settings tab: Key | Value | Note. setup() adds any missing key at the end and never changes a typed value.
  // No team values here: the private details file fills them in (importDetails), or they are typed by hand.
  settingsDefaults: [
    ['manager_name', '', 'Name shown on the page: the manager whose team this is.'],
    ['quarter_name', '', 'The current quarter, as the reports name it.'],
    ['quarter_start', '', 'First day of the quarter, written yyyy-mm-dd.'],
    ['quarter_end', '', 'Last day of the quarter, written yyyy-mm-dd.'],
    ['next_quarter_name', '', 'The next quarter, shown in the quarter menu.'],
    ['next_quarter_start', '', 'First day of the next quarter, yyyy-mm-dd.'],
    ['next_quarter_end', '', 'Last day of the next quarter, yyyy-mm-dd.'],
    ['target_dm', '', 'Team target for the quarter: DMs.'],
    ['target_xdr', '', 'Team target for the quarter: XDR DMs.'],
    ['target_disc', '', 'Team target for the quarter: Discovery NWLs.'],
    ['target_scope', '', 'Team target for the quarter: Scope NWLs.'],
    ['allowed_emails', '', 'Who else may open the page: email addresses, separated by commas. The owner always can.'],
    ['editors', '', 'Who may change targets and forecasts from the page: email addresses, separated by commas. The owner always can. An editor also needs to be in allowed_emails to open the page.'],
    ['feed_query', 'has:attachment filename:csv newer_than:2d "daily feed"', 'Gmail search that finds the daily Salesforce email.'],
    ['feed_sender', '', 'Optional: the sender address of the daily email; added to the search as from:.'],
    ['plan_sheet_id', '', 'Optional: the weekly plan sheet with the Monday commits (read only). Empty means no commits.'],
    ['plan_tab', '', 'The tab of the weekly plan sheet that holds the commits.'],
    ['source_name', 'Salesforce', 'The name the page gives the source of the numbers.'],
    ['plan_name', 'weekly plan', 'The name the page gives the weekly plan sheet.'],
    ['forecast_sheet_name', 'forecast sheet', 'The name the page gives the sheet the targets and forecasts come from.'],
    ['salesforce_url', '', 'Optional: the Salesforce address, such as https://yourcompany.lightning.force.com, so opportunity names open in Salesforce.'],
    ['short_names', '', 'Optional: shorter names for the page where space is tight, written Full Name = Short, such as Christopher Jones = Chris. Several: separate them with semicolons.'],
    ['last_update', '', 'Written by the script: time of the last good update (UTC).'],
    ['last_status', '', 'Written by the script: ok, seed, not_updated_today or error.'],
    ['last_message', '', 'Written by the script: what happened in the last run.'],
    ['last_email_date', '', 'Written by the script: when the email behind the numbers arrived (UTC).'],
    ['last_rows', '', 'Written by the script: rows in the last good update.'],
    ['last_source', '', 'Written by the script: email, manual or seed.']
  ],
  // importDetails never writes these: who may open or change the page, and the sender, are the owner's own choice.
  detailsSkip: ['allowed_emails', 'editors', 'feed_sender'],
  // Settings that are names shown on the page: plain text, at most 80 characters.
  nameKeys: ['manager_name', 'source_name', 'plan_name', 'forecast_sheet_name', 'plan_tab'],
  statusKeys: ['last_update', 'last_status', 'last_message', 'last_email_date', 'last_rows', 'last_source'],

  // Changing targets and forecasts from the page (saveSettings)
  editKeys: ['quarter_name', 'quarter_start', 'quarter_end', 'next_quarter_name', 'next_quarter_start', 'next_quarter_end'],
  editLabels: {
    quarter_name: 'Quarter name', quarter_start: 'Quarter start', quarter_end: 'Quarter end',
    next_quarter_name: 'Next quarter name', next_quarter_start: 'Next quarter start', next_quarter_end: 'Next quarter end'
  },
  metricLabels: { dm: 'DMs', xdr: 'XDR DMs', disc: 'Discovery NWLs', scope: 'Scope NWLs' },
  maxNumber: 100000,
  maxForecastRows: 100,
  maxNameLength: 100,

  // Forecasts tab rows typed by setup() when the tab is new: none in this edition. importDetails copies them from the
  // private details file; they can also be typed by hand (names exactly as in the daily table).
  forecastDefaults: [],

  // The weekly plan sheet (tab plan_tab): the header row under each "Week dd/mm/yy commits (Monday)" title.
  // Fallback columns (0 = A) are used only when a header label is not found.
  plan: {
    anchor: 'ADR FCST: Total DMs',
    fields: [
      ['commit', 'ADR FCST: Total DMs', 1],
      ['solo', 'ADR FCST: Solo DMs', 2],
      ['results', 'Results DMs', 3],
      ['booked', 'Total meetings booked', 5]
    ]
  },

  // The clocks in the overview's top band, the first in bold: the team's places. Any IANA time zone works.
  clocks: [
    { label: 'Barcelona', tz: 'Europe/Madrid' },
    { label: 'Dublin', tz: 'Europe/Dublin' },
    { label: 'Dubai', tz: 'Asia/Dubai' }
  ],

  // House style for the tabs setup() creates (Google Sheets: Verdana stands in for Tahoma).
  style: { navy: '#243168', white: '#FFFFFF', ink: '#1B1F2A', soft: '#2C3A78', font: 'Verdana' }
};

// ====================================================================================================
// Util
// ====================================================================================================

/**
 * Team control room, back end. Util.gs: small pure helpers (dates, the team's clock, numbers, text, safe JSON).
 * They use no Google service, except Utilities.formatDate when it exists (in Apps Script). The tests on the Mac
 * run the built-in fallback for the team's clock instead.
 */

function pad2_(n) { return (n < 10 ? '0' : '') + n; }

/** 'yyyy-MM-dd' for a real calendar date, else ''. */
function ymd_(y, m, d) {
  y = Number(y); m = Number(m); d = Number(d);
  if (!(y >= 1900 && y <= 2999) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return '';
  if (Math.floor(y) !== y || Math.floor(m) !== m || Math.floor(d) !== d) return '';
  var t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return '';
  return y + '-' + pad2_(m) + '-' + pad2_(d);
}

function isYmd_(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s === null || s === undefined ? '' : s));
  return !!m && ymd_(m[1], m[2], m[3]) === s;
}

function ymdToUtc_(s) { var p = String(s).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }

function addDays_(s, n) {
  var t = new Date(ymdToUtc_(s) + n * 86400000);
  return ymd_(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** 0 = Sunday ... 6 = Saturday. */
function weekday_(s) { return new Date(ymdToUtc_(s)).getUTCDay(); }

function monthNames_() {
  return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
          'November', 'December'];
}

function dayNames_() { return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']; }

/** "10 Dec 2026" from "2026-12-10" ('' stays ''). */
function formatDay_(s) {
  if (!isYmd_(s)) return String(s || '');
  var p = s.split('-');
  return (+p[2]) + ' ' + monthNames_()[+p[1] - 1].slice(0, 3) + ' ' + p[0];
}

// ---------- the team's clock (CFG.tz: Barcelona) ----------

/** Day of the month of the last Sunday of a month (monthIndex 0 = January), in UTC. */
function lastSundayUtc_(y, monthIndex) {
  var last = new Date(Date.UTC(y, monthIndex + 1, 0));
  return last.getUTCDate() - last.getUTCDay();
}

/**
 * Minutes the team's clock is ahead of UTC: CFG.tzBaseMinutes, plus 60 from 01:00 UTC on the last Sunday of March
 * to 01:00 UTC on the last Sunday of October (the EU summer time rule). The fallback when Utilities is not there.
 */
function zoneOffsetMinutes_(date) {
  var y = date.getUTCFullYear();
  var start = Date.UTC(y, 2, lastSundayUtc_(y, 2), 1, 0, 0);
  var end = Date.UTC(y, 9, lastSundayUtc_(y, 9), 1, 0, 0);
  var t = date.getTime();
  return CFG.tzBaseMinutes + (t >= start && t < end ? 60 : 0);
}

/** The team's date and time of a moment, worked out without any Google service. */
function zonePartsPure_(date) {
  var t = new Date(date.getTime() + zoneOffsetMinutes_(date) * 60000);
  return partsOf_(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes(),
                  t.getUTCSeconds());
}

function partsOf_(y, m, d, h, mi, s) {
  return { date: ymd_(y, m, d), y: y, m: m, d: d, hour: h, minute: mi, second: s, minutes: h * 60 + mi };
}

/** The team's date and time of a moment: Utilities.formatDate in Apps Script, the pure fallback elsewhere. */
function zoneParts_(date) {
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
    var p = Utilities.formatDate(date, CFG.tz, 'yyyy-MM-dd-HH-mm-ss').split('-');
    return partsOf_(+p[0], +p[1], +p[2], +p[3], +p[4], +p[5]);
  }
  return zonePartsPure_(date);
}

function zoneDate_(date) { return zoneParts_(date).date; }

/** "5:12 am": a time of day on the 12-hour clock. */
function clock12_(hour, minute) {
  var h = hour % 12 === 0 ? 12 : hour % 12;
  return h + ':' + pad2_(minute) + ' ' + (hour < 12 ? 'am' : 'pm');
}

/** "7:15 am" for 435 minutes after midnight. */
function clockMinutes_(m) { return clock12_(Math.floor(m / 60) % 24, m % 60); }

/** True before the cut-off: 7:15 am, the team's time. */
function isBeforeCutoff_(date) { return zoneParts_(date).minutes < CFG.cutoffMinutes; }

/** "Thursday 10 December 2026, 5:12 am (Barcelona)" */
function formatAsOf_(date) {
  var p = zoneParts_(date);
  return dayNames_()[weekday_(p.date)] + ' ' + p.d + ' ' + monthNames_()[p.m - 1] + ' ' + p.y + ', ' +
    clock12_(p.hour, p.minute) + ' (' + CFG.tzLabel + ')';
}

/** "10 Dec 2026, 5:12 am" */
function formatAsOfShort_(date) {
  var p = zoneParts_(date);
  return formatDay_(p.date) + ', ' + clock12_(p.hour, p.minute);
}

/** "2026-12-10 05:12:33", the team's time, for the Log tab (24-hour, so the rows sort). */
function zoneStamp_(date) {
  var p = zoneParts_(date);
  return p.date + ' ' + pad2_(p.hour) + ':' + pad2_(p.minute) + ':' + pad2_(p.second);
}

/** A Date from an ISO text, or null. */
function parseIso_(s) {
  if (!s) return null;
  if (Object.prototype.toString.call(s) === '[object Date]') return isNaN(s.getTime()) ? null : s;
  var d = new Date(String(s));
  return isNaN(d.getTime()) ? null : d;
}

// ---------- values from the feed and the sheets ----------

function isDate_(v) { return Object.prototype.toString.call(v) === '[object Date]'; }

/** Trimmed text; "-" and empty both mean empty. */
function cleanText_(v) {
  if (v === null || v === undefined) return '';
  var s = String(v).replace(/^\ufeff/, '').replace(/\u00a0/g, ' ').trim();
  return s === '-' ? '' : s;
}

/**
 * Reads the date forms the feed may use: 2026-12-09, 2026-12-9, 2026-12-09T10:22:00.000Z (date part as written),
 * 12/9/2026 (US month/day/year) and Date objects from a sheet (tz: the sheet's time zone, the team's if not given).
 * order: how to read slash dates: 'mdy' (US, the default), 'dmy', or 'conflict' (refused).
 * Returns {value: 'yyyy-MM-dd' or '', ok}. Empty and "-" give {value: '', ok: true}.
 */
function normaliseDate_(v, tz, order) {
  if (v === null || v === undefined) return { value: '', ok: true };
  if (isDate_(v)) {
    if (isNaN(v.getTime())) return { value: '', ok: false };
    if (tz && typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
      return { value: Utilities.formatDate(v, tz, 'yyyy-MM-dd'), ok: true };
    }
    return { value: zoneDate_(v), ok: true };
  }
  var s = cleanText_(v), r, m;
  if (s === '') return { value: '', ok: true };
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ][0-9:.]*(?:Z|[+\-]\d{2}:?\d{2})?)?$/.exec(s);
  if (m) { r = ymd_(m[1], m[2], m[3]); return { value: r, ok: r !== '' }; }
  m = slashDate_(s);
  if (m) {
    if (order === 'conflict') return { value: '', ok: false };
    r = order === 'dmy' ? ymd_(m[3], m[2], m[1]) : ymd_(m[3], m[1], m[2]);
    return { value: r, ok: r !== '' };
  }
  return { value: '', ok: false };
}

/** [whole, first, second, year] for "12/9/2026" (with an optional time), else null. */
function slashDate_(s) {
  return /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp][Mm])?)?$/.exec(String(s));
}

/**
 * How a file writes slash dates, from the values themselves: a first number over 12 means day/month/year, a second
 * number over 12 means month/day/year (US). Both in one file: 'conflict'. Neither: US, as agreed for the feed.
 * Returns {order: 'mdy' | 'dmy' | 'conflict', count, evidence: bool}.
 */
function slashDateOrder_(values) {
  var dayFirst = 0, monthFirst = 0, count = 0;
  (values || []).forEach(function (v) {
    if (typeof v !== 'string') return;
    var m = slashDate_(cleanText_(v));
    if (!m) return;
    count++;
    if (+m[1] > 12) dayFirst++;
    if (+m[2] > 12) monthFirst++;
  });
  var order = dayFirst && monthFirst ? 'conflict' : dayFirst ? 'dmy' : 'mdy';
  return { order: order, count: count, evidence: !!(dayFirst || monthFirst) };
}

/**
 * Reads a number: "1,234,567", "1234567.0", " 12 ", "$1,200.50" or a real number.
 * Returns {value: number or null, ok, empty}.
 */
function parseNumber_(v) {
  if (typeof v === 'number') return isFinite(v) ? { value: v, ok: true, empty: false } : { value: null, ok: false, empty: false };
  var s = cleanText_(v);
  if (s === '') return { value: null, ok: true, empty: true };
  var t = s.replace(/[\s\u00a0\u202f,]/g, '').replace(/^([+\-]?)[$\u20ac\u00a3]/, '$1');
  if (!/^[+\-]?(\d+\.?\d*|\.\d+)(e[+\-]?\d+)?$/i.test(t)) return { value: null, ok: false, empty: false };
  return { value: parseFloat(t), ok: true, empty: false };
}

function normName_(s) { return String(s === null || s === undefined ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim(); }

/** Text for a sheet cell: text that Sheets would read as a formula keeps a leading apostrophe. */
function cellText_(s) {
  s = s === null || s === undefined ? '' : String(s);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** The reverse of cellText_, in case a sheet returns the apostrophe. */
function uncellText_(s) {
  if (typeof s !== 'string') return s;
  return /^'[=+\-@]/.test(s) ? s.slice(1) : s;
}

function escapeHtml_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** JSON that can sit inside a <script> element: no "<", no line or paragraph separators. */
function safeJsonForHtml_(json) {
  return String(json).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** Splits text into pieces of at most `size` UTF-16 units, never between the two halves of a surrogate pair. */
function chunkString_(s, size) {
  var out = [], i = 0, n = s.length, end, c;
  while (i < n) {
    end = Math.min(i + size, n);
    if (end < n) {
      c = s.charCodeAt(end - 1);
      if (c >= 0xD800 && c <= 0xDBFF) end = end - 1 > i ? end - 1 : end + 1;
    }
    out.push(s.substring(i, end));
    i = end;
  }
  return out;
}

/** 1234567 -> "1,234,567" (rounded to a whole number). */
function fmtInt_(n) {
  var s = String(Math.round(Number(n) || 0)), neg = s.charAt(0) === '-';
  if (neg) s = s.slice(1);
  return (neg ? '-' : '') + s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function errorText_(err) { return String(err && err.message ? err.message : err); }

// ---------- names the page and the Log give the sources (Settings) ----------

/** The name of the source of the numbers (Settings source_name), or "Salesforce" when it is empty. */
function sourceName_(settings) { return cleanText_((settings || {}).source_name) || 'Salesforce'; }

/** "the " and the name of the weekly plan sheet (Settings plan_name), or "the weekly plan" when it is empty. */
function planName_(settings) { return 'the ' + (cleanText_((settings || {}).plan_name) || 'weekly plan'); }

/** The Salesforce address without a trailing slash when it is a Salesforce address (https, force.com or salesforce.com), else ''. */
function salesforceUrl_(value) {
  var u = cleanText_(value).replace(/\/+$/, '');
  return /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(force\.com|salesforce\.com)$/i.test(u) ? u : '';
}

// ====================================================================================================
// Csv
// ====================================================================================================

/**
 * Team control room, back end. Csv.gs: reads the daily table. Pure functions only (tested on the Mac).
 * The table: 16 columns, found by header name. Robust to the CRM Analytics look: an empty kind or adr is filled
 * down from the row above, "-" means empty, numbers may carry thousands separators, dates come in several forms.
 */

/**
 * CSV reader: quoted fields, doubled quotes, commas and line breaks inside quotes, CRLF, LF or CR, a leading BOM.
 * Returns {rows: [[text]], unterminatedQuote: bool}.
 */
function parseCsvDetailed_(text) {
  var s = text === null || text === undefined ? '' : String(text);
  if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
  var rows = [], row = [], field = '', i = 0, n = s.length, inQuotes = false, c;
  while (i < n) {
    c = s.charAt(i);
    if (inQuotes) {
      if (c === '"') {
        if (s.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"' && field === '') { inQuotes = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\r' || c === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
      i += (c === '\r' && s.charAt(i + 1) === '\n') ? 2 : 1;
      continue;
    }
    field += c; i++;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return { rows: rows, unterminatedQuote: inQuotes };
}

function parseCsv_(text) { return parseCsvDetailed_(text).rows; }

function isEmptyRow_(row) {
  if (!row || !row.length) return true;
  for (var i = 0; i < row.length; i++) if (cleanText_(row[i]) !== '') return false;
  return true;
}

function cleanHeader_(v) { return cleanText_(v).replace(/^"|"$/g, '').toLowerCase(); }

/** {column name: index} for a header row (first occurrence wins). */
function headerIndex_(row) {
  var idx = {};
  for (var i = 0; i < row.length; i++) {
    var h = cleanHeader_(row[i]);
    if (h && !(h in idx)) idx[h] = i;
  }
  return idx;
}

function missingColumns_(idx) { return CFG.columns.filter(function (c) { return !(c in idx); }); }

/** The 16 required columns, then the optional ones: the header of the Latest tab. */
function latestColumns_() { return CFG.columns.concat(CFG.optionalColumns); }

/**
 * Turns the table (rows of text, numbers or Date objects) into clean rows and checks it.
 * opts.tz: time zone for Date objects read from a sheet.
 * Returns {ok, errors, warnings, rows, counts, sums, problems: [{row, column, value}], filled: {kind, adr},
 *          skipped, unknownKinds, headerRow}.
 * Rows: {kind, adr, ramp, day, account, opp, stage, status, scoped, approved (yyyy-MM-dd or ''), dm, xdr, disc,
 *        scope, n (whole numbers), arr (number or null), oid (text, '' when the column is missing or empty)}.
 */
function normaliseFeed_(table, opts) {
  opts = opts || {};
  var res = { ok: false, errors: [], warnings: [], rows: [], counts: {}, sums: {}, problems: [],
              filled: { kind: 0, adr: 0, adrWithKind: 0 }, skipped: 0, unknownKinds: {}, headerRow: 0, dateOrder: 'mdy' };
  CFG.kinds.forEach(function (k) {
    res.counts[k] = 0;
    res.sums[k] = { dm: 0, xdr: 0, disc: 0, scope: 0, n: 0, arr: 0 };
  });
  if (!table || !table.length || table.every(isEmptyRow_)) {
    res.errors.push('The table is empty.');
    return res;
  }

  // The header: the first row (near the top) that holds all 16 names.
  var h = -1, firstFull = -1, idx = null, r;
  for (r = 0; r < table.length && r < CFG.headerSearchRows; r++) {
    if (isEmptyRow_(table[r])) continue;
    if (firstFull < 0) firstFull = r;
    var cand = headerIndex_(table[r]);
    if (missingColumns_(cand).length === 0) { h = r; idx = cand; break; }
  }
  if (h < 0) {
    if (firstFull < 0) {
      res.errors.push('No header row in the first ' + CFG.headerSearchRows + ' rows.');
      return res;
    }
    var seen = table[firstFull].map(cleanHeader_).filter(function (x) { return x; });
    res.errors.push('The header row is not the expected one. Missing: ' + missingColumns_(headerIndex_(table[firstFull])).join(', ') +
      '. Found: ' + (seen.slice(0, 20).join(', ') || 'nothing') + (seen.length > 20 ? ' and more' : '') + '.');
    return res;
  }
  res.headerRow = h + 1;

  // Slash dates: month/day/year (US) unless the file itself shows day/month/year.
  var slashValues = [];
  for (r = h + 1; r < table.length; r++) {
    CFG.dateColumns.forEach(function (c) { var i = idx[c]; if (i !== undefined && table[r] && i < table[r].length) slashValues.push(table[r][i]); });
  }
  var slash = slashDateOrder_(slashValues);
  res.dateOrder = slash.order;
  if (slash.count && slash.order === 'dmy') res.warnings.push(slash.count + ' date(s) written with slashes read as day/month/year (the file has days over 12 first).');
  if (slash.count && slash.order === 'conflict') res.warnings.push(slash.count + ' date(s) written with slashes not read: the file mixes day/month and month/day.');
  if (slash.count && slash.order === 'mdy' && !slash.evidence) res.warnings.push(slash.count + ' date(s) written with slashes read as month/day/year (US); no date in the file tells the order apart.');

  var prevKind = '', prevAdr = '';
  for (r = h + 1; r < table.length; r++) {
    var raw = table[r];
    if (isEmptyRow_(raw)) continue;
    var line = r + 1;
    var get = cellGetter_(raw, idx);

    var kind = cleanText_(get('kind')).toLowerCase();
    if (!kind && prevKind) { kind = prevKind; res.filled.kind++; }
    var adr = cleanText_(get('adr'));
    if (!adr && prevAdr) {
      adr = prevAdr; res.filled.adr++;
      if (cleanText_(get('kind'))) res.filled.adrWithKind++;
    }
    if (!kind) { res.skipped++; res.warnings.push('Row ' + line + ': no kind; skipped.'); continue; }
    prevKind = kind; prevAdr = adr;
    if (CFG.kinds.indexOf(kind) < 0) {
      res.skipped++;
      res.unknownKinds[kind] = (res.unknownKinds[kind] || 0) + 1;
      continue;
    }
    if (!adr) { res.skipped++; res.warnings.push('Row ' + line + ': no ADR name; skipped.'); continue; }

    var row = { kind: kind, adr: adr };
    ['ramp', 'account', 'opp', 'stage', 'status'].forEach(function (c) { row[c] = cleanText_(get(c)); });
    row.oid = cleanText_(get('oid'));   // optional; text exactly as given; never filled down
    CFG.dateColumns.forEach(function (c) {
      var v = get(c), d = normaliseDate_(v, opts.tz, slash.order);
      if (!d.ok) res.problems.push({ row: line, column: c, value: String(v) });
      row[c] = d.value;
    });
    CFG.countColumns.forEach(function (c) {
      var v = get(c), p = parseNumber_(v);
      if (!p.ok) res.problems.push({ row: line, column: c, value: String(v) });
      row[c] = p.ok && !p.empty ? Math.round(p.value) : 0;
    });
    var a = parseNumber_(get('arr'));
    if (!a.ok) res.problems.push({ row: line, column: 'arr', value: String(get('arr')) });
    row.arr = a.ok && !a.empty ? Math.round(a.value * 100) / 100 : null;

    res.rows.push(row);
    res.counts[kind]++;
    var s = res.sums[kind];
    s.dm += row.dm; s.xdr += row.xdr; s.disc += row.disc; s.scope += row.scope; s.n += row.n; s.arr += row.arr || 0;
  }

  if (res.filled.adrWithKind) {
    res.warnings.push(res.filled.adrWithKind + ' row(s) had a kind but no ADR name: the name was taken from the row above. Check the export.');
  }
  Object.keys(res.unknownKinds).forEach(function (k) {
    res.warnings.push(res.unknownKinds[k] + ' row(s) of unknown kind "' + k + '" skipped.');
  });
  if (res.counts.adr === 0) res.errors.push('No "adr" row: the table holds no ADR totals.');
  res.ok = res.errors.length === 0;
  return res;
}

function cellGetter_(raw, idx) {
  return function (col) {
    var i = idx[col];
    if (i === undefined || i >= raw.length) return '';
    var v = raw[i];
    return typeof v === 'string' ? uncellText_(v) : v;
  };
}

/** Text in, checked rows out. */
function parseFeedText_(text, opts) {
  var p = parseCsvDetailed_(text);
  var res = normaliseFeed_(p.rows, opts);
  if (p.unterminatedQuote) res.warnings.push('The file ends inside a quoted field: the last row may be cut.');
  return res;
}

/** "adr 8 (dm 180, xdr 49, disc 45, scope 31); meet 52 (n 59); ...": compare with the query editor's totals. */
function summariseFeed_(res) {
  var c = res.counts, s = res.sums;
  return 'adr ' + c.adr + ' (dm ' + fmtInt_(s.adr.dm) + ', xdr ' + fmtInt_(s.adr.xdr) + ', disc ' + fmtInt_(s.adr.disc) +
    ', scope ' + fmtInt_(s.adr.scope) + '); meet ' + c.meet + ' (n ' + fmtInt_(s.meet.n) + '); held ' + c.held +
    ' (n ' + fmtInt_(s.held.n) + '); bkd ' + c.bkd + ' (n ' + fmtInt_(s.bkd.n) + '); opp ' + c.opp + ' (n ' +
    fmtInt_(s.opp.n) + ', arr ' + fmtInt_(s.opp.arr) + '); xheld ' + c.xheld + ' (n ' + fmtInt_(s.xheld.n) + '); qual ' + c.qual +
    ' (n ' + fmtInt_(s.qual.n) + ')';
}

/** The values that could not be read, for the Log (at most `max`). */
function describeProblems_(problems, max) {
  max = max || 20;
  var list = problems.slice(0, max).map(function (p) { return 'row ' + p.row + ' ' + p.column + ' "' + p.value + '"'; });
  if (problems.length > max) list.push('and ' + (problems.length - max) + ' more');
  return list.join('; ');
}

// ====================================================================================================
// Payload
// ====================================================================================================

/**
 * Team control room, back end. Payload.gs: what the page receives, built by pure functions (tested on the Mac).
 * buildPayload_(input) takes {settings, forecasts, latestRows, history, commits, status, now, viewer} and reads nothing
 * else (viewer: {canEdit} for the person asking). The page works out statuses, alerts, wins, the week ahead, trends
 * and the 1:1 pages itself. Also here: the checks for changing targets and forecasts from the page.
 */

function buildPayload_(input) {
  input = input || {};
  var settings = input.settings || {};
  var now = input.now || new Date();
  var rows = input.latestRows || [];
  var problems = settingsProblems_(settings);

  // When the numbers are from: the last good update.
  var st = input.status || {};
  var updated = parseIso_(st.updated);
  var today = updated ? zoneDate_(updated) : zoneDate_(now);

  // Quarters and targets
  var targets = {};
  CFG.metrics.forEach(function (k) {
    var p = parseNumber_(settings['target_' + k]);
    targets[k] = p.ok && !p.empty ? p.value : 0;
  });
  var quarters = [
    { name: cleanText_(settings.quarter_name), start: cleanText_(settings.quarter_start),
      end: cleanText_(settings.quarter_end), targets: targets },
    { name: cleanText_(settings.next_quarter_name), start: cleanText_(settings.next_quarter_start),
      end: cleanText_(settings.next_quarter_end), targets: null }
  ];

  // ADRs: everyone with an "adr" row.
  var byName = {}, names = [];
  rows.forEach(function (r) {
    if (r.kind !== 'adr') return;
    var a = byName[r.adr];
    if (!a) {
      a = byName[r.adr] = { name: r.adr, ramping: false, actual: { dm: 0, xdr: 0, disc: 0, scope: 0 },
                            forecast: { dm: 0, xdr: 0, disc: 0, scope: 0 }, held: {}, booked: {}, bkd: {},
                            xheld: {}, qual: {} };
      names.push(r.adr);
    } else {
      problems.push('Two "adr" rows for ' + r.adr + ': their numbers are added together.');
    }
    if (normName_(r.ramp) === 'ramping') a.ramping = true;
    CFG.metrics.forEach(function (k) { a.actual[k] += r[k] || 0; });
  });

  // Short names for tight spots on the page (Settings short_names).
  var shorts = shortNamesFrom_(settings.short_names).map;
  names.forEach(function (n) { byName[n].short = shorts[normName_(n)] || ''; });

  // Team totals
  var team = { dm: 0, xdr: 0, disc: 0, scope: 0, approved: 0, booked: 0 };
  names.forEach(function (n) { CFG.metrics.forEach(function (k) { team[k] += byName[n].actual[k]; }); });

  // Day maps and opportunities
  var opps = [];
  var mapOf = { held: 'held', meet: 'booked', bkd: 'bkd', xheld: 'xheld', qual: 'qual' };
  rows.forEach(function (r) {
    if (mapOf[r.kind]) {
      if (r.kind === 'meet') team.booked += r.n || 0;
      var a = byName[r.adr];
      if (a && r.day) {
        var m = a[mapOf[r.kind]];
        m[r.day] = (m[r.day] || 0) + (r.n || 0);
      }
    } else if (r.kind === 'opp') {
      if (normName_(r.status) === 'approved') team.approved++;
      opps.push({ adr: r.adr, account: r.account || '', name: r.opp || '', stage: r.stage || '', status: r.status || '',
                  opened: r.day || '', scope: r.scoped || null, approved: r.approved || null,
                  arr: r.arr === null || r.arr === undefined ? null : r.arr, id: r.oid ? String(r.oid) : null });
    }
  });

  // Forecasts: exact name first, then the same name in another case or spacing.
  var forecasts = input.forecasts || [];
  var fcByNorm = {};
  forecasts.forEach(function (f) { if (cleanText_(f.name)) fcByNorm[normName_(f.name)] = f; });
  names.forEach(function (n) {
    var f = fcByNorm[normName_(n)];
    if (!f) {
      problems.push('No forecast for ' + n + ' in the Forecasts tab: shown as 0.');
      return;
    }
    CFG.metrics.forEach(function (k) {
      var p = parseNumber_(f[k]);
      if (!p.ok) problems.push('Forecasts: "' + f[k] + '" for ' + n + ' (' + k + ') is not a number: shown as 0.');
      byName[n].forecast[k] = p.ok && !p.empty ? p.value : 0;
    });
  });
  var haveRow = {};
  names.forEach(function (n) { haveRow[normName_(n)] = true; });
  var noNumbers = forecasts.map(function (f) { return cleanText_(f.name); })
    .filter(function (n) { return n && !haveRow[normName_(n)]; });

  names.sort(function (x, y) { return x < y ? -1 : x > y ? 1 : 0; });

  return {
    version: CFG.version,
    manager: cleanText_(settings.manager_name),
    names: { source: sourceName_(settings), plan: cleanText_(settings.plan_name) || 'weekly plan',
             forecastSheet: cleanText_(settings.forecast_sheet_name) || 'forecast sheet' },
    links: { salesforce: salesforceUrl_(settings.salesforce_url) },
    tzLabel: CFG.tzLabel,
    clocks: CFG.clocks.map(function (c) { return { label: c.label, tz: c.tz }; }),
    today: today,
    asOf: updated ? formatAsOf_(updated) : '',
    asOfShort: updated ? formatAsOfShort_(updated) : '',
    status: payloadStatus_(st, rows.length, updated, now, noNumbers, sourceName_(settings)),
    quarters: quarters,
    team: team,
    adrs: names.map(function (n) { return byName[n]; }),
    opps: opps,
    history: buildHistory_(input.history || [], today, CFG.historyDays),
    commits: commitWeeks_(input.commits || [], quarters[0].start, quarters[0].end, CFG.commitLeadDays),
    settingsProblems: problems,
    canEdit: !!(input.viewer && input.viewer.canEdit === true),
    forecastsTable: forecasts.map(function (f) {
      var v = function (x) { var p = parseNumber_(x); return p.ok && !p.empty ? p.value : null; };
      return { name: cleanText_(f.name), dm: v(f.dm), xdr: v(f.xdr), disc: v(f.disc), scope: v(f.scope) };
    }).filter(function (f) { return f.name; }),
    settingsRaw: settingsRaw_(settings)
  };
}

/** The quarter settings as typed, for the page's edit form. */
function settingsRaw_(settings) {
  var out = {};
  CFG.editKeys.forEach(function (k) { out[k] = cleanText_(settings[k]); });
  return out;
}

/**
 * The status block. A good update from an earlier day counts as "not_updated_today" from 7:15 am (the team's time), so the
 * page is honest even if the morning run did not happen at all.
 */
function payloadStatus_(st, rowCount, updated, now, noNumbers, source) {
  var state = cleanText_(st.state);
  var message = cleanText_(st.message);
  if (!rowCount) {
    // A new copy before its first update: a calm "empty" state, not a failure (a real error stays an error), and
    // no Forecasts names: every name is missing until the first table arrives.
    state = state === 'error' ? 'error' : 'empty';
    message = 'No numbers yet. ' + (message || 'The first update has not run.');
    noNumbers = [];
  } else if (['ok', 'not_updated_today', 'error', 'seed'].indexOf(state) < 0) {
    state = 'ok';
  }
  if ((state === 'ok' || state === 'seed') && updated) {
    var nowDay = zoneDate_(now), dataDay = zoneDate_(updated);
    if (dataDay < nowDay && !isBeforeCutoff_(now)) {
      state = 'not_updated_today';
      message = 'Not updated today (' + formatDay_(nowDay) + '): the numbers are from ' + formatAsOfShort_(updated) + '.';
    }
  }
  if (noNumbers && noNumbers.length) {
    message = (message ? message + ' ' : '') + 'In Forecasts but not in the ' + (source || 'Salesforce') + ' table: ' + noNumbers.join(', ') + '.';
  }
  var rowsNum = parseNumber_(st.rows);
  return {
    ok: state === 'ok' || state === 'seed',
    state: state,
    message: message.trim(),
    updated: updated ? updated.toISOString() : '',
    source: cleanText_(st.source),
    rows: rowsNum.ok && !rowsNum.empty ? rowsNum.value : 0,
    emailDate: cleanText_(st.emailDate)
  };
}

/** One History row for the team and one per ADR, for the day of an update. */
function historyRowsFor_(rows, date) {
  var zero = function (name) {
    return { date: date, name: name, dm: 0, xdr: 0, disc: 0, scope: 0, booked_ahead: 0, opps: 0 };
  };
  var team = zero(CFG.teamName), per = {}, names = [];
  rows.forEach(function (r) {
    if (r.kind !== 'adr') return;
    if (!per[r.adr]) { per[r.adr] = zero(r.adr); names.push(r.adr); }
    CFG.metrics.forEach(function (k) { per[r.adr][k] += r[k] || 0; team[k] += r[k] || 0; });
  });
  rows.forEach(function (r) {
    if (r.kind === 'meet') {
      team.booked_ahead += r.n || 0;
      if (per[r.adr]) per[r.adr].booked_ahead += r.n || 0;
    } else if (r.kind === 'opp') {
      team.opps += 1;
      if (per[r.adr]) per[r.adr].opps += 1;
    }
  });
  names.sort(function (x, y) { return x < y ? -1 : x > y ? 1 : 0; });
  return [team].concat(names.map(function (n) { return per[n]; }));
}

/** History after an update: that day's old rows are replaced (never doubled), other days kept, sorted. */
function mergeHistory_(existing, date, newRows) {
  var kept = (existing || []).filter(function (h) { return normaliseDate_(h.date).value !== date; });
  var all = kept.concat(newRows || []);
  var rank = function (h) { return h.name === CFG.teamName ? 0 : 1; };
  all.sort(function (a, b) {
    var da = normaliseDate_(a.date).value, db = normaliseDate_(b.date).value;
    if (da !== db) return da < db ? -1 : 1;
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
  return all;
}

/** The page's history: oldest first, only the `days` days up to and including `today`. */
function buildHistory_(historyRows, today, days) {
  var from = addDays_(today, -(days - 1));
  var byDate = {};
  var num = function (v) { var p = parseNumber_(v); return p.ok && !p.empty ? p.value : 0; };
  historyRows.forEach(function (h) {
    var d = normaliseDate_(h.date).value, name = cleanText_(h.name);
    if (!d || !name || d < from || d > today) return;
    var e = byDate[d] || (byDate[d] = { date: d, team: null, adrs: {} });
    var v = { dm: num(h.dm), xdr: num(h.xdr), disc: num(h.disc), scope: num(h.scope), booked: num(h.booked_ahead),
              opps: num(h.opps) };
    if (name === CFG.teamName) e.team = v; else e.adrs[name] = v;
  });
  var dates = Object.keys(byDate).sort();
  if (dates.length > days) dates = dates.slice(dates.length - days);
  return dates.map(function (d) {
    var e = byDate[d];
    if (!e.team) {
      e.team = { dm: 0, xdr: 0, disc: 0, scope: 0, booked: 0, opps: 0 };
      Object.keys(e.adrs).forEach(function (n) { Object.keys(e.team).forEach(function (k) { e.team[k] += e.adrs[n][k]; }); });
    }
    return e;
  });
}

/**
 * Commits for the page: weeks whose Monday falls in the quarter or in the `lead` days before it, oldest first.
 * commits: rows of the Commits tab {week_start, adr, commit_total, commit_solo, results_typed, booked_typed}.
 */
function commitWeeks_(commits, qStart, qEnd, lead) {
  var from = isYmd_(qStart) ? addDays_(qStart, -lead) : '', to = isYmd_(qEnd) ? qEnd : '';
  var byWeek = {};
  var val = function (v) { var p = parseNumber_(v); return p.ok && !p.empty ? p.value : null; };
  commits.forEach(function (c) {
    var w = normaliseDate_(c.week_start).value;
    if (!w || (from && w < from) || (to && w > to)) return;
    (byWeek[w] || (byWeek[w] = [])).push({ name: cleanText_(c.adr), commit: val(c.commit_total), solo: val(c.commit_solo),
      results: val(c.results_typed), booked: val(c.booked_typed) });
  });
  return { weeks: Object.keys(byWeek).sort().map(function (w) { return { week: w, rows: byWeek[w] }; }) };
}

/** Weeks of the weekly plan outside the commits window, for the Log. */
function weeksOutsideQuarter_(weeks, qStart, qEnd, lead) {
  if (!isYmd_(qStart) || !isYmd_(qEnd)) return [];
  var from = addDays_(qStart, -lead);
  return weeks.filter(function (w) { return w.week < from || w.week > qEnd; });
}

/** Plain-English problems with the Settings tab (empty list when all is well). Shown as payload.settingsProblems. */
/**
 * Pure. Settings short_names, "Full Name = Short; Other Name = Oth", as {map: {normalised full name: short}, problems}.
 * A short name has at most 20 characters; an entry without "=" is reported and left out.
 */
function shortNamesFrom_(text) {
  var out = { map: {}, problems: [] };
  cleanText_(text).split(/[;\n]/).forEach(function (part) {
    part = part.trim();
    if (!part) return;
    var m = /^(.+?)\s*=\s*(.+)$/.exec(part);
    if (!m) { out.problems.push('Settings: "' + part + '" in short_names is not written Full Name = Short.'); return; }
    var short = m[2].trim();
    if (short.length > 20 || /[\u0000-\u001f\u007f]/.test(short)) {
      out.problems.push('Settings: the short name "' + short + '" in short_names is longer than 20 characters or has a control character.');
      return;
    }
    out.map[normName_(m[1])] = short;
  });
  return out;
}

function settingsProblems_(s) {
  s = s || {};
  var out = [];
  var text = function (k) { return cleanText_(s[k]); };
  if (!text('manager_name')) out.push('Settings: manager_name is empty.');
  if (!text('quarter_name')) out.push('Settings: quarter_name is empty.');
  [['quarter_start', 'quarter_end'], ['next_quarter_start', 'next_quarter_end']].forEach(function (pair) {
    var a = text(pair[0]), b = text(pair[1]);
    if (!isYmd_(a)) out.push('Settings: ' + pair[0] + ' "' + a + '" is not a date written yyyy-mm-dd.');
    if (!isYmd_(b)) out.push('Settings: ' + pair[1] + ' "' + b + '" is not a date written yyyy-mm-dd.');
    if (isYmd_(a) && isYmd_(b) && a > b) out.push('Settings: ' + pair[0] + ' is after ' + pair[1] + '.');
  });
  if (isYmd_(text('quarter_end')) && isYmd_(text('next_quarter_start')) && text('next_quarter_start') <= text('quarter_end')) {
    out.push('Settings: next_quarter_start is not after quarter_end.');
  }
  CFG.metrics.forEach(function (k) {
    var key = 'target_' + k, p = parseNumber_(s[key]);
    if (p.empty) out.push('Settings: ' + key + ' is empty.');
    else if (!p.ok || p.value < 0) out.push('Settings: ' + key + ' "' + text(key) + '" is not a number of 0 or more.');
  });
  ['allowed_emails', 'editors'].forEach(function (key) {
    allowedEntries_(s[key]).forEach(function (e) {
      if (!isEmail_(e)) out.push('Settings: "' + e + '" in ' + key + ' is not an email address.');
    });
  });
  var viewers = allowedEntries_(s.allowed_emails);
  allowedEntries_(s.editors).forEach(function (e) {
    if (isEmail_(e) && viewers.indexOf(e) < 0) {
      out.push('Settings: ' + e + ' is in editors but not in allowed_emails, so cannot open the page (the owner always can).');
    }
  });
  if (!text('feed_query')) out.push('Settings: feed_query is empty, so the daily email cannot be found.');
  if (text('plan_sheet_id') && !text('plan_tab')) out.push('Settings: plan_tab is empty, so commits cannot be read.');
  if (text('salesforce_url') && !salesforceUrl_(text('salesforce_url'))) {
    out.push('Settings: salesforce_url "' + text('salesforce_url') + '" is not a Salesforce address (https://...force.com or ' +
      'https://...salesforce.com), so opportunity names are not links.');
  }
  shortNamesFrom_(s.short_names).problems.forEach(function (p) { out.push(p); });
  CFG.nameKeys.forEach(function (k) {
    var v = text(k);
    if (v.length > 80) out.push('Settings: ' + k + ' is longer than 80 characters.');
    else if (/[\u0000-\u001f\u007f]/.test(v)) out.push('Settings: ' + k + ' has a line break or another control character.');
  });
  return out;
}

function isEmail_(e) { return /^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(String(e || '')); }

/** The entries typed in allowed_emails or editors, lower case. */
function allowedEntries_(csv) {
  return cleanText_(csv).split(/[,;\s]+/).map(function (e) { return e.trim().toLowerCase(); })
    .filter(function (e) { return e; });
}

/** Is this person on the list? Owner always; others only when listed; a blank address never. */
function isAllowed_(viewer, owner, allowedCsv) {
  viewer = normName_(viewer);
  owner = normName_(owner);
  if (!viewer) return false;
  if (owner && viewer === owner) return true;
  return allowedEntries_(allowedCsv).indexOf(viewer) >= 0;
}

/** {view, edit} for a person: view = owner or allowed_emails; edit = owner or editors. Blank address: neither. */
function accessFromSettings_(viewer, owner, settings) {
  settings = settings || {};
  return { view: isAllowed_(viewer, owner, settings.allowed_emails), edit: isAllowed_(viewer, owner, settings.editors) };
}

// ---------- changing targets and forecasts from the page ----------

/**
 * Pure. Checks what the page sends to saveSettings:
 *   {quarter_name, quarter_start, quarter_end, next_quarter_name, next_quarter_start, next_quarter_end,
 *    targets: {dm, xdr, disc, scope}, forecasts: [{name, dm, xdr, disc, scope}]}
 * Dates yyyy-mm-dd, each start before its end, the next quarter after the current one, every number a whole number
 * from 0 to 100,000, ADR names filled in and different. Returns {ok, problems: [text],
 * values: {settings: {key: text}, forecasts: [{name, dm, xdr, disc, scope}]}} (values only when ok).
 */
function validateSettings_(input) {
  var problems = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, problems: ['Nothing to save: the form sent no settings.'], values: null };
  }
  var L = CFG.editLabels, M = CFG.metricLabels, settings = {};

  CFG.editKeys.forEach(function (k) {
    var v = input[k];
    var s = v === null || v === undefined ? '' : String(v).trim();
    if (['quarter_start', 'quarter_end', 'next_quarter_start', 'next_quarter_end'].indexOf(k) >= 0) {
      if (!s) problems.push(L[k] + ' is empty.');
      else if (!isYmd_(s)) problems.push(L[k] + ' "' + s + '" is not a date written yyyy-mm-dd.');
    } else {
      if (!s && k === 'quarter_name') problems.push(L[k] + ' is empty.');
      else if (s.length > 40) problems.push(L[k] + ' is longer than 40 characters.');
      else if (/[\u0000-\u001f\u007f]/.test(s)) problems.push(L[k] + ' has a line break or another control character.');
    }
    settings[k] = s;
  });
  var qs = settings.quarter_start, qe = settings.quarter_end, ns = settings.next_quarter_start, ne = settings.next_quarter_end;
  if (isYmd_(qs) && isYmd_(qe) && qs >= qe) problems.push('Quarter start must be before quarter end.');
  if (isYmd_(ns) && isYmd_(ne) && ns >= ne) problems.push('Next quarter start must be before next quarter end.');
  if (isYmd_(qe) && isYmd_(ns) && ns <= qe) problems.push('The next quarter must start after the current quarter ends.');

  var targets = input.targets;
  if (!targets || typeof targets !== 'object' || Array.isArray(targets)) {
    problems.push('The targets are missing.');
  } else {
    CFG.metrics.forEach(function (k) {
      var r = wholeNumber_(targets[k]);
      if (!r.ok) problems.push('Target for ' + M[k] + ': ' + r.why);
      else settings['target_' + k] = String(r.value);
    });
  }

  var forecasts = [];
  if (!Array.isArray(input.forecasts)) {
    problems.push('The forecasts are missing.');
  } else if (input.forecasts.length > CFG.maxForecastRows) {
    problems.push('Too many forecast rows: ' + input.forecasts.length + ' (at most ' + CFG.maxForecastRows + ').');
  } else {
    var seen = {};
    input.forecasts.forEach(function (f, i) {
      f = f && typeof f === 'object' ? f : {};
      var name = f.name === null || f.name === undefined ? '' : String(f.name).replace(/\s+/g, ' ').trim();
      var where = name ? 'Forecast for ' + name : 'Forecast row ' + (i + 1);
      if (!name) problems.push('Forecast row ' + (i + 1) + ': the ADR name is empty.');
      else if (name.length > CFG.maxNameLength) problems.push(where + ': the name is longer than ' + CFG.maxNameLength + ' characters.');
      else if (/[\u0000-\u001f\u007f]/.test(String(f.name))) problems.push(where + ': the name has a line break or another control character.');
      else if (seen[normName_(name)]) problems.push(where + ': the name is there twice.');
      if (name) seen[normName_(name)] = true;
      var row = { name: name };
      CFG.metrics.forEach(function (k) {
        var r = wholeNumber_(f[k]);
        if (!r.ok) problems.push(where + ', ' + M[k] + ': ' + r.why);
        row[k] = r.ok ? r.value : null;
      });
      forecasts.push(row);
    });
  }

  if (problems.length) return { ok: false, problems: problems, values: null };
  return { ok: true, problems: [], values: { settings: settings, forecasts: forecasts } };
}

/** A whole number from 0 to 100,000, given as a number or as digits. Returns {ok, value, why}. */
function wholeNumber_(v) {
  var n = null;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) n = Number(v.trim());
  if (n === null || v === '' || v === null || v === undefined) {
    return { ok: false, value: null, why: v === '' || v === null || v === undefined ? 'empty.' : '"' + v + '" is not a whole number.' };
  }
  if (!isFinite(n) || Math.floor(n) !== n) return { ok: false, value: null, why: n + ' is not a whole number.' };
  if (n < 0 || n > CFG.maxNumber) return { ok: false, value: null, why: n + ' is not between 0 and ' + fmtInt_(CFG.maxNumber) + '.' };
  return { ok: true, value: n, why: '' };
}

/**
 * Pure. A short before/after summary for the Log. before: {settings: {key: text}, forecasts: [{name, dm, ...}]};
 * after: the values of validateSettings_.
 */
function describeSettingsChange_(before, after) {
  var parts = [];
  var bs = (before && before.settings) || {}, as = after.settings || {};
  Object.keys(as).forEach(function (k) {
    var a = cleanText_(bs[k]), b = cleanText_(as[k]);
    if (a !== b) parts.push(k + ' ' + (a || '(empty)') + ' -> ' + (b || '(empty)'));
  });
  var bf = {}, order = [];
  ((before && before.forecasts) || []).forEach(function (f) {
    var n = cleanText_(f.name);
    if (n) { bf[normName_(n)] = f; order.push(n); }
  });
  var still = {};
  (after.forecasts || []).forEach(function (f) {
    var old = bf[normName_(f.name)];
    still[normName_(f.name)] = true;
    if (!old) {
      parts.push('added ' + f.name + ' (' + CFG.metrics.map(function (k) { return f[k]; }).join(', ') + ')');
      return;
    }
    CFG.metrics.forEach(function (k) {
      var p = parseNumber_(old[k]), was = p.ok && !p.empty ? p.value : null;
      if (was !== f[k]) parts.push(f.name + ' ' + k + ' ' + (was === null ? '(empty)' : was) + ' -> ' + f[k]);
    });
  });
  order.forEach(function (n) { if (!still[normName_(n)]) parts.push('removed ' + n); });
  var b = (before && before.forecasts) || [];
  var sameOrder = b.length === (after.forecasts || []).length && b.every(function (f, i) {
    return normName_(f.name) === normName_(after.forecasts[i].name);
  });
  if (!sameOrder && !parts.some(function (x) { return /^(added|removed) /.test(x); })) parts.push('forecast rows reordered');
  return parts.length ? parts.join('; ') : 'No change.';
}

// ====================================================================================================
// Plan
// ====================================================================================================

/**
 * Team control room, back end. Plan.gs: the weekly commits from the team's weekly plan sheet (read only; Settings
 * plan_sheet_id and plan_tab). The tab holds repeated blocks: a title such as "Week 30/11/26 commits (Monday)"
 * (dd/mm/yy, the Monday), then a header row ("ADR FCST: Total DMs" | "ADR FCST: Solo DMs" | "Results DMs" |
 * "Results SOLO DMs" | "Total meetings booked" | "Results vs commit"), then one row per ADR (name in column A), then
 * a "TOTAL" row. Titles are read as written: a date that is not a Monday is kept and noted, never corrected.
 */

/**
 * Pure. values: the tab's getValues() (rows of cells). knownNames: the ADR names to map to (optional; the
 * Forecasts defaults when not given). Returns {weeks: [{week, title, rows: [{name, source, commit, solo, results,
 * booked}]}], notes: [text], unmatched: [name], errorCells: n}.
 */
function parsePlan_(values, knownNames) {
  var names = knownNames && knownNames.length ? knownNames : CFG.forecastDefaults.map(function (r) { return r[0]; });
  var out = { weeks: [], notes: [], unmatched: [], errorCells: 0 };
  var n = values ? values.length : 0, i = 0, j;
  while (i < n) {
    var title = weekTitleIn_(values[i]);
    if (!title) { i++; continue; }
    var cols = null, hRow = -1;
    for (j = i + 1; j <= i + 2 && j < n; j++) {
      cols = planColumns_(values[j]);
      if (cols) { hRow = j; break; }
    }
    if (hRow < 0) {
      out.notes.push('"' + title.text + '": no header row under the title; block skipped.');
      i++;
      continue;
    }
    if (cols.missing.length) {
      out.notes.push('"' + title.text + '": header not found for ' + cols.missing.join(', ') + '; the usual column used.');
    }
    if (!title.week) out.notes.push('"' + title.text + '": the date could not be read; block skipped.');
    else if (weekday_(title.week) !== 1) {
      out.notes.push('"' + title.text + '" reads as ' + dayNames_()[weekday_(title.week)] + ' ' + formatDay_(title.week) +
        ', not a Monday: kept as written.');
    }
    var week = { week: title.week, title: title.text, rows: [] };
    for (j = hRow + 1; j < n; j++) {
      var row = values[j] || [];
      if (weekTitleIn_(row)) break;
      var who = cleanText_(row[0]);
      if (!who) continue;
      if (who.toUpperCase() === 'TOTAL') { j++; break; }
      var m = matchName_(who, names);
      if (!m) {
        out.unmatched.push(who);
        out.notes.push('"' + title.text + '": no ADR name in the daily table for "' + who + '"; row left out.');
        continue;
      }
      week.rows.push({ name: m, source: who, commit: planCell_(row[cols.commit], out),
                       solo: planCell_(row[cols.solo], out), results: planCell_(row[cols.results], out),
                       booked: planCell_(row[cols.booked], out) });
    }
    if (title.week) out.weeks.push(week);
    i = j > i ? j : i + 1;
  }
  return out;
}

/** {text, week: 'yyyy-MM-dd' or ''} when a cell of the row is a block title, else null. Column B is tried first. */
function weekTitleIn_(row) {
  if (!row || !row.length) return null;
  var order = [1];
  for (var c = 0; c < row.length; c++) if (c !== 1) order.push(c);
  for (var k = 0; k < order.length; k++) {
    var v = row[order[k]];
    if (typeof v !== 'string') continue;
    var m = /\bweek\s+(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/i.exec(v);
    if (m) {
      var y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      return { text: v.trim(), week: ymd_(y, m[2], m[1]) };
    }
  }
  return null;
}

/** Column positions from a header row, or null when the row is not a header row. */
function planColumns_(row) {
  if (!row) return null;
  var labels = row.map(function (v) { return normName_(v); });
  if (labels.indexOf(normName_(CFG.plan.anchor)) < 0) return null;
  var out = { missing: [] };
  CFG.plan.fields.forEach(function (f) {
    var at = labels.indexOf(normName_(f[1]));
    if (at < 0) { out.missing.push(f[1]); at = f[2]; }
    out[f[0]] = at;
  });
  return out;
}

/** A number as typed; blank, error values such as "#DIV/0!" and text read as null. */
function planCell_(v, out) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (v === null || v === undefined || isDate_(v)) return null;
  var s = cleanText_(v);
  if (s === '') return null;
  if (s.charAt(0) === '#') { if (out) out.errorCells++; return null; }
  var p = parseNumber_(s);
  return p.ok && !p.empty ? p.value : null;
}

/** The ADR name (as in the daily table) for a name typed in the plan: same name first, else the only one with the same last name. */
function matchName_(name, known) {
  var n = normName_(name);
  if (!n) return null;
  for (var i = 0; i < known.length; i++) if (normName_(known[i]) === n) return known[i];
  var last = n.split(' ').pop();
  var hits = known.filter(function (k) { return normName_(k).split(' ').pop() === last; });
  return hits.length === 1 ? hits[0] : null;
}

/** Commits tab rows from parsed weeks. */
function commitsToValues_(weeks) {
  var out = [CFG.headers.Commits.slice()];
  weeks.forEach(function (w) {
    w.rows.forEach(function (r) {
      out.push([w.week, cellText_(r.name), nz_(r.commit), nz_(r.solo), nz_(r.results), nz_(r.booked)]);
    });
  });
  return out;
}

function nz_(v) { return v === null || v === undefined ? '' : v; }

/** Reads the plan (read only). Throws when the sheet or the tab cannot be opened. */
function readPlan_(settings, knownNames) {
  var id = cleanText_(settings.plan_sheet_id), tabName = cleanText_(settings.plan_tab);
  if (!id) throw new Error('plan_sheet_id is empty in Settings.');
  if (!tabName) throw new Error('plan_tab is empty in Settings.');
  var sh = SpreadsheetApp.openById(id).getSheetByName(tabName);
  if (!sh) throw new Error('No tab named "' + tabName + '" in ' + planName_(settings) + '.');
  return parsePlan_(sh.getDataRange().getValues(), knownNames);
}

/**
 * Reads the plan into the Commits tab. Never throws: a problem is logged and the old Commits rows stay.
 * No plan sheet in Settings: nothing is read and nothing is logged (commits are optional).
 * Returns {ok, skipped, weeks, rows, message}.
 */
function refreshCommits_(settings, knownNames) {
  if (!cleanText_(settings.plan_sheet_id)) {
    return { ok: true, skipped: true, weeks: 0, rows: 0, message: 'no weekly plan sheet in Settings (plan_sheet_id), so no commits.' };
  }
  try {
    var parsed = readPlan_(settings, knownNames), plan = planName_(settings);
    var values = commitsToValues_(parsed.weeks);
    if (values.length === 1) {
      var names = parsed.unmatched.filter(function (n, i, a) { return a.indexOf(n) === i; }).slice(0, 10).join(', ');
      var why = !parsed.weeks.length ? 'No "Week dd/mm/yy" block found in ' + plan :
        parsed.unmatched.length ? 'No name in ' + plan + ' matched an ADR in the daily table (' + names + ')' :
        'No ADR rows found under the week titles of ' + plan;
      appendLog_('commits', 'error', why + '; the Commits tab keeps its last rows.' + (parsed.notes.length ? ' ' + parsed.notes.slice(0, 10).join(' ') : ''));
      return { ok: false, skipped: false, weeks: parsed.weeks.length, rows: 0, message: why + '.' };
    }
    writeTable_(CFG.tabs.commits, values, ['@', '@', null, null, null, null]);
    var outside = weeksOutsideQuarter_(parsed.weeks, cleanText_(settings.quarter_start), cleanText_(settings.quarter_end),
                                       CFG.commitLeadDays);
    var notes = parsed.notes.slice();
    outside.forEach(function (w) { notes.push('"' + w.title + '" (' + formatDay_(w.week) + ') is outside the quarter.'); });
    if (parsed.errorCells) notes.push(parsed.errorCells + ' error cell(s) such as #DIV/0! read as empty.');
    var msg = parsed.weeks.length + ' week(s), ' + (values.length - 1) + ' row(s) read.' + (notes.length ? ' ' + notes.join(' ') : '');
    appendLog_('commits', 'ok', msg);
    return { ok: true, skipped: false, weeks: parsed.weeks.length, rows: values.length - 1, message: msg };
  } catch (err) {
    appendLog_('commits', 'error', 'Commits not read; the Commits tab keeps its last rows. ' + errorText_(err));
    return { ok: false, skipped: false, weeks: 0, rows: 0, message: errorText_(err) };
  }
}

// ====================================================================================================
// Store
// ====================================================================================================

/**
 * Team control room, back end. Store.gs: the bound Google Sheet (Settings, Forecasts, Latest, History, Commits,
 * Log) and the cached payload. The *Values_ converters are pure and tested on the Mac; the rest needs Apps Script.
 * The script writes Latest, History, Commits, Log and the status keys of Settings. It never changes a value a
 * person typed in Settings or Forecasts.
 */

// ---------- the spreadsheet ----------

function ss_() {
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
  if (ss) return ss;
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  throw new Error('The spreadsheet was not found: run setup() once from the Apps Script editor of the sheet.');
}

function sheetTz_() {
  try { return ss_().getSpreadsheetTimeZone() || CFG.tz; } catch (e) { return CFG.tz; }
}

function tabHeader_(name) { return name === CFG.tabs.latest ? latestColumns_() : (CFG.headers[name] || []).slice(); }

/** The tab, created with its header row when missing. Returns {sheet, created}. */
function ensureTab_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (sh) {
    var header = tabHeader_(name);
    if (sh.getLastRow() === 0 && header.length) styleHeader_(sh, header);
    return { sheet: sh, created: false };
  }
  sh = ss.insertSheet(name);
  styleHeader_(sh, tabHeader_(name));
  return { sheet: sh, created: true };
}

/** Header row in the house style: white bold Verdana on navy, frozen. */
function styleHeader_(sh, header) {
  if (!header.length) return;
  ensureCols_(sh, header.length);
  sh.getRange(1, 1, 1, header.length).setNumberFormat('@').setValues([header])
    .setBackground(CFG.style.navy).setFontColor(CFG.style.white).setFontWeight('bold')
    .setFontFamily(CFG.style.font).setFontSize(10).setVerticalAlignment('middle');
  sh.setFrozenRows(1);
}

function ensureRows_(sh, n) { var max = sh.getMaxRows(); if (max < n) sh.insertRowsAfter(max, n - max); }

function ensureCols_(sh, n) { var max = sh.getMaxColumns(); if (max < n) sh.insertColumnsAfter(max, n - max); }

/** Writes header + rows from row 1, then clears what is left below. formats: one per column ('@' = plain text). */
function writeTable_(name, values, formats) {
  var sh = ensureTab_(ss_(), name).sheet;
  var nRows = values.length, nCols = values[0].length;
  ensureRows_(sh, nRows);
  ensureCols_(sh, nCols);
  (formats || []).forEach(function (f, i) { if (f) sh.getRange(1, i + 1, nRows, 1).setNumberFormat(f); });
  sh.getRange(1, 1, nRows, nCols).setValues(values);
  var last = sh.getLastRow();
  if (last > nRows) sh.getRange(nRows + 1, 1, last - nRows, Math.max(nCols, sh.getLastColumn())).clearContent();
}

function readTable_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh || sh.getLastRow() === 0) return [];
  return sh.getDataRange().getValues();
}

/** A cell as text: dates as yyyy-MM-dd in the sheet's time zone, numbers as typed. */
function sheetText_(v, tz) {
  if (isDate_(v)) return normaliseDate_(v, tz).value;
  if (typeof v === 'number') return String(v);
  return cleanText_(uncellText_(v === null || v === undefined ? '' : String(v)));
}

// ---------- Settings ----------

/** Settings as {key: text}. A key missing from the tab keeps its default. */
function readSettings_() {
  return settingsFromValues_(readTable_(CFG.tabs.settings), sheetTz_());
}

/** Settings as {key: text}. A key typed twice: the first row counts (writes go there too). */
function settingsFromValues_(values, tz) {
  var out = {}, seen = {};
  CFG.settingsDefaults.forEach(function (r) { out[r[0]] = r[1]; });
  for (var r = 1; r < (values || []).length; r++) {
    var k = cleanText_(values[r][0]);
    if (k && !seen[k]) { seen[k] = true; out[k] = sheetText_(values[r][1], tz); }
  }
  return out;
}

/** Keys that appear more than once in the Settings tab. */
function duplicateSettingKeys_(values) {
  var count = {}, out = [];
  for (var r = 1; r < (values || []).length; r++) {
    var k = cleanText_(values[r][0]);
    if (!k) continue;
    count[k] = (count[k] || 0) + 1;
    if (count[k] === 2) out.push(k);
  }
  return out;
}

function settingNote_(key) {
  for (var i = 0; i < CFG.settingsDefaults.length; i++) if (CFG.settingsDefaults[i][0] === key) return CFG.settingsDefaults[i][2];
  return '';
}

/** Writes Settings values (as plain text) into the Value column; a missing key is added at the end. */
function writeSettingValues_(values) {
  var sh = ensureTab_(ss_(), CFG.tabs.settings).sheet;
  var data = sh.getDataRange().getValues(), rowOf = {};
  for (var r = 1; r < data.length; r++) {
    var k = cleanText_(data[r][0]);
    if (k && !rowOf[k]) rowOf[k] = r + 1;
  }
  var next = Math.max(sh.getLastRow(), 1) + 1;
  Object.keys(values).forEach(function (key) {
    var row = rowOf[key];
    if (!row) {
      row = next++;
      ensureRows_(sh, row);
      sh.getRange(row, 1, 1, 3).setNumberFormat('@').setValues([[key, '', settingNote_(key)]]);
    }
    var v = values[key];
    sh.getRange(row, 2).setNumberFormat('@').setValue(cellText_(v === null || v === undefined ? '' : String(v)));
  });
}

function statusFromSettings_(s) {
  return { state: cleanText_(s.last_status), message: cleanText_(s.last_message), updated: cleanText_(s.last_update),
           source: cleanText_(s.last_source), rows: cleanText_(s.last_rows), emailDate: cleanText_(s.last_email_date) };
}

// ---------- Forecasts ----------

function readForecasts_() { return forecastsFromValues_(readTable_(CFG.tabs.forecasts)); }

/**
 * Pure. Forecast rows as columns for the tab: {col: {field: column index}, columns: {field: [values]}}, one value
 * per ADR in the order given, names kept as text.
 */
function forecastsToColumns_(headerRow, forecasts) {
  var col = forecastColumns_(headerRow), columns = {};
  ['name'].concat(CFG.metrics).forEach(function (f) {
    columns[f] = forecasts.map(function (r) { return f === 'name' ? cellText_(r.name) : r[f]; });
  });
  return { col: col, columns: columns };
}

/** Rewrites the Forecasts rows under the header (kept): one row per ADR in the order given. Other columns stay. */
function writeForecasts_(forecasts) {
  var sh = ensureTab_(ss_(), CFG.tabs.forecasts).sheet;
  var width = Math.max(sh.getLastColumn(), CFG.headers.Forecasts.length);
  var header = sh.getRange(1, 1, 1, width).getValues()[0];
  var plan = forecastsToColumns_(header, forecasts), n = forecasts.length, last = sh.getLastRow();
  ensureRows_(sh, n + 1);
  ['name'].concat(CFG.metrics).forEach(function (f) {
    var c = plan.col[f] + 1;
    ensureCols_(sh, c);
    if (n) {
      var range = sh.getRange(2, c, n, 1);
      if (f === 'name') range.setNumberFormat('@');
      range.setValues(plan.columns[f].map(function (v) { return [v]; }));
    }
    if (last > n + 1) sh.getRange(n + 2, c, last - n - 1, 1).clearContent();
  });
}

/** Where each Forecasts field is: found by its header label, else columns A to E. */
function forecastColumns_(headerRow) {
  var head = (headerRow || []).map(normName_), H = CFG.headers.Forecasts;
  var at = function (i) { var k = head.indexOf(normName_(H[i])); return k >= 0 ? k : i; };
  return { name: at(0), dm: at(1), xdr: at(2), disc: at(3), scope: at(4) };
}

/** [{name, dm, xdr, disc, scope}] as typed (columns found by header, else A to E). */
function forecastsFromValues_(values) {
  if (!values || values.length < 2) return [];
  var c = forecastColumns_(values[0]);
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var v = values[r] || [], name = cleanText_(uncellText_(v[c.name]));
    if (!name) continue;
    out.push({ name: name, dm: v[c.dm], xdr: v[c.xdr], disc: v[c.disc], scope: v[c.scope] });
  }
  return out;
}

// ---------- Latest ----------

function latestToValues_(rows) {
  var cols = latestColumns_(), out = [cols.slice()];
  rows.forEach(function (r) {
    out.push(cols.map(function (c) {
      var v = r[c];
      if (c === 'arr') return v === null || v === undefined ? '' : v;
      if (CFG.countColumns.indexOf(c) >= 0) return v || 0;
      return cellText_(v);
    }));
  });
  return out;
}

function latestFormats_() {
  return latestColumns_().map(function (c) {
    return CFG.textColumns.indexOf(c) >= 0 || CFG.dateColumns.indexOf(c) >= 0 || CFG.optionalColumns.indexOf(c) >= 0 ? '@' : null;
  });
}

function writeLatest_(rows) { writeTable_(CFG.tabs.latest, latestToValues_(rows), latestFormats_()); }

/** The rows of the last good update, read back through the same checks as the email. */
function readLatest_() {
  var values = readTable_(CFG.tabs.latest);
  if (values.length < 2) return [];
  return normaliseFeed_(values, { tz: sheetTz_() }).rows;
}

// ---------- History ----------

function historyToValues_(rows) {
  return [CFG.headers.History.slice()].concat(rows.map(function (h) {
    return [h.date, cellText_(h.name), h.dm, h.xdr, h.disc, h.scope, h.booked_ahead, h.opps];
  }));
}

function historyFromValues_(values, tz) {
  if (!values || values.length < 2) return [];
  var H = CFG.headers.History, idx = headerIndex_(values[0]), out = [];
  for (var r = 1; r < values.length; r++) {
    var v = values[r];
    if (isEmptyRow_(v)) continue;
    var o = {};
    H.forEach(function (name, i) { o[name] = v[name in idx ? idx[name] : i]; });
    o.date = normaliseDate_(o.date, tz).value;
    o.name = cleanText_(uncellText_(o.name));
    H.slice(2).forEach(function (k) { var p = parseNumber_(o[k]); o[k] = p.ok && !p.empty ? p.value : 0; });
    if (o.date && o.name) out.push(o);
  }
  return out;
}

function readHistory_() { return historyFromValues_(readTable_(CFG.tabs.history), sheetTz_()); }

function writeHistory_(rows) {
  writeTable_(CFG.tabs.history, historyToValues_(rows), ['@', '@', null, null, null, null, null, null]);
}

// ---------- Commits ----------

function commitsFromValues_(values, tz) {
  if (!values || values.length < 2) return [];
  var H = CFG.headers.Commits, idx = headerIndex_(values[0]), out = [];
  for (var r = 1; r < values.length; r++) {
    var v = values[r];
    if (isEmptyRow_(v)) continue;
    var o = {};
    H.forEach(function (name, i) { o[name] = v[name in idx ? idx[name] : i]; });
    o.week_start = normaliseDate_(o.week_start, tz).value;
    o.adr = cleanText_(uncellText_(o.adr));
    H.slice(2).forEach(function (k) { var p = parseNumber_(o[k]); o[k] = p.ok && !p.empty ? p.value : null; });
    if (o.week_start && o.adr) out.push(o);
  }
  return out;
}

function readCommits_() { return commitsFromValues_(readTable_(CFG.tabs.commits), sheetTz_()); }

/** Names to map the weekly plan to: ADRs in the table, then the Forecasts tab. */
function knownNames_(rows, forecasts) {
  var seen = {}, out = [];
  var add = function (n) { n = cleanText_(n); if (n && !seen[normName_(n)]) { seen[normName_(n)] = true; out.push(n); } };
  (rows || []).forEach(function (r) { if (r.kind === 'adr') add(r.adr); });
  (forecasts || []).forEach(function (f) { add(f.name); });
  return out;
}

// ---------- Log ----------

/** Adds one line to the Log tab (keeps the last 500) and to the execution log. Never throws. */
function appendLog_(action, status, details) {
  var text = String(details === null || details === undefined ? '' : details);
  if (text.length > CFG.logDetailMax) text = text.slice(0, CFG.logDetailMax) + ' (cut)';
  try { Logger.log(action + ' | ' + status + ' | ' + text); } catch (e) { /* no execution log here */ }
  try {
    var sh = ensureTab_(ss_(), CFG.tabs.log).sheet;
    var row = Math.max(sh.getLastRow(), 1) + 1;
    ensureRows_(sh, row);
    sh.getRange(row, 1, 1, 4).setNumberFormat('@')
      .setValues([[zoneStamp_(new Date()), cellText_(action), cellText_(status), cellText_(text)]]);
    var extra = sh.getLastRow() - 1 - CFG.logKeep;
    if (extra > 0) sh.deleteRows(2, extra);
  } catch (err) {
    try { Logger.log('Log tab not written: ' + errorText_(err)); } catch (e) { /* nothing more to do */ }
  }
}

// ---------- the cached payload ----------

/** Changes on every update and every edit of Settings or Forecasts, so an older cached payload is never served. */
function dataVersion_() { return PropertiesService.getScriptProperties().getProperty('DATA_VERSION') || '0'; }

function bumpDataVersion_() {
  PropertiesService.getScriptProperties().setProperty('DATA_VERSION', Date.now() + '-' + Math.floor(Math.random() * 1e6));
}

function cacheClear_() {
  try { bumpDataVersion_(); } catch (e) { appendLog_('cache', 'warning', 'Data version not changed: ' + errorText_(e)); }
  try { CacheService.getScriptCache().removeAll([metaKey_('view'), metaKey_('edit')]); } catch (e) { /* the version check covers it */ }
}

/** The payload differs only in canEdit, so the cache keeps one copy for viewers and one for editors. */
function variantOf_(viewer) { return viewer && viewer.canEdit === true ? 'edit' : 'view'; }

function metaKey_(variant) { return CFG.cacheKey + '_' + variant + '_meta'; }

function chunkKey_(id, i) { return CFG.cacheKey + '_' + id + '_' + i; }

function cacheGet_(version, variant) {
  var c = CacheService.getScriptCache(), metaText = c.get(metaKey_(variant));
  if (!metaText) return null;
  var meta = JSON.parse(metaText);
  if (meta.version !== version) return null;
  var keys = [];
  for (var i = 0; i < meta.n; i++) keys.push(chunkKey_(meta.id, i));
  var got = c.getAll(keys), s = '';
  for (i = 0; i < keys.length; i++) {
    if (typeof got[keys[i]] !== 'string') return null;
    s += got[keys[i]];
  }
  return s.length === meta.len ? s : null;
}

function cachePut_(json, version, variant) {
  var c = CacheService.getScriptCache(), id = Date.now() + '' + Math.floor(Math.random() * 1000);
  var parts = chunkString_(json, CFG.cacheChunkChars), obj = {};
  parts.forEach(function (p, i) { obj[chunkKey_(id, i)] = p; });
  c.putAll(obj, CFG.cacheSeconds);
  c.put(metaKey_(variant), JSON.stringify({ id: id, n: parts.length, len: json.length, version: version }),
        CFG.cacheSeconds);
}

/** The payload as JSON for a viewer ({canEdit}): from the cache, else built from the sheet and cached for 6 hours. */
function getPayloadJson_(viewer) {
  var version = '0', variant = variantOf_(viewer);
  try { version = dataVersion_(); } catch (e) { version = '0'; }
  try {
    var hit = cacheGet_(version, variant);
    if (hit) return hit;
  } catch (e) {
    Logger.log('Cache not read: ' + errorText_(e));
  }
  var json = JSON.stringify(buildPayloadFromSheet_({ canEdit: variant === 'edit' }));
  try { cachePut_(json, version, variant); } catch (e) { Logger.log('Cache not written: ' + errorText_(e)); }
  return json;
}

function buildPayloadFromSheet_(viewer) {
  var settings = readSettings_();
  return buildPayload_({
    settings: settings,
    forecasts: readForecasts_(),
    latestRows: readLatest_(),
    history: readHistory_(),
    commits: readCommits_(),
    status: statusFromSettings_(settings),
    now: new Date(),
    viewer: { canEdit: !!(viewer && viewer.canEdit === true) }
  });
}

// ====================================================================================================
// Feed
// ====================================================================================================

/**
 * Team control room, back end. Feed.gs: the morning update.
 * Every morning a CRM Analytics subscription emails the owner one table as a .csv attachment. The time trigger
 * (5 to 6 am, the team's time) finds today's email, reads the .csv and stores it. If the email is not there yet, it
 * tries again every 15 minutes until 7:15 am, then records "Not updated today" and keeps the last numbers.
 * Mail is only read, through the Gmail advanced service with the read-only scope. Nothing here writes mail.
 */

/**
 * The daily time trigger. Like every function without "_" at the end, a page visitor could call it through
 * google.script.run, so it runs only for this project's own trigger or for the owner.
 */
function morningUpdate(e) {
  requireTriggerOrOwner_(e);
  return runUpdate_('email', false);
}

/** The one-off retry trigger (15 minutes after a run that found no email). Same guard. */
function morningRetry(e) {
  requireTriggerOrOwner_(e);
  deleteTriggersFor_('morningRetry');
  return runUpdate_('email', false);
}

/** Menu "Update now": reads today's email again even if it was used already, at any hour. */
function updateNow() {
  requireOwner_();
  return runUpdate_('manual', true);
}

/** First load by hand: the text of the .csv file. */
function seedFromCsvText(text) {
  requireOwner_();
  if (!cleanText_(text)) return 'No text given: seedFromCsvText needs the text of the .csv file. Nothing was changed.';
  return withLock_(function () {
    return guardedApply_(function () { return applyFeed_(parseFeedText_(text, { tz: sheetTz_() }), 'seed', {}).summary; }, 'seed');
  });
}

/** First load by hand: the .csv imported into a tab named "Seed" (File > Import > Upload > Replace current sheet). */
function seedFromSeedTab() {
  requireOwner_();
  var sh = ss_().getSheetByName(CFG.tabs.seed);
  if (!sh || sh.getLastRow() < 2) {
    return 'There is no table in a tab named Seed. Make the tab, then File > Import > Upload the .csv with ' +
      '"Replace current sheet", and run this again.';
  }
  var values = sh.getDataRange().getValues();
  var dates = 0;
  values.forEach(function (row) { row.forEach(function (v) { if (isDate_(v)) dates++; }); });
  return withLock_(function () {
    return guardedApply_(function () {
      var summary = applyFeed_(normaliseFeed_(values, { tz: sheetTz_() }), 'seed', {}).summary;
      if (dates) {
        var warn = dates + ' cell(s) in the Seed tab were turned into dates by Sheets. If the file wrote dates as ' +
          'month/day/year, import it again with "Convert text to numbers, dates, and formulas" unticked, and load again.';
        appendLog_('seed', 'warning', warn);
        summary += ' ' + warn;
      }
      return summary;
    }, 'seed');
  });
}

/** A load by hand that fails half way: the status says so and the message comes back instead of an error. */
function guardedApply_(fn, source) {
  try {
    return fn();
  } catch (err) {
    var msg = 'The load failed: ' + errorText_(err);
    try { recordProblem_(readSettings_(), 'error', msg, source, ''); } catch (e2) { appendLog_(source, 'error', msg); }
    return msg + ' Run it again; if it fails again, see the Log.';
  }
}

/** Runs fn under the script lock. When the lock is busy: onBusy (if given) and a short message. */
function withLock_(fn, onBusy) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(CFG.lockWaitMs)) {
    var extra = '';
    if (onBusy) { try { extra = onBusy() || ''; } catch (e) { extra = ' (' + errorText_(e) + ')'; } }
    appendLog_('lock', 'busy', 'Another update was running, so this one did not start.' + extra);
    return 'Another update is running. Try again in a minute.' + extra;
  }
  try { return fn(); } finally { lock.releaseLock(); }
}

/** source: 'email' (trigger) or 'manual' (menu). force: use today's email even if it was used already. */
function runUpdate_(source, force) {
  var retryIfEarly = function () {
    if (!force && isBeforeCutoff_(new Date())) { scheduleRetry_(); return ' Next try in ' + CFG.retryMinutes + ' minutes.'; }
    return '';
  };
  return withLock_(function () {
    var settings = null;
    try {
      var now = new Date(), today = zoneDate_(now), found, look;
      settings = readSettings_();
      try {
        look = findTodaysFeed_(settings, today);
        found = look.feed;
      } catch (err) {
        var why = 'Gmail could not be read: ' + errorText_(err);
        if (force) {
          appendLog_(source, 'gmail error', why);
          return why + ' Nothing was changed; try again in a minute.';
        }
        if (isBeforeCutoff_(now)) {
          var next = retryIfEarly();
          appendLog_(source, 'waiting', why + next);
          return why + next;
        }
        deleteTriggersFor_('morningRetry');
        return recordProblem_(settings, 'error', why, source, '');
      }

      if (!found) {
        var search = look.note + ' Search used: ' + feedQuery_(settings) + '.';
        if (force) {
          var c = refreshCommits_(settings, knownNames_(readLatest_(), readForecasts_()));
          cacheClear_();
          var msg = 'No usable email from today yet. Commits ' + (c.ok ? 're-read' : 'not read') +
            '; the numbers are still from ' + lastUpdateText_(settings) + '. ' + search;
          appendLog_(source, 'no email', msg);
          return msg;
        }
        if (isBeforeCutoff_(now)) {
          var later = retryIfEarly();
          appendLog_(source, 'waiting', 'No usable email from today yet.' + later + ' ' + search);
          return 'No usable email from today yet.' + later;
        }
        deleteTriggersFor_('morningRetry');
        return recordProblem_(settings, 'not_updated_today', 'Not updated today (' + formatDay_(today) +
          '): no ' + sourceName_(settings) + ' email with a .csv file found by ' + clockMinutes_(CFG.cutoffMinutes) + '.', source, search);
      }

      var props = PropertiesService.getScriptProperties();
      if (!force && props.getProperty('LAST_MESSAGE_ID') === found.id && props.getProperty('LAST_UPDATE_DAY') === today) {
        deleteTriggersFor_('morningRetry');
        return 'Already updated today from this email.';
      }
      var meta = { messageId: found.id, emailDate: found.emailDate, subject: found.subject, from: found.from,
                   filename: found.filename, csvCount: found.csvCount };
      var result = applyFeed_(parseFeedText_(found.text, { tz: sheetTz_() }), source, meta);
      if (result.ok) {
        props.setProperties({ LAST_MESSAGE_ID: found.id, LAST_UPDATE_DAY: today });
        deleteTriggersFor_('morningRetry');
      }
      return result.summary;
    } catch (err) {
      // Anything unexpected (a Sheets hiccup half way): say so, keep the last good status time, try again if early.
      var fail = 'The update failed: ' + errorText_(err) + '.';
      var again = '';
      try { again = retryIfEarly(); } catch (e2) { again = ''; }
      try { recordProblem_(settings || readSettings_(), 'error', fail, source, again); } catch (e3) { appendLog_(source, 'error', fail + again); }
      return fail + again;
    }
  }, function () {
    return retryIfEarly();
  });
}

/**
 * Writes a problem status (shown on the page), keeps the last numbers, clears the cache. details: for the Log and
 * the reply only, never on the page. Returns the message.
 */
function recordProblem_(settings, state, why, source, details) {
  var msg = why + ' The page keeps the numbers from ' + lastUpdateText_(settings) + '.';
  writeSettingValues_({ last_status: state, last_message: msg });
  appendLog_(source, state, msg + (details ? ' ' + details : ''));
  cacheClear_();
  return msg + (details ? ' ' + details : '');
}

function lastUpdateText_(settings) {
  var d = parseIso_(cleanText_(settings.last_update));
  return d ? formatAsOfShort_(d) + ' (' + CFG.tzLabel + ')' : 'no earlier update';
}

/**
 * Stores a checked table: Latest, today's History rows, the weekly plan's commits, the status keys, the Log, and clears
 * the cache. A table that fails the checks changes nothing but the status. Returns {ok, summary}.
 */
function applyFeed_(res, source, meta) {
  var now = new Date(), today = zoneDate_(now), settings = readSettings_();
  var label = source === 'seed' ? 'The table loaded by hand' : 'The email' +
    (meta.emailDate ? ' of ' + formatAsOfShort_(new Date(meta.emailDate)) : '');
  var counts = summariseFeed_(res);
  if (!res.ok) {
    var bad = label + ' could not be used: ' + res.errors.join(' ');
    var msg = recordProblem_(settings, 'error', bad, source);
    appendLog_(source, 'details', counts + (meta.subject ? ' | subject: ' + meta.subject : ''));
    return { ok: false, summary: msg };
  }

  writeLatest_(res.rows);
  writeHistory_(mergeHistory_(readHistory_(), today, historyRowsFor_(res.rows, today)));
  var commits = refreshCommits_(settings, knownNames_(res.rows, readForecasts_()));

  var notes = [];
  if (res.problems.length) notes.push(res.problems.length + ' value(s) could not be read (see Log).');
  if (!commits.ok) notes.push('Commits not updated from ' + planName_(settings) + ' (see Log).');
  var state = source === 'seed' ? 'seed' : 'ok';
  var what = source === 'seed' ? 'Loaded by hand' : source === 'manual' ? 'Updated by hand from the email' :
    'Updated from the email';
  if (meta.emailDate) what += ' of ' + formatAsOfShort_(new Date(meta.emailDate));
  var message = what + ': ' + res.rows.length + ' rows.' + (notes.length ? ' ' + notes.join(' ') : '');

  writeSettingValues_({ last_update: now.toISOString(), last_status: state, last_message: message,
                 last_email_date: meta.emailDate || '', last_rows: String(res.rows.length), last_source: source });
  var details = [counts,
    'filled down: kind ' + res.filled.kind + ', adr ' + res.filled.adr + (res.filled.adrWithKind ? ' (' + res.filled.adrWithKind + ' with a kind written)' : ''),
    res.problems.length ? 'not read: ' + describeProblems_(res.problems, 20) : '',
    res.warnings.length ? 'warnings: ' + res.warnings.slice(0, 20).join(' ') : '',
    meta.subject ? 'subject: ' + meta.subject : '',
    meta.from ? 'from: ' + meta.from : '',
    meta.filename ? 'file: ' + meta.filename + (meta.csvCount > 1 ? ' (one of ' + meta.csvCount + ' .csv files)' : '') : '',
    'commits: ' + commits.message].filter(function (x) { return x; }).join(' | ');
  appendLog_(source, state, message + ' | ' + details);
  cacheClear_();
  return { ok: true, summary: message };
}

// ---------- Gmail (read only) ----------

/**
 * The Gmail search: feed_query, plus from:<feed_sender> when set. Without a sender: from:me, because CRM Analytics
 * sends the subscription email from the subscriber's own address (seen 11 Dec 2026), so only the owner's own mail
 * is read. Mail that only claims to come from the owner fails the domain's checks and lands in spam, which the
 * search leaves out.
 */
function feedQuery_(settings) {
  var q = cleanText_(settings.feed_query) || CFG.settingsDefaults.filter(function (r) { return r[0] === 'feed_query'; })[0][1];
  var sender = cleanText_(settings.feed_sender);
  return sender ? q + ' from:' + sender : q + ' from:me';
}

/**
 * Today's feed email: the newest message from today (the team's date of its internalDate) that has a .csv attachment.
 * Returns {feed: {id, emailDate, subject, filename, csvCount, text} or null, note: what the search found}.
 */
function findTodaysFeed_(settings, today) {
  var list = Gmail.Users.Messages.list('me', { q: feedQuery_(settings), maxResults: 10 });
  var ids = (list && list.messages) || [];
  var candidates = ids.map(function (m) {
    var msg = Gmail.Users.Messages.get('me', m.id);
    return { id: msg.id || m.id, internalDate: Number(msg.internalDate), parts: csvParts_(msg.payload),
             files: attachmentNames_(msg.payload), subject: headerValue_(msg.payload, 'Subject'),
             from: headerValue_(msg.payload, 'From') };
  });
  var pick = pickTodaysMessage_(candidates, today);
  if (!pick) return { feed: null, note: explainNoFeed_(candidates, today) };
  var part = feedPart_(pick.parts, feedQuery_(settings));
  var data = part.body.attachmentId ?
    Gmail.Users.Messages.Attachments.get('me', pick.id, part.body.attachmentId).data : part.body.data;
  return { feed: { id: pick.id, emailDate: new Date(pick.internalDate).toISOString(), subject: pick.subject, from: pick.from,
                   filename: part.filename, csvCount: pick.parts.length, text: decodeAttachmentData_(data) },
           note: 'Email found.' };
}

/** Pure. Why no email could be used: nothing found, nothing from today, or today's email without a .csv file. */
function explainNoFeed_(candidates, today) {
  candidates = candidates || [];
  if (!candidates.length) return 'The search found no email.';
  var todays = candidates.filter(function (c) { return isFinite(c.internalDate) && zoneDate_(new Date(c.internalDate)) === today; });
  if (!todays.length) {
    var newest = Math.max.apply(null, candidates.map(function (c) { return isFinite(c.internalDate) ? c.internalDate : 0; }));
    return 'The search found ' + candidates.length + ' email(s), none from today' +
      (newest ? ' (newest: ' + formatAsOfShort_(new Date(newest)) + ' ' + CFG.tzLabel + ').' : '.');
  }
  return 'The search found ' + todays.length + ' email(s) from today without a .csv file (attachments: ' +
    (todays.map(function (c) { return (c.files || []).join(', '); }).filter(function (x) { return x; }).join('; ') || 'none') + ').';
}

/** Pure. The file names of all attachments of a message. */
function attachmentNames_(payload) {
  var out = [];
  (function walk(p) {
    if (!p) return;
    if (p.filename) out.push(String(p.filename));
    (p.parts || []).forEach(walk);
  })(payload);
  return out;
}

/** Pure. The newest candidate from today (the team's date) with at least one .csv part, or null. */
function pickTodaysMessage_(candidates, today) {
  var best = null;
  (candidates || []).forEach(function (c) {
    if (!c || !c.parts || !c.parts.length || !isFinite(c.internalDate)) return;
    if (zoneDate_(new Date(c.internalDate)) !== today) return;
    if (!best || c.internalDate > best.internalDate) best = c;
  });
  return best;
}

/** Pure. The message parts that are .csv attachments, in order (nested parts included). */
/**
 * Pure. Which .csv file to read when the email has several (a manager who subscribes to other tables gets them all in
 * one email): the first whose file name holds the search's quoted words, such as "daily feed"; else the first.
 */
function feedPart_(parts, query) {
  var m = /"([^"]+)"/.exec(String(query || '')), words = m ? m[1].toLowerCase() : '';
  for (var i = 0; words && i < parts.length; i++) {
    if (String(parts[i].filename || '').toLowerCase().indexOf(words) >= 0) return parts[i];
  }
  return parts[0];
}

function csvParts_(payload) {
  var out = [];
  (function walk(p) {
    if (!p) return;
    if (p.filename && /\.csv$/i.test(String(p.filename).trim()) && p.body && (p.body.attachmentId || p.body.data)) out.push(p);
    (p.parts || []).forEach(walk);
  })(payload);
  return out;
}

/** Pure. A header of the message (e.g. Subject), or ''. */
function headerValue_(payload, name) {
  var hs = (payload && payload.headers) || [];
  for (var i = 0; i < hs.length; i++) if (String(hs[i].name).toLowerCase() === name.toLowerCase()) return String(hs[i].value);
  return '';
}

/** Attachment data to text: base64url text is decoded; bytes are used as they are. A leading BOM is dropped. */
function decodeAttachmentData_(data) {
  var bytes = data;
  if (typeof data === 'string') {
    var s = data.replace(/\s/g, '');
    while (s.length % 4) s += '=';
    bytes = Utilities.base64DecodeWebSafe(s);
  }
  return Utilities.newBlob(bytes).getDataAsString('UTF-8').replace(/^\ufeff/, '');
}

// ---------- triggers ----------

function scheduleRetry_() {
  deleteTriggersFor_('morningRetry');
  ScriptApp.newTrigger('morningRetry').timeBased().after(CFG.retryMinutes * 60 * 1000).create();
}

function deleteTriggersFor_(handler) {
  var n = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === handler) { ScriptApp.deleteTrigger(t); n++; }
  });
  return n;
}

// ====================================================================================================
// Setup
// ====================================================================================================

/**
 * Team control room, back end. Setup.gs: setup() and checkSetup(). Both are safe to run again.
 * setup() creates any missing tab with its header, adds missing Settings keys, types the Forecasts defaults only
 * when that tab is new, sets plain-text format on date columns and installs the daily trigger (never two).
 * It never deletes a tab and never changes a value a person typed.
 */

function setup() {
  requireOwner_();
  // Where Google shows one tick per permission, ask again until every permission is granted (Apps Script runs this
  // only where the method exists).
  if (typeof ScriptApp.requireAllScopes === 'function' && ScriptApp.AuthMode) ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Open the Apps Script editor from the Google Sheet (Extensions > Apps Script), then run setup.');
  var props = PropertiesService.getScriptProperties();
  props.setProperty('SHEET_ID', ss.getId());
  var notes = [];
  if (!props.getProperty('OWNER_EMAIL')) {
    props.setProperty('OWNER_EMAIL', activeEmail_());
    notes.push('Owner recorded: ' + activeEmail_() + ' (only this account can run setup, Update now and the loads by hand).');
  }

  notes.push(setupSettings_(ss));
  notes.push(setupForecasts_(ss));
  [CFG.tabs.latest, CFG.tabs.history, CFG.tabs.commits, CFG.tabs.log].forEach(function (name) {
    var t = ensureTab_(ss, name);
    var formats = name === CFG.tabs.latest ? latestFormats_() : name === CFG.tabs.log ? ['@', '@', '@', '@'] : ['@', '@'];
    formats.forEach(function (f, i) { if (f) t.sheet.getRange(1, i + 1, t.sheet.getMaxRows(), 1).setNumberFormat(f); });
    notes.push(name + (t.created ? ': created.' : ': already there, left as it is.'));
  });
  notes.push(ensureDailyTrigger_());
  var oldTz = ss.getSpreadsheetTimeZone();
  if (oldTz !== CFG.tz) {
    ss.setSpreadsheetTimeZone(CFG.tz);
    notes.push('Spreadsheet time zone set to ' + CFG.tz + ' (it was ' + oldTz + ').');
  }
  // A copy of a prepared sheet carries the script file "Details": its values go in once, on the first setup.
  if (typeof DETAILS !== 'undefined' && !cleanText_(readSettings_().manager_name)) {
    try { notes.push(applyDetails_('')); } catch (err) { notes.push('Details NOT imported: ' + errorText_(err)); }
  }
  cacheClear_();
  appendLog_('setup', 'ok', notes.join(' | '));
  var summary = 'Setup done.\n' + notes.join('\n');
  Logger.log(summary);
  return summary;
}

function setupSettings_(ss) {
  var t = ensureTab_(ss, CFG.tabs.settings), sh = t.sheet;
  sh.getRange(1, 2, sh.getMaxRows(), 1).setNumberFormat('@');
  var have = {}, data = sh.getDataRange().getValues();
  for (var r = 1; r < data.length; r++) { var k = cleanText_(data[r][0]); if (k) have[k] = true; }
  var missing = CFG.settingsDefaults.filter(function (d) { return !have[d[0]]; });
  if (missing.length) {
    var start = Math.max(sh.getLastRow(), 1) + 1;
    ensureRows_(sh, start + missing.length - 1);
    sh.getRange(start, 1, missing.length, 3).setNumberFormat('@')
      .setValues(missing.map(function (d) { return [d[0], cellText_(d[1]), d[2]]; }));
    sh.getRange(start, 3, missing.length, 1).setFontStyle('italic').setFontColor(CFG.style.soft);
  }
  if (t.created) {
    sh.setColumnWidth(1, 170); sh.setColumnWidth(2, 380); sh.setColumnWidth(3, 460);
    sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 2).setFontFamily(CFG.style.font).setFontSize(10).setFontColor(CFG.style.ink);
    sh.getRange(2, 3, Math.max(sh.getLastRow() - 1, 1), 1).setFontFamily(CFG.style.font).setFontSize(9);
  }
  return CFG.tabs.settings + ': ' + (t.created ? 'created with ' + missing.length + ' keys.' :
    missing.length ? missing.length + ' missing key(s) added at the end: ' + missing.map(function (d) { return d[0]; }).join(', ') + '.' :
    'all keys there, nothing changed.');
}

function setupForecasts_(ss) {
  var t = ensureTab_(ss, CFG.tabs.forecasts), sh = t.sheet;
  if (!t.created) return CFG.tabs.forecasts + ': already there, left as it is.';
  sh.setColumnWidth(1, 190);
  for (var c = 2; c <= 5; c++) sh.setColumnWidth(c, 130);
  var rows = CFG.forecastDefaults.map(function (r) { return r.slice(); });
  if (!rows.length) return CFG.tabs.forecasts + ': created with its header (importDetails or a person adds one row per ADR).';
  ensureRows_(sh, rows.length + 1);
  sh.getRange(2, 1, rows.length, 1).setNumberFormat('@');
  sh.getRange(2, 1, rows.length, 5).setValues(rows).setFontFamily(CFG.style.font).setFontSize(10).setFontColor(CFG.style.ink);
  return CFG.tabs.forecasts + ': created with the forecasts of ' + rows.length + ' ADRs.';
}

/** The daily trigger between 5 and 6 am (the team's time), exactly once. */
function ensureDailyTrigger_() {
  var mine = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'morningUpdate'; });
  if (!mine.length) {
    ScriptApp.newTrigger('morningUpdate').timeBased().atHour(CFG.triggerHour).everyDays(1).inTimezone(CFG.tz).create();
    return 'Daily trigger installed: morningUpdate, every day between ' + clock12_(CFG.triggerHour, 0) + ' and ' +
      clock12_(CFG.triggerHour + 1, 0) + ' (' + CFG.tzLabel + ').';
  }
  for (var i = 1; i < mine.length; i++) ScriptApp.deleteTrigger(mine[i]);
  return 'Daily trigger already there' + (mine.length > 1 ? '; ' + (mine.length - 1) + ' duplicate(s) removed.' : '.');
}

/** A plain report: tabs, triggers, settings problems, the last status, the web page and the clock. */
function checkSetup() {
  requireOwner_();
  var ss = ss_(), lines = [];
  var expected = [CFG.tabs.settings, CFG.tabs.forecasts, CFG.tabs.latest, CFG.tabs.history, CFG.tabs.commits, CFG.tabs.log];
  var present = ss.getSheets().map(function (s) { return s.getName(); });
  var missing = expected.filter(function (n) { return present.indexOf(n) < 0; });
  lines.push('Tabs: ' + present.join(', ') + (missing.length ? '. MISSING: ' + missing.join(', ') + ' (run setup).' : '.'));

  var trig = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction() + ' (' + t.getEventType() + ')'; });
  var daily = trig.filter(function (t) { return t.indexOf('morningUpdate ') === 0; }).length;
  lines.push('Triggers: ' + (trig.length ? trig.join(', ') : 'none') + (daily === 1 ? '.' : '. PROBLEM: ' + daily +
    ' daily morningUpdate triggers (run setup).'));

  var settings = readSettings_();
  var problems = settingsProblems_(settings);
  duplicateSettingKeys_(readTable_(CFG.tabs.settings)).forEach(function (k) {
    problems.push('Settings: ' + k + ' is there twice; the first row counts.');
  });
  var fc = readForecasts_();
  if (!fc.length) problems.push('Forecasts: no rows.');
  lines.push(problems.length ? 'Settings problems:\n- ' + problems.join('\n- ') : 'Settings: no problems found.');
  lines.push('Email search: ' + feedQuery_(settings) + '.');

  var upd = parseIso_(settings.last_update);
  lines.push('Last update: ' + (upd ? formatAsOf_(upd) : 'none yet') + '; status ' + (settings.last_status || 'none') +
    '; source ' + (settings.last_source || 'none') + '; rows ' + (settings.last_rows || '0') + '.');
  if (settings.last_message) lines.push('Last message: ' + settings.last_message);

  var owner = String(Session.getEffectiveUser().getEmail() || '');
  lines.push('Owner: ' + owner + '. Others who may open the page: ' + allowedEntries_(settings.allowed_emails).length +
    '. Others who may change targets and forecasts: ' + allowedEntries_(settings.editors).length + '.');
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  lines.push('Web page: ' + (url || 'not deployed yet (Deploy > New deployment > Web app).'));
  lines.push('Gmail service: ' + (typeof Gmail !== 'undefined' ? 'on.' : 'OFF: add the Gmail API service (Services +).'));
  lines.push('Time zones: script ' + Session.getScriptTimeZone() + ', spreadsheet ' + ss.getSpreadsheetTimeZone() +
    (ss.getSpreadsheetTimeZone() === CFG.tz ? '.' : ' (expected ' + CFG.tz + ').'));
  var now = new Date(), a = zoneParts_(now), b = zonePartsPure_(now);
  lines.push(CFG.tzLabel + ' clock: ' + a.date + ' ' + clock12_(a.hour, a.minute) +
    (a.date === b.date && a.minutes === b.minutes ? ' (Google and the built-in rule agree).' :
      ' PROBLEM: the built-in rule says ' + b.date + ' ' + clock12_(b.hour, b.minute) + '.'));
  var report = lines.join('\n');
  Logger.log(report);
  return report;
}

// ---------- the private details file ----------

/**
 * Copies the private details into this sheet: the Settings values and the Forecasts rows. Run it once from the
 * editor, after setup, with the script file "Details" in the project (it holds var DETAILS = {...}; the setup guide
 * makes it from the private details file). Everything is checked first: with any problem, nothing is written.
 * It never writes allowed_emails, editors, feed_sender or the last_ keys, and never touches the numbers tabs.
 * Safe to run again: it writes the same values.
 */
function importDetails() {
  requireOwner_();
  return applyDetails_(' Now delete the script file "Details" and run Check setup.');
}

/** Checks DETAILS, then writes it (all or nothing); logs and returns the summary plus tail. Used by importDetails and setup. */
function applyDetails_(tail) {
  var d = typeof DETAILS === 'undefined' ? null : DETAILS;
  var res = detailsToWrite_(d, readSettings_());
  if (!res.ok) throw new Error('Nothing imported. The details file has problems:\n- ' + res.problems.join('\n- '));
  writeSettingValues_(res.settings);
  writeForecasts_(res.forecasts);
  cacheClear_();
  var summary = 'Details imported: ' + Object.keys(res.settings).length + ' settings (' + Object.keys(res.settings).join(', ') +
    ') and ' + res.forecasts.length + ' forecast row(s).' + (tail || '');
  appendLog_('details', 'ok', summary);
  Logger.log(summary);
  return summary;
}

/**
 * Pure. Checks the details object {settings: {key: value}, forecasts: [{name, dm, xdr, disc, scope}] or
 * [[name, dm, xdr, disc, scope]]} against the rules of the Settings tab and of the page's own form. current: the
 * Settings as they are now (keys the details leave out keep their value). Returns {ok, problems, settings, forecasts}.
 */
function detailsToWrite_(d, current) {
  var problems = [];
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    return { ok: false, problems: ['No details found: add the script file "Details" (var DETAILS = {...}) first.'], settings: null, forecasts: null };
  }
  var known = {}, skip = {};
  CFG.settingsDefaults.forEach(function (r) { known[r[0]] = true; });
  CFG.statusKeys.concat(CFG.detailsSkip).forEach(function (k) { skip[k] = true; });
  var given = d.settings && typeof d.settings === 'object' && !Array.isArray(d.settings) ? d.settings : null;
  if (!given) problems.push('"settings" is missing.');
  var out = {};
  Object.keys(given || {}).forEach(function (k) {
    if (!known[k]) { problems.push('Unknown setting "' + k + '".'); return; }
    if (skip[k]) { problems.push('"' + k + '" is not imported: the owner sets it by hand.'); return; }
    var v = given[k];
    if (v !== null && typeof v === 'object') { problems.push('"' + k + '" must be text or a number.'); return; }
    out[k] = v === null || v === undefined ? '' : String(v).trim();
  });

  // The page's own form checks the quarter, the targets and the forecasts.
  var rows = Array.isArray(d.forecasts) ? d.forecasts.map(function (f) {
    return Array.isArray(f) ? { name: f[0], dm: f[1], xdr: f[2], disc: f[3], scope: f[4] } : f;
  }) : null;
  if (!rows) problems.push('"forecasts" is missing (an empty list is allowed).');
  var merged = {};
  Object.keys(current || {}).forEach(function (k) { merged[k] = current[k]; });
  Object.keys(out).forEach(function (k) { merged[k] = out[k]; });
  var form = {};
  CFG.editKeys.forEach(function (k) { form[k] = merged[k]; });
  form.targets = {};
  CFG.metrics.forEach(function (k) {
    var v = merged['target_' + k];
    form.targets[k] = typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : v;
  });
  form.forecasts = rows || [];
  var check = validateSettings_(form);
  problems = problems.concat(check.problems);
  settingsProblems_(merged).forEach(function (p) {
    if (problems.indexOf(p) < 0 && !/^Settings: (target_|quarter_|next_quarter_)/.test(p)) problems.push(p);
  });
  if (problems.length) return { ok: false, problems: problems, settings: null, forecasts: null };
  return { ok: true, problems: [], settings: out, forecasts: check.values.forecasts };
}

// ====================================================================================================
// Code
// ====================================================================================================

/**
 * Team control room, back end. Code.gs: the web page, the access check and the sheet menu.
 * The page runs as the owner, so every function a page could call checks who is asking:
 * doGet and getPayload serve numbers only to the owner and the addresses in allowed_emails; saveSettings changes
 * targets and forecasts only for the owner and the addresses in editors. All three refuse when the visitor's address
 * cannot be read (fail closed). The other functions that change data run only for the owner.
 */

function doGet(e) {
  var viewer = activeEmail_();
  var access = accessFor_(viewer);
  if (!access.view) return noAccessPage_(viewer);
  var t = HtmlService.createTemplateFromFile('Index');
  t.payload = safeJsonForHtml_(getPayloadJson_({ canEdit: access.edit }));
  return t.evaluate().setTitle('Team control room').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** For a refresh from the page (google.script.run): the payload JSON, same access check as the page. */
function getPayload() {
  var access = accessFor_(activeEmail_());
  if (!access.view) throw new Error('No access');
  return getPayloadJson_({ canEdit: access.edit });
}

/**
 * Called by the page (google.script.run) to change targets and forecasts. Owner and editors only.
 * input: {quarter_name, quarter_start, quarter_end, next_quarter_name, next_quarter_start, next_quarter_end,
 *         targets: {dm, xdr, disc, scope}, forecasts: [{name, dm, xdr, disc, scope}]}
 * Returns {ok: false, message} (no access or busy), {ok: false, problems: [...]} (nothing written),
 * or {ok: true, payload: <the fresh payload>}.
 */
function saveSettings(input) {
  var viewer = activeEmail_();
  var access = accessFor_(viewer);
  if (!access.edit) {
    return { ok: false, message: 'No access: only the owner and the editors listed in Settings can change targets and forecasts.' };
  }
  var check = validateSettings_(input);
  if (!check.ok) return { ok: false, problems: check.problems };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(CFG.lockWaitMs)) return { ok: false, message: 'Another update is running. Try again in a minute.' };
  var settingsWritten = false;
  try {
    var before = { settings: readSettings_(), forecasts: readForecasts_() };
    writeSettingValues_(check.values.settings);
    settingsWritten = true;
    writeForecasts_(check.values.forecasts);
    appendLog_('settings changed by ' + viewer, 'ok', describeSettingsChange_(before, check.values));
    cacheClear_();
  } catch (err) {
    var what = settingsWritten ? 'Partly saved: the quarter dates and targets were saved, the forecasts were not. ' : 'Not saved: ';
    appendLog_('settings changed by ' + viewer, 'error', what + errorText_(err));
    cacheClear_();
    return { ok: false, message: what + errorText_(err) };
  } finally {
    lock.releaseLock();
  }
  return { ok: true, payload: JSON.parse(getPayloadJson_({ canEdit: true })) };
}

/** Used by the Index template: <?!= include('Styles') ?> and <?!= include('App') ?>. Viewers only. */
function include(name) {
  if (!accessFor_(activeEmail_()).view) throw new Error('No access');
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

function activeEmail_() {
  try { return String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) { return ''; }
}

function ownerEmail_() {
  try { return String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) { return ''; }
}

/** {view, edit} for the person asking. Fails closed: a blank address or an unreadable Settings tab gives nothing. */
function accessFor_(viewer) {
  if (!viewer) return { view: false, edit: false };
  var owner = ownerEmail_();
  if (owner && viewer === owner) return { view: true, edit: true };
  try { return accessFromSettings_(viewer, owner, readSettings_()); } catch (err) { return { view: false, edit: false }; }
}

/**
 * Stops a function unless the person running it is the owner: in the editor, the sheet menu or the owner's own page.
 * The owner is the account that ran setup() first (kept in the script properties); before that, whoever runs the
 * script as themselves. On the page, a visitor is never the effective user, so a visitor is always refused.
 */
function requireOwner_() {
  var active = activeEmail_(), effective = ownerEmail_(), stored = '';
  try { stored = String(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || '').toLowerCase(); } catch (e) { stored = ''; }
  if (!active || !effective || active !== effective || (stored && active !== stored)) {
    throw new Error('Only the owner of this script can run this.');
  }
}

/** For the trigger functions: runs for one of this project's own triggers, or for the owner; refuses anyone else. */
function requireTriggerOrOwner_(e) {
  if (e && e.triggerUid) {
    var id = String(e.triggerUid);
    var mine = ScriptApp.getProjectTriggers().some(function (t) { return String(t.getUniqueId()) === id; });
    if (mine) return;
  }
  requireOwner_();
}

function noAccessPage_(viewer) {
  var who = viewer ? 'You are signed in as ' + escapeHtml_(viewer) + '.' :
    'Your Google account could not be read: open the page in a window where only your work Google account is signed in.';
  return HtmlService.createHtmlOutput('<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>No access</title></head>' +
    '<body style="font-family:Tahoma,Verdana,sans-serif;color:#1D1D1B;margin:40px;max-width:560px">' +
    '<h1 style="font-size:20px;color:#243168;margin:0 0 12px">No access</h1><p>This page is private. ' + who + '</p></body></html>')
    .setTitle('No access').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ---------- the sheet menu ----------

function onOpen(e) {
  SpreadsheetApp.getUi().createMenu('Team control room')
    .addItem('Update now', 'menuUpdateNow')
    .addItem('Check setup', 'menuCheckSetup')
    .addItem('Open the web page', 'menuOpenWebPage')
    .addSeparator()
    .addItem('Load the Seed tab (first load by hand)', 'menuSeedFromTab')
    .addToUi();
}

/** A change to Settings or Forecasts shows on the page at its next load. */
function onEdit(e) {
  try {
    var name = e && e.range ? e.range.getSheet().getName() : '';
    if (name === CFG.tabs.settings || name === CFG.tabs.forecasts) cacheClear_();
  } catch (err) { /* the cache also expires after 6 hours, and Update now clears it */ }
}

function menuUpdateNow() { menuAlert_('Update now', updateNow()); }

function menuCheckSetup() { menuAlert_('Check setup', checkSetup()); }

function menuSeedFromTab() { menuAlert_('Load the Seed tab', seedFromSeedTab()); }

function menuOpenWebPage() {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  menuAlert_('The web page', url ? 'Copy this link into the browser:\n\n' + url :
    'Not deployed yet: in the Apps Script editor, Deploy > New deployment > Web app.');
}

function menuAlert_(title, text) {
  var ui = SpreadsheetApp.getUi();
  ui.alert(title, String(text), ui.ButtonSet.OK);
}
