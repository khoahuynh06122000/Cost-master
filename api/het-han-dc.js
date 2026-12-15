// api/het-han-dc.js — tự hủy phiếu điều chuyển quá hạn duyệt 48 giờ (xem lib/het-han-dc.js).
// Từ 15/12/2026 KHÔNG còn Vercel Cron (C1) — việc này chạy trên máy anh Khoa 8h30 (agent-bao-cao-app gọi thẳng lib/het-han-dc.js).
// Cổng giữ lại để gọi tay khi cần (kèm CRON_SECRET). Máy chủ tự giãn ≥ 5 phút/lần.
const { bocLoi } = require('../lib/ghi-loi');
const { APP_URL } = require('../lib/app-url');
const { hetHanDC } = require('../lib/het-han-dc');
const { dungCron } = require('../lib/xac-thuc');

/* 14/12/2026: CHỈ Vercel Cron (CRON_SECRET) — app đã thôi gọi cổng này, nên bỏ đường "phiên đăng nhập" (đường đó không qua PIN). */
async function duocGoi(req) { return dungCron(req); }

async function xuLy(req, res) {
  // C5 15/12: thiếu CRON_SECRET thì đóng bằng 503 như api/nhac-dc.js — không rơi vào kết quả ảo (báo động S1 giả).
  if (!(process.env.CRON_SECRET || '').trim()) return res.status(503).json({ error: 'Máy chủ chưa cấu hình CRON_SECRET' });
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
