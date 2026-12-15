// lib/web-push.js — GỬI WEB PUSH (VAPID, RFC 8291/8292) dùng chung cho api/push-send.js VÀ các bot chạy trên máy anh Khoa
// (agent-bao-cao-app → lib/het-han-dc.js, lib/nhac-dc.js, lib/nhac-lech.js). Tách từ api/push-send.js ngày 15/12/2026 (G8):
// bot trên PC bắn THẲNG tới máy chủ Push của Google / Apple / Microsoft — 0 lượt gọi Vercel.
// Khoá đọc lúc gọi (không đọc lúc nạp module) để agent PC kịp gán process.env.VAPID_* trước khi gửi.
const crypto = require('crypto');

function khoaVapid() {
  return {
    pub: (process.env.VAPID_PUBLIC_KEY || '').trim(),
    priv: (process.env.VAPID_PRIVATE_KEY || '').trim(),
    sub: (process.env.VAPID_SUBJECT || 'mailto:khoahd@banahills.com.vn').trim(),
  };
}
function coKhoaVapid() { const k = khoaVapid(); return !!(k.pub && k.priv); }

/* ---------- tiện ích base64url ---------- */
const b64uEnc = (buf) =>
  Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uDec = (str) =>
  Buffer.from(String(str).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/* ---------- dựng khoá EC từ thành phần thô ---------- */
// Node cần khoá dạng JWK hoặc DER. Public key đẩy từ trình duyệt là 65 byte thô (0x04||X||Y).
function publicKeyFromRaw(raw) {
  const b = Buffer.from(raw);
  if (b.length !== 65 || b[0] !== 4) throw new Error('p256dh khong dung dinh dang (can 65 byte, byte dau 0x04)');
  return crypto.createPublicKey({
    key: { kty: 'EC', crv: 'P-256', x: b64uEnc(b.subarray(1, 33)), y: b64uEnc(b.subarray(33, 65)) },
    format: 'jwk',
  });
}
function privateKeyFromRaw(dRaw, pubRaw) {
  const p = Buffer.from(pubRaw);
  return crypto.createPrivateKey({
    key: {
      kty: 'EC', crv: 'P-256',
      x: b64uEnc(p.subarray(1, 33)), y: b64uEnc(p.subarray(33, 65)),
      d: b64uEnc(dRaw),
    },
    format: 'jwk',
  });
}

/* ---------- JWT ES256 cho VAPID ---------- */
// Node ký ra chữ ký DER; JWT cần dạng thô r||s (64 byte) nên phải chuyển.
function derToRaw(der) {
  let off = 2;
  if (der[1] & 0x80) off = 2 + (der[1] & 0x7f);
  const take = () => {
    if (der[off++] !== 0x02) throw new Error('chu ky DER hong');
    let len = der[off++];
    let v = der.subarray(off, off + len);
    off += len;
    while (v.length > 32 && v[0] === 0) v = v.subarray(1);      // bỏ byte 0 đệm
    const out = Buffer.alloc(32);
    v.copy(out, 32 - v.length);
    return out;
  };
  return Buffer.concat([take(), take()]);
}

function vapidHeader(audience) {
  const { pub: VAPID_PUBLIC, priv: VAPID_PRIVATE, sub: VAPID_SUBJECT } = khoaVapid();
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) throw new Error('Thieu VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY');
  const header = b64uEnc(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64uEnc(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,   // chuẩn cho phép tối đa 24h
    sub: VAPID_SUBJECT,
  }));
  const signingInput = header + '.' + payload;
  const key = privateKeyFromRaw(b64uDec(VAPID_PRIVATE), b64uDec(VAPID_PUBLIC));
  const der = crypto.sign('sha256', Buffer.from(signingInput), { key, dsaEncoding: 'der' });
  const jwt = signingInput + '.' + b64uEnc(derToRaw(der));
  return { Authorization: 'vapid t=' + jwt + ', k=' + VAPID_PUBLIC };
}

