// lib/nhac-lech.js — NHẮC XỬ LÝ LỆCH SAU CHỐT TỒN (Khoa 07/12/2026, bảng xu_ly_lech — SQL PHẦN 52).
//
// Dòng lệch SAP − kiểm kê mà kế toán không chấp nhận giải trình (không xuất chi phí) nằm trong bảng xu_ly_lech.
// Bộ phận phải ghi đề xuất / chốt phương án xử lý trên app trước HẾT ngày hạn (ngày 25 — sáng 26 đã kiểm kê kỳ sau).
// Chạy cùng cron 17h (/api/nhac-dc):
//  1. Dòng 'cho_bp' (chưa có phương án) đã qua hạn  -> chỉ khi KHOA_QUA_HAN = true: chuyển 'den_hang' + báo kho.
//  2. Dòng 'cho_bp', hôm nay chưa nhắc              -> mỗi kho MỘT thông báo chuông + đẩy về máy, tăng nhac_lan.
// Dòng bộ phận đã ghi phương án ('bp_de_xuat') là việc của kế toán — không nhắc, không tự chuyển đền hàng.
// Chạy lại trong ngày không nhắc hai lần (lọc nhac_cuoi < hôm nay).

// Khoa 24/12/2026: quy trình còn mới nên CHƯA khoá, quá hạn vẫn để bộ phận ghi phương án. Lời nhắc giữ nguyên câu "chuyển ĐỀN HÀNG".
// Khi anh Khoa bảo khoá thì đổi thành true.
const KHOA_QUA_HAN = false;

const { tenKho, q } = require('./nhac-dc');
const { daySubs, coKhoaVapid } = require('./web-push');   /* G8 15/12: có khoá VAPID thì bot PC bắn thẳng, 0 lượt Vercel */
const SUPA_URL = (process.env.SUPABASE_URL || 'https://jygrdbuwveitrlfuwigs.supabase.co').replace(/\/+$/, '');
const SVC = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const H = (them) => Object.assign({ apikey: SVC, Authorization: 'Bearer ' + SVC }, them || {});
const ngayVN = t => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);
const dmy = s => String(s || '').slice(8, 10) + '/' + String(s || '').slice(5, 7) + '/' + String(s || '').slice(0, 4);
const kyVN = p => String(p || '').slice(5, 7) + '/' + String(p || '').slice(0, 4);
const tien = n => Math.round(n || 0).toLocaleString('vi-VN');

