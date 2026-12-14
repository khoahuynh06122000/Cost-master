// api/het-han-dc.js — tự hủy phiếu điều chuyển quá hạn duyệt 48 giờ (xem lib/het-han-dc.js).
// Người gọi: CHỈ Vercel Cron 6h sáng (kèm CRON_SECRET). Máy chủ tự giãn ≥ 5 phút/lần.
const { bocLoi } = require('../lib/ghi-loi');
const { APP_URL } = require('../lib/app-url');
const { hetHanDC } = require('../lib/het-han-dc');
const { dungCron } = require('../lib/xac-thuc');

const SUPA_URL = (process.env.SUPABASE_URL || 'https://jygrdbuwveitrlfuwigs.supabase.co').replace(/\/+$/, '');
const SVC = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const crypto = require('crypto');
const bang = (a, b) => a.length === b.length && a.length > 0 && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
/* 14/12/2026: CHỈ Vercel Cron (CRON_SECRET) — app đã thôi gọi cổng này, nên bỏ đường "phiên đăng nhập" (đường đó không qua PIN). */
async function duocGoi(req) { return dungCron(req); }

async function xuLy(req, res) {
  if (!(await duocGoi(req))) {
    /* Chỉ Vercel Cron gọi cổng này. Vercel Cron mà sai khoá -> lỗi THẬT (để còn thấy trong nhật ký); kẻ khác -> kết quả ảo. */
    if (/vercel-cron/i.test(String(req.headers['user-agent'] || ''))) return res.status(401).json({ error: 'Cần đăng nhập' });
    return require('../lib/ao').traAo(res, 'het-han-dc', 'gọi cổng cron không phải từ Vercel Cron', req);
  }
  const appUrl = APP_URL;
  const kq = await hetHanDC({ appUrl, gian: 5 });
  return res.status(200).json({ boQua: kq.boQua, cho: kq.cho, quaHan: kq.quaHan, huy: kq.huy, loi: kq.loi && kq.loi.length ? kq.loi : undefined });
}

module.exports = bocLoi('het-han-dc', xuLy);
