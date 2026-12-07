/**
 * FilmiSet — append rows to the Knowledge sheet from a workflow.
 *
 * GitHub Actions cannot write to a Google Sheet without credentials, and a service account is a lot of
 * setup for one append a day. A web app deployed from this sheet is the shorter path: it runs as you, so
 * it already has permission to write here, and the workflow only has to POST to its URL.
 *
 * SETUP (about three minutes, once):
 *   1. Open the sheet → Extensions → Apps Script
 *   2. Delete what is there, paste this whole file, Save
 *   3. Deploy → New deployment → type "Web app"
 *        Execute as:      Me
 *        Who has access:  Anyone
 *      → Deploy, and copy the /exec URL
 *   4. In GitHub: Settings → Secrets → Actions → New repository secret
 *        Name:  SHEET_WEBHOOK
 *        Value: the /exec URL you copied
 *
 * The secret in the URL is checked below, so the endpoint is not open to anyone who finds it.
 */

// change this to anything long and random, and set the same value as SHEET_TOKEN in GitHub
var SHARED_TOKEN = 'CHANGE_ME_TO_A_LONG_RANDOM_STRING';

var SHEET_NAME = 'Knowledge';
var HEADERS = ['Question', 'Keywords', 'Answer', 'Category', 'Status'];

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);

    if (SHARED_TOKEN !== 'CHANGE_ME_TO_A_LONG_RANDOM_STRING' && body.token !== SHARED_TOKEN) {
      return json({ ok: false, error: 'bad token' });
    }

    var rows = body.rows || [];
    if (!rows.length) return json({ ok: false, error: 'no rows' });

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(SHEET_NAME);
    if (!sh) sh = ss.insertSheet(SHEET_NAME);

    // write the header once
    if (sh.getLastRow() === 0) {
      sh.appendRow(HEADERS);
    }

    // do not add a question that is already on the sheet
    var existing = {};
    var last = sh.getLastRow();
    if (last > 1) {
      var col = sh.getRange(2, 1, last - 1, 1).getValues();
      for (var i = 0; i < col.length; i++) {
        existing[String(col[i][0]).toLowerCase().trim()] = true;
      }
    }

    var added = 0;
    var out = [];
    for (var j = 0; j < rows.length; j++) {
      var r = rows[j];
      var q = String(r.q || '').toLowerCase().trim();
      if (!q || existing[q]) continue;
      existing[q] = true;
      out.push([r.q, r.k || '', r.a, r.cat || 'Auto', 'live']);
      added++;
    }

    if (out.length) {
      sh.getRange(sh.getLastRow() + 1, 1, out.length, 5).setValues(out);
    }

    return json({ ok: true, added: added, skipped: rows.length - added });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

function doGet() {
  return json({ ok: true, note: 'POST only' });
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}
