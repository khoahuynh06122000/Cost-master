// lib/xac-thuc.js — kiểm người gọi cổng /api (25/11/2026). Luôn ĐÓNG khi thiếu cấu hình (fail-closed).
const crypto = require('crypto');
const SUPA_URL = (process.env.SUPABASE_URL || 'https://jygrdbuwveitrlfuwigs.supabase.co').replace(/\/+$/, '');

function bang(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
function layToken(req) {
  const a = String((req.headers && req.headers.authorization) || '');
  return /^Bearer\s+/i.test(a) ? a.replace(/^Bearer\s+/i, '').trim() : '';
}
// Đúng CRON_SECRET? Chưa đặt CRON_SECRET thì LUÔN sai.
function dungCron(req) {
  const bi = (process.env.CRON_SECRET || '').trim(), tk = layToken(req);
  return !!bi && !!tk && bang(tk, bi);
}
// Phiên đăng nhập Supabase còn hiệu lực? Trả id người dùng, không thì null. Thiếu service key thì null.
async function phienHopLe(req) {
  const tk = layToken(req), svc = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!svc || !/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(tk)) return null;
  try {
    const r = await fetch(SUPA_URL + '/auth/v1/user', { headers: { apikey: svc, Authorization: 'Bearer ' + tk } });
    if (!r.ok) return null;
    const u = await r.json();
    return /^[0-9a-f-]{36}$/i.test(String((u && u.id) || '')) ? u.id : null;
  } catch (e) { return null; }
}
// Phiên đăng nhập hợp lệ VÀ đã mở khoá bằng mã PIN (bảng user_pin_mo, SQL PHẦN 41) — 14/12/2026.
// Cổng /api dùng khoá service role nên ĐI VÒNG QUA cổng PIN của RLS; token bị lấy cắp mà chưa qua PIN vẫn gọi được.
// Từ nay mọi cổng nhận phiên người dùng phải gọi hàm này. Lỗi / thiếu cấu hình -> null (đóng).
async function phienMoPin(req) {
  const uid = await phienHopLe(req);
  if (!uid) return null;
  const svc = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  let sid = '';
  try { sid = String(JSON.parse(Buffer.from(layToken(req).split('.')[1], 'base64url').toString()).session_id || ''); } catch (e) { return null; }
  if (!/^[0-9a-f-]{36}$/i.test(sid)) return null;
  try {
    const r = await fetch(SUPA_URL + '/rest/v1/user_pin_mo?select=session_id&session_id=eq.' + sid + '&user_id=eq.' + uid
      + '&mo_den=gt.' + encodeURIComponent(new Date().toISOString()), { headers: { apikey: svc, Authorization: 'Bearer ' + svc } });
    if (!r.ok) return null;
    const j = await r.json();
    if (!(Array.isArray(j) && j.length)) return null;
    return (await tkHoatDong(uid)) ? uid : null;   /* tài khoản chưa duyệt / bị khoá: đóng */
  } catch (e) { return null; }
}
// Tài khoản ĐANG HOẠT ĐỘNG (đã được duyệt, chưa bị khoá, có vai)? — 14/12/2026 (Khoa: người lạ tự đăng ký xong
// cũng KHÔNG được chạm vào gì khi chưa được duyệt). Lỗi / không đọc được -> false (đóng).
async function tkHoatDong(uid) { return !!(await vaiCua(uid)); }
// Vai của tài khoản ĐANG HOẠT ĐỘNG; lỗi / không đọc được -> '' (đóng).
async function vaiCua(uid) {
  const svc = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!svc || !/^[0-9a-f-]{36}$/i.test(String(uid || ''))) return '';
  try {
    const r = await fetch(SUPA_URL + '/rest/v1/profiles?select=role,status&id=eq.' + uid, { headers: { apikey: svc, Authorization: 'Bearer ' + svc } });
    if (!r.ok) return '';
    const p = (await r.json())[0];
    return p && p.status === 'active' ? String(p.role || '') : '';
  } catch (e) { return ''; }
}
module.exports = { dungCron, phienHopLe, phienMoPin, tkHoatDong, vaiCua, layToken };
