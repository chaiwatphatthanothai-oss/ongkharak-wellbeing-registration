import {fail, integer} from './validation.mjs';

// Public response is built from this explicit allowlist, never from a private
// report/roster DTO. No identities, contacts, health, budgets or staff records.
export function publicDashboard(db, query = {}, at = new Date()) {
  const all = (sql,...args) => db.prepare(sql).all(...args);
  const day = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(at);
  const [year,month] = day.split('-').map(Number);
  const fiscalYear = year + 543 + (month >= 10 ? 1 : 0);
  const projects = all('SELECT id,name,fiscal_year,status FROM projects ORDER BY fiscal_year DESC,id DESC');
  const projectId = query.project_id ? integer(Number(query.project_id),'โครงการ') : (projects.find(p=>p.fiscal_year===fiscalYear) || projects[0])?.id;
  const project = projects.find(p=>p.id===projectId) || null;
  if (projectId && !project) fail(404,'NOT_FOUND','ไม่พบโครงการ');
  const cohorts = project ? all('SELECT c.id,c.name,a.name area_name FROM cohorts c JOIN areas a ON a.id=c.area_id WHERE c.project_id=? ORDER BY c.id',project.id) : [];
  const cohortId = query.cohort_id ? integer(Number(query.cohort_id),'รุ่น') : null;
  if (cohortId && !cohorts.some(c=>c.id===cohortId)) fail(422,'FILTER_MISMATCH','รุ่นไม่อยู่ในโครงการที่เลือก');
  const result = {projects,project,cohorts,cohort_id:cohortId,current_fiscal_year:fiscalYear,generated_at:at.toISOString(),reference_date:day,
    demo:!!db.prepare("SELECT 1 FROM settings WHERE key='demo' AND value='true'").get(),
    summary:{members:0,participants:0,present:0,eligible:0,recorded:0,courses:0,sessions:0,closed:0},domains:[],monthly:[],sessions:[]};
  if (!project) return result;
  const params=[project.id,cohortId,cohortId];
  const where='c.project_id=? AND (? IS NULL OR c.id=?)';
  const courses=all(`SELECT co.id,co.title,co.domain FROM courses co JOIN cohorts c ON c.id=co.cohort_id WHERE ${where} AND co.status='ready' ORDER BY co.sequence_no,co.id`,...params);
  const sessions=all(`SELECT s.id,co.title,co.domain,c.name cohort_name,a.name area_name,s.scheduled_start,s.scheduled_end,s.location,s.status FROM sessions s JOIN courses co ON co.id=s.course_id JOIN cohorts c ON c.id=co.cohort_id JOIN areas a ON a.id=c.area_id WHERE ${where} AND co.status='ready' AND s.status!='cancelled' ORDER BY s.scheduled_start,s.id`,...params);
  const reference=new Date(day+'T23:59:59.999+07:00').toISOString();
  result.summary.members=db.prepare(`SELECT count(DISTINCT e.member_id) n FROM enrollments e JOIN cohorts c ON c.id=e.cohort_id WHERE ${where} AND EXISTS(SELECT 1 FROM enrollment_history h WHERE h.enrollment_id=e.id AND h.status='active' AND h.valid_from<=? AND (h.valid_to IS NULL OR h.valid_to>?))`).get(...params,reference,reference).n;
  const eligible=all(`SELECT s.id session_id,e.member_id,a.status FROM sessions s JOIN courses co ON co.id=s.course_id JOIN cohorts c ON c.id=co.cohort_id JOIN enrollments e ON e.cohort_id=c.id LEFT JOIN attendance a ON a.session_id=s.id AND a.enrollment_id=e.id WHERE ${where} AND co.status='ready' AND s.status IN ('open','closed') AND s.scheduled_start<=? AND ((s.status='closed' AND EXISTS(SELECT 1 FROM session_eligibility se WHERE se.session_id=s.id AND se.enrollment_id=e.id)) OR (s.status='open' AND EXISTS(SELECT 1 FROM enrollment_history h WHERE h.enrollment_id=e.id AND h.status='active' AND h.valid_from<=s.scheduled_start AND (h.valid_to IS NULL OR h.valid_to>s.scheduled_start))))`,...params,at.toISOString());
  const present=eligible.filter(e=>e.status==='present');
  Object.assign(result.summary,{participants:new Set(present.map(e=>e.member_id)).size,present:present.length,eligible:eligible.length,recorded:eligible.filter(e=>e.status && e.status!=='void').length,courses:courses.length,sessions:sessions.length,closed:sessions.filter(s=>s.status==='closed' && s.scheduled_start<=at.toISOString()).length});
  result.domains=['physical','mental','social','wisdom'].map(domain=>({domain,courses:courses.filter(c=>c.domain===domain).length}));
  const months=new Map();
  for (const s of sessions) {
    if (!['open','closed'].includes(s.status) || s.scheduled_start>at.toISOString()) continue;
    const key=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit'}).format(new Date(s.scheduled_start));
    const value=months.get(key)||{month:key,sessions:0,present:0};value.sessions++;
    value.present+=present.filter(e=>e.session_id===s.id).length;months.set(key,value);
  }
  result.monthly=[...months.values()].sort((a,b)=>a.month.localeCompare(b.month));
  // Bound the public schedule; totals above still cover all matching sessions.
  const upcoming=sessions.filter(s=>s.scheduled_start>=at.toISOString()).slice(0,10);
  const recent=sessions.filter(s=>s.scheduled_start<at.toISOString()).slice(-20).reverse();
  result.sessions=[...upcoming,...recent];
  return result;
}
