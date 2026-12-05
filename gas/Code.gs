/**
 * SmartScaff Pro — Production Google Apps Script Backend (V8 Runtime)
 * Isi SPREADSHEET_ID & DRIVE_FOLDER_ID di bawah ini sebelum menjalankan setupAllOnce().
 */
const SPREADSHEET_ID = 'YOUR_PRIMARY_SPREADSHEET_ID';
const DRIVE_FOLDER_ID = 'YOUR_DRIVE_FOLDER_ID';

const WIND_LIMIT_KMH = 38.0;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const FEED_CACHE_CHUNK_SIZE = 90000;
const FEED_CACHE_TTL_SEC = 600;

const SHEETS = {
  USER: 'user',
  SETTINGS: 'Master_Settings',
  MASTER: 'TabScaffMaster',
  RFI: 'TabRfiRequest',
  AUDIT: 'TabInspectionAudit',
  HANDOVER: 'TabHandoverAuth',
};

const SCHEMA = {
  user: ['Access_Code', 'User_ID', 'Name', 'Role', 'License_No', 'Company', 'Assigned_Zone'],
  Master_Settings: ['Area_Zone', 'Erection_Contractor', 'Scaff_Type', 'Duty_Rating', 'Max_SWL_kN', 'Max_Persons'],
  TabScaffMaster: [
    'ScaffID', 'QrCodeUID', 'AreaZone', 'SpecificLocation', 'ScaffType', 'DutyRating',
    'LengthM', 'WidthM', 'TotalHeightM', 'WorkingLifts', 'PtwReference',
    'CurrentTagStatus', 'TagIssuedAt', 'TagExpiresAt', 'LatestUpdateNote',
    'FrontPhotoUrl', 'LastInspector', 'ErectionContractor', 'CreatedAt',
  ],
  TabRfiRequest: [
    'RfiID', 'ScaffID', 'RequestedBy', 'SupervisorName', 'ErectionContractor',
    'RfiType', 'FrontPhotoUrl', 'BasePhotoUrl', 'LadderPhotoUrl', 'SubmissionTime', 'RfiStatus',
  ],
  TabInspectionAudit: [
    'InspectID', 'RfiID', 'ScaffID', 'InspectorID', 'InspectorLicenseNo',
    'InspectTimestamp', 'GpsCoordinates', 'WindSpeedKmh',
    'BaseFoundationOk', 'StructuralPipesOk', 'BracingTiesOk',
    'DeckPlanksOk', 'GuardrailsOk', 'AccessLadderOk',
    'AuditVerdict', 'DefectDetails', 'InspectorSignatureUrl',
  ],
  TabHandoverAuth: [
    'HandoverID', 'ScaffID', 'InspectID', 'JobPerformerID', 'JobPerformerSign',
    'AreaAuthorityID', 'AreaAuthoritySign', 'HandoverTime', 'OperationalState',
  ],
};

function setupAllOnce() {
  if (SPREADSHEET_ID === 'YOUR_PRIMARY_SPREADSHEET_ID') {
    throw new Error('Isi SPREADSHEET_ID dan DRIVE_FOLDER_ID terlebih dahulu!');
  }
  setupDatabaseStructure();
  setupHourlyTrigger();
  const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  console.log('Google Drive connected:', folder.getName());
}

