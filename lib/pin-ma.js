// lib/pin-ma.js — MÃ HOÁ MÃ PIN TRÊN ĐƯỜNG GỬI (Khoa 14/12/2026: PIN không được lộ nguyên văn trong DevTools / nhật ký).
// App lấy khoá công khai máy chủ (GET /api/pin -> pub), tạo cặp khoá ECDH P-256 dùng một lần, mã hoá {pin, t} bằng AES-GCM
// với khoá = SHA-256(bí mật chung). Máy chủ giải bằng khoá riêng suy ra từ PIN_PEPPER / service key (không cần thêm biến môi trường).
// Gói mã hoá chỉ nhận trong 2 phút và chỉ cho ĐÚNG phiên đăng nhập đã tạo ra nó (gói chép sang phiên khác bị từ chối).
// 14/12/2026 (Khoa: "PIN vẫn check được"): KHÔNG nhận `pin` thô nữa — trước đây app cũ / máy lỗi mã hoá gửi PIN nguyên văn vẫn qua.
const crypto = require('crypto');
const BI_MAT = 'kk-pin-ecdh|' + (process.env.PIN_PEPPER || '') + '|' + (process.env.SUPABASE_SERVICE_ROLE_KEY || '');
let _ec = null;
function ec() {
  if (_ec) return _ec;
  const e = crypto.createECDH('prime256v1');
  e.setPrivateKey(crypto.createHash('sha256').update(BI_MAT).digest());
  return (_ec = e);
}
const khoaCong = () => ec().getPublicKey().toString('base64url');
// Gắn b.pin từ b.pe nếu có. Trả null nếu ổn, chuỗi lỗi nếu gói hỏng / quá hạn.
function moPin(b, tk) {
  if (!b) return null;
  if (!b.pe) { if (b.pin != null && b.pin !== '') { delete b.pin; return 'pin_ma_bat_buoc'; } return null; }
  try {
    const k = Buffer.from(String(b.pe.k), 'base64url'), iv = Buffer.from(String(b.pe.iv), 'base64url'), c = Buffer.from(String(b.pe.c), 'base64url');
    if (k.length !== 65 || iv.length !== 12 || c.length < 17 || c.length > 200) return 'pin_ma_sai';
    const chung = ec().computeSecret(k);
    const key = crypto.createHash('sha256').update(chung).digest();
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(c.subarray(c.length - 16));
    const o = JSON.parse(Buffer.concat([d.update(c.subarray(0, c.length - 16)), d.final()]).toString('utf8'));
    if (!o || Math.abs(Date.now() - Number(o.t)) > 120e3) return 'pin_ma_het';
    if (tk && String(o.p || '') !== String(tk).slice(-24)) return 'pin_ma_sai';   /* gói của phiên khác */
    b.pin = String(o.pin || '');
    delete b.pe;
    return null;
  } catch (e) { return 'pin_ma_sai'; }
}
module.exports = { khoaCong, moPin };