async function patch(path, body) {
  const r = await fetch(SUPA_URL + '/rest/v1/' + path, { method: 'PATCH',
    headers: H({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify(body) });
  if (!r.ok) throw new Error('Ghi ' + path.split('?')[0] + ' HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
  return r.json();
}

async function baoKho(appUrl, p, s, msg, title, kq) {
  try {
    const r = await fetch(SUPA_URL + '/rest/v1/notifications', { method: 'POST',
      headers: H({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
      body: JSON.stringify({ id: 'NTB' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), plant_code: p, sloc_code: s,
        message: msg, kind: 'lechcl', created_by: 'Hệ thống', read_flag: false }) });
    if (r.ok) kq.thongBao++; else kq.loi.push('Ghi thông báo ' + p + '|' + s + ' HTTP ' + r.status);
  } catch (e) { kq.loi.push('Ghi thông báo: ' + e.message); }
  if (!appUrl && !coKhoaVapid()) { kq.pushBoQua = (kq.pushBoQua || 0) + 1; return; }
  try {
    const subs = await q('push_subs?select=endpoint,p256dh,auth&plant_code=eq.' + p + '&sloc_code=eq.' + s);
    const uniq = [...new Map(subs.filter(z => z.endpoint).map(z => [z.endpoint, z])).values()];
    await daySubs(appUrl, uniq, { title, body: msg, url: '/', tag: 'lechcl' });
  } catch (e) { kq.loi.push('Đẩy thông báo: ' + e.message); }
}

const theoKho = ds => { const m = new Map(); ds.forEach(r => { const k = r.plant_code + '|' + r.sloc_code; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };

/* Kế toán đã xử lý một phần trên SAP (dòng "✔ Đã xử lý <số> …" trong kt_ket_luan, khớp XLL_DXL ở index.html): tiền nhắc chỉ tính phần còn lệch */
function tienCon(r) {
  const a = Math.abs(Number(r.lech) || 0), da = [...String(r.kt_ket_luan || '').matchAll(/^✔ Đã xử lý ([0-9]+(?:[.][0-9]+)?) /gm)].reduce((t, m) => t + Number(m[1]), 0);
  return a && da ? Math.round((r.gia_tri || 0) * Math.max(0, a - da) / a) : r.gia_tri;
}
/* opt: { appUrl, now (để thử), khoa (để thử), thu (chỉ đếm, không ghi) } */
async function nhacXuLyLech(opt) {
  const o = opt || {}, kq = { denHang: 0, nhac: 0, thongBao: 0, loi: [] };
  if (!SVC) return Object.assign(kq, { boQua: 'thiếu khoá service' });
  const homNay = ngayVN(o.now || Date.now());
  let ds;
  try { ds = await q('xu_ly_lech?select=id,plant_code,sloc_code,period,code,gia_tri,lech,kt_ket_luan,han,nhac_lan,nhac_cuoi&trang_thai=eq.cho_bp'); }
  catch (e) { if (/xu_ly_lech|42P01|schema cache/i.test(e.message)) return Object.assign(kq, { boQua: 'chưa có bảng xu_ly_lech' }); throw e; }
  if (!ds.length) return kq;
  ds.forEach(r => { r.gia_tri = tienCon(r); });
  const { sname, pname } = await tenKho(o.appUrl, [...new Set(ds.map(r => r.plant_code + '|' + r.sloc_code))]);

  // 1. Quá hạn (hạn < hôm nay) -> đền hàng
  const khoa = o.khoa === undefined ? KHOA_QUA_HAN : o.khoa, laQua = r => !!(khoa && r.han && r.han < homNay);
  const qua = ds.filter(laQua);
  for (const [k, rs] of theoKho(qua)) {
    const [p, s] = k.split('|');
    if (o.thu) { kq.denHang += rs.length; continue; }
    let da = [];
    try {
      da = await patch('xu_ly_lech?trang_thai=eq.cho_bp&id=in.(' + rs.map(r => '"' + r.id + '"').join(',') + ')&select=id',
        { trang_thai: 'den_hang', kt_ket_luan: 'Quá hạn ' + dmy(rs[0].han) + ' chưa có phương án xử lý → đền hàng (hệ thống tự chuyển).',
          kt_by: 'Hệ thống', kt_at: new Date(o.now || Date.now()).toISOString() });
    } catch (e) { kq.loi.push(e.message); continue; }
    if (!da.length) continue;
    kq.denHang += da.length;
    const gt = rs.filter(r => da.some(d => d.id === r.id)).reduce((a, r) => a + (r.lech > 0 ? (r.gia_tri || 0) : 0), 0);
    await baoKho(o.appUrl, p, s, '⛔ ' + pname(p) + ' · ' + sname(p, s) + ': ' + da.length + ' dòng lệch SAP − kiểm kê kỳ ' + kyVN(rs[0].period)
      + ' đã QUÁ HẠN (hết ngày ' + dmy(rs[0].han) + ') mà chưa có phương án xử lý → chuyển ĐỀN HÀNG' + (gt ? ' (hàng thiếu ≈ ' + tien(gt) + ' đ)' : '')
      + '. Xem ở Tồn đầu kỳ → Xem tồn đầu kỳ.', 'Lệch kiểm kê chuyển đền hàng', kq);
  }

  // 2. Hôm nay chưa nhắc -> nhắc mỗi kho một lần (chưa khoá thì quá hạn vẫn nhắc, không báo "đã chuyển đền hàng")
  const con = ds.filter(r => !laQua(r) && !(r.nhac_cuoi && r.nhac_cuoi >= homNay));
  for (const [k, rs] of theoKho(con)) {
    const [p, s] = k.split('|');
    kq.nhac += rs.length;
    if (o.thu) continue;
    const han = rs.map(r => r.han).filter(Boolean).sort()[0];
    const gt = rs.reduce((a, r) => a + (r.lech > 0 ? (r.gia_tri || 0) : 0), 0);
    await baoKho(o.appUrl, p, s, '⛔ ' + pname(p) + ' · ' + sname(p, s) + ' còn ' + rs.length + ' dòng lệch SAP − kiểm kê kỳ ' + kyVN(rs[0].period)
      + ' CHƯA có phương án xử lý' + (gt ? ' (hàng thiếu ≈ ' + tien(gt) + ' đ)' : '') + '. Yêu cầu xử lý gấp: ghi đề xuất / chốt phương án trên app'
      + (han ? ' trước hết ngày ' + dmy(han) : '') + ' — quá hạn chưa xử lý sẽ chuyển ĐỀN HÀNG. Vào Tồn đầu kỳ → Xem tồn đầu kỳ.', 'Lệch kiểm kê chờ xử lý', kq);
    // Đánh dấu đã nhắc hôm nay: gom theo số lần nhắc cũ để mỗi nhóm một lệnh
    const nhom = new Map(); rs.forEach(r => { const n = r.nhac_lan || 0; if (!nhom.has(n)) nhom.set(n, []); nhom.get(n).push(r.id); });
    for (const [n, ids] of nhom) {
      try { await patch('xu_ly_lech?trang_thai=eq.cho_bp&id=in.(' + ids.map(x => '"' + x + '"').join(',') + ')&select=id', { nhac_lan: n + 1, nhac_cuoi: homNay }); }
      catch (e) { kq.loi.push(e.message); }
    }
  }
  return kq;
}

module.exports = { nhacXuLyLech };