function setupDatabaseStructure() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  Object.keys(SCHEMA).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) sheet = ss.insertSheet(sheetName);
    const headers = SCHEMA[sheetName];
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setValues([headers]).setBackground('#059669').setFontColor('#FFFFFF').setFontWeight('bold');
    sheet.setFrozenRows(1);
  });
  const def = ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);

  const userSheet = ss.getSheetByName(SHEETS.USER);
  if (userSheet.getLastRow() < 2) {
    userSheet.getRange(2, 1, 4, SCHEMA.user.length).setValues([
      ['SUP-01', 'USR-SUP-01', 'Raka Pratama', 'SUPERVISOR', 'SCF-SUP-441', 'Apex Scaffolding Ltd', 'Process Area 1'],
      ['INSP-01', 'USR-INSP-01', 'Ir. Marcus Vance', 'INSPECTOR', 'CISRS-99201', 'Global Safe Audit 3P', 'All Zones'],
      ['USER-01', 'USR-JOB-01', 'Tariq Al-Mansoori', 'USER', 'PTW-LDR-208', 'Mechanical Maint. Div', 'Process Area 1'],
      ['AUTH-01', 'USR-AUT-01', 'Elena Rostova', 'AUTHORITY', 'AA-OPS-104', 'Facility Operations', 'All Zones'],
    ]);
  }
  const setSheet = ss.getSheetByName(SHEETS.SETTINGS);
  if (setSheet.getLastRow() < 2) {
    setSheet.getRange(2, 1, 5, SCHEMA.Master_Settings.length).setValues([
      ['Process Area 1', 'Apex Scaffolding Ltd', 'INDEPENDENT', 'LIGHT_DUTY', 0.75, 2],
      ['Utilities', 'Vanguard Access Systems', 'TOWER', 'MEDIUM_DUTY', 1.50, 4],
      ['Tank Farm', 'Meridian Industrial Erectors', 'CANTILEVER', 'HEAVY_DUTY', 3.00, 6],
      ['Offsite Pipeline', '', 'BIRDCAGE', '', '', ''],
      ['', '', 'SUSPENDED', '', '', ''],
    ]);
  }
  SpreadsheetApp.flush();
  invalidateFeedCache_();
}

function setupHourlyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'runHourlyExpiryCheck') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('runHourlyExpiryCheck').timeBased().everyHours(1).create();
}

function runHourlyExpiryCheck() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return;
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = ss.getSheetByName(SHEETS.MASTER);
    if (!sheet || sheet.getLastRow() < 2) return;
    const range = sheet.getDataRange();
    const data = range.getValues();
    const colMap = mapHeaders_(data[0]);
    const nowMs = Date.now();
    let changed = false;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][colMap.CurrentTagStatus]) === 'GREEN_TAG' && data[i][colMap.TagExpiresAt]) {
        const expMs = new Date(data[i][colMap.TagExpiresAt]).getTime();
        if (!isNaN(expMs) && expMs < nowMs) {
          data[i][colMap.CurrentTagStatus] = 'RED_TAG';
          data[i][colMap.LatestUpdateNote] = sanitizeSheetText_('AUTO-EXPIRED: Siklus 7 hari berakhir. Wajib ajukan Re-Inspeksi.');
          changed = true;
        }
      }
    }
    if (changed) {
      range.setValues(data);
      SpreadsheetApp.flush();
      invalidateFeedCache_();
    }
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const action = e && e.parameter ? String(e.parameter.action || '') : '';
  if (action === 'getFeed') return handleGetFeed_(e.parameter.force === '1' || e.parameter.force === 'true', String(e.parameter.etag || ''));
  return jsonResponse_({ status: 'success', service: 'SmartScaff Pro API (V8)', timestamp: new Date().toISOString() });
}

function doPost(e) {
  let payload;
  try { payload = JSON.parse(e.postData.contents); } catch (err) { return jsonResponse_({ status: 'error', message: 'Invalid JSON' }); }
  const action = String(payload.action || '');
  if (action === 'login') return handleLogin_(payload);
  if (action === 'getFeed') return handleGetFeed_(Boolean(payload.force), String(payload.etag || ''));

  const uploadedUrls = preUploadMediaIfNeeded_(action, payload);
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    let res;
    if (action === 'submitRfi') res = handleSubmitRfi_(ss, payload, uploadedUrls);
    else if (action === 'submitAudit') res = handleSubmitAudit_(ss, payload, uploadedUrls);
    else if (action === 'submitHandover') res = handleSubmitHandover_(ss, payload, uploadedUrls);
    else if (action === 'reportHazard') res = handleReportHazard_(ss, payload);
    else return jsonResponse_({ status: 'error', message: 'Unknown action: ' + action });
    SpreadsheetApp.flush();
    invalidateFeedCache_();
    return res;
  } catch (err) {
    return jsonResponse_({ status: 'error', message: err.message || String(err) });
  } finally {
    lock.releaseLock();
  }
}