/* ---------- mã hoá payload theo RFC 8291 (aes128gcm) ---------- */
function encryptPayload(plaintext, p256dhB64, authB64) {
  const clientPub = b64uDec(p256dhB64);
  const authSecret = b64uDec(authB64);
  if (authSecret.length !== 16) throw new Error('auth phai dai 16 byte');

  // Cặp khoá dùng một lần cho riêng lần gửi này
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const serverPub = ecdh.getPublicKey();                 // 65 byte
  const shared = ecdh.computeSecret(clientPub);          // 32 byte

  // PRK gốc: HKDF(shared, salt=auth, info="WebPush: info\0"||clientPub||serverPub)
  const info1 = Buffer.concat([
    Buffer.from('WebPush: info\0'), clientPub, serverPub,
  ]);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, authSecret, info1, 32));

  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));

  // Bản rõ phải kết thúc bằng byte đệm 0x02 (bản ghi cuối)
  const padded = Buffer.concat([Buffer.from(plaintext, 'utf8'), Buffer.from([0x02])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);

  // Thân bản tin: salt(16) | rs(4) | idlen(1) | serverPub(65) | ciphertext
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096, 0);
  return Buffer.concat([salt, rs, Buffer.from([serverPub.length]), serverPub, ct]);
}

/* 26/11/2026: chỉ gửi tới máy chủ Web Push chuẩn — không để ai mượn cổng này gọi tới địa chỉ khác. */
const PUSH_HOST = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)notify\.windows\.com$/,
  /^web\.push\.apple\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/];
function laDiaChiPush(ep) {
  try { const u = new URL(ep); return u.protocol === 'https:' && !u.port && PUSH_HOST.some(r => r.test(u.hostname)); } catch (e) { return false; }
}

/* ---------- gửi tới một subscription ---------- */
async function sendOne(sub, payloadStr) {
  const url = new URL(sub.endpoint);
  const body = encryptPayload(payloadStr, sub.p256dh, sub.auth);
  const headers = Object.assign(
    {
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      'Content-Length': String(body.length),
      TTL: '86400',                       // giữ 1 ngày nếu máy đang tắt
      Urgency: 'normal',
    },
    vapidHeader(url.origin)
  );
  const r = await fetch(sub.endpoint, { method: 'POST', headers, body });
  return { status: r.status, text: r.ok ? '' : (await r.text().catch(() => '')).slice(0, 200) };
}

/* ---------- gửi một bản tin tới nhiều máy ---------- */
// msg: { title, body, url, tag } · trả { sent, failed, gone:[endpoint chết 404/410] }
async function guiPushNhieu(subs, msg) {
  const payload = JSON.stringify({
    title: String((msg && msg.title) || 'Kiểm kê F&B').slice(0, 120),
    body: String((msg && msg.body) || '').slice(0, 400),
    url: (/^\/(?!\/)[^\s]*$/.test(String((msg && msg.url) || '')) ? String(msg.url) : '/').slice(0, 300),
    tag: String((msg && msg.tag) || 'kiemke').slice(0, 60),
  });
  let sent = 0, failed = 0;
  const gone = [];
  await Promise.all((subs || []).map(async (s) => {
    if (!s || !s.endpoint || !s.p256dh || !s.auth) { failed++; return; }
    if (!laDiaChiPush(s.endpoint)) { failed++; return; }
    try {
      const r = await sendOne(s, payload);
      if (r.status >= 200 && r.status < 300) sent++;
      else if (r.status === 404 || r.status === 410) { gone.push(s.endpoint); failed++; }
      else { failed++; console.error('push', r.status, r.text); }
    } catch (e) {
      failed++;
      console.error('push loi', (e && e.message) || e);
    }
  }));
  return { sent, failed, gone };
}

/* ---------- cho các bot: có khoá VAPID thì gửi thẳng, không thì (nếu có appUrl) nhờ /api/push-send ---------- */
// Trả kết quả guiPushNhieu · { quaVercel:true } · { boQua:'chua_co_khoa_vapid' } (nơi gọi ghi chú cho anh Khoa biết).
async function daySubs(appUrl, subs, msg) {
  if (!subs || !subs.length) return { sent: 0, failed: 0, gone: [] };
  if (coKhoaVapid()) return guiPushNhieu(subs, msg);
  if (appUrl) {
    const svc = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const r = await fetch(appUrl + '/api/push-send', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-service-key': svc },
      body: JSON.stringify(Object.assign({ subs }, msg)) });
    if (!r.ok) throw new Error('/api/push-send HTTP ' + r.status);
    return { quaVercel: true };
  }
  return { boQua: 'chua_co_khoa_vapid' };
}

module.exports = { khoaVapid, coKhoaVapid, guiPushNhieu, daySubs,
  _internal: { encryptPayload, vapidHeader, b64uEnc, b64uDec, publicKeyFromRaw } };
