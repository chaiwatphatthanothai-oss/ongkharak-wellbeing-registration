import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './helpers.mjs';
import {publicDashboard} from '../server/public-dashboard.mjs';
import {createApp} from '../server/http.mjs';
const spec=(name,fn)=>test(name,async()=>{const f=fixture();try{await fn(f);}finally{f.close();}});
const at=new Date('2026-12-03T05:00:00Z');
const oldMember=f=>f.member({first_name:'PRIVATE_MEMBER_SENTINEL',phone:'0899999999',emergency_contact:'PRIVATE_CONTACT_SENTINEL',effective_from:'2020-01-01T00:00:00+07:00',enrollment_reason:'Test historical enrollment'});
const pastSession=(f,c)=>f.session(c,{scheduled_start:'2026-12-01T03:00:00Z',scheduled_end:'2026-12-01T06:00:00Z'});
spec('Public dashboard publishes an explicit aggregate DTO with no private fields',f=>{
 oldMember(f);f.course({status:'ready',objectives:'PRIVATE_COURSE_NOTES',instructors:'PRIVATE_INSTRUCTOR'});
 f.db.prepare('UPDATE projects SET owner=?,budget_satang=?').run('PRIVATE_OWNER',123456789);
 const r=publicDashboard(f.db,{},at),serialized=JSON.stringify(r);
 assert.equal(r.project.id,f.project.id);assert.equal(r.current_fiscal_year,2570);assert.equal(r.summary.members,1);
 for(const value of ['PRIVATE_MEMBER_SENTINEL','0899999999','PRIVATE_CONTACT_SENTINEL','PRIVATE_COURSE_NOTES','PRIVATE_INSTRUCTOR','PRIVATE_OWNER','123456789','password_hash','member_number','member_id','enrollment_id','health','permissions','budget_satang'])assert.equal(serialized.includes(value),false,value);
 assert.deepEqual(Object.keys(r.project).sort(),['fiscal_year','id','name','status']);
 assert.deepEqual(Object.keys(r.cohorts[0]).sort(),['area_name','id','name']);
});
spec('Public totals count real eligible attendance and omit draft/cancelled/future attendance',f=>{
 const m=oldMember(f),c=f.course({status:'ready'}),s=pastSession(f,c);f.open(s);
 f.run(()=>f.s.checkIn(s.id,{enrollment_id:m.enrollment.id,source:'manual',manual_reason:'Test historical attendance'}));
 const pending=pastSession(f,c);const cancelled=pastSession(f,c);f.run(()=>f.s.sessionAction(cancelled.id,'cancel',{version:cancelled.version,reason:'Test cancellation'}));
 const draft=f.course({title:'PRIVATE_DRAFT_TITLE'});pastSession(f,draft);
 f.session(c,{scheduled_start:'2099-01-01T03:00:00Z',scheduled_end:'2099-01-01T06:00:00Z'});
 let r=publicDashboard(f.db,{},at);assert.equal(r.summary.present,1);assert.equal(r.summary.participants,1);assert.equal(r.summary.eligible,1);assert.equal(r.summary.sessions,3);assert.equal(r.summary.courses,1);
 assert.equal(r.monthly[0].month,'2026-12');assert.equal(r.monthly[0].present,1);assert.equal(r.monthly[0].sessions,1);
 assert.equal(JSON.stringify(r).includes('PRIVATE_DRAFT_TITLE'),false);
 f.run(()=>f.s.sessionAction(s.id,'close',{version:f.s.get('sessions',s.id).version,reason:'Test close',confirmed_absences:[]}));
 f.run(()=>f.s.changeEnrollment(m.enrollment.id,{status:'withdrawn',effective_at:'2026-12-02T00:00:00+07:00',reason:'Test withdrawal',version:m.enrollment.version}));
 r=publicDashboard(f.db,{},at);assert.equal(r.summary.members,0);assert.equal(r.summary.present,1);assert.equal(r.summary.closed,1);assert.ok(pending.id);
});
spec('Public year/cohort filters preserve scope and choose current fiscal year',f=>{
 const prior=f.run(()=>f.s.createProject({fiscal_year:2569,name:'Prior'}));f.run(()=>f.s.createProject({fiscal_year:2575,name:'Future'}));
 const c2=f.run(()=>f.s.createCohort({project_id:prior.id,area_id:f.area.id,name:'Prior cohort'}));
 assert.equal(publicDashboard(f.db,{},at).project.id,f.project.id);
 assert.equal(publicDashboard(f.db,{},new Date('2026-09-30T16:59:59Z')).project.id,prior.id);
 assert.equal(publicDashboard(f.db,{},new Date('2026-09-30T17:00:00Z')).project.id,f.project.id);
 assert.throws(()=>publicDashboard(f.db,{project_id:f.project.id,cohort_id:c2.id},at),e=>e.code==='FILTER_MISMATCH');
 assert.throws(()=>publicDashboard(f.db,{project_id:99999},at),e=>e.code==='NOT_FOUND');
 assert.equal(publicDashboard(f.db,{project_id:prior.id,cohort_id:c2.id},at).cohort_id,c2.id);
});
spec('Anonymous HTTP can read public dashboard but cannot read or mutate private records',async f=>{
 const app=createApp(f.db);await new Promise(r=>app.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${app.address().port}`;
 try{
  const r=await fetch(base+'/api/public/dashboard');assert.equal(r.status,200);assert.equal((await r.json()).data.project.id,f.project.id);
  for(const path of ['/me','/members','/users','/budget','/views/overview','/read-batch','/reports/summary','/members/1/health-snapshots'])assert.equal((await fetch(base+'/api'+path)).status,401,path);
  for(const path of ['/projects','/members','/activity-exports','/public/dashboard'])assert.equal((await fetch(base+'/api'+path,{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:'{}'})).status,401,path);
 }finally{await new Promise(r=>app.close(r));}
});
