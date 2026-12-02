import { fail, integer, choice, date } from './validation.mjs';

const day = value => new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
const optionalId = (value, label) => value == null || value === '' ? null : integer(Number(value), label);
const statusNames = {present:'มาเรียน', absent:'ขาด', excused:'ลา', unrecorded:'ยังไม่บันทึก'};

function scope(service, filters) {
  service.require('report.export');
  const projectId = integer(Number(filters.project_id), 'โครงการ');
  const meta = service.metadata();
  const project = meta.projects.find(p => p.id === projectId);
  if (!project) fail(403,'OUT_OF_SCOPE','โครงการนี้อยู่นอกขอบเขตสิทธิ์');
  const cohortId = optionalId(filters.cohort_id,'รุ่น'), areaId = optionalId(filters.area_id,'พื้นที่');
  if (cohortId && service.cohort(cohortId).project_id !== projectId)
    fail(422,'FILTER_MISMATCH','รุ่นไม่อยู่ในโครงการที่เลือก');
  const cohorts = meta.cohorts.filter(c => c.project_id === projectId && (!cohortId || c.id === cohortId) && (!areaId || c.area_id === areaId));
  const courseId = optionalId(filters.course_id,'รายวิชา'), sessionId = optionalId(filters.session_id,'ครั้งจัดกิจกรรม');
  const courses = service.all('SELECT id,cohort_id,title,sequence_no FROM courses ORDER BY sequence_no,id').filter(c => cohorts.some(co => co.id === c.cohort_id));
  if (courseId && !courses.some(c => c.id === courseId))
    fail(403,'OUT_OF_SCOPE','รายวิชาไม่อยู่ในขอบเขตที่เลือก');
  const sessions = service.all('SELECT id,course_id,scheduled_start,scheduled_end,location,status,type FROM sessions ORDER BY scheduled_start,id').filter(s => courses.some(c => c.id === s.course_id) && (!courseId || s.course_id === courseId));
  if (sessionId && !sessions.some(s => s.id === sessionId))
    fail(403,'OUT_OF_SCOPE','ครั้งจัดกิจกรรมไม่อยู่ในขอบเขตที่เลือก');
  return {project,cohorts,courses,sessions,projectId,cohortId,areaId,courseId,sessionId};
}

export function activityOptions(service, filters) {
  const s = scope(service, filters);
  return {courses:s.courses, sessions:s.sessions.filter(x => x.status !== 'cancelled')};
}