function handleLogin_(payload) {
  const deviceId = String(payload.deviceId || 'UNKNOWN').replace(/[^A-Z0-9\-_]/gi, '');
  const guardKey = 'LOGIN_GUARD_' + deviceId;
  const props = PropertiesService.getScriptProperties();
  const guard = JSON.parse(props.getProperty(guardKey) || '{"fails":0,"lockedUntil":0}');
  const now = Date.now();
  if (payload.honeypot && String(payload.honeypot).trim() !== '') {
    guard.fails = 99; guard.lockedUntil = now + 10 * 365 * 86400000;
    props.setProperty(guardKey, JSON.stringify(guard));
    return jsonResponse_({ status: 'error', message: 'Bot blocked.', lockedUntil: guard.lockedUntil });
  }
  if (guard.lockedUntil > now) {
    return jsonResponse_({ status: 'error', message: 'Perangkat terkunci sementara.', lockedUntil: guard.lockedUntil, fails: guard.fails });
  }
  const code = String(payload.accessCode || '').trim().toUpperCase();
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const rows = ss.getSheetByName(SHEETS.USER).getDataRange().getValues();
  const colMap = mapHeaders_(rows[0]);
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][colMap.Access_Code] || '').trim().toUpperCase() === code) {
      if (guard.fails > 0) props.deleteProperty(guardKey);
      return jsonResponse_({
        status: 'success',
        user: {
          id: String(rows[i][colMap.User_ID]),
          name: String(rows[i][colMap.Name]),
          role: String(rows[i][colMap.Role]).toUpperCase(),
          licenseNo: String(rows[i][colMap.License_No] || ''),
          company: String(rows[i][colMap.Company] || ''),
          zone: String(rows[i][colMap.Assigned_Zone] || ''),
        },
      });
    }
  }
  guard.fails += 1;
  if (guard.fails === 3) guard.lockedUntil = now + 3600000;
  else if (guard.fails === 4) guard.lockedUntil = now + 10 * 86400000;
  else if (guard.fails >= 5) guard.lockedUntil = now + 10 * 365 * 86400000;
  props.setProperty(guardKey, JSON.stringify(guard));
  return jsonResponse_({ status: 'error', message: 'Kode akses tidak terdaftar (gagal ke-' + guard.fails + ').', fails: guard.fails, lockedUntil: guard.lockedUntil });
}

function handleGetFeed_(forceRefresh, clientEtag) {
  const cache = CacheService.getScriptCache();
  if (!forceRefresh) {
    const cachedEtag = cache.get('FEED_ETAG');
    if (clientEtag && cachedEtag && clientEtag === cachedEtag) {
      return jsonResponse_({ status: 'not_modified', etag: cachedEtag });
    }
    const count = Number(cache.get('FEED_CHUNK_COUNT') || 0);
    if (count > 0) {
      const keys = [];
      for (let i = 0; i < count; i++) keys.push('FEED_CHUNK_' + i);
      const map = cache.getAll(keys);
      let full = '', ok = true;
      for (let i = 0; i < count; i++) {
        if (!map['FEED_CHUNK_' + i]) { ok = false; break; }
        full += map['FEED_CHUNK_' + i];
      }
      if (ok && full) return ContentService.createTextOutput(full).setMimeType(ContentService.MimeType.JSON);
    }
  }
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const masterRows = readSheetObjects_(ss.getSheetByName(SHEETS.MASTER));
  const rfiRows = readSheetObjects_(ss.getSheetByName(SHEETS.RFI));
  const auditRows = readSheetObjects_(ss.getSheetByName(SHEETS.AUDIT));
  const handoverRows = readSheetObjects_(ss.getSheetByName(SHEETS.HANDOVER));
  const settingsRows = readSheetObjects_(ss.getSheetByName(SHEETS.SETTINGS));

  const masterSettings = {
    Area_Zone: uniqueNonEmpty_(settingsRows.map(function (r) { return r.Area_Zone; })),
    Erection_Contractor: uniqueNonEmpty_(settingsRows.map(function (r) { return r.Erection_Contractor; })),
    Scaff_Type: uniqueNonEmpty_(settingsRows.map(function (r) { return r.Scaff_Type; })),
  };
  const rfisByScaff = {};
  for (let i = rfiRows.length - 1; i >= 0; i--) {
    const r = rfiRows[i];
    if (!rfisByScaff[r.ScaffID]) rfisByScaff[r.ScaffID] = [];
    rfisByScaff[r.ScaffID].push(r);
  }
  const auditsByScaff = {};
  for (let i = auditRows.length - 1; i >= 0; i--) {
    const a = auditRows[i];
    if (!auditsByScaff[a.ScaffID]) auditsByScaff[a.ScaffID] = [];
    auditsByScaff[a.ScaffID].push(a);
  }
  const handoverByScaff = {};
  handoverRows.forEach(function (h) { handoverByScaff[h.ScaffID] = h; });

  const scaffolds = [];
  for (let i = masterRows.length - 1; i >= 0; i--) {
    const sc = masterRows[i];
    sc.Rfis = rfisByScaff[sc.ScaffID] || [];
    sc.Audits = auditsByScaff[sc.ScaffID] || [];
    sc.Handover = handoverByScaff[sc.ScaffID] || null;
    scaffolds.push(sc);
  }
  const etagVal = String(Date.now());
  const serialized = JSON.stringify({ status: 'success', etag: etagVal, masterSettings: masterSettings, scaffolds: scaffolds });
  try {
    const totalChunks = Math.ceil(serialized.length / FEED_CACHE_CHUNK_SIZE);
    const batch = { FEED_CHUNK_COUNT: String(totalChunks), FEED_ETAG: etagVal };
    for (let i = 0; i < totalChunks; i++) batch['FEED_CHUNK_' + i] = serialized.slice(i * FEED_CACHE_CHUNK_SIZE, (i + 1) * FEED_CACHE_CHUNK_SIZE);
    cache.putAll(batch, FEED_CACHE_TTL_SEC);
  } catch (e) {}
  return ContentService.createTextOutput(serialized).setMimeType(ContentService.MimeType.JSON);
}

