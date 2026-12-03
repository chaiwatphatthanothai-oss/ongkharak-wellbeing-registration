import { publicDashboard } from '../server/public-dashboard.mjs';
import { transaction, insert, now, audit } from './db.mjs';
import { token, digest, verifyPassword, hashPassword } from './security.mjs';
import { ApiError, fail, text } from '../server/validation.mjs';
import { Service, csvReport } from '../server/service.mjs';
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k,canonical(value[k])])) : value;
export function request(db, envelope, config) {
  try {
    const { method, path: route, body: b = {}, query = {}, sessionToken, idempotencyKey } = envelope;
    if (!['GET','POST','PATCH','PUT','DELETE'].includes(method) || typeof route !== 'string' || !route.startsWith('/') || !b || typeof b !== 'object' || Array.isArray(b)) fail(400,'INVALID_REQUEST','รูปแบบคำขอไม่ถูกต้อง');
    if (route === '/public/dashboard' && method === 'GET') return {ok:true,data:publicDashboard(db,query)};
    const mutating = method !== 'GET';
    const auth = typeof sessionToken === 'string' && sessionToken.length <= 128 ? db.prepare('SELECT s.*,u.username,u.display_name,u.role,u.permissions,u.active FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1').get(digest(sessionToken), now()) : null;
    if (route === '/auth/login' && method === 'POST') {
      const username = text(b.username,'ชื่อบัญชี',{required:true,max:100}), password = text(b.password,'รหัสผ่าน',{required:true,max:200});
      const key = digest('account:' + username.toLowerCase()), globalKey = digest('global-login'), time = Date.now();
      for (const [k, limit] of [[key,10],[globalKey,60]]) {
        const attempt = db.prepare('SELECT * FROM login_attempts WHERE key=?').get(k);
        if (attempt && time - attempt.window_start < 900000 && attempt.attempts >= limit) fail(429,'RATE_LIMITED','ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอ 15 นาที');
      }
      const user = db.prepare('SELECT * FROM users WHERE username=? COLLATE NOCASE').get(username);
      const fallback = db.prepare('SELECT password_hash FROM users ORDER BY id LIMIT 1').get();
      const valid = verifyPassword(password, user?.password_hash || fallback.password_hash);
      if (!user || !user.active || !valid) {
        for (const k of [key,globalKey]) db.prepare('INSERT INTO login_attempts VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN ?-window_start>900000 THEN 1 ELSE attempts+1 END,window_start=CASE WHEN ?-window_start>900000 THEN ? ELSE window_start END').run(k,time,time,time,time);
        audit(db,null,'login_failed','auth',null);
        fail(401,'INVALID_CREDENTIALS','ชื่อบัญชีหรือรหัสผ่านไม่ถูกต้อง หรือบัญชีถูกระงับ');
      }
      db.prepare('DELETE FROM login_attempts WHERE key=?').run(key);
      db.prepare('DELETE FROM auth_sessions WHERE expires_at<=?').run(now());
      if (auth) db.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(auth.token_hash);
      const raw = token(), csrf = token();
      insert(db,'auth_sessions',{token_hash:digest(raw),user_id:user.id,csrf_token:csrf,expires_at:new Date(time+8*3600000).toISOString()});
      audit(db,user,'login','auth',user.id);
      return {ok:true,data:{session_token:raw,csrf_token:csrf,metadata:{...new Service(db,user,config).metadata(),csrf_token:csrf}}};
    }
    if (!auth) fail(401,'UNAUTHENTICATED','กรุณาเข้าสู่ระบบใหม่');
    const user = {id:auth.user_id,username:auth.username,display_name:auth.display_name,role:auth.role,permissions:auth.permissions};
    if (route === '/auth/logout' && method === 'POST') { db.prepare('DELETE FROM auth_sessions WHERE token_hash=?').run(auth.token_hash); return {ok:true,data:{signed_out:true}}; }
    if (route === '/auth/password' && method === 'POST') {
      const current = text(b.current_password,'รหัสผ่านเดิม',{required:true,max:200}), next = text(b.new_password,'รหัสผ่านใหม่',{required:true,max:200});
      if (next.length < 12) fail(422,'WEAK_PASSWORD','รหัสผ่านต้องอย่างน้อย 12 ตัวอักษร');
      if (!verifyPassword(current,db.prepare('SELECT password_hash FROM users WHERE id=?').get(user.id).password_hash)) fail(403,'INVALID_CREDENTIALS','รหัสผ่านเดิมไม่ถูกต้อง');
      transaction(db,() => { db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(next),user.id); db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(user.id); audit(db,user,'password_change','user',user.id); });
      return {ok:true,data:{signed_out:true}};
    }
    const service = new Service(db,user,config);
    if (route === '/activity-exports' && method === 'POST') return {ok:true,...service.exportActivity(b.filters || {}, b.format || 'document')};
    if (route === '/exports' && method === 'POST') { service.require('report.export'); const report = service.report(b.filters || {}); service.log('export','attendance',null,null,report.filters); return {ok:true,csv:csvReport(report)}; }
    let data;
    if (mutating) {
      const key = text(idempotencyKey,'รหัสคำขอ',{required:true,max:200}), requestHash = digest(JSON.stringify(canonical(b))), scope = `${method}:${route}`;
      data = transaction(db,() => {
        const previous = db.prepare('SELECT * FROM idempotency WHERE actor_id=? AND route=? AND key=?').get(user.id,scope,key);
        if (previous) {
          if (previous.request_hash !== requestHash) fail(409,'IDEMPOTENCY_CONFLICT','รหัสคำขอนี้ถูกใช้กับข้อมูลอื่นแล้ว');
          // Validate current role and scope again before returning stored mutations.
          if (user.role === 'staff' && /^\/(projects|areas|cohorts$|expenses|budget|users|privacy-policies)/.test(route)) service.manager();
          if (/^\/users/.test(route) || /^\/privacy-policies/.test(route)) service.admin();
          const member = route.match(/^\/members\/(\d+)/); if (member) service.member(member[1]);
          const cohort = route.match(/^\/cohorts\/(\d+)/); if (cohort) service.cohort(cohort[1]);
          const course = route.match(/^\/courses\/(\d+)/); if (course) service.course(course[1]);
          const session = route.match(/^\/sessions\/(\d+)/); if (session) service.session(session[1]);
          if (route.includes('health')) service.require(route.includes('export') ? 'health.export' : 'health.write');
          return JSON.parse(previous.response_json);
        }
        const result = service.dispatch(method,route,b,query);
        if (!route.endsWith('health-export')) insert(db,'idempotency',{actor_id:user.id,route:scope,key,request_hash:requestHash,response_json:JSON.stringify(result),created_at:now()});
        return result;
      });
    } else data = service.dispatch(method,route,b,query);
    if (route === '/me') data.csrf_token = auth.csrf_token;
    return {ok:true,data};
  } catch (e) {
    if (e instanceof ApiError) return {ok:false,status:e.status,error:{code:e.code,message:e.message,details:e.details}};
    if (/UNIQUE constraint/.test(e.message)) return {ok:false,status:409,error:{code:'DUPLICATE_RECORD',message:'ข้อมูลนี้มีอยู่แล้ว กรุณาโหลดข้อมูลล่าสุด'}};
    console.error('Request failed:',e.name);
    return {ok:false,status:500,error:{code:'INTERNAL_ERROR',message:'บันทึกไม่สำเร็จ กรุณาลองใหม่หรือติดต่อผู้ดูแล'}};
  }
}
