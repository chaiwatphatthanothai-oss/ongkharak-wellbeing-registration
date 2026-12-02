import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID,randomBytes} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {openDatabase,insert,now} from '../server/db.mjs';
import {hashPassword,encrypt} from '../server/security.mjs';
const pass = 'Test-password-2026!';
const hash = hashPassword(pass);
function fixture() {
 const native = openDatabase(':memory:');
 insert(native,'users',{username:'cloud-admin',display_name:'ผู้ดูแล',password_hash:hash,role:'admin',permissions:'["report.export"]',created_at:now()});
 const context = vm.createContext({console,Utilities:{getUuid:randomUUID,base64Encode:v=>Buffer.from(v).toString('base64'),base64Decode:v=>Array.from(Buffer.from(v,'base64')),newBlob:v=>({getDataAsString:()=>Buffer.from(v).toString('utf8')})}});
 vm.runInContext(readFileSync('build/apps-script/SqlEngine.js','utf8'),context);
 vm.runInContext(readFileSync('build/apps-script/Code.js','utf8'),context);
 // Import schema and seed with the same migrations; all SQL executes in asm.js.
 vm.runInContext('var config={};initSqlJs(config);var db=new CloudApp.Database(config)',context);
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