function invalidateFeedCache_() {
  try {
    const cache = CacheService.getScriptCache();
    const count = Number(cache.get('FEED_CHUNK_COUNT') || 0);
    const keys = ['FEED_CHUNK_COUNT', 'FEED_ETAG'];
    for (let i = 0; i < count; i++) keys.push('FEED_CHUNK_' + i);
    cache.removeAll(keys);
  } catch (e) {}
}

function preUploadMediaIfNeeded_(action, p) {
  const urls = {};
  if (action === 'submitRfi') {
    const id = sanitizeSheetText_(p.scaffId);
    if (p.frontPhotoBase64) urls.frontUrl = uploadBase64ToDrive_(p.frontPhotoBase64, id + '_FRONT.jpg');
    if (p.basePhotoBase64) urls.baseUrl = uploadBase64ToDrive_(p.basePhotoBase64, id + '_BASE.jpg');
    if (p.ladderPhotoBase64) urls.ladderUrl = uploadBase64ToDrive_(p.ladderPhotoBase64, id + '_LADDER.jpg');
  } else if (action === 'submitAudit' && p.inspectorSignatureBase64) {
    urls.sigUrl = uploadBase64ToDrive_(p.inspectorSignatureBase64, sanitizeSheetText_(p.ScaffID) + '_INSP_SIG.png');
  } else if (action === 'submitHandover' && p.signatureBase64) {
    urls.sigUrl = uploadBase64ToDrive_(p.signatureBase64, sanitizeSheetText_(p.scaffId) + '_' + String(p.signerRole || '').toUpperCase() + '_SIG.png');
  }
  return urls;
}

