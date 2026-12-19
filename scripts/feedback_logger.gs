/**
 * feedback_logger.gs — the miss log receiver, with a lock on the door.
 *
 * The first version deployed with "Who has access = Anyone", which is what a free web app requires — but it
 * also means anyone on the internet can POST rows into the sheet. MAX_ROWS_SAFETY caps the damage at five
 * thousand, and five thousand junk rows block the real feedback just as effectively as no log at all.
 *
 * So a shared token is required. Set it in Script Properties as FEEDBACK_TOKEN, and give the same value to
 * the client. This is not strong authentication — a token in a public page can be read — but it stops the
 * drive-by writes, which is the realistic threat for a free endpoint.
 *
 * Paste inside Extensions > Apps Script of "FilmiSet Pari AI - Knowledge Base" (or the Vidhi hub, which
 * already has a Learned_Log tab). Deploy as Web App: Execute as = Me, Who has access = Anyone.
 * Then Project Settings > Script Properties > add FEEDBACK_TOKEN.
 */

const LOG_SHEET = 'Learned_Log';
const MAX_QUERY_LEN = 180;
const MAX_ROWS_SAFETY = 5000;
const TOKEN_PROP = 'FEEDBACK_TOKEN';

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const data = JSON.parse(raw);

    // the door
    const want = PropertiesService.getScriptProperties().getProperty(TOKEN_PROP);
    if (want) {
      const got = String(data.token || '');
      if (got !== want) return jsonOut({ ok: false, reason: 'unauthorised' });
    } else {
      // no token configured is a misconfiguration, not an open door — refuse rather than accept everything
      return jsonOut({ ok: false, reason: 'no_token_configured' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(LOG_SHEET);
    if (!sheet) {
      sheet = ss.insertSheet(LOG_SHEET);
      sheet.appendRow(['timestamp', 'user_query', 'matched_id', 'match_score',
                       'status', 'suggested_answer', 'reviewed_by']);
    }
    if (sheet.getLastRow() >= MAX_ROWS_SAFETY) {
      return jsonOut({ ok: false, reason: 'log_limit_reached' });
    }

    const qClean = scrubPII(String(data.user_query || '')).slice(0, MAX_QUERY_LEN);
    if (qClean.length < 2) return jsonOut({ ok: false, reason: 'empty_query' });

    // the same query arriving again is a repeat, not new information
    if (alreadyLogged(sheet, qClean)) return jsonOut({ ok: true, reason: 'duplicate' });

    const ts = safeCell(data.timestamp || new Date().toISOString().replace('T', ' ').slice(0, 19));
    const matchedId = safeCell(String(data.matched_id || 'NONE').slice(0, 80));
    const score = Number(data.match_score || 0);
    const status = safeCell(String(data.status || 'PENDING_REVIEW').slice(0, 40));

    const lock = LockService.getScriptLock();
    lock.waitLock(5000);
    try {
      sheet.appendRow([ts, safeCell(qClean), matchedId, isNaN(score) ? 0 : score, status, '', '']);
    } finally {
      lock.releaseLock();
    }

    return jsonOut({ ok: true });
  } catch (err) {
    return jsonOut({ ok: false, reason: String(err.message || err) });
  }
}

/* the sheet is small and this runs once per miss — a linear read of the last few hundred rows is enough */
function alreadyLogged(sheet, q) {
  const last = sheet.getLastRow();
  if (last < 2) return false;
  const from = Math.max(2, last - 400);
  const rows = sheet.getRange(from, 2, last - from + 1, 1).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).toLowerCase() === q.toLowerCase()) return true;
  }
  return false;
}

function scrubPII(s) {
  return String(s || '')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[PAN]')
    .replace(/\b(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, '[PHONE]')
    .replace(/\b\d{12,19}\b/g, '[NUMBER]')
    .replace(/\s+/g, ' ')
    .trim();
}

/* a cell starting with = + - @ is a formula to Sheets, and a query is user input */
function safeCell(val) {
  const s = String(val == null ? '' : val).replace(/\r?\n/g, ' ');
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
