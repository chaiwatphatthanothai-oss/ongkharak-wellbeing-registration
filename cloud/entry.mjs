import { Database } from './db.mjs';
import { digest, token } from './security.mjs';
import { request } from './request.mjs';
const STATE_SHEET = '_database';
let engine;
export function sqlEngine() {
  if (!engine) { engine = {}; initSqlJs(engine); }
  if (!engine.Database) throw Error('ENGINE_INITIALIZATION');
  return engine;
}
const readableTables = ['projects','areas','cohorts','members','enrollments','courses','sessions','attendance','allocations','expenses'];
const out = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
const signed = bytes => Array.from(bytes, b => b > 127 ? b - 256 : b);
const properties = () => PropertiesService.getScriptProperties();
function spreadsheet() {
  const id = properties().getProperty('SPREADSHEET_ID');
  if (!id) throw Error('NOT_CONFIGURED');
  return SpreadsheetApp.openById(id);
}
function load(ss) {
  const sheet = ss.getSheetByName(STATE_SHEET);
  if (!sheet) throw Error('DATABASE_MISSING');
  const values = sheet.getRange(1,1,sheet.getLastRow(),1).getValues().flat();
  const checksum = values.shift();
  const compressed = Utilities.base64Decode(values.join(''));
  const bytes = Uint8Array.from(Utilities.ungzip(Utilities.newBlob(compressed, 'application/x-gzip', 'database.sqlite.gz')).getBytes(), x => x & 255);
  if (digest(bytes) !== checksum) throw Error('DATABASE_CHECKSUM');
  return new Database(sqlEngine(), bytes);
}
function commit(ss, db, bytes) {
  const compressed = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(signed(bytes), 'application/octet-stream', 'database.sqlite')).getBytes());
  const chunks = compressed.match(/.{1,40000}/g) || [];
  const state = [[digest(bytes)], ...chunks.map(x => [x])];
  const requests = [];
  let nextId = Math.max(...ss.getSheets().map(sheet => sheet.getSheetId())) + 1;
  function write(title, values, hidden = false) {
    const sheet = ss.getSheetByName(title);
    const id = sheet ? sheet.getSheetId() : nextId++;
    const rowCount = Math.max(values.length,2), columnCount = Math.max(values[0].length,1);
    if (!sheet) requests.push({addSheet:{properties:{sheetId:id,title,hidden,gridProperties:{rowCount,columnCount}}}});
    else requests.push({updateSheetProperties:{properties:{sheetId:id,hidden,gridProperties:{rowCount:Math.max(rowCount,sheet.getMaxRows()),columnCount:Math.max(columnCount,sheet.getMaxColumns())}},fields:'hidden,gridProperties.rowCount,gridProperties.columnCount'}});
    requests.push({updateCells:{range:{sheetId:id},rows:values.map(row => ({values:row.map(value => ({userEnteredValue: typeof value === 'number' ? {numberValue:value} : {stringValue: value == null ? '' : String(value)}}))})),fields:'userEnteredValue'}});
  }
  write(STATE_SHEET,state,true);
  for (const table of readableTables) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all().map(x => x.name);
    const rows = db.prepare(`SELECT * FROM ${table}`).all();
    write(table,[columns,...rows.map(row => columns.map(k => row[k]))]);
  }
  const payload = JSON.stringify({requests});
  // Keep a bounded atomic write; a failure leaves the prior snapshot intact.
  if (Utilities.newBlob(payload).getBytes().length > 8 * 1024 * 1024) throw Error('STORAGE_LIMIT');
  const response = UrlFetchApp.fetch('https://sheets.googleapis.com/v4/spreadsheets/' + ss.getId() + ':batchUpdate', {
    method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},payload,muteHttpExceptions:true,
  });
  if (response.getResponseCode() !== 200) throw Error('STORAGE_WRITE_FAILED');
}
export function post(e) {
  const lock = LockService.getScriptLock();
  let locked = false, db;
  try {
    const payload = e?.postData?.contents;
    if (!payload || payload.length > 128 * 1024) return out({ok:false,status:413,error:{code:'INVALID_REQUEST',message:'คำขอไม่ถูกต้องหรือใหญ่เกินไป'}});
    const envelope = JSON.parse(payload);
    locked = lock.tryLock(25000);
    if (!locked) return out({ok:false,status:503,error:{code:'BUSY',message:'ระบบกำลังบันทึกข้อมูล กรุณาลองอีกครั้งด้วยรายการเดิม'}});
    const ss = spreadsheet(); db = load(ss);
    const before = db.prepare('SELECT total_changes() n').get().n;
    const result = request(db,envelope,{healthKey:properties().getProperty('HEALTH_KEY')});
    // Persist failed-login counters and read audit events as well as successful writes.
    if (db.prepare('SELECT total_changes() n').get().n !== before) commit(ss,db,db.export());
    return out(result);
  } catch (error) {
    console.error('Cloud request failed',error.name);
    return out({ok:false,status:503,error:{code:'CLOUD_UNAVAILABLE',message:'ยังไม่ยืนยันว่าบันทึกสำเร็จ กรุณาลองรายการเดิมอีกครั้ง หรือติดต่อผู้ดูแล'}});
  } finally { if (db) db.close(); if (locked) lock.releaseLock(); }
}
export function get() { return out({service:'ONGKHARAK registration',version:'1.0.0',configured:!!properties().getProperty('SPREADSHEET_ID')}); }
export function configure(id) {
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) throw Error('Invalid spreadsheet ID');
  const props = properties();
  if (props.getProperty('SPREADSHEET_ID') && props.getProperty('SPREADSHEET_ID') !== id) throw Error('Refusing to change database');
  props.setProperty('SPREADSHEET_ID',id);
  if (!props.getProperty('HEALTH_KEY')) props.setProperty('HEALTH_KEY',token().slice(0,64));
  const ss = spreadsheet(); const db = load(ss);
  try {
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('Integrity check failed');
    commit(ss,db,db.export());
    console.log('พร้อมใช้งาน: '+db.prepare('SELECT count(*) n FROM members').get().n+' สมาชิก');
  } finally { db.close(); }
}
// Exported only inside the private server bundle, also exercised by runtime tests.
export { request, Database };