function handleSubmitRfi_(ss, p, urls) {
  const nowIso = new Date().toISOString();
  const scaffId = sanitizeSheetText_(p.scaffId);
  const rfiId = sanitizeSheetText_(p.rfiId || ('RFI-' + Date.now()));
  appendObjectRow_(ss.getSheetByName(SHEETS.RFI), {
    RfiID: rfiId, ScaffID: scaffId, RequestedBy: sanitizeSheetText_(p.requestedBy),
    SupervisorName: sanitizeSheetText_(p.supervisorName), ErectionContractor: sanitizeSheetText_(p.contractor),
    RfiType: sanitizeSheetText_(p.rfiType), FrontPhotoUrl: urls.frontUrl || '', BasePhotoUrl: urls.baseUrl || '',
    LadderPhotoUrl: urls.ladderUrl || '', SubmissionTime: nowIso, RfiStatus: 'SUBMITTED',
  });
  const masterSheet = ss.getSheetByName(SHEETS.MASTER);
  const rowIdx = findRowByCol_(masterSheet, 'ScaffID', scaffId);
  const existingQr = rowIdx > 0 ? String(readSheetObjects_(masterSheet)[rowIdx - 2]?.QrCodeUID || '').trim() : '';
  const shortQr = (existingQr && /^SC-[A-Z0-9]{5}$/.test(existingQr)) ? existingQr : generateShortQrUid_(masterSheet);
  const obj = {
    ScaffID: scaffId, QrCodeUID: shortQr, AreaZone: sanitizeSheetText_(p.areaZone),
    SpecificLocation: sanitizeSheetText_(p.specificLocation), ScaffType: sanitizeSheetText_(p.scaffType),
    DutyRating: sanitizeSheetText_(p.dutyRating), LengthM: Number(p.lengthM) || 0, WidthM: Number(p.widthM) || 0,
    TotalHeightM: Number(p.totalHeightM) || 0, WorkingLifts: Number(p.workingLifts) || 1,
    PtwReference: sanitizeSheetText_(p.ptwReference), CurrentTagStatus: 'PENDING_RFI',
    LatestUpdateNote: sanitizeSheetText_('RFI (' + p.rfiType + ') diajukan oleh ' + p.supervisorName + '. Menunggu Inspektur.'),
    ErectionContractor: sanitizeSheetText_(p.contractor),
  };
  if (urls.frontUrl) obj.FrontPhotoUrl = urls.frontUrl;
  if (rowIdx > 0) updateObjectRowBatch_(masterSheet, rowIdx, obj);
  else { obj.CreatedAt = nowIso; obj.LastInspector = '-'; appendObjectRow_(masterSheet, obj); }
  return jsonResponse_({ status: 'success', scaffId: scaffId, rfiId: rfiId, frontPhotoUrl: urls.frontUrl || '', basePhotoUrl: urls.baseUrl || '', ladderPhotoUrl: urls.ladderUrl || '' });
}

function handleSubmitAudit_(ss, p, urls) {
  const nowMs = Date.now(), nowIso = new Date(nowMs).toISOString();
  const scaffId = sanitizeSheetText_(p.ScaffID);
  const windKmh = Number(p.WindSpeedKmh) || 0;
  const ok6 = Boolean(p.BaseFoundationOk) && Boolean(p.StructuralPipesOk) && Boolean(p.BracingTiesOk) && Boolean(p.DeckPlanksOk) && Boolean(p.GuardrailsOk) && Boolean(p.AccessLadderOk);
  let tag = 'GREEN_TAG', verdict = 'PASSED_GREEN';
  if (!ok6) { tag = 'RED_TAG'; verdict = 'REJECTED_RED'; }
  else if (windKmh >= WIND_LIMIT_KMH) { tag = 'YELLOW_TAG'; verdict = 'WEATHER_HOLD_YELLOW'; }
  else if (p.tagStatus === 'YELLOW_TAG') { tag = 'YELLOW_TAG'; verdict = 'RESTRICTED_YELLOW'; }
  const expIso = tag === 'GREEN_TAG' ? new Date(nowMs + SEVEN_DAYS_MS).toISOString() : '';

  appendObjectRow_(ss.getSheetByName(SHEETS.AUDIT), {
    InspectID: sanitizeSheetText_(p.InspectID || ('AUD-' + nowMs)), RfiID: sanitizeSheetText_(p.RfiID || ''), ScaffID: scaffId,
    InspectorID: sanitizeSheetText_(p.InspectorID), InspectorLicenseNo: sanitizeSheetText_(p.InspectorLicenseNo),
    InspectTimestamp: nowIso, GpsCoordinates: sanitizeSheetText_(p.GpsCoordinates), WindSpeedKmh: windKmh,
    BaseFoundationOk: Boolean(p.BaseFoundationOk), StructuralPipesOk: Boolean(p.StructuralPipesOk),
    BracingTiesOk: Boolean(p.BracingTiesOk), DeckPlanksOk: Boolean(p.DeckPlanksOk),
    GuardrailsOk: Boolean(p.GuardrailsOk), AccessLadderOk: Boolean(p.AccessLadderOk),
    AuditVerdict: verdict, DefectDetails: sanitizeSheetText_(p.DefectDetails), InspectorSignatureUrl: urls.sigUrl || '',
  });
  const masterSheet = ss.getSheetByName(SHEETS.MASTER);
  const rowIdx = findRowByCol_(masterSheet, 'ScaffID', scaffId);
  if (rowIdx > 0) {
    const curQr = String(readSheetObjects_(masterSheet)[rowIdx - 2]?.QrCodeUID || '').trim();
    const finalQr = sanitizeSheetText_(p.qrCodeUid || (curQr && /^SC-[A-Z0-9]{5}$/.test(curQr) ? curQr : generateShortQrUid_(masterSheet)));
    updateObjectRowBatch_(masterSheet, rowIdx, {
      QrCodeUID: finalQr, CurrentTagStatus: tag,
      TagIssuedAt: nowIso, TagExpiresAt: expIso, LastInspector: sanitizeSheetText_(p.InspectorID),
      LatestUpdateNote: sanitizeSheetText_(verdict + ': ' + (p.DefectDetails || '')),
    });
  }
  return jsonResponse_({ status: 'success', tagStatus: tag, verdict: verdict, expiresAt: expIso });
}

