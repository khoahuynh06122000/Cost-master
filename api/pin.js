// api/pin.js — Vercel serverless: MÃ PIN 6 SỐ LƯU & KIỂM TRÊN MÁY CHỦ (16/11/2026, theo cách app PKT NS làm).
//
// Vì sao ở máy chủ: lưu mã băm PIN trên máy người dùng thì ai cầm máy cũng thử hết 1.000.000 tổ hợp offline được.
// Ở đây máy chủ giữ mã băm (bảng user_pin, RLS bật, KHÔNG policy nào — chỉ khóa service role đọc/ghi được),
// đếm số lần sai, sai 5 lần thì KHÓA; muốn đặt lại phải được admin duyệt và vừa đăng nhập bằng MẬT KHẨU (trong 10 phút).
//
// RÀ BẢO MẬT 16/11/2026 (Khoa: "PIN là lớp thứ 2, không được lộ cửa sau"):
//  1. GIÀNH LƯỢT THỬ TRƯỚC KHI SO PIN. Bản cũ đọc so_sai → so → ghi so_sai+1: gửi 100 yêu cầu song song thì cả 100
//     đều thấy so_sai=0 → dò được cả triệu tổ hợp. Nay mỗi lần thử phải TĂNG so_sai bằng lệnh có điều kiện
//     (so_sai = giá trị vừa đọc, chưa khoá); tăng không được = đã có yêu cầu khác giành → đọc lại, tối đa 5 vòng.
//     Chỉ yêu cầu đã giành được lượt mới được so PIN → tối đa 5 lần so trước khi khoá, dù gửi song song bao nhiêu.
//  2. MỞ KHOÁ THEO PHIÊN ĐĂNG NHẬP. Nhập đúng / đặt PIN → ghi user_pin_mo(session_id của JWT, hạn 12 giờ).
//     SQL PHẦN 41 thêm cổng RLS: bảng dữ liệu chỉ trả số cho phiên đã mở khoá PIN — mở F12 gọi thẳng hàm trong
//     app hay dùng token đánh cắp đều không đọc được dữ liệu nếu chưa nhập đúng PIN trên chính phiên đó.
//
// Client gửi POST, Authorization: Bearer <access_token của phiên>, body { action, pin }:
//   trang_thai          -> { coPin, khoa, mo }   (mo = phiên này đang mở khoá)
//   kiem  {pin}         -> { dung:true } | { dung:false, conLai } | { dung:false, khoa:true }
//   dat   {pin}         -> { ok:true }   (chưa có PIN; hoặc đã được admin DUYỆT cấp lại + vừa đăng nhập bằng mật khẩu)
//   xin                 -> { ok:true, xin:true }        quên PIN / bị khoá: gửi yêu cầu cấp lại về admin
//   ds_xin              -> { ds:[{id,ten,email,luc,khoa}] }   (chỉ admin đã mở PIN)
//   duyet / tu_choi {userId} -> { ok:true }                (chỉ admin đã mở PIN)
//
// CẤP LẠI PIN PHẢI CÓ ADMIN DUYỆT (Khoa 24/12/2026). Trước đây ai có mật khẩu là tự đặt được PIN mới, nên biết mật khẩu
// (hay mượn máy có lưu mật khẩu) là qua luôn lớp thứ hai và ký được chứng từ. Nay: xin -> admin duyệt (hạn 24 giờ, dùng
// một lần) -> đăng nhập bằng mật khẩu -> đặt PIN. Admin không có ai duyệt cho nên vẫn tự đặt lại bằng mật khẩu.
// Cột xin_luc / cho_den / cho_by: SQL PHẦN 65. Chưa chạy SQL thì chạy y luồng cũ (moi = false).

const { bocLoi } = require('../lib/ghi-loi');
const { kiemPin, bamPin } = require('../lib/pin-kiem');   /* C6 15/12: dùng chung hàm băm, bỏ bản chép riêng */
const { khoaCong, moPin } = require('../lib/pin-ma');
const { laTokenGia, traAo } = require('../lib/ao');
const crypto = require('crypto');
const SUPA_URL = (process.env.SUPABASE_URL || 'https://jygrdbuwveitrlfuwigs.supabase.co').replace(/\/+$/, '');
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const MAT_KHAU_MOI_GIAY = 10 * 60;
const MO_GIO = 12;
const DUYET_GIO = 24, XIN_LAI_PHUT = 15;
const thieuCot = e => /42703|PGRST204|xin_luc|cho_den/i.test(String(e && e.message));