export function activityRoster(service, filters) {
  const s = scope(service, filters);
  const from = date(filters.from,'วันที่เริ่ม'), to = date(filters.to,'วันที่สิ้นสุด');
  if (to < from) fail(422,'VALIDATION_ERROR','วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
  const basis = choice(filters.date_basis || 'activity',['activity','enrollment'],'ประเภทช่วงวัน');
  const participants = choice(filters.participants || 'registered',['registered','present'],'ประเภทรายชื่อ');
  const generatedAt = new Date().toISOString();
  const within = value => day(value) >= from && day(value) <= to;
  const selected = s.sessions.filter(x => x.status !== 'cancelled' && (!s.sessionId || x.id === s.sessionId)
    && (basis !== 'activity' || within(x.scheduled_start))
    && (participants !== 'present' || (['open','closed'].includes(x.status) && x.scheduled_start <= generatedAt)));
  if (selected.length > 100) fail(422,'EXPORT_TOO_LARGE','พบเกิน 100 ครั้งจัดกิจกรรม กรุณาลดช่วงวันหรือเลือกรายวิชา');
  let total = 0;
  const activities = selected.map(session => {
    const course = s.courses.find(c => c.id === session.course_id);
    const cohort = s.cohorts.find(c => c.id === course.cohort_id);
    const attendance = new Map(service.all('SELECT enrollment_id,status,event_at,recorded_at,source FROM attendance WHERE session_id=?',session.id).map(a => [a.enrollment_id,a]));
    const rows = service.eligible(session)
      .filter(e => basis !== 'enrollment' || within(e.enrolled_at))
      .map(e => {
        const a = attendance.get(e.id), present = a?.status === 'present';
        return {enrollment_id:e.id, member_id:e.member_id, member_number:e.member_number,
          first_name:e.first_name, last_name:e.last_name, village:e.village,
          registered_at:e.enrolled_at, status:a && a.status !== 'void' ? a.status : 'unrecorded',
          checked_at:present ? a.event_at : null, recorded_at:present ? a.recorded_at : null,
          source:present ? a.source : null};
      }).filter(r => participants !== 'present' || r.status === 'present');
    total += rows.length;
    if (total > 10000) fail(422,'EXPORT_TOO_LARGE','พบเกิน 10,000 รายการ กรุณาลดช่วงวันหรือเลือกครั้งจัดกิจกรรม');
    return {session, course, cohort:{id:cohort.id,name:cohort.name,area_name:cohort.area_name},rows,
      counts:{registered:rows.length,present:rows.filter(r=>r.status==='present').length},
      subactivities:service.all('SELECT title FROM subactivities WHERE session_id=? ORDER BY id',session.id).map(x=>x.title)};
  }).filter(a => a.rows.length || s.sessionId === a.session.id);
  return {document_id:`ACT-${generatedAt.replace(/\D/g,'')}-${service.user.id}`,
    generated_at:generatedAt,generated_by:service.user.display_name,timezone:'Asia/Bangkok',
    demo:service.metadata().demo,
    project:{id:s.project.id,name:s.project.name,fiscal_year:s.project.fiscal_year},
    filters:{project_id:s.projectId,cohort_id:s.cohortId,area_id:s.areaId,course_id:s.courseId,session_id:s.sessionId,from,to,date_basis:basis,participants},
    activities,total_rows:total,unique_members:new Set(activities.flatMap(a=>a.rows.map(r=>r.member_id))).size,
    definition: participants === 'present'
      ? 'เฉพาะผู้มีสิทธิ์ในครั้งจัดกิจกรรมที่บันทึกสถานะมาเรียนแล้ว ณ เวลาส่งออก'
      : 'ผู้ลงทะเบียนเข้ารุ่นที่มีสิทธิ์ในแต่ละครั้งจัดกิจกรรม รายชื่อหรือลายมือชื่อที่ยังว่างไม่ยืนยันการเข้าร่วมจริง',
    date_definition:basis === 'activity' ? 'กรองวันเริ่มจัดกิจกรรมตามเวลาไทย รวมวันแรกและวันสุดท้าย' : 'กรองวันที่บันทึกสมัครเข้ารุ่นตามเวลาไทย ไม่ใช่วันสร้างทะเบียนบุคคลหรือวันมีผลย้อนหลัง'};
}

const csvCell = value => '"'+String(value ?? '').replace(/^[\s]*[=+@\-\t\r\n]/,"'$&").replaceAll('"','""')+'"';
const localTime = value => value ? new Intl.DateTimeFormat('th-TH', {timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'}).format(new Date(value)) : '';
export function activityCsv(report) {
  const rows = [
    [report.filters.participants === 'present' ? 'รายชื่อผู้เข้าร่วมที่เช็กชื่อแล้ว' : 'รายชื่อผู้ลงทะเบียน / ใบลงลายมือชื่อ'],
    ['เลขอ้างอิง',report.document_id,'ออกเมื่อ',localTime(report.generated_at),'ผู้จัดทำ',report.generated_by],
    ['โครงการ',report.project.name,'ปีงบประมาณ',report.project.fiscal_year],
    ['ช่วงวัน',report.filters.from,report.filters.to,'อิง',report.filters.date_basis === 'activity' ? 'วันจัดกิจกรรม' : 'วันที่บันทึกสมัครเข้ารุ่น'],
    ['คำอธิบาย',report.definition],['เกณฑ์วันที่',report.date_definition],
    ['ลำดับในกิจกรรม','รหัสครั้งจัดกิจกรรม','รายวิชา / กิจกรรม','รุ่น','พื้นที่','เริ่มกิจกรรม','สิ้นสุดกิจกรรม','สถานที่','เลขสมาชิก','ชื่อ','นามสกุล','หมู่บ้าน','วันที่บันทึกสมัครเข้ารุ่น','สถานะเข้าเรียน','เวลาเข้าร่วมจริง','เวลาที่เจ้าหน้าที่บันทึก','วิธีบันทึก','ลายมือชื่อผู้เข้าร่วม'],
  ];
  for (const a of report.activities) a.rows.forEach((r,i)=>rows.push([i+1,a.session.id,a.course.title,a.cohort.name,a.cohort.area_name,localTime(a.session.scheduled_start),localTime(a.session.scheduled_end),a.session.location,"'"+r.member_number,r.first_name,r.last_name,r.village,localTime(r.registered_at),statusNames[r.status],r.status==='present' ? localTime(r.checked_at)||'ไม่ทราบเวลา' : '',localTime(r.recorded_at),r.source==='manual'?'ย้อนหลัง':r.source==='live'?'ขณะเช็กชื่อ':'','']));
  return '\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');
}
