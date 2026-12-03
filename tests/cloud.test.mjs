import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {openDatabase,insert,now} from '../server/db.mjs';
import {hashPassword,encrypt} from '../server/security.mjs';
// Credentials are generated for isolated in-memory fixtures; never used remotely.
const pass = 'Fixture-' + randomUUID();
const hash = hashPassword(pass);
function fixture() {
 const native = openDatabase(':memory:');
 insert(native,'users',{username:'cloud-admin',display_name:'ผู้ดูแล',password_hash:hash,role:'admin',permissions:'["report.export"]',created_at:now()});
 const context = vm.createContext({console,Utilities:{getUuid:randomUUID,base64Encode:v=>Buffer.from(v).toString('base64'),base64Decode:v=>Array.from(Buffer.from(v,'base64')),newBlob:v=>({getDataAsString:()=>Buffer.from(v).toString('utf8')})}});
 vm.runInContext(readFileSync('build/apps-script/SqlEngine.js','utf8'),context);
 vm.runInContext(readFileSync('build/apps-script/Code.js','utf8'),context);
 // Import schema and seed with the same migrations; all SQL executes in asm.js.
 vm.runInContext('var config=CloudApp.sqlEngine();var db=new CloudApp.Database(config)',context);
 const db = context.db;
 for (const p of ['001_initial.sql','002_revisions.sql']) db.exec(readFileSync('migrations/'+p,'utf8'));
 const u = native.prepare('SELECT * FROM users').get(); insert(db,'users',{username:u.username,display_name:u.display_name,password_hash:u.password_hash,role:u.role,permissions:u.permissions,created_at:u.created_at});native.close();
 const call = (path,method='GET',body={},sessionToken='',key=randomUUID()) => JSON.parse(JSON.stringify(context.CloudApp.request(db,{path,method,body,sessionToken,idempotencyKey:key,query:{}},{})));
 const login = () => call('/auth/login','POST',{username:'cloud-admin',password:pass}).data.session_token;
 return {context,db,call,login};
}
test('Cloud runtime authenticates Node scrypt hashes, rejects anonymous access, revokes logout',()=> {
 const f=fixture();
 assert.equal(f.call('/me').status,401);
 const token=f.login();assert.ok(token.length>=64);
 assert.equal(f.call('/me','GET',{},token).data.user.username,'cloud-admin');
 const bootstrap=f.call('/auth/login','POST',{username:'cloud-admin',password:pass}).data;
 assert.equal(bootstrap.metadata.user.username,'cloud-admin');assert.equal(bootstrap.metadata.csrf_token,bootstrap.csrf_token);
 assert.equal('password_hash' in bootstrap.metadata.user,false);
 assert.equal(f.call('/auth/logout','POST',{},token).ok,true);
 assert.equal(f.call('/me','GET',{},token).status,401);f.db.close();
});
test('Cloud mutations persist across SQLite snapshots and remain idempotent',()=>{
 const f=fixture(),token=f.login();
 const body={fiscal_year:2570,name:'โครงการจริง',budget_satang:20000000};
 const a=f.call('/projects','POST',body,token,'same'); assert.equal(a.ok,true);
 assert.equal(f.call('/projects','POST',body,token,'same').data.id,a.data.id);
 assert.equal(f.call('/projects','POST',{...body,name:'changed'},token,'same').status,409);
 const bytes=f.db.export(); const copy=new f.context.CloudApp.Database(f.context.config,bytes);
 assert.equal(copy.prepare('SELECT count(*) n FROM projects').get().n,1);
 assert.equal(copy.prepare('SELECT name FROM projects').get().name,'โครงการจริง');
 assert.equal(copy.prepare('SELECT count(*) n FROM members').get().n,0);copy.close();f.db.close();
});
test('Cloud login throttling survives requests without an authenticated session',()=>{
 const f=fixture();for(let i=0;i<10;i++)assert.equal(f.call('/auth/login','POST',{username:'cloud-admin',password:'wrong'}).status,401);
 assert.equal(f.call('/auth/login','POST',{username:'cloud-admin',password:pass}).status,429);f.db.close();
});
test('Cloud registration enforces unique numbering, scope and persistence',()=>{
 const f=fixture(), token=f.login();
 const post=(p,b,k)=>f.call(p,'POST',b,token,k);
 const project=post('/projects',{fiscal_year:2570,name:'ทดสอบทะเบียน'}).data;
 const area=post('/areas',{name:'ตำบลทดสอบ'}).data;
 const cohort=post('/cohorts',{project_id:project.id,area_id:area.id,name:'รุ่นหนึ่ง'}).data;
 const member={project_id:project.id,cohort_id:cohort.id,first_name:'ผู้สมัคร',last_name:'ทดสอบ',effective_from:new Date().toISOString()};
 const a=post('/members',member,'member-one'); assert.equal(a.ok,true);
 assert.equal(post('/members',member,'member-one').data.id,a.data.id);
 const b=post('/members',{...member,first_name:'ผู้สมัครสอง',duplicate_reason:'ตรวจสอบว่าเป็นคนละคนแล้ว'},'member-two'); assert.equal(b.ok,true);
 assert.notEqual(a.data.member_number,b.data.member_number);
 assert.equal(f.db.prepare('SELECT count(*) n FROM members').get().n,2);
 assert.equal(f.call('/members/'+a.data.id+'/health-snapshots','GET',{},token).status,403);
 f.db.close();
});
test('Sheets transport commits atomically, retains data on write failure and fails closed on checksum damage',()=>{
 const f=fixture(),ctx=f.context;
 const blob=(v,contentType)=>{const bytes=typeof v==='string'?Buffer.from(v):Buffer.from(v);return {getContentType:()=>contentType,getBytes:()=>Array.from(bytes),getDataAsString:()=>bytes.toString('utf8')};};
 Object.assign(ctx.Utilities,{newBlob:blob,gzip:b=>{assert.ok(b.getContentType());return blob(gzipSync(Buffer.from(b.getBytes())));},ungzip:b=>{assert.equal(b.getContentType(),'application/x-gzip');return blob(gunzipSync(Buffer.from(b.getBytes())));}});
 const bytes=f.db.export();const checksum=createHash('sha256').update(bytes).digest('hex');
 let sheets=new Map([['_database',{id:100,values:[[checksum],[gzipSync(bytes).toString('base64')]]}],['instructions',{id:1,values:[['Private database']]}]]),failWrite=false,lockAvailable=true,locks=0;
 const props=new Map([['SPREADSHEET_ID','test-id']]);
 ctx.PropertiesService={getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})};
 const sheet=(name,data)=>({getSheetId:()=>data.id,getLastRow:()=>data.values.length,getMaxRows:()=>data.values.length,getMaxColumns:()=>data.values[0].length,getRange:()=>({getValues:()=>data.values})});
 ctx.SpreadsheetApp={openById:()=>({getId:()=> 'test-id',getSheetByName:name=>sheets.has(name)?sheet(name,sheets.get(name)):null,getSheets:()=>[...sheets].map(([name,data])=>sheet(name,data))})};
 ctx.LockService={getScriptLock:()=>({tryLock:()=>{if(lockAvailable){locks++;return true;}return false;},releaseLock:()=>{locks--;}})};
 ctx.ContentService={MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>s})};
 let lastWritten=[], readCalls=0;
 ctx.Sheets={Spreadsheets:{
  Values:{get:(id,range)=>{assert.equal(id,'test-id');assert.equal(range,"'_database'!A:A");readCalls++;return {values:structuredClone(sheets.get('_database').values)};}},
  get:(id,options)=>{assert.equal(options.fields,'sheets.properties');return {sheets:[...sheets].map(([title,v])=>({properties:{title,sheetId:v.id,gridProperties:{rowCount:Math.max(v.values.length,2),columnCount:v.values[0]?.length||1}}}))};},
  batchUpdate:(options,id)=>{
  lastWritten=[];
  assert.equal(id,'test-id');assert.equal(locks,1);
  if(failWrite)throw Error('Simulated unavailable Sheets service');
  const next=new Map([...sheets].map(([k,v])=>[k,structuredClone(v)]));
  for(const r of options.requests){
    if(r.addSheet){const p=r.addSheet.properties;next.set(p.title,{id:p.sheetId,values:[]});}
    if(r.updateCells){const data=[...next.values()].find(v=>v.id===r.updateCells.range.sheetId);data.values=r.updateCells.rows.map(row=>row.values.map(c=>c.userEnteredValue.stringValue??c.userEnteredValue.numberValue));lastWritten.push([...next].find(([k,v])=>v===data)[0]);}
  }
  sheets=next;return {};
 }}};
 const post=(e)=>JSON.parse(ctx.CloudApp.post({postData:{contents:JSON.stringify(e)}}));
 const login={method:'POST',path:'/auth/login',body:{username:'cloud-admin',password:pass}};
 failWrite=true;assert.equal(post(login).status,503);assert.equal(locks,0);
 assert.equal(sheets.get('_database').values[0][0],checksum);
 failWrite=false;const logged=post(login);assert.equal(logged.ok,true);assert.ok(logged.data.session_token);
 assert.ok(sheets.has('members'));assert.equal(sheets.get('members').values.length,1);assert.equal(sheets.has('users'),false);
 const me=post({method:'GET',path:'/me',sessionToken:logged.data.session_token});assert.equal(me.data.user.username,'cloud-admin');
 const readsBefore=readCalls;post({method:'GET',path:'/me',sessionToken:logged.data.session_token});assert.equal(readCalls-readsBefore,1);
 assert.equal(post(login).ok,true);assert.deepEqual(lastWritten,['_database']);
 const project=post({method:'POST',path:'/projects',body:{fiscal_year:2570,name:'Changed projection'},sessionToken:logged.data.session_token,idempotencyKey:'projection-project'});
 assert.equal(project.ok,true);assert.deepEqual(lastWritten,['_database','projects']);
 assert.equal(sheets.get('projects').values[1][2],'Changed projection');
 const batch=post({method:'GET',path:'/read-batch',sessionToken:logged.data.session_token,query:{requests:JSON.stringify([{path:'/me',query:{}},{path:'/reports/activity-options',query:{project_id:project.data.id}}])}});
 assert.equal(batch.ok,true);assert.equal(batch.data.length,2);
 lockAvailable=false;assert.equal(post(login).error.code,'BUSY');lockAvailable=true;
 sheets.get('_database').values[0][0]='corrupt';assert.equal(post(login).status,503);assert.equal(locks,0);f.db.close();
});

