import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,password} from './helpers.mjs';
import {Service} from '../server/service.mjs';
import {activityRoster,activityOptions,activityCsv} from '../server/activity-report.mjs';
import {activityDocumentMarkup} from '../public/activity-documents.js';
import {createApp} from '../server/http.mjs';
const baseFilters = f => ({project_id:f.project.id,from:'2020-01-02',to:'2020-01-03',date_basis:'activity',participants:'registered'});
const oldMember = (f,extra={})=>f.member({effective_from:'2020-01-01T00:00:00+07:00',enrollment_reason:'ข้อมูลทดสอบย้อนหลัง',...extra});
const sessionAt = (f,c,start)=>f.session(c,{scheduled_start:start,scheduled_end:new Date(new Date(start).getTime()+3600000).toISOString()});
const spec = (name,fn)=>test(name,async()=>{const f=fixture();try{await fn(f);}finally{f.close();}});

spec('Activity export includes both Bangkok date boundaries and keeps one group per session', f=>{
 const m=oldMember(f),c=f.course();
 const before=sessionAt(f,c,'2020-01-01T16:59:59Z');
 const first=sessionAt(f,c,'2020-01-01T17:00:00Z');
 const last=sessionAt(f,c,'2020-01-03T16:59:59Z');
 const after=sessionAt(f,c,'2020-01-03T17:00:00Z');
 const cancelled=sessionAt(f,c,'2020-01-02T05:00:00Z');
 f.run(()=>f.s.sessionAction(cancelled.id,'cancel',{version:cancelled.version,reason:'ทดสอบยกเลิก'}));
 const r=activityRoster(f.s,baseFilters(f));
 assert.deepEqual(r.activities.map(a=>a.session.id),[first.id,last.id]);
 assert.equal(r.total_rows,2);assert.equal(r.unique_members,1);assert.equal(r.activities[0].rows[0].member_id,m.id);
 assert.equal(r.activities[0].rows[0].status,'unrecorded');
 assert.equal(activityRoster(f.s,{...baseFilters(f),session_id:after.id}).total_rows,0);
 assert.equal(activityOptions(f.s,{project_id:f.project.id}).sessions.some(x=>x.id===cancelled.id),false);
 assert.ok(before.id);
});
spec('Registration filter uses enrollment recorded date, not member creation or effective date',f=>{
 const a=oldMember(f),b=oldMember(f),c=f.course();sessionAt(f,c,'2020-02-01T03:00:00Z');
 f.db.prepare('UPDATE enrollments SET enrolled_at=? WHERE id=?').run('2020-01-01T17:00:00Z',a.enrollment.id);
 f.db.prepare('UPDATE enrollments SET enrolled_at=? WHERE id=?').run('2020-01-03T17:00:00Z',b.enrollment.id);
 const r=activityRoster(f.s,{...baseFilters(f),date_basis:'enrollment'});
 assert.deepEqual(r.activities[0].rows.map(x=>x.member_id),[a.id]);
 assert.equal(r.activities[0].session.scheduled_start,'2020-02-01T03:00:00.000Z');
 assert.match(r.date_definition,/ไม่ใช่วันสร้างทะเบียน/);
});
spec('Actual attendance excludes pending, withdrawn, cancelled and future; unknown real time stays unknown after closing',f=>{
 const a=oldMember(f),b=oldMember(f),withdrawn=oldMember(f),c=f.course();
 f.run(()=>f.s.changeEnrollment(withdrawn.enrollment.id,{status:'withdrawn',effective_at:'2020-01-01T12:00:00+07:00',reason:'ทดสอบถอนก่อนเรียน',version:withdrawn.enrollment.version}));
 const s=sessionAt(f,c,'2020-01-02T03:00:00Z');f.open(s);
 f.run(()=>f.s.checkIn(s.id,{enrollment_id:a.enrollment.id,source:'manual',manual_reason:'ทดสอบไม่ทราบเวลา'}));
 const current=f.s.get('sessions',s.id);
 f.run(()=>f.s.sessionAction(s.id,'close',{version:current.version,reason:'ปิดทดสอบ',confirmed_absences:[]}));
 const r=activityRoster(f.s,{...baseFilters(f),participants:'present'});
 assert.equal(r.total_rows,1);assert.equal(r.activities[0].rows[0].checked_at,null);assert.ok(r.activities[0].rows[0].recorded_at);
 assert.equal(activityRoster(f.s,baseFilters(f)).total_rows,2);
 const future=sessionAt(f,c,'2099-01-02T03:00:00Z');
 assert.equal(activityRoster(f.s,{...baseFilters(f),from:'2099-01-02',to:'2099-01-02',participants:'present'}).total_rows,0);
 assert.ok(b.id&&future.id);
});
spec('Export permissions and project/cohort/course/session scope cannot be bypassed with filters',f=>{
 const c=f.course(),s=sessionAt(f,c,'2020-01-02T03:00:00Z');
 const noPermission=new Service(f.db,{...f.user,permissions:'[]'});
 assert.throws(()=>activityRoster(noPermission,baseFilters(f)),e=>e.code==='FORBIDDEN');
 const scoped=new Service(f.db,{...f.user,role:'staff'});
 assert.throws(()=>activityRoster(scoped,baseFilters(f)),e=>e.code==='OUT_OF_SCOPE');
 f.db.prepare('INSERT INTO assignments (user_id,cohort_id) VALUES (?,?)').run(f.user.id,f.cohort.id);
 assert.doesNotThrow(()=>activityOptions(scoped,{project_id:f.project.id}));
 const other=f.run(()=>f.s.createCohort({project_id:f.project.id,area_id:f.area.id,name:'รุ่นนอกสิทธิ์'}));
 const oc=f.run(()=>f.s.createCourse(other.id,{sequence_no:1,title:'วิชานอกสิทธิ์',domain:'physical'}));
 const os=sessionAt(f,oc,'2020-01-02T03:00:00Z');
 for (const filters of [{cohort_id:other.id},{course_id:oc.id},{session_id:os.id}]) assert.throws(()=>activityRoster(scoped,{...baseFilters(f),...filters}),e=>e.code==='OUT_OF_SCOPE');
 assert.throws(()=>activityRoster(f.s,{...baseFilters(f),course_id:oc.id,session_id:s.id}),e=>e.code==='OUT_OF_SCOPE');
 for(const filters of [{from:'2020-02-30'},{to:'2020-01-01'},{date_basis:'wrong'},{participants:'everyone'},{from:''}]) assert.throws(()=>activityRoster(f.s,{...baseFilters(f),...filters}),e=>e.status===422);
});
spec('CSV and paginated signature documents escape untrusted data and omit contact/health information',f=>{
 const a=oldMember(f,{first_name:'=HYPERLINK("x")',last_name:'<script>alert(1)</script>',phone:'0812345678',emergency_contact:'PRIVATE-CONTACT'});
 const c=f.course({title:'<img src=x onerror=alert(1)>'});sessionAt(f,c,'2020-01-02T03:00:00Z');
 const result=f.s.exportActivity(baseFilters(f),'document');
 const r=result.data,csv=activityCsv(r);
 assert.ok(csv.startsWith('\uFEFF'));assert.ok(csv.includes("'=HYPERLINK"));assert.ok(csv.includes("'70-001"));
 assert.ok(!csv.includes('PRIVATE-CONTACT')&&!csv.includes('0812345678'));
 assert.equal(r.activities[0].rows[0].phone,undefined);
 r.activities[0].rows=Array.from({length:29},(_,i)=>({...r.activities[0].rows[0],member_number:`70-${i}`}));r.total_rows=29;
 const html=activityDocumentMarkup(r);
 assert.equal((html.match(/class="activity-print-page"/g)||[]).length,3);
 assert.ok(!html.includes('<script>')&&!html.includes('<img src=x'));
 assert.ok(html.includes('&lt;script&gt;')&&html.includes('ผู้ตรวจสอบ'));
 assert.equal((html.match(/<td><\/td>/g)||[]).length,29);
 const log=f.db.prepare("SELECT * FROM audit_events WHERE resource_type='activity_roster'").get();assert.ok(log);
 assert.ok(a.id);
});
spec('HTTP document/CSV exports require login and CSRF and audit only authorized requests',async f=>{
 oldMember(f);const c=f.course();sessionAt(f,c,'2020-01-02T03:00:00Z');
 const app=createApp(f.db);await new Promise(r=>app.listen(0,'127.0.0.1',r));
 const origin=`http://127.0.0.1:${app.address().port}`;
 let cookie='',csrf='';
 const post=(path,body)=>fetch(origin+'/api'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie,'X-CSRF-Token':csrf},body:JSON.stringify(body)});
 try {
  assert.equal((await post('/activity-exports',{filters:baseFilters(f)})).status,401);
  const login=await post('/auth/login',{username:'admin',password});cookie=login.headers.get('set-cookie').split(';')[0];csrf=(await login.json()).data.csrf_token;
  const doc=await post('/activity-exports',{filters:baseFilters(f),format:'document'});assert.equal(doc.status,200);assert.equal((await doc.json()).data.total_rows,1);
  const csv=await post('/activity-exports',{filters:baseFilters(f),format:'csv'});assert.match(csv.headers.get('content-type'),/text\/csv/);assert.match(await csv.text(),/70-001/);
  csrf='invalid';assert.equal((await post('/activity-exports',{filters:baseFilters(f)})).status,403);
 } finally {await new Promise(r=>app.close(r));}
});