function doc(req) {
  return new Promise((res, rej) => {
    if (req.body && typeof req.body === 'object') return res(req.body);
    let s = '';
    req.on('data', c => { s += c; if (s.length > 1e4) req.destroy(); });
    req.on('end', () => { try { res(s ? JSON.parse(s) : {}); } catch (e) { rej(new Error('Body không phải JSON')); } });
    req.on('error', rej);
  });
}
async function supa(path, opt) {
  const r = await fetch(SUPA_URL + '/rest/v1/' + path, Object.assign({}, opt, {
    headers: Object.assign({ apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' }, (opt && opt.headers) || {}),
  }));
  const t = await r.text();
  if (!r.ok) throw Object.assign(new Error('Supabase ' + r.status + ': ' + t.slice(0, 200)), { st: r.status });
  return t ? JSON.parse(t) : null;
}
// Đọc claim của JWT — CHỈ gọi sau khi /auth/v1/user đã xác nhận token hợp lệ (chữ ký do Supabase kiểm).
function claim(token) {
  try { return JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')) || {}; }
  catch (e) { return {}; }
}
function vuaDungMatKhau(c) {
  const now = Math.floor(Date.now() / 1000);
  return (c.amr || []).some(a => a && a.method === 'password' && now - Number(a.timestamp || 0) <= MAT_KHAU_MOI_GIAY);
}
const pinHopLe = p => /^\d{6}$/.test(String(p || ''));
const uuid = s => /^[0-9a-f-]{36}$/i.test(String(s || ''));
const thieuBang = e => /42P01|does not exist|schema cache|PGRST205/i.test(String(e && e.message));

// Mở khoá PIN cho ĐÚNG phiên đăng nhập này (bảng user_pin_mo — SQL PHẦN 41). Chưa có bảng thì bỏ qua (cổng RLS cũng chưa có).
async function moPhien(uid, sid) {
  if (!uuid(sid)) return;
  try {
    await supa('user_pin_mo?on_conflict=session_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ session_id: sid, user_id: uid, mo_den: new Date(Date.now() + MO_GIO * 3600e3).toISOString() }) });
  } catch (e) { if (!thieuBang(e)) throw e; }
}
async function phienDangMo(sid) {
  if (!uuid(sid)) return false;
  try { const r = await supa('user_pin_mo?session_id=eq.' + sid + '&mo_den=gt.' + encodeURIComponent(new Date().toISOString()) + '&select=session_id', { method: 'GET' }); return !!(r && r.length); }
  catch (e) { return false; }
}

const xuLy = async (req, res) => {
  if (req.method === 'GET') return res.status(200).json({ ready: !!SERVICE_KEY, pub: SERVICE_KEY ? khoaCong() : null });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Chỉ nhận GET hoặc POST' });
  if (!SERVICE_KEY) return res.status(503).json({ error: 'chua_cau_hinh' });
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  let b;
  try { b = await doc(req); } catch (e) { return res.status(400).json({ error: e.message }); }
  /* App thật luôn gửi token của máy chủ này + PIN đã mã hoá đúng phiên. Khác đi là dò / tấn công -> kết quả ảo. */
  if (!token || laTokenGia(token)) return traAo(res, 'pin', token ? 'token giả' : 'không có token', req, b);
  { const lm = moPin(b, token);
    if (lm === 'pin_ma_bat_buoc' || lm === 'pin_ma_sai') return traAo(res, 'pin', lm === 'pin_ma_sai' ? 'gói PIN bị sửa / chép từ phiên khác' : 'gửi PIN thô', req, b);
    if (lm) return res.status(400).json({ error: lm }); }

  const rMe = await fetch(SUPA_URL + '/auth/v1/user', { headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + token } });
  if (!rMe.ok) return res.status(401).json({ error: 'Phiên đăng nhập hết hạn' });
  const me = await rMe.json();
  if (!me || !me.id) return res.status(401).json({ error: 'Không xác định được người gọi' });
  // 14/12/2026: tài khoản chưa được duyệt / đã bị khoá KHÔNG có mã PIN, không mở khoá được gì.
  if (!(await require('../lib/xac-thuc').tkHoatDong(me.id))) return res.status(403).json({ error: 'chua_duyet' });
  const c = claim(token), sid = c.session_id;
  const uid = encodeURIComponent(me.id);
  const doc1 = async cot => ((await supa('user_pin?user_id=eq.' + uid + '&select=hash,salt,so_sai,khoa' + cot, { method: 'GET' })) || [])[0] || null;
  let row, moi = true;
  try { row = await doc1(',xin_luc,cho_den'); }
  catch (e) {
    if (!thieuCot(e)) { if (thieuBang(e)) return res.status(503).json({ error: 'chua_cau_hinh' }); throw e; }
    moi = false; row = await doc1('');
  }
  const ho = ((await supa('profiles?id=eq.' + uid + '&select=role,full_name', { method: 'GET' })) || [])[0] || {};
  const laAdmin = ho.role === 'admin', duocDat = !!(row && row.cho_den && Date.parse(row.cho_den) > Date.now());

  const action = String(b.action || '');
  if (['xin', 'ds_xin', 'duyet', 'tu_choi'].includes(action)) {
    if (!moi) return res.status(503).json({ error: 'chua_chay_sql' });
    return require('../lib/pin-xin')({ action, b, req, res, me, ho, laAdmin, row, duocDat, supa, DUYET_GIO, XIN_LAI_PHUT });
  }
  // datLai: admin cấp lại mật khẩu đã khoá PIN (khoá với so_sai = 0; khoá do sai 5 lần thì so_sai = 5)
  if (action === 'trang_thai') return res.status(200).json({ coPin: !!row, khoa: !!(row && row.khoa), datLai: !!(row && row.khoa && !Number(row.so_sai)), mo: !!row && !row.khoa && await phienDangMo(sid),
    moi, xin: !!(row && row.xin_luc), duocDat: !moi || laAdmin || duocDat });

  if (action === 'kiem') {
    if (!pinHopLe(b.pin)) return res.status(400).json({ error: 'PIN phải đủ 6 số' });
    // Giành MỘT lượt thử (tăng so_sai có điều kiện) TRƯỚC khi so PIN — dùng chung lib/pin-kiem.js với cổng ký số.
    const k = await kiemPin(me.id, b.pin);
    if (k.banTranh) return res.status(429).json({ error: 'Đang có nhiều lần thử cùng lúc — thử lại sau ít giây' });
    if (k.dung) {
      /* nhớ ra PIN cũ: yêu cầu cấp lại đang chờ không còn cần nữa */
      if (row && row.xin_luc) await supa('user_pin?user_id=eq.' + uid, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ xin_luc: null }) }).catch(() => {});
      await moPhien(me.id, sid); return res.status(200).json({ dung: true }); }
    return res.status(200).json(k);
  }

  if (action === 'dat') {
    if (!pinHopLe(b.pin)) return res.status(400).json({ error: 'PIN phải đủ 6 số' });
    if (row && moi && !laAdmin && !duocDat) return res.status(403).json({ error: 'can_duyet' });
    if (row && !vuaDungMatKhau(c)) return res.status(403).json({ error: 'can_mat_khau' });
    /* lượt duyệt dùng MỘT lần: phải giành được nó (xoá cho_den còn y như vừa đọc) rồi mới ghi PIN, gửi song song thì chỉ một yêu cầu qua */
    if (row && moi && !laAdmin) {
      const g = await supa('user_pin?user_id=eq.' + uid + '&cho_den=eq.' + encodeURIComponent(row.cho_den) + '&select=user_id', { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ cho_den: null }) });
      if (!g || !g.length) return res.status(403).json({ error: 'can_duyet' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    await supa('user_pin?on_conflict=user_id', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(Object.assign({ user_id: me.id, hash: bamPin(b.pin, salt), salt, so_sai: 0, khoa: false, cap_nhat: new Date().toISOString() },
        moi ? { xin_luc: null, cho_den: null, cho_by: null } : {})),
    });
    await moPhien(me.id, sid);
    return res.status(200).json({ ok: true });
  }
  return res.status(400).json({ error: 'action không hợp lệ' });
};
module.exports = bocLoi('pin', xuLy);