test('Cloud activity evidence exports use the same scopes, CSV transport and permission checks',()=>{
 const f=fixture(),token=f.login();
 const post=(p,b)=>f.call(p,'POST',b,token);
 const project=post('/projects',{fiscal_year:2570,name:'โครงการหลักฐาน'}).data;
 const area=post('/areas',{name:'ตำบลทดสอบ'}).data;
 const cohort=post('/cohorts',{project_id:project.id,area_id:area.id,name:'รุ่นหลักฐาน'}).data;
 post('/members',{project_id:project.id,cohort_id:cohort.id,first_name:'ผู้ลงทะเบียน',last_name:'ทดสอบ'});
 const course=post('/cohorts/'+cohort.id+'/courses',{sequence_no:1,title:'กิจกรรมทดสอบ',domain:'physical'}).data;
 const session=post('/courses/'+course.id+'/sessions',{scheduled_start:'2099-01-01T03:00:00Z',scheduled_end:'2099-01-01T06:00:00Z',location:'สถานที่ทดสอบ'}).data;
 const filters={project_id:project.id,from:'2099-01-01',to:'2099-01-01',date_basis:'activity',participants:'registered',session_id:session.id};
 const doc=post('/activity-exports',{filters,format:'document'});
 assert.equal(doc.ok,true);assert.equal(doc.data.total_rows,1);assert.equal(doc.data.activities[0].rows[0].status,'unrecorded');
 const csv=post('/activity-exports',{filters,format:'csv'});assert.equal(csv.ok,true);assert.match(csv.csv,/ผู้ลงทะเบียน/);
 assert.equal(post('/activity-exports',{filters:{...filters,participants:'present'},format:'document'}).data.total_rows,0);
 assert.equal(post('/activity-exports',{filters:{...filters,date_basis:'enrollment',from:'2020-01-01',to:'2099-01-01'},format:'document'}).data.total_rows,1);
 f.db.prepare('UPDATE users SET permissions=?').run('[]');
 assert.equal(post('/activity-exports',{filters,format:'csv'}).status,403);
 f.db.close();
});

test('Cloud public dashboard is anonymous and isolated from private routes',()=>{
 const f=fixture();
 const publicResult=f.call('/public/dashboard');assert.equal(publicResult.ok,true);assert.deepEqual(publicResult.data.projects,[]);
 for(const path of ['/me','/members','/users','/reports/summary','/read-batch','/views/overview'])assert.equal(f.call(path).status,401,path);
 assert.equal(f.call('/projects','POST',{fiscal_year:2570,name:'Unauthorized'}).status,401);
 assert.equal(f.call('/public/dashboard','POST',{}).status,401);
 const token=f.login();const project=f.call('/projects','POST',{fiscal_year:2570,name:'Public project'},token).data;
 const result=f.call('/public/dashboard');assert.equal(result.data.projects[0].id,project.id);assert.equal('budget_satang' in result.data.projects[0],false);assert.equal('user' in result.data,false);
 f.db.close();
});