function handleSubmitHandover_(ss, p, urls) {
  const scaffId = sanitizeSheetText_(p.scaffId);
  const role = String(p.signerRole || '').toUpperCase();
  const signerName = sanitizeSheetText_(p.signerName);
  const hoSheet = ss.getSheetByName(SHEETS.HANDOVER);
  const rowIdx = findRowByCol_(hoSheet, 'ScaffID', scaffId);
  const nowIso = new Date().toISOString();
  let auth = false;
  if (rowIdx > 0) {
    const rowData = hoSheet.getRange(rowIdx, 1, 1, hoSheet.getLastColumn()).getValues()[0];
    const colMap = mapHeaders_(hoSheet.getRange(1, 1, 1, hoSheet.getLastColumn()).getValues()[0]);
    const upd = { HandoverTime: nowIso };
    if (role === 'AUTHORITY') { upd.AreaAuthorityID = signerName; upd.AreaAuthoritySign = urls.sigUrl || ''; auth = Boolean(rowData[colMap.JobPerformerID]); }
    else { upd.JobPerformerID = signerName; upd.JobPerformerSign = urls.sigUrl || ''; auth = Boolean(rowData[colMap.AreaAuthorityID]); }
    upd.OperationalState = auth ? 'AUTHORIZED' : 'PARTIAL_SIGNED';
    updateObjectRowBatch_(hoSheet, rowIdx, upd);
  } else {
    appendObjectRow_(hoSheet, {
      HandoverID: 'HO-' + Date.now(), ScaffID: scaffId, InspectID: '',
      JobPerformerID: role === 'AUTHORITY' ? '' : signerName, JobPerformerSign: role === 'AUTHORITY' ? '' : (urls.sigUrl || ''),
      AreaAuthorityID: role === 'AUTHORITY' ? signerName : '', AreaAuthoritySign: role === 'AUTHORITY' ? (urls.sigUrl || '') : '',
      HandoverTime: nowIso, OperationalState: 'PARTIAL_SIGNED',
    });
  }
  const masterSheet = ss.getSheetByName(SHEETS.MASTER);
  const mRow = findRowByCol_(masterSheet, 'ScaffID', scaffId);
  if (mRow > 0) {
    updateObjectRowBatch_(masterSheet, mRow, {
      LatestUpdateNote: sanitizeSheetText_(auth ? 'Handover Lengkap! PTW Live disahkan.' : 'Handover ditandatangani oleh ' + signerName + ' (' + role + ').'),
    });
  }
  return jsonResponse_({ status: 'success', operationalState: auth ? 'AUTHORIZED' : 'PARTIAL_SIGNED' });
}

