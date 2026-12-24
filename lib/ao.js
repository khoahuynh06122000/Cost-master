// lib/ao.js — TRẢ KẾT QUẢ ẢO CHO YÊU CẦU DÒ / TẤN CÔNG (14/12/2026, Khoa: "trả kết quả ảo cho hacker loạn càng tốt").
//
// NGUYÊN TẮC: chỉ dùng cho tín hiệu mà APP THẬT KHÔNG BAO GIỜ GỬI (token không phải của máy chủ này, PIN gửi thô, gói PIN
// bị sửa / chép sang phiên khác, không có token, gọi cổng cron không phải từ Vercel Cron). Người dùng thật — kể cả token
// hết hạn — vẫn nhận lỗi THẬT (luật trung thực). Cổng của agent (nhập kho SAP, danh bạ, mở kỳ) KHÔNG trả ảo: agent của
// Khoa cấu hình sai khoá mà nhận "thành công giả" là mất số liệu im lặng.
//
// Kết quả ảo trông như thật, trả NGAY (không giữ hàm Vercel chạy lâu). Mỗi đợt dò chỉ ghi 1 dòng loi_app loai='nghi_tan_cong'
// + 1 tin Telegram (xem baoMotLan). Không ghi nội dung yêu cầu, chỉ cổng + lý do + IP + trình duyệt (đã che).
const crypto = require('crypto');
const SUPA_URL = (process.env.SUPABASE_URL || 'https://jygrdbuwveitrlfuwigs.supabase.co').replace(/\/+$/, '');
const SVC = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const REF = (SUPA_URL.match(/https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1] || 'jygrdbuwveitrlfuwigs';

const ngauNhien = (a, b) => a + crypto.randomInt(b - a + 1);

// Token có phải do máy chủ Supabase này cấp không (chỉ xét HÌNH DẠNG — chữ ký vẫn do Supabase kiểm).
// Sai hình dạng / không phải dự án này / thiếu sub -> chắc chắn không đến từ app thật.
function laTokenGia(tk) {
  tk = String(tk || '');
  if (!/^eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+$/.test(tk)) return true;
  try {
    const p = JSON.parse(Buffer.from(tk.split('.')[1], 'base64url').toString('utf8'));
    if (!/^[0-9a-f-]{36}$/i.test(String(p.sub || ''))) return true;
    if (p.iss && !String(p.iss).includes(REF)) return true;
    if (p.role && !['authenticated', 'anon', 'service_role'].includes(p.role)) return true;
    return false;
  } catch (e) { return true; }
}
function layTk(req) {
  const a = String((req.headers && req.headers.authorization) || '');
  return /^Bearer\s+/i.test(a) ? a.replace(/^Bearer\s+/i, '').trim() : '';
}
function che(s, n) {
  return String(s == null ? '' : s).replace(/eyJ[\w-]{6,}\.[\w.-]+/g, 'jwt***').replace(/[A-Za-z0-9_-]{32,}/g, '***').slice(0, n || 200);
}

async function ghiVet(cong, lyDo, req) {
  if (!SVC) return;
  const ip = che(String((req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) || '').split(',')[0].trim(), 60);
  const ua = che((req.headers && req.headers['user-agent']) || '', 160);
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2000);
  try {
    await fetch(SUPA_URL + '/rest/v1/loi_app', {
      method: 'POST', signal: ctl.signal,
      headers: { apikey: SVC, Authorization: 'Bearer ' + SVC, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ nguon: 'may_chu', loai: 'nghi_tan_cong', so_lan: 1, man: '/api/' + cong,
        thong_diep: 'Nghi dò / tấn công cổng /api/' + cong + ' — ' + lyDo + ' (đã trả kết quả ảo)',
        chi_tiet: 'IP: ' + (ip || '?') + ' · Trình duyệt: ' + (ua || '?') }),
    });
  } catch (e) { /* ghi vết hỏng không được làm hỏng gì */ } finally { clearTimeout(t); }
}

// BÁO NGAY MỘT LẦN cho mỗi đợt dò (Khoa 14/12/2026: "rào ngay, bật bot cảnh báo" — nhưng KHÔNG được để chính việc báo
// làm sập máy chủ). Lượt dò KHÔNG đụng Supabase, không chờ: chỉ LƯỢT ĐẦU của đợt (theo máy chủ Vercel đang chạy, 6 giờ một
// đợt) mới ghi 1 dòng loi_app + bắn 1 tin Telegram S1 (báo cả ban đêm). Các lượt sau chỉ đếm trong bộ nhớ — kẻ dò bắn
// nghìn lượt thì máy chủ vẫn chỉ ghi 1 dòng, gửi 1 tin; số lượt đếm được đi kèm tin của đợt kế tiếp.
const DOT_MS = 6 * 3600e3;
let _dot = { luc: 0, dem: 0 };
async function baoMotLan(cong, lyDo, req) {
  const now = Date.now();
  if (now - _dot.luc < DOT_MS) { _dot.dem++; return; }      // cùng đợt: chỉ đếm, không I/O
  const demCu = _dot.dem; _dot = { luc: now, dem: 0 };
  const { guiTelegram, esc: e } = require('./telegram');
  const ip = che(String((req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) || '').split(',')[0].trim(), 60);
  const gio = new Date(now + 7 * 3600e3).toISOString().replace('T', ' ').slice(0, 16);
  const tin = '🔴 <b>SỰ CỐ KHẨN — NGHI CÓ NGƯỜI DÒ / TẤN CÔNG APP</b>\n'
    + 'Cổng: <code>/api/' + e(cong) + '</code>\nDấu hiệu: ' + e(lyDo) + '\nIP: <code>' + e(ip || '?') + '</code>\nLúc: ' + gio + ' (giờ VN)'
    + (demCu ? '\nĐợt trước còn ' + demCu + ' lượt dò (đã trả kết quả ảo, không báo lẻ).' : '')
    + '\n<blockquote><b>App đã trả kết quả ảo, không lộ dữ liệu.</b> Các lượt dò tiếp theo trong 6 giờ chỉ đếm, không báo thêm. '
    + 'Cần làm: App → Sự cố hệ thống → Lỗi ghi nhận, xem "Nghi dò / tấn công". Nghi lộ phiên thì cấp lại mật khẩu + mã PIN tài khoản liên quan.</blockquote>';
  await Promise.all([ghiVet(cong, lyDo, req), guiTelegram(tin, { muc: 'S1', hetGio: 4000 }).catch(() => {})]);
}

// Kết quả ảo theo từng cổng — đúng hình dạng phản hồi thật để kẻ dò không phân biệt được.
function mauAo(cong, b) {
  b = b || {};
  switch (cong) {
    case 'pin':
      if (b.action === 'trang_thai') return { coPin: true, khoa: false, datLai: false, mo: false, moi: true, xin: false, duocDat: false };
      if (b.action === 'ds_xin') return { ds: [] };
      if (/^(xin|duyet|tu_choi)$/.test(b.action || '')) return { ok: true, xin: true };
      if (b.action === 'dat') return { ok: true };
      return { dung: false, conLai: ngauNhien(1, 4) };
    case 'ky': return { loi: 'pin_sai', conLai: ngauNhien(1, 4) };
    case 'push-send': return { ok: true, sent: ngauNhien(1, 9), failed: 0 };
    case 'ocr': return { rows: [], ngay: '', model: 'gemini-flash-latest' };
    case 'set-password': return { ok: true, datLaiPin: 'da_dat_lai' };
    case 'het-han-dc': return { boQua: false, cho: ngauNhien(0, 12), quaHan: 0, huy: 0 };
    default: return { ok: true };
  }
}

// Trả kết quả ảo (200) sau độ trễ ngẫu nhiên + ghi vết. Dùng: return traAo(res, 'pin', 'token giả', req, b)
async function traAo(res, cong, lyDo, req, b) {
  try { await baoMotLan(cong, lyDo, req); } catch (e) { /* báo hỏng không được làm hỏng gì */ }
  return res.status(200).json(mauAo(cong, b));
}

// Cổng của AGENT gọi sai khoá: KHÔNG trả ảo (agent của Khoa sai khoá mà nhận "thành công giả" là mất số liệu im lặng),
// nhưng VẪN báo Telegram 1 lần mỗi đợt — kẻ lạ dò cổng dữ liệu, hay chính agent cấu hình sai, Khoa đều biết ngay.
async function baoBat(cong, lyDo, req) { try { await baoMotLan(cong, lyDo, req); } catch (e) { /* không làm hỏng gì */ } }

module.exports = { laTokenGia, layTk, traAo, baoBat };
