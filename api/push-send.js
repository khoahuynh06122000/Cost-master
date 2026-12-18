// api/push-send.js — Vercel serverless: GỬI THÔNG BÁO ĐẨY (Web Push) về máy người dùng
// kể cả khi app đã ĐÓNG HẲN.
//
// Vì sao tự viết mã hoá thay vì dùng thư viện web-push:
//   repo này không có package.json (api/ocr.js cũng gọi REST thẳng "khỏi npm dep").
//   Thêm dependency là thêm bước npm install vào quy trình deploy đang chạy ổn.
//   node:crypto có đủ ECDH + HKDF + AES-GCM nên làm được hết.
//
// Chuẩn áp dụng:
//   RFC 8291 — mã hoá payload aes128gcm
//   RFC 8292 — xác thực VAPID (JWT ES256)
//
// Client gửi POST:
//   { subs:[{endpoint,p256dh,auth}, ...], title, body, url, tag }
// Trả:
//   { sent, failed, gone:[endpoint...] }   gone = subscription đã chết, client nên xoá khỏi DB.

const { bocLoi } = require('../lib/ghi-loi');
const crypto = require('crypto');

const { khoaVapid, guiPushNhieu, _internal } = require('../lib/web-push');   /* mã hoá + ký VAPID dùng chung với bot PC (G8 15/12) */
const { pub: VAPID_PUBLIC, priv: VAPID_PRIVATE } = khoaVapid();

/* ---------- handler ---------- */
const xuLy = async (req, res) => {
  if (req.method === 'GET') {
    // Cho client hỏi khoá công khai + biết máy chủ đã sẵn sàng chưa
    return res.status(200).json({ ready: !!(VAPID_PUBLIC && VAPID_PRIVATE), publicKey: VAPID_PUBLIC });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Chỉ nhận GET hoặc POST' });
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
    return res.status(503).json({ error: 'Máy chủ chưa cấu hình VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY' });
  }

  /* RÀ BẢO MẬT 16/11/2026: trước đây AI CŨNG gửi được thông báo đẩy qua máy chủ này (kèm đường link tuỳ ý → lừa đảo).
     Nay bắt buộc: phiên đăng nhập hợp lệ (Supabase xác nhận token) HOẶC khoá service role của bot. Link chỉ được là
     đường dẫn nội bộ của app (bắt đầu bằng "/"), service worker cũng chặn link ra ngoài. */
  const SVC = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const svcHdr = String(req.headers['x-service-key'] || '');
  let duocPhep = false, laBot = false, uid = null;
  if (SVC && svcHdr && svcHdr.length === SVC.length && crypto.timingSafeEqual(Buffer.from(svcHdr), Buffer.from(SVC))) duocPhep = laBot = true;
  else {
    const a = String(req.headers.authorization || ''), tk = a.startsWith('Bearer ') ? a.slice(7).trim() : '';
    if (tk && SVC) { uid = await require('../lib/xac-thuc').phienMoPin(req); duocPhep = !!uid; }   /* 14/12: phải đã mở khoá PIN */
  }
  if (!duocPhep) {
    const { laTokenGia, layTk, traAo } = require('../lib/ao');
    const tk0 = layTk(req);
    if (!svcHdr && (!tk0 || laTokenGia(tk0))) return traAo(res, 'push-send', tk0 ? 'token giả' : 'không có token', req);
    /* khoá service sai: lỗi THẬT — bot của Khoa lệch khoá mà nhận "thành công giả" là mất thông báo im lặng */
    return res.status(401).json({ error: 'Cần đăng nhập' });
  }

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }

  /* 18/12/2026 (thẩm định E2E, lỗi 4): trước đây mọi tài khoản gửi được danh sách máy TUỲ Ý kèm nội dung tuỳ ý
     → nhân viên nào cũng bắn được thông báo giả tới máy cả công ty. Nay:
       - Báo theo KHO ({kho:{plant,sloc}, tru}): máy chủ TỰ tra push_subs bằng khoá service — client không chọn máy.
       - Danh sách máy tự chọn ({subs}): chỉ bot (khoá service) hoặc admin (thông báo chung). */
  if (b && b.kho && typeof b.kho === 'object') {
    const plant = String(b.kho.plant || '').trim(), sloc = String(b.kho.sloc || '').trim();
    if (!/^[\w*.-]{1,20}$/.test(plant) || (sloc && !/^[\w*.-]{1,20}$/.test(sloc))) return res.status(400).json({ error: 'Mã kho không hợp lệ' });
    const SB = (process.env.SUPABASE_URL || 'https://jygrdbuwveitrlfuwigs.supabase.co').replace(/\/+$/, '');
    const H = { apikey: SVC, Authorization: 'Bearer ' + SVC };
    const r = await fetch(SB + '/rest/v1/push_subs?select=endpoint,p256dh,auth,user_name&plant_code=eq.' + encodeURIComponent(plant)
      + (sloc ? '&sloc_code=eq.' + encodeURIComponent(sloc) : '') + '&limit=1000', { headers: H });
    if (!r.ok) return res.status(502).json({ error: 'Chưa đọc được danh sách máy nhận', detail: 'push_subs ' + r.status });
    const tru = String(b.tru || ''), seen = new Set();
    const subs = (await r.json()).filter(x => x && x.endpoint && !(tru && x.user_name === tru) && !seen.has(x.endpoint) && seen.add(x.endpoint));
    if (!subs.length) return res.status(200).json({ sent: 0, failed: 0, gone: [], tong: 0 });
    const kq = await guiPushNhieu(subs, b);
    /* máy đã gỡ app: máy chủ tự dọn (client không còn quyền xoá máy của người khác — SQL PHẦN 64) */
    for (const ep of kq.gone) { try { await fetch(SB + '/rest/v1/push_subs?endpoint=eq.' + encodeURIComponent(ep), { method: 'DELETE', headers: H }); } catch (e) { console.error('don may chet', e && e.message); } }
    return res.status(200).json(Object.assign(kq, { tong: subs.length }));
  }
  if (!laBot) {
    let vai = '';
    try {
      const SB = (process.env.SUPABASE_URL || 'https://jygrdbuwveitrlfuwigs.supabase.co').replace(/\/+$/, '');
      const r = await fetch(SB + '/rest/v1/profiles?select=role&id=eq.' + uid, { headers: { apikey: SVC, Authorization: 'Bearer ' + SVC } });
      if (r.ok) vai = String(((await r.json())[0] || {}).role || '');
    } catch (e) { vai = ''; }
    if (vai !== 'admin') return res.status(403).json({ error: 'Chỉ quản trị được gửi thông báo tới danh sách máy tự chọn' });
  }
  if (!b || !Array.isArray(b.subs) || !b.subs.length) {
    return res.status(400).json({ error: 'Thiếu danh sách subs' });
  }
  if (b.subs.length > 200) return res.status(400).json({ error: 'Tối đa 200 máy một lần gửi' });

  return res.status(200).json(await guiPushNhieu(b.subs, b));
};

// Xuất riêng để test cục bộ (không ảnh hưởng khi chạy trên Vercel)
module.exports = bocLoi('push-send', xuLy);
module.exports._internal = _internal;