function handleReportHazard_(ss, p) {
  const scaffId = sanitizeSheetText_(p.scaffId);
  const masterSheet = ss.getSheetByName(SHEETS.MASTER);
  const rowIdx = findRowByCol_(masterSheet, 'ScaffID', scaffId);
  if (rowIdx < 1) return jsonResponse_({ status: 'error', message: 'ScaffID tidak ditemukan.' });
  updateObjectRowBatch_(masterSheet, rowIdx, {
    CurrentTagStatus: 'RED_TAG', TagExpiresAt: '',
    LatestUpdateNote: sanitizeSheetText_('DARURAT (' + p.reportedBy + '): ' + p.reason),
  });
  return jsonResponse_({ status: 'success', scaffId: scaffId, tagStatus: 'RED_TAG' });
}

function mapHeaders_(row) { const m = {}; row.forEach(function (h, i) { m[String(h).trim()] = i; }); return m; }
function readSheetObjects_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(function (h) { return String(h).trim(); });
  const out = [];
  for (let r = 1; r < data.length; r++) {
    const obj = {};
    for (let c = 0; c < headers.length; c++) obj[headers[c]] = data[r][c];
    out.push(obj);
  }
  return out;
}
function findRowByCol_(sheet, colName, val) {
  if (!sheet || sheet.getLastRow() < 2) return -1;
  const colMap = mapHeaders_(sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]);
  const idx = colMap[colName];
  if (idx === undefined) return -1;
  const values = sheet.getRange(2, idx + 1, sheet.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < values.length; i++) if (String(values[i][0]).trim() === String(val).trim()) return i + 2;
  return -1;
}
function appendObjectRow_(sheet, obj) {
  const colMap = mapHeaders_(sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]);
  const row = new Array(sheet.getLastColumn()).fill('');
  Object.keys(obj).forEach(function (k) { if (colMap[k] !== undefined) row[colMap[k]] = obj[k]; });
  sheet.appendRow(row);
}
function updateObjectRowBatch_(sheet, rowIdx, obj) {
  const lastCol = sheet.getLastColumn();
  const colMap = mapHeaders_(sheet.getRange(1, 1, 1, lastCol).getValues()[0]);
  const range = sheet.getRange(rowIdx, 1, 1, lastCol);
  const vals = range.getValues()[0];
  Object.keys(obj).forEach(function (k) { if (colMap[k] !== undefined) vals[colMap[k]] = obj[k]; });
  range.setValues([vals]);
}
function uploadBase64ToDrive_(dataUrl, fileName) {
  try {
    const parts = String(dataUrl || '').split(',');
    if (parts.length < 2 || !parts[1]) return '';
    const mimeMatch = parts[0].match(/data:([^;]+);/);
    const blob = Utilities.newBlob(Utilities.base64Decode(parts[1]), mimeMatch ? mimeMatch[1] : 'image/jpeg', fileName);
    let file;
    if (DRIVE_FOLDER_ID && DRIVE_FOLDER_ID !== 'YOUR_DRIVE_FOLDER_ID') {
      try {
        file = DriveApp.getFolderById(DRIVE_FOLDER_ID).createFile(blob);
      } catch (folderErr) {
        console.error('Folder Drive error, fallback ke root Drive:', folderErr);
        file = DriveApp.createFile(blob);
      }
    } else {
      file = DriveApp.createFile(blob);
    }
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {
      console.error('Drive setSharing warning:', shareErr);
    }
    return 'https://lh3.googleusercontent.com/d/' + file.getId();
  } catch (e) {
    console.error('uploadBase64ToDrive_ error:', e);
    return '';
  }
}
function generateShortQrUid_(masterSheet) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const used = {};
  if (masterSheet && masterSheet.getLastRow() >= 2) {
    const rows = readSheetObjects_(masterSheet);
    rows.forEach(function (r) { if (r.QrCodeUID) used[String(r.QrCodeUID).trim().toUpperCase()] = true; });
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = 'SC-';
    for (let i = 0; i < 5; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    if (!used[code]) return code;
  }
  return 'SC-' + String(Date.now()).slice(-5);
}
function sanitizeSheetText_(val) {
  const s = String(val === undefined || val === null ? '' : val).trim();
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
function uniqueNonEmpty_(arr) {
  const seen = {};
  return arr.filter(function (v) { const s = String(v || '').trim(); if (!s || seen[s]) return false; seen[s] = true; return true; });
}
function jsonResponse_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }