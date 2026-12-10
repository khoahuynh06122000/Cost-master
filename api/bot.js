// api/bot.js — chạy các bot định kỳ bằng Vercel Cron (tách nhịp chống ép 2 bot trong 60s — 10/12/2026):
//   ?viec=report   (08:00 VN, cron 0 1 * * *) : chạy riêng agent/report.mjs (tiến độ kiểm kê 76 kho → Teams BP)
//   ?viec=canh-bao (08:12 VN, cron 12 1 * * *): chạy riêng agent/canh-bao.mjs (báo kỹ thuật Telegram cho Khoa)
//   ?viec=chieu    (17:08 VN, cron 8 10 * * *): chạy riêng agent/canh-bao.mjs (sau khi SAP ZSMMQ002 16:50 nạp xong)
//   ?viec=sang     (tương thích ngược gọi tay) : chạy cả report.mjs + canh-bao.mjs
// Bắt buộc CRON_SECRET (so khớp thời gian hằng số timingSafeEqual).
const { spawn } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const { bocLoi } = require('../lib/ghi-loi');

const SUPA_URL = (process.env.SUPABASE_URL || 'https://jygrdbuwveitrlfuwigs.supabase.co').replace(/\/+$/, '');
const SVC = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

async function cauHinhTeams() {
  try {
    const r = await fetch(SUPA_URL + '/rest/v1/bao_mat_cau_hinh?select=k,gia_tri&k=in.(teams_nh,teams_bep,teams_the)',
      { headers: { apikey: SVC, Authorization: 'Bearer ' + SVC } });
    if (!r.ok) return {};
    return Object.fromEntries((await r.json()).map(x => [x.k, String(x.gia_tri || '').trim()]));
  } catch (e) { return {}; }
}

function chay(file, env, hanMs) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, [path.join(__dirname, '..', 'agent', file)], { env, cwd: path.join(__dirname, '..') });
    let out = '';
    const nghe = d => { out += d; if (out.length > 20000) out = out.slice(-20000); };
    p.stdout.on('data', nghe); p.stderr.on('data', nghe);
    const t = setTimeout(() => { out += '\n[hết giờ]'; p.kill('SIGKILL'); }, hanMs);
    p.on('close', code => { clearTimeout(t); resolve({ file, code, log: out.slice(-1500) }); });
    p.on('error', e => { clearTimeout(t); resolve({ file, code: -1, log: String(e.message) }); });
  });
}

function khopKhoa(a, b) {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

const BANG_VIEC = {
  report: ['report.mjs'],
  'canh-bao': ['canh-bao.mjs'],
  chieu: ['canh-bao.mjs'],
  sang: ['report.mjs', 'canh-bao.mjs'],
};

async function xuLy(req, res) {
  const bi = (process.env.CRON_SECRET || '').trim();
  if (!bi || !khopKhoa(req.headers.authorization, 'Bearer ' + bi)) return res.status(401).json({ error: 'Không có quyền' });
  const viec = String((req.query && req.query.viec) || '');
  const viecs = BANG_VIEC[viec];
  if (!viecs) return res.status(400).json({ error: 'viec = report | canh-bao | chieu | sang' });
  if (!SVC) return res.status(500).json({ error: 'Thiếu SUPABASE_SERVICE_ROLE_KEY' });
  const ch = await cauHinhTeams();
  const env = Object.assign({}, process.env, {
    SUPABASE_URL: SUPA_URL, SUPABASE_SERVICE_KEY: SVC,
    TEAMS_FLOW_URL: process.env.TEAMS_FLOW_URL || ch.teams_nh || '',
    TEAMS_FLOW_URL_BEP: process.env.TEAMS_FLOW_URL_BEP || ch.teams_bep || '',
    TEAMS_THE: process.env.TEAMS_THE || ch.teams_the || '',
    BOT_NOI_CHAY: 'vercel',
    CANH_BAO_CHO: '12000',   // thử lại sau 12 giây (không phải 45) để vừa hạn 60 giây của hàm
  });
  const hanMs = viecs.length === 1 ? 56000 : 52000;
  const kq = await Promise.all(viecs.map(f => chay(f, env, hanMs)));
  const loi = kq.filter(k => k.code !== 0);
  return res.status(loi.length ? 500 : 200).json({ viec, ketQua: kq.map(k => ({ file: k.file, code: k.code, log: k.code ? k.log : undefined })) });
}

module.exports = bocLoi('bot', xuLy);
