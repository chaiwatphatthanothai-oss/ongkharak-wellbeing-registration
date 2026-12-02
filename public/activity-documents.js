const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date = value => new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'long',year:'numeric'}).format(new Date(value));
const time = value => value ? new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'}).format(new Date(value))+' น.' : 'ไม่ทราบเวลา';
const names = {present:'มาเรียน',absent:'ขาด',excused:'ลา',unrecorded:'ยังไม่บันทึก'};

export function activityDocumentMarkup(report) {
  if (!report.total_rows) return '<div class="notice no-print">ไม่พบรายชื่อตามตัวกรอง กรุณาตรวจช่วงวัน ประเภทรายชื่อ และครั้งจัดกิจกรรม</div>';
  const pages = [];
  const rowsPerPage = 10; // Reserve A4 space for activity details and real signatures.
  for (const activity of report.activities) {
    const pageCount = Math.ceil(activity.rows.length / rowsPerPage);
    for (let page = 0; page < pageCount; page++) {
      const rows = activity.rows.slice(page*rowsPerPage,(page+1)*rowsPerPage);
      pages.push(`<article class="activity-print-page">
        <header class="activity-paper-header"><img src="./assets/logo.png" alt="องครักษ์โมเดล"><div><h2>${report.filters.participants==='present'?'รายชื่อผู้เข้าร่วมกิจกรรมที่เช็กชื่อแล้ว':'รายชื่อผู้ลงทะเบียน / ใบลงลายมือชื่อ'}</h2><p>หลักสูตรการพัฒนาสุขภาวะผู้สูงอายุ · มหาวิทยาลัยศรีนครินทรวิโรฒ</p></div></header>
        ${report.demo?'<div class="activity-demo">ข้อมูลสาธิต — ไม่ใช่หลักฐานการจัดกิจกรรมจริง</div>':''}
        <div class="activity-paper-meta"><p><b>โครงการ:</b> ${esc(report.project.name)} · ปีงบประมาณ ${report.project.fiscal_year}</p><p><b>รายวิชา / กิจกรรม:</b> ${esc(activity.course.title)} ${activity.session.type==='makeup'?'(ชดเชย)':''} · ครั้งจัด #${activity.session.id}</p><p><b>รุ่น / พื้นที่:</b> ${esc(activity.cohort.name)} · ${esc(activity.cohort.area_name)}</p><p><b>กำหนดจัด:</b> ${date(activity.session.scheduled_start)} ${time(activity.session.scheduled_start)} – ${date(activity.session.scheduled_end)} ${time(activity.session.scheduled_end)}</p><p><b>สถานที่:</b> ${esc(activity.session.location || 'ยังไม่ระบุ')}</p>
        ${activity.subactivities.length?`<p><b>กิจกรรมย่อย:</b> ${activity.subactivities.map(esc).join(' / ')} <span>(การเช็กชื่อเป็นระดับครั้งจัดกิจกรรม)</span></p>`:''}
        <p><b>ตัวกรอง:</b> ${report.filters.date_basis==='activity'?'วันจัดกิจกรรม':'วันที่บันทึกสมัครเข้ารุ่น'} ${date(report.filters.from)} – ${date(report.filters.to)}</p></div>
        <div class="activity-paper-count">รายชื่อในกิจกรรม ${activity.rows.length} คน · สถานะมาเรียน ${activity.counts.present} คน · หน้า ${page+1} / ${pageCount}</div>
        <table class="activity-signature-table"><colgroup><col><col><col><col><col><col></colgroup><thead><tr><th>ลำดับ</th><th>เลขสมาชิก</th><th>ชื่อ–นามสกุล</th><th>หมู่บ้าน</th><th>สถานะ / เวลาเข้าร่วม</th><th>ลายมือชื่อผู้เข้าร่วม</th></tr></thead><tbody>${rows.map((row,i)=>`<tr><td>${page*rowsPerPage+i+1}</td><td>${esc(row.member_number)}</td><td>${esc(row.first_name)} ${esc(row.last_name)}</td><td>${esc(row.village || '—')}</td><td>${names[row.status]}${row.status==='present'?`<br><span>${time(row.checked_at)}</span>`:''}</td><td></td></tr>`).join('')}</tbody></table>
        <p class="activity-paper-note">${esc(report.definition)} · ช่องลายมือชื่อเว้นไว้ให้ลงนามจริง${activity.session.status==='planned'?' · ครั้งนี้ยังอยู่ในสถานะวางแผน':''}</p>
        <div class="activity-signatories"><div>ลงชื่อ ........................................................<br>(........................................................)<br>ผู้จัดทำรายชื่อ<br>วันที่ ......................................</div><div>ลงชื่อ ........................................................<br>(........................................................)<br>ผู้ตรวจสอบ / ผู้รับผิดชอบกิจกรรม<br>วันที่ ......................................</div></div>
        <footer class="activity-paper-footer">อ้างอิง ${esc(report.document_id)} · ออกเมื่อ ${date(report.generated_at)} ${time(report.generated_at)} (เวลาไทย)<br>บัญชีผู้ส่งออก: ${esc(report.generated_by)} · รายการ ${page*rowsPerPage+1}–${page*rowsPerPage+rows.length} ของ ${activity.rows.length} รายชื่อ</footer>
      </article>`);
    }
  }
  return `<div class="notice blue no-print">${report.activities.filter(a=>a.rows.length).length} ครั้งจัดกิจกรรม · ${report.total_rows} รายชื่อรวมทุกครั้ง · ${report.unique_members} คนไม่ซ้ำ<br>${esc(report.date_definition)}<br>สำหรับแนบหลักฐานการจัดกิจกรรม โปรดตรวจรายชื่อและจัดให้ลงนาม/รับรองตามกระบวนการของหน่วยงาน</div><div class="activity-paper-scroll">${pages.join('')}</div>`;
}
