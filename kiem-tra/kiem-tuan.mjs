// kiem-tra/kiem-tuan.mjs — TỰ KIỂM APP MỖI TUẦN (không dùng AI, không tốn token).
//
// Đúc kết từ đợt rà soát 05/10/2026 (20 agent, 241 phát hiện): những gì kiểm được bằng
// MÁY thì để máy kiểm hằng tuần; phần cần phán đoán thì dùng bộ rà soát AI
// (kiem-tra/ra-soat-ai.js) khi cần.
//
// CHỈ ĐỌC: không ghi, không xoá gì trên Supabase. Không POST tới API đổi mật khẩu / gửi push.
// Bí mật lấy từ GitHub Secrets (giống agent/report.mjs). Chạy tay: node kiem-tra/kiem-tuan.mjs
// Chạy 100% TRÊN MÁY (không gọi Vercel / Supabase / Telegram — dùng sau mỗi lần sửa code): node kiem-tra/kiem-tuan.mjs --offline
//
// Kết quả gửi RIÊNG Khoa qua TELEGRAM (23/11/2026); có lỗi đỏ thì job GitHub báo thất bại.

import fs from 'fs';
import vm from 'vm';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
const OFFLINE = process.argv.includes('--offline');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = (process.env.SITE_URL || 'https://cost-master-sigma.vercel.app').replace(/\/+$/, '');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const L = HTML.split('\n');

// Khoá đọc CSDL: có khoá service thì kiểm được cả số liệu; không có thì dùng khoá công khai
// nằm sẵn trong index.html (chỉ kiểm được bảng/cột, bỏ qua phần số liệu).
const SB_URL = (process.env.SUPABASE_URL || (HTML.match(/SB_DIRECT='([^']+)'/) || [])[1] || '').replace(/\/+$/, '');
const SERVICE = process.env.SUPABASE_SERVICE_KEY || '';
const SB_KEY = SERVICE || (HTML.match(/SB_KEY='([^']+)'/) || [])[1] || '';
const H = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY };
// Gửi về TELEGRAM của Khoa (23/11/2026): TEAMS_PERSONAL_URL đang đổ vào nhóm Teams Bếp — tin kỹ thuật không được lọt sang BP.
import { createRequire } from 'node:module';
const { guiTelegram, esc } = createRequire(import.meta.url)('../lib/telegram.js');

const KQ = [];   // {nhom, muc:'ok'|'vang'|'do', ten, chi}
const ghi = (nhom, muc, ten, chi = '') => KQ.push({ nhom, muc, ten, chi });
// Mạng hay cắt kết nối giữa chừng khi gọi liên tục -> tự thử lại 3 lần, đừng báo đỏ oan.
const doc = async (u, o) => {
  let loi;
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(u, o); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { s: r.status, t, j }; }
    catch (e) { loi = e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
  }
  throw loi;
};

// ------------------------------------------------------------------ 1. cú pháp
function kiemCuPhap() {
  const re = /<script>([\s\S]*?)<\/script>/g; let m, n = 0, loi = 0;
  while ((m = re.exec(HTML))) { n++; try { new vm.Script(m[1]); } catch (e) { loi++; ghi('Cú pháp', 'do', 'Khối script ' + n + ' lỗi cú pháp', e.message); } }
  // G9 15/12/2026: soát ĐỘNG mọi file máy chủ / thư viện / bot (trước chỉ 4 file cứng, bỏ sót 7 cổng api + lib + agent).
  // Dùng node --check (hiểu cả ESM .mjs có top-level await) — chỉ đọc file, không chạy code.
  const ds = ['sw.js'];
  for (const [thu, duoi] of [['api', '.js'], ['lib', '.js'], ['agent', '.mjs'], ['agent', '.js'], ['kiem-tra', '.mjs'], ['kiem-tra', '.js']]) {
    try { fs.readdirSync(path.join(ROOT, thu)).filter(f => f.endsWith(duoi)).forEach(f => ds.push(thu + '/' + f)); } catch (e) {}
  }
  for (const f of ds) {
    const r = spawnSync(process.execPath, ['--check', path.join(ROOT, f)], { encoding: 'utf8' });
    if (r.status !== 0) { loi++; ghi('Cú pháp', 'do', f + ' lỗi cú pháp', String(r.stderr || r.error || '').split('\n').slice(0, 4).join(' ')); }
  }
  if (!loi) ghi('Cú pháp', 'ok', n + ' khối script + ' + ds.length + ' file máy chủ / thư viện / bot', '');
}

// ------------------------------------------------------------------ 2a. rào bảo mật các cổng /api (KIỂM TĨNH trên file — chạy cả --offline)
// Cổng /api cần phiên đăng nhập: KIỂM TĨNH trên file code, KHÔNG bắn POST thử lên máy chủ thật (14/12/2026).
// Từ bản 1412-33, lệnh gọi không phiên bị coi là dò / tấn công: máy chủ trả kết quả ảo + báo Telegram S1 —
// bắn thử từ đây là tự báo động giả (đã xảy ra 21:47 14/12/2026). G9 15/12: đủ 10 cổng.
function kiemRaoApi() {
  const can = [
    ['api/ocr.js', ['phienMoPin(req)', 'traAo(']],
    ['api/push-send.js', ['phienMoPin(req)', 'traAo(', "require('../lib/web-push')"]],
    ['api/set-password.js', ['phienMoPin(req)', 'traAo(']],
    ['lib/pin-kiem.js', ["'&so_sai=gt.0&hash=eq.'"]],   // TÁI PHÁT 24/12: PIN cũ không được mở khoá lại lúc admin vừa duyệt
    ['lib/pin-xin.js', ['await dongPhien();']],   // TÁI PHÁT 24/12: đóng phiên trước rồi mới duyệt
    ['api/pin.js', ['tkHoatDong(', 'traAo(', 'moPin(b, token)', "if (row && moi && !laAdmin && !duocDat) return res.status(403).json({ error: 'can_duyet' })", '&cho_den=eq.']],   // TÁI PHÁT 24/12: quên PIN không được tự đặt lại bằng mật khẩu
    ['lib/pin-xin.js', ['if (!laAdmin) return', 'phienMoPin(req)', 'traAo(']],
    ['api/ky.js', ['tkHoatDong(', 'traAo(', 'moPin(b, tk)', 'phienMoPin(req)']],
    ['api/het-han-dc.js', ['dungCron(req)']],
    ['api/nhac-dc.js', ['dungCron(req)']],
    ['api/nhan-su.js', ['timingSafeEqual', "baoBat('nhan-su'"]],
    ['api/nhap-kho-sap.js', ['timingSafeEqual', "baoBat('nhap-kho-sap'"]],
    ['api/mo-ky-kiem-ke.js', ['timingSafeEqual', "baoBat('mo-ky-kiem-ke'", 'phienMoPin(', 'baoTongKet(appUrl, ky)']],
    ['lib/pin-ma.js', ['pin_ma_bat_buoc']],
    ['lib/web-push.js', ['laDiaChiPush(s.endpoint)']],
  ];
  let thieu = [];
  for (const [f, ds] of can) {
    let nd = ''; try { nd = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { thieu.push(f + ' (không đọc được)'); continue; }
    ds.forEach(x => { if (!nd.includes(x)) thieu.push(f + ': thiếu ' + x); });
  }
  let soApi = 0; try { soApi = fs.readdirSync(path.join(ROOT, 'api')).filter(f => f.endsWith('.js')).length; } catch (e) {}
  if (soApi > 11) thieu.push('api/ có ' + soApi + ' file — sát trần 12 hàm của gói Vercel Hobby (giữ ≤ 11)');
  if (!thieu.length) ghi('Máy chủ', 'ok', 'Cổng /api (' + soApi + ' file): đủ rào phiên đăng nhập + PIN + khoá agent + kết quả ảo (kiểm tĩnh)');
  else ghi('Máy chủ', 'do', 'Cổng /api thiếu rào bảo mật', thieu.join(' · '));
}

// ------------------------------------------------------------------ 2b. máy chủ còn sống, bản deploy đúng (CẦN MẠNG)
async function kiemMayChu() {
  const verRepo = (HTML.match(/APP_VER='([^']+)'/) || [])[1];
  try {
    const r = await doc(SITE + '/index.html', { cache: 'no-store' });
    const verWeb = (r.t.match(/APP_VER='([^']+)'/) || [])[1];
    if (r.s !== 200) ghi('Máy chủ', 'do', 'Trang app không mở được', 'HTTP ' + r.s);
    else if (verWeb !== verRepo) ghi('Máy chủ', 'vang', 'Bản trên web khác bản trong repo', 'web ' + verWeb + ' · repo ' + verRepo);
    else ghi('Máy chủ', 'ok', 'Trang app chạy bản ' + verWeb);
  } catch (e) { ghi('Máy chủ', 'do', 'Không tới được ' + SITE, e.message); }

  for (const f of ['/sw.js', '/manifest.webmanifest']) {
    const r = await doc(SITE + f).catch(e => ({ s: 0, t: e.message }));
    if (r.s !== 200) ghi('Máy chủ', 'do', f + ' không tải được', 'HTTP ' + r.s);
  }
  const p = await doc(SITE + '/api/push-send').catch(e => ({ s: 0 }));
  if (p.s !== 200) ghi('Máy chủ', 'do', 'API thông báo đẩy không trả lời', 'HTTP ' + p.s);
  else if (!(p.j && p.j.ready)) ghi('Máy chủ', 'vang', 'API thông báo đẩy chưa có khoá VAPID — app chỉ báo khi đang mở');
}

// ------------------------------------------------------------------ 3. CSDL khớp code
async function kiemCsdl() {
  if (!SB_URL || !SB_KEY) { ghi('CSDL', 'vang', 'Thiếu địa chỉ / khoá Supabase — bỏ qua'); return; }
  const cap = new Map();   // bảng -> Set cột
  const them = (t, c) => { if (!cap.has(t)) cap.set(t, new Set()); if (c) cap.get(t).add(c); };
  for (let i = 0; i < L.length; i++) {   // G9: quét cả file (trước bắt đầu ở 1047 = giữa vùng CSS, số dòng trôi theo code)
    const l = L[i]; if (l.length > 3000) continue;   // bỏ dòng dữ liệu nhúng / thư viện nén
    const re = /sb\.from\(\s*'([a-z_]+)'\s*\)([^;]*)/g; let m;
    while ((m = re.exec(l))) {
      const t = m[1], duoi = m[2]; them(t);
      // CHỈ lấy cột nằm ngay trong chuỗi gọi của chính lệnh này (cùng dòng) — lấy rộng hơn
      // sẽ vớ cột của lệnh bên cạnh (bài học đợt rà soát 05/10).
      (duoi.match(/\.(eq|neq|in|like|ilike|order|gte|lte|gt|lt|is)\(\s*'([a-z_]+)'/g) || []).forEach(s => them(t, s.match(/'([a-z_]+)'/)[1]));
      const sel = duoi.match(/\.select\(\s*'([^']*)'/); if (sel) sel[1].split(',').map(x => x.trim()).filter(x => /^[a-z_]+$/.test(x)).forEach(c => them(t, c));
      // Chỉ lấy khoá ở TẦNG NGOÀI của payload — khoá trong ô jsonb lồng (vd mb5b:{so_lech,da_ap}) không phải cột (báo oan 14/12/2026).
      const pm = duoi.match(/\.(insert|upsert|update)\(\s*\[?\s*\{/);   // G9: cả dạng mảng .upsert([{...}])
      if (pm) { let d = 0, k = pm.index + pm[0].length - 1, ngoai = '';
        for (; k < duoi.length; k++) { const ch = duoi[k]; if (ch === '{') { d++; if (d === 1) continue; } else if (ch === '}') { d--; if (d === 0) break; } if (d === 1) ngoai += ch; }
        (ngoai.match(/([a-z0-9_]+)\s*:/g) || []).forEach(x => /_/.test(x) && them(t, x.replace(/[\s:]/g, ''))); }
    }
  }
  let thieu = 0, soCot = 0;
  for (const [t, cols] of cap) {
    const r = await doc(`${SB_URL}/rest/v1/${t}?select=*&limit=1`, { headers: H });
    if (r.j && r.j.code === 'PGRST205') { thieu++; ghi('CSDL', 'do', 'Thiếu bảng ' + t, 'code đang dùng mà máy chủ không có'); continue; }
    for (const c of cols) {
      soCot++;
      const x = await doc(`${SB_URL}/rest/v1/${t}?select=${c}&limit=1`, { headers: H });
      if (x.j && x.j.code === '42703') { thieu++; ghi('CSDL', 'do', `Thiếu cột ${t}.${c}`, 'code đang dùng mà máy chủ không có'); }
    }
  }
  if (!thieu) ghi('CSDL', 'ok', `${cap.size} bảng, ${soCot} cột code dùng — đều có trên máy chủ`);
  // Khoá CÔNG KHAI không được đọc ra dòng dữ liệu nào (RLS phải chặn)
  const pub = (HTML.match(/SB_KEY='([^']+)'/) || [])[1];
  if (pub) {
    const lo = [];
    for (const t of cap.keys()) {
      const r = await doc(`${SB_URL}/rest/v1/${t}?select=*&limit=1`, { headers: { apikey: pub, Authorization: 'Bearer ' + pub } });
      if (r.s === 200 && Array.isArray(r.j) && r.j.length) lo.push(t);
    }
    if (lo.length) ghi('CSDL', 'do', 'Khoá công khai ĐỌC ĐƯỢC dữ liệu: ' + lo.join(', '), 'RLS bị hở — ai cũng xem được');
    else ghi('CSDL', 'ok', 'Khoá công khai không đọc được dòng dữ liệu nào');
  }
}

// ------------------------------------------------------------------ 4. số liệu (cần khoá service)
async function tatCa(bang, cot) {
  const out = []; for (let o = 0; ; o += 1000) {
    const r = await doc(`${SB_URL}/rest/v1/${bang}?select=${cot}&order=id&offset=${o}&limit=1000`, { headers: H });
    if (r.s !== 200 || !Array.isArray(r.j)) throw new Error(bang + ' HTTP ' + r.s + ' ' + String(r.t).slice(0, 100));
    out.push(...r.j); if (r.j.length < 1000) return out;
  }
}
// 4a. KIỂM TĨNH (chạy cả --offline): App phải tải các bảng lớn bằng fetchAllRows (phân trang 1.000 dòng/lần — bản 1910-02, 2610-13).
  // Trước đây đếm số dòng rồi so ngưỡng 1.000/2.000 — ngưỡng đó đã hết ý nghĩa từ khi app phân trang, báo đỏ OAN (23/11/2026).
  // Từ bản 0112-01 các bảng này tải qua fetchCoCache (bộ nhớ đệm IndexedDB) — hàm đó tải đủ bằng fetchAllRows và tải dần có .range() phân trang.
// 4a'. Mọi truy vấn xin QUÁ 1.000 dòng một lần (.range(0,1999), .limit(5000)) — máy chủ vẫn cắt ở 1.000, phần dư mất âm thầm.
//      Phải dùng layDuTrang / fetchAllRows / qDu (sửa 18/12/2026: thẻ Z55 đọc cl_dong .range(0,1999) và (0,4999)).
function kiemXinQua1000() {
  const tep = ['index.html', ...['api', 'lib'].flatMap(d => { try { return fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith('.js')).map(f => d + '/' + f); } catch (e) { return []; } })];
  const sai = [];
  for (const t of tep) {
    let nd = ''; try { nd = fs.readFileSync(path.join(ROOT, t), 'utf8'); } catch (e) { continue; }
    nd.split('\n').forEach((l, i) => {
      if (/^\s*(\/\/|\/\*|\*)/.test(l)) return;
      l = l.replace(/\/\*.*?\*\//g, '');
      for (const m of l.matchAll(/\.range\(\s*(\d+)\s*,\s*(\d+)\s*\)/g)) if (+m[2] - +m[1] >= 1000) sai.push(t + ':' + (i + 1) + ' ' + m[0]);
      for (const m of l.matchAll(/\.limit\(\s*(\d+)\s*\)/g)) if (+m[1] > 1000) sai.push(t + ':' + (i + 1) + ' ' + m[0]);
    });
  }
  if (sai.length) ghi('Số liệu', 'do', 'Truy vấn xin quá 1.000 dòng một lần — máy chủ cắt ở 1.000, mất dữ liệu âm thầm', sai.slice(0, 8).join(' · '));
  else ghi('Số liệu', 'ok', 'Không truy vấn nào xin quá 1.000 dòng một lần');
}
function kiemPhanTrang() {
  const coCachePT = /async function fetchCoCache[\s\S]{0,3000}?fetchAllRows\(table[\s\S]{0,3000}?\.range\(/.test(HTML);
  const thieuPT = ['transfers', 'submissions', 'receipts'].filter(t => !HTML.includes("fetchAllRows('" + t + "'") && !(coCachePT && HTML.includes("fetchCoCache('" + t + "'")));
  if (thieuPT.length) ghi('Số liệu', 'do', 'App tải bảng ' + thieuPT.join(', ') + ' KHÔNG phân trang', 'quá 1.000 dòng là mất dữ liệu cũ khỏi Xuất (tính) / tồn ước tính');
  else ghi('Số liệu', 'ok', 'App tải các bảng lớn (transfers, submissions, receipts) có phân trang');
}
// 4b–4d. SỐ LIỆU THẬT (cần mạng + khoá service)
async function kiemSoLieu() {
  if (!SERVICE) { ghi('Số liệu', 'vang', 'Không có khoá service — bỏ qua phần kiểm số liệu (chạy trên GitHub mới có)'); return; }
  const tr = await tatCa('transfers', 'id,date,code,qty,from_key,to_key,reason');
  const rq = await tatCa('transfer_requests', 'id,status,items');
  const su = await tatCa('submissions', 'id,status,user_name,items');
  // 4b. Phiếu đã duyệt mà sổ thiếu / thừa dòng (khớp ĐUÔI CHÍNH XÁC mã phiếu — bài học 24/09)
  const laCua = (t, id) => t.reason === id || String(t.reason || '').endsWith(' · ' + id);
  const lech = [];
  for (const r of rq.filter(x => x.status === 'Đã duyệt')) {
    const phai = Object.values(r.items || {}).filter(v => Number(v && (v.qtyOk ?? v.qtyReq)) > 0).length;
    const co = tr.filter(t => laCua(t, r.id)).length;
    if (co !== phai) lech.push(`${r.id} (phải ${phai}, sổ ${co})`);
  }
  if (lech.length) ghi('Số liệu', 'do', lech.length + ' phiếu đã duyệt mà sổ lệch số dòng', lech.slice(0, 10).join(' · '));
  else ghi('Số liệu', 'ok', 'Mọi phiếu điều chuyển đã duyệt đều khớp sổ');
  // 4c. Dòng sổ ghi trùng (cùng ngày, mã, SL, hai đầu kho, lý do) → trừ kho gấp đôi
  const van = {}; tr.forEach(t => { const k = [t.date, t.code, t.qty, t.from_key, t.to_key, t.reason].join('|'); van[k] = (van[k] || 0) + 1; });
  const trung = Object.entries(van).filter(([, n]) => n > 1);
  if (trung.length) ghi('Số liệu', 'do', trung.length + ' nhóm dòng sổ bị ghi trùng', trung.slice(0, 5).map(([k, n]) => k.split('|').slice(0, 3).join(' ') + ' ×' + n).join(' · '));
  else ghi('Số liệu', 'ok', 'Sổ điều chuyển không có dòng ghi trùng');
  // 4d. Phiếu kiểm kê nạp từ Excel có nhiều mã bằng 0 (hậu quả lỗi ô trống → 0, đã sửa 05/10)
  // Chỉ phiếu CHỜ DUYỆT — phiếu đã duyệt kế toán đã xem xong, báo lại mỗi tuần chỉ là nhiễu (23/11/2026).
  const nghi = su.filter(s => s.status === 'Chờ duyệt' && /nhập từ Excel/.test(s.user_name || '')).map(s => {
    const v = Object.values(s.items || {}); const z = v.filter(x => Number(x) === 0).length; return { s, z, n: v.length };
  }).filter(x => x.n >= 10 && x.z / x.n >= 0.3);
  if (nghi.length) ghi('Số liệu', 'vang', nghi.length + ' phiếu nạp từ Excel có ≥30% mã bằng 0 — soát xem có phải ô bỏ trống không',
    nghi.slice(0, 8).map(x => `${x.s.id} [${x.s.status}] ${x.z}/${x.n}`).join(' · '));
}

// ------------------------------------------------------------------ 5. dữ liệu nhúng + từ điển
function kiemNhung() {
  try {
    // Tìm dòng theo NỘI DUNG — số dòng trôi mỗi lần thêm code (ghi cứng 1048 đã báo đỏ oan, 16/10/2026)
    const dongData = L.find(x => /^const DATA\s*=\s*\{/.test(x));
    if (!dongData) throw new Error('không tìm thấy dòng "const DATA ="');
    const D = JSON.parse(dongData.replace(/^const DATA\s*=\s*/, '').replace(/;\s*$/, ''));
    const ma = {}; D.materials.forEach(m => { ma[m.code] = (ma[m.code] || 0) + 1; });
    const trung = Object.values(ma).filter(n => n > 1).length;
    const rong = D.materials.filter(m => !String(m.code || '').trim() || !String(m.name || '').trim()).length;
    const i = HTML.indexOf('const KHO_TAT'); let kt = {};
    if (i > 0) { const j = HTML.indexOf('{', i); let d = 0, e = j; for (; e < HTML.length; e++) { if (HTML[e] === '{') d++; else if (HTML[e] === '}' && !--d) break; } kt = Function('return ' + HTML.slice(j, e + 1))(); }
    const thieuTat = D.warehouses.filter(w => !((w.plant + '|' + w.sloc) in kt) && !(w.sloc in kt));
    const vals = Object.values(kt); const tatTrung = vals.length - new Set(vals).size;
    if (trung || rong || thieuTat.length || tatTrung) ghi('Dữ liệu nhúng', 'do', 'Danh mục/kho nhúng có vấn đề',
      `mã trùng ${trung} · mã/tên rỗng ${rong} · kho thiếu chữ tắt ${thieuTat.length} · chữ tắt trùng ${tatTrung}`);
    else ghi('Dữ liệu nhúng', 'ok', `${D.warehouses.length} kho, ${D.materials.length} mã — sạch; chữ tắt mã phiếu đủ`);
  } catch (e) { ghi('Dữ liệu nhúng', 'do', 'Không đọc được khối DATA', e.message); }
  try {
    const a = HTML.indexOf('const TXT={'), b = HTML.indexOf('function L(s){');
    const ctx = {}; vm.createContext(ctx); vm.runInContext(HTML.slice(a, b).replace(/^(const|let) /gm, 'var '), ctx);
    // Tiếng Ấn đã bỏ từ bản 2711-08 (app chỉ còn VI · EN) — chỉ soát bản tiếng Anh.
    const en = Object.keys(ctx.TXT.en);
    const rong = en.filter(k => typeof ctx.TXT.en[k] !== 'string' || !ctx.TXT.en[k].trim()).length;
    const lo = ctx.TXT_RE.filter(x => !x || !x.re || typeof x.re.test !== 'function').length;
    if (rong || lo) ghi('Ngôn ngữ', 'do', 'Từ điển hỏng', `khoá Anh rỗng ${rong} · mẫu hỏng ${lo} (mẫu hỏng làm cả app mất dịch)`);
    else ghi('Ngôn ngữ', 'ok', `${en.length} khoá Anh, ${ctx.TXT_RE.length} mẫu đều chạy`);
  } catch (e) { ghi('Ngôn ngữ', 'do', 'Không chạy được khối từ điển', e.message); }
}

// ------------------------------------------------------------------ 6. lỗi đã biết không được tái phát
// Mỗi mẫu là một lỗi THẬT từng gặp. Mẫu còn "mở" = lỗi đã phát hiện, chưa sửa (báo vàng);
// mẫu đã sửa mà xuất hiện lại = tái phát (báo đỏ).
const MAU = [
  { re: /ilike\('reason','%'\+/, mo: false, vi: 'So mã phiếu bằng chuỗi con trên máy chủ — phiếu gốc dính phiếu "-2" (rà soát E1, sửa 13/10)' },
  { re: /reason[^;\n]{0,40}\.includes\(r\.id\)/, mo: false, vi: 'So mã phiếu bằng includes — phiếu gốc dính phiếu "-2" (sửa 24/09)' },
  { re: /const qty=Number\(raw\);\s*\n\s*if\(!isFinite\(qty\)\)\{badQty\+\+;continue;\}/, mo: false, vi: 'Ô Số lượng trống bị đọc thành 0 (sửa 05/10)', canTruoc: "if(raw===''){boTrong++;continue;}" },
  { re: /String\(r\[ngayCol\]\|\|''\)\.trim\(\)/, mo: false, vi: 'Ngày dd/mm trong file điều chuyển đưa thẳng vào new Date() — sai kỳ (rà soát B3, sửa 13/10)' },
  { re: /const today='-'\+kkYmd\(\)/, mo: false, vi: 'Chống phiếu trùng dò ngày YYYYMMDD trong mã phiếu MMDDYY — không bao giờ khớp (sửa 21/10)' },
  { re: /dbUpd\('transfer_requests',\{id:r\.id\},\{status:'Từ chối'/, mo: false, vi: 'Từ chối phiếu không điều kiện — màn cũ ghi đè phiếu người khác vừa duyệt/nhận (sửa 21/10)' },
  { re: /bSend\.onclick=\(\)=>submitReq\(\);/, mo: false, vi: 'Nút gửi phiếu điều chuyển không khoá — bấm đúp ra hai phiếu (sửa 21/10)' },
  { re: /if\(!confirm\(msg\)\)return;\s*\n\s*\(async\(\)=>\{\s*\n\s*if\(editing\)/, mo: false, vi: 'Nút Gửi phiếu kiểm kê không khoá — bấm lại lúc mạng chậm ra phiếu -2 (sửa 21/10, bản 2110-03)' },
  { re: /bOk\.onclick=\(\)=>commitKKUpload\(/, mo: false, vi: 'Nút Tạo phiếu (Up Excel) không khoá — chạm đúp ra hai phiếu kiểm kê (sửa 21/10, bản 2110-03)' },
  { re: /if\(counting\)\{\s*\n\s*if\(periodLocked\(counting\.plant/, mo: false, canTruoc: 'if(counting&&counting.tuan){_demTuanCat=counting;counting=null;}', vi: 'Màn Kiểm kê tháng vẽ luôn bộ đếm TUẦN khi đổi tab — số tháng thành số tuần (sửa 21/10, bản 2110-03)' },
  { re: /x\.name\.toLowerCase\(\)\.includes\(nm\)/, mo: false, vi: 'Quét ảnh khớp mờ tên hàng — mã mới bị thay bằng mã cũ có tên gần giống (sửa 21/10, bản 2110-03)' },
  { re: /valueAsDate=new Date\(\)/, mo: false, vi: 'Ô ngày mặc định theo giờ UTC — trước 7h sáng ra ngày hôm qua (sửa 21/10, bản 2110-03)' },
  { re: /dbUpd\('submissions',\{id:editing\.id\},patch\)/, mo: false, vi: 'Đếm bổ sung lưu không điều kiện — kế toán vừa duyệt vẫn bị sửa số (sửa 22/10, bản 2210-01)' },
  { re: /update\(patch\)\.eq\('id',editing\.id\)/, mo: false, vi: 'Đếm bổ sung kho có tiểu kho: máy chủ từ chối (0 dòng) vẫn báo thành công, xoá nháp (sửa 22/10, bản 2210-01)' },
  { re: /items\[code\]=qty;preview\.push\(\{code,name,uom,qty,isNew/, mo: false, canTruoc: 'if(gopDong(code,qty,_d,_g))continue;', vi: 'Excel kiểm kê có 2 dòng cùng mã: dòng sau đè dòng trước (sửa 22/10, bản 2210-01)' },
  { re: /\n\s+submissions=\(su\.data\|\|\[\]\)\.map/, mo: false, vi: 'Tải dữ liệu lỗi mạng ghi đè danh sách trên máy thành rỗng (sửa 22/10, bản 2210-01)' },
  { re: /dbIns\('receipts',\{id:rec\.id/, mo: false, vi: 'Nhập kho gõ tay / quét ảnh lúc mất mạng không cất vào máy — bắt nhập lại (sửa 22/10, bản 2210-02)' },
  { re: /sb\.from\('receipts'\)\.insert\(\{id:rec\.id/, mo: false, vi: 'Nạp Excel nhập kho lúc mất mạng báo "nạp lại file" thay vì cất vào máy (sửa 22/10, bản 2210-02)' },
  { re: /if\(!kqIns\.ok\)return;\s*\/\/[^\n]*\n\s*id=row\.id;/, mo: false, vi: 'Lập phiếu điều chuyển lúc mất mạng không cất vào máy — bắt lập lại (sửa 22/10, bản 2210-02)' },
  { re: /tb\.querySelectorAll\('\.chip'\)\.forEach\(c=>c\.onclick=\(\)=>\{[^}]*curFilter=/, mo: false, vi: 'Nút lọc đè lên nút chọn tiểu kho — bấm khu khác mà số vẫn vào khu đầu (sửa 23/10, bản 2310-01)' },
  { re: /if\(isPrivileged\(\)\)\{\s*\n\s*const bDel=el\('button','btn btn-ghost btn-sm','🗑 Xóa tồn đầu kỳ'\)/, mo: false, vi: 'Nút Xoá tồn đầu kỳ hiện cho kế toán — Khoa chốt chỉ admin (sửa 23/10, bản 2310-01)' },
  { re: /if\(!diff\.length\)\{toast\('Chưa thay đổi gì so với phiếu/, mo: false, canTruoc: "kieu:'ghichu',tu:vg(a)", vi: 'Đếm bổ sung chỉ sửa ngày/ghi chú bị báo "chưa thay đổi" (sửa 23/10, bản 2310-01)' },
  { re: /if\(!date\)date=ngayMacDinh;/, mo: false, vi: 'Excel nhập kho để trống ngày: lặng lẽ lấy ngày trên màn, nạp lại hôm sau nhân đôi (sửa 23/10, bản 2310-01)' },
  { re: /outbox=outbox\.filter\(x=>xong\.indexOf\(x\.id\)<0/, mo: false, vi: 'Hàng đợi dọn theo id: bản mới lưu trong lúc tự gửi bị xoá mất (sửa 23/10, bản 2310-03)' },
  { re: /outboxThem\(\{loai:'dc',id,row,base/, mo: false, vi: 'Phiếu ĐC lập lúc mất mạng không giữ giờ lập — hàng dư ghi sổ sang kỳ sau (sửa 23/10, bản 2310-03)' },
  { re: /if\(!c&&d\.khongNgay&&d\.soPhieu&&plant\)/, mo: false, vi: 'Nạp lại Excel nhập kho sau khi điền ngày thật bị tính hai lần (sửa 23/10, bản 2310-03)' },
  { re: /outboxCount\(\)\)await outboxFlush\(\);\s*\n\s*else if\(typeof navigator/, mo: false, vi: 'Hàng đợi chỉ còn mục bị từ chối làm app kẹt \"Mất mạng\" (sửa 23/10, bản 2310-04)' },
  { re: /renderList\(\);updRead\(\);vePick\(\);setMode\('tay'\);/, mo: false, vi: 'Nhận hàng: mạng đổi trạng thái xoá ô Ngày / Số phiếu đang gõ (sửa 23/10, bản 2310-04)' },
  { re: /phải đếm lại tuần này\.'\)\)return;\s*\n\s*const r=await dbDel\('weekly_counts'/, mo: false, vi: 'Xoá bản kiểm tuần đang chờ gửi thì nó quay lại (sửa 23/10, bản 2310-04)' },
  { re: /r\.code===d\.code&&soCua\(r\.note\)===sp\);/, mo: false, vi: 'Excel nhập kho: dòng có ngày khớp nhầm dòng cũ cùng số phiếu ngày khác -> dời ngày, mất hàng (sửa 23/10, bản 2310-05)' },
  { re: /Date\.UTC\(1899,11,30\)\+Math\.round\(n\)\*86400000/, mo: false, vi: 'Ngày Excel có giờ chiều bị nhảy sang hôm sau (sửa 23/10, bản 2310-06)' },
  { re: /\/Math\.max\(1,total\)\)\*100\*8\)/, mo: false, vi: 'Thanh tiến độ đếm báo đầy khi mới đếm 1/8 số mã (sửa 23/10, bản 2310-06)' },
  { re: /sb\.from\('submissions'\)\.delete\(\)\.eq\('id',s\.id\)\.then\(/, mo: false, vi: 'Từ chối biên bản báo bếp trước khi máy chủ xoá xong (sửa 23/10, bản 2310-06)' },
  { re: /ctxBar\(b,ctx,\{period:true,plants:mine\},\(\)=>\{chosen=null;nkMo=\{\};vePick\(\);renderList\(\);updRead\(\);\}\);/, mo: false, vi: 'Đổi kho khi đang xem trước Excel / ảnh: bảng vẫn còn, lưu sang kho mới (sửa 23/10, bản 2310-06)' },
  { re: /some\(c=>c\.includes\('mã'\)\|\|c\.includes\('mahang'\)/, mo: false, vi: 'Không nhận tiêu đề \"Mã vật tư\" / \"Mã VT\" -> lấy nhầm cột tên làm mã (sửa 23/10, bản 2310-06)' },
  { re: /RegExp\(\"\^Gộp \(\[\\d/, mo: false, vi: 'Mẫu dịch \"Gộp N dòng trùng mã\" mất dấu \\ nên không bao giờ khớp (sửa 23/10, bản 2310-06)' },
  { re: /toast\('✓ Đã tạo '\+list\.length\+' phiếu điều chuyển'\)/, mo: false, vi: 'Nạp Excel điều chuyển báo đã tạo dù máy chủ từ chối ghi sổ (sửa 24/10, bản 2410-01)' },
  { re: /a\.download='MaChuaKhaiBao\.xls'/, mo: false, vi: 'Mẫu mã chưa khai báo xuất HTML đuôi .xls — Excel lưu thành trang web, nạp lại không có dòng nào (sửa 24/10, bản 2410-03)' },
  { re: /if\(m\)\{m\.name=name;if\(uom\)m\.uom=uom;\}else\{const nm=\{code:x\.code,name,uom\}/, mo: false, vi: 'Khai tên mã đổi trên máy trước khi máy chủ nhận — báo đã khai mà tải lại mất (sửa 24/10, bản 2410-03)' },
  { re: /if\(_loiTai\.length\)\{\s*console\.warn\([^;]*\);\s*if\(_loiTai\.some\(x=>laLoiMang\(x\.e\)\)\)datMang\(false\);\s*\}else if\(!mangOK\)datMang\(true\);/, mo: false, vi: 'Một bảng thiếu / bị chặn quyền làm app không tự bỏ \"Mất mạng\" (sửa 24/10, bản 2410-01)' },
  { re: /date:iDate\.value,period:perSel\.value/, mo: false, vi: 'Nhập kho gõ tay / quét ảnh lưu kỳ theo chip kỳ, không theo ngày nhập — hàng sang kỳ khác, lọt khoá kỳ (sửa 26/10, bản 2610-13)' },
  { re: /const \{data,error\}=await sb\.from\('transfers'\)\.insert\(row\)\.select\(\);/, mo: false, vi: 'Duyệt điều chuyển ghi sổ từng mã một — rớt mạng giữa chừng sổ thiếu dòng, phiếu kẹt (sửa 26/10, bản 2610-13)' },
  { re: /sb\.from\('transfers'\)\.select\('\*'\)\.order\('created_at',\{ascending:false\}\),/, mo: false, vi: 'Tải sổ điều chuyển không phân trang — quá 1.000 dòng là mất dòng cũ (sửa 26/10, bản 2610-13)' },
  { re: /q\.order\(orderCol,\{ascending:false\}\)\.order\('id'/, mo: false, vi: 'Phân trang tải dữ liệu theo thứ tự mới trước — dòng mới chen vào làm lặp dòng (sửa 26/10, bản 2610-13)' },
  { re: /const prev=openingStock\[key\]\?\{items:\{\.\.\.openingStock\[key\]\.items\}/, mo: false, vi: 'Duyệt biên bản lấy mốc đầu kỳ = tồn đầu kỳ hiện hành — duyệt khác thứ tự kỳ là sai mốc (sửa 26/10, bản 2610-13)' },
  { re: /if\(await daLenMayChu\(it\.sub\.id\)\)/, mo: false, vi: 'Hàng đợi chỉ so mã phiếu kiểm kê, không so nội dung — mất số đếm / mất phần sửa (sửa 26/10, bản 2610-13)' },
  { re: /trReqs\.forEach\(r=>\{\(groups\[dcSig\(r\)\]=/, mo: false, vi: 'Dọn phiếu trùng gom mọi ngày + phiếu Từ chối — xoá nhầm phiếu hợp lệ (sửa 26/10, bản 2610-13)' },
  { re: /var diem = \{\}, thang = \{\}, tu = ''/, mo: false, vi: 'File POS cộng cả giao dịch ngoài kỳ 26->25 vào kỳ — đếm hai lần (sửa 26/10, bản 2610-13)' },
  { re: /const viec=\[\];ds\.forEach\(d=>d\.t\.theoKho\.forEach\(x=>viec\.push\(\{d,x\}\)\)\);/, mo: false, vi: 'Hai điểm POS cùng một kho: điểm sau đè hàng sử dụng của điểm trước (sửa 26/10, bản 2610-13)' },
  { re: /shifts\.unshift\(rec\);log\('Bàn giao ca',[^\n]*\n\s*dbIns\('shifts'/, mo: false, vi: 'Bàn giao ca báo đã lưu + xoá số trước khi máy chủ nhận (sửa 26/10, bản 2610-13)' },
  { re: /countLists\[plant\+'\|'\+sloc\+'\|'\+period\]=\{items,by:session\.name,at:now\(\)\};\s*\n\s*dbUpsertCountList/, mo: false, vi: 'Mở kỳ báo thành công trước khi máy chủ nhận danh sách (sửa 26/10, bản 2610-13)' },
  { re: /\(m\?'':' \[mã chờ khai báo\]'\)\)\.trim\(\)/, mo: false, vi: 'Quét ảnh mã mới bỏ mất tên đọc trên phiếu — kế toán phải gõ lại tên lúc duyệt (sửa 27/10, bản 2710-01)' },  // ---- Rà soát bảo mật + vận hành 25–26/11/2026 (tep: soát file khác index.html) ----
  { re: /model:'claude-sonnet-5',/, mo: false, vi: 'Báo cáo AI gọi model Claude không tồn tại (claude-sonnet-5) — sửa 26/11, bản 2611-01' },
  { re: /sb\.from\('opening_stock'\)\.select\('\*'\),/, mo: false, vi: 'Tồn đầu kỳ đọc một lần, cắt ở 1.000 dòng (sửa 26/11, bản 2611-01)' },
  { re: /const td=cheLoi\(thongDiep,300\);if\(!td\)return;/, mo: false, canTruoc: 'LOI_KHONG_GHI.test(td)', vi: 'Sổ lỗi ghi cả hộp chặn đúng luật / "Script error." — bot báo nhiễu (sửa 26/11, bản 2611-02)' },
  { re: /@keyframes lcEdge\{0%\{left:/, mo: false, vi: 'Màn PIN/đăng nhập: vệt sáng chạy bằng left — giật trên PC (sửa 25/11, bản 2511-04)' },
  { re: /\.lc-edge::after\{/, mo: false, canTruoc: 'pin-tinh', vi: 'Màn PIN không dừng hiệu ứng nền — giật khi rê chuột trên PC (sửa 25/11, bản 2511-04)' },
  { tep: 'lib/web-push.js', re: /async function sendOne/, mo: false, canTruoc: 'laDiaChiPush(s.endpoint)', vi: 'Cổng thông báo gửi tới địa chỉ bất kỳ client đưa lên (sửa 26/11, bản 2611-01)' },
  { tep: 'api/nhac-dc.js', re: /if \(bi && !dungBi\)/, mo: false, vi: 'Cổng nhắc duyệt mở cho mọi người khi thiếu CRON_SECRET (sửa 25/11, bản 2511-05)' },
  { tep: 'api/ocr.js', re: /const xuLy = async/, mo: false, canTruoc: 'phienMoPin(req)', vi: 'Cổng quét ảnh không kiểm đăng nhập (sửa 25/11, bản 2511-05; từ 1412-31 là phienMoPin)' },
  { tep: 'api/het-han-dc.js', re: /x-forwarded-host|req\.headers\.host/, mo: false, vi: 'Hàm máy chủ dựng địa chỉ gọi nội bộ từ header Host (sửa 25/11, bản 2511-02)' },
  { tep: 'api/nhac-dc.js', re: /x-forwarded-host|req\.headers\.host/, mo: false, vi: 'Hàm máy chủ dựng địa chỉ gọi nội bộ từ header Host (sửa 25/11, bản 2511-02)' },
  { tep: 'api/nhap-kho-sap.js', re: /for \(const u of capNhat\)/, mo: false, vi: 'Cổng SAP cập nhật lần lượt từng dòng — dễ quá 60 giây (sửa 26/11, bản 2611-01)' },
  { tep: 'api/mo-ky-kiem-ke.js', re: /for \(const x of khos\)/, mo: false, vi: 'Cổng mở kỳ xử lý lần lượt từng kho — quá 60 giây khi mở cả công ty (sửa 25/11, bản 2511-04)' },
  { tep: 'api/mo-ky-kiem-ke.js', re: /Kỳ này đã duyệt biên bản kiểm kê/, mo: false, canTruoc: 'khoDong.has(k)', vi: 'Cổng mở kỳ nhận cả kho đang đóng (sửa 25/11)' },
  // ---- Thẩm định E2E 18/12/2026 (bản 1812-03) ----
  { re: /const \{data\}=await sb\.from\('profiles'\)\.select\('\*'\)\.eq\('id',user\.id\)\.maybeSingle\(\);prof=data;/, mo: false, vi: 'Đăng nhập đọc hồ sơ bỏ qua lỗi máy chủ — máy bản cũ bị đẩy ra màn CHỜ DUYỆT (sửa 18/12, bản 1812-03)' },
  { re: /function importOpeningT6/, mo: false, canTruoc: "c.includes('closingstock')", vi: 'Nạp file chốt tồn / tồn đầu kỳ SAP không nhận cột Closing Stock (sửa 18/12, bản 1812-03)' },
  { re: /async function approveClosing\(cl,cb,tuDong\)/, mo: false, canTruoc: '_csDangDuyet', vi: 'Duyệt chốt tồn bấm lặp báo lỗi "chưa được phép duyệt" sai sự thật (sửa 18/12, bản 1812-03)' },
  { tep: 'api/ocr.js', re: /const T0 = Date\.now\(\), NGAN_SACH/, mo: false, vi: 'Quét ảnh đếm giờ sau khâu kiểm phiên — tổng vượt 60s của Vercel (sửa 18/12, bản 1812-03)' },
  { tep: 'api/push-send.js', re: /Array\.isArray\(b\.subs\)/, mo: false, canTruoc: "vai !== 'admin'", vi: 'Cổng thông báo đẩy cho mọi tài khoản gửi danh sách máy tuỳ ý — bắn thông báo giả tới cả công ty (sửa 18/12, bản 1812-04)' },
  { re: /async function pushToWh[\s\S]{0,800}?from\('push_subs'\)/, mo: false, vi: 'App tự đọc push_subs rồi gửi danh sách máy — phải để máy chủ tra theo kho (sửa 18/12, bản 1812-04)' },
  { re: /if\(it\.loai==='sua'\)\{/, mo: false, canTruoc: 'it.nGoc!=null&&it.goc', vi: 'Bản bổ sung chờ gửi (mất mạng) ghi đè phần bổ sung máy khác vừa lưu (sửa 18/12, bản 1812-04)' },
  { re: /function vcDi\(tab,hub,tabDash\)\{/, mo: false, canTruoc: 'b.scrollTop=0', vi: 'Mở màn mới trên điện thoại rơi giữa trang — phần cuộn là body, window.scrollTo không ăn (sửa 22/12, bản 2212-01)' },
  { re: /"Tất cả":"Everyone"/, mo: false, vi: 'Bản tiếng Anh dịch nút lọc "Tất cả" thành "Everyone" (sửa 22/12, bản 2212-01)' },
  { re: /type='number'[^\n]{0,60}step='any'|type="number" step="any"/, mo: false, vi: 'Ô số lượng type=number nuốt dấu phẩy: 12,5 thành 125 — dùng oSo() / data-so (sửa 22/12, bản 2212-01)' },
  { re: /(?:receipts\.unshift|rcThem)\(rec\);learnMaterials[^\n]*\n(?:[^\n]*\n){0,7}\s*dbIns\('receipts'/, mo: false, vi: 'Nhận hàng từ kho tổng báo "Đã thêm" và xoá số trước khi máy chủ nhận (sửa 22/12, bản 2212-01)' },
  { re: /\.type='number'|<input[^>\n]*type=\"number\"/, mo: false, vi: 'Ô số type=number làm mất số gõ kiểu 12.500.000 — ô tiền dùng oTien(), ô số lượng dùng oSo() (sửa 22/12, bản 2212-02)' },
  { re: /async function ttTai\(\)\{/, mo: false, canTruoc: 'if(!_tt.sua)', vi: 'Thẻ trích trước tải lại từ agent đè mất số vé đang gõ (sửa 22/12, bản 2212-02)' },
  { re: /errBox\([^\n]{0,60}\[\([a-z.]*(?:&&[a-z_.]*)?loi\)\|\||errBox\([^\n]{0,200}dd\.slice\(0,6\)\.map\(d=>d\.ten/, mo: false, vi: 'Hộp báo nhét thẳng tên hàng / câu lỗi của agent vào HTML — tên có dấu < làm vỡ hộp, phải escHtml (sửa 22/12, bản 2212-02)' },
  { re: /const LOI_KHONG_GHI=(?![^\n]*Còn dòng ghi dở)/, mo: false, vi: 'Hộp nhắc đúng luật (còn dòng ghi dở, chưa nạp file 0đ…) bị ghi thành lỗi app (sửa 22/12, bản 2212-02)' },
  { re: /chua=can\.filter\(d=>!d\.nhan\)/, mo: false, vi: 'Dòng trả bộ phận đã giải trình lại vẫn tính là đã kết luận — chốt được với nhãn cũ (sửa 22/12, bản 2212-02)' },
  { re: /filter\(x=>x\.k==='dc_di'&&/, mo: false, vi: 'Điều chuyển theo giải trình của dòng dư lấy sai ngày (đọc nhầm mã kho thành ngày) (sửa 22/12, bản 2212-02)' },
  { re: /p\.tt==='Đã duyệt'&&!p\.huy\)\.slice\(0,12\)/, mo: false, vi: 'Gợi ý phiếu chuyển chỉ xét 12 phiếu — phiếu đã vào sổ bị gợi là sổ chưa có (sửa 22/12, bản 2212-02)' },
  { re: /doiGT\('cot',se\.value\);F\.veTong\(\)/, mo: false, vi: 'Ô số đúng của cột Điều chuyển không gõ được số âm trên iPhone (sửa 22/12, bản 2212-02)' },
  { re: /window\.scrollTo=function\(\)\{/, mo: false, canTruoc: 'if(a.top===0)b.scrollTo(a)', vi: 'Nút Lên đầu trang bấm không chạy — phần cuộn là body (sửa 22/12, bản 2212-02)' },
  { re: /c\.onclick=\(\)=>\{ta\.value=g;/, mo: false, vi: 'Nút gợi ý phương án xoá mất chữ bộ phận đang gõ (sửa 22/12, bản 2212-02)' },
  { re: /receipts\.unshift\((?:rec\)|Object\.assign\(rec,)/, mo: false, vi: 'Dòng nhập kho hiện hai lần khi đồng bộ nền về trước — thêm qua rcThem() (sửa 22/12, bản 2212-02)' },
  { re: /async function clGuiKT/, mo: false, canTruoc: 'can.filter(gtBiTra)', vi: 'Hộp hỏi gửi giải trình gọi nhầm dòng bị trả lại là dòng chưa giải trình (sửa 22/12, bản 2212-02)' },
  { re: /let shiftEntry=null;/, mo: false, canTruoc: 'function caGiu()', vi: 'Bàn giao ca báo "Đã tự lưu" mà số chỉ nằm trong RAM — thoát app là mất (sửa 22/12, bản 2212-02)' },
  { re: /\(\?<[=!]/, mo: false, vi: 'Biểu thức lookbehind làm trắng app trên iPhone iOS dưới 16.4 — Node không bắt được (chặn 22/12, bản 2212-03)' },
  { re: /if\(d\.pl\|\|!x\.phan_loai/, mo: false, vi: 'Áp đề xuất cho dòng bộ phận giải trình lại vẫn giữ phân loại / điều chuyển cũ (sửa 22/12, bản 2212-03)' },
  { re: /xll\.push\(\{id:'XL-'\+ky/, mo: false, vi: 'Bước 7 giao cả phần lệch cũ cho bộ phận xử lý (sửa 26/12, bản 2612-03)' },
  { re: /ngoai:\(skNgoaiChot\([^\n]*\|\|\[\]\)\.length/, mo: false, vi: 'Bước 5 đọc bảng khớp SAP hỏng mà ghi "0 mã ngoài bản chốt", Bước 6 không cảnh báo (sửa 26/12, bản 2612-03)' },
  { re: /soGiongNhau\(y\.items,x\.items\)\)\{await dbDel\(/, mo: false, vi: 'Chuyển kỳ phiếu không xem kết quả xoá, báo sai chuyện đã xảy ra (sửa 26/12, bản 2612-03)' },
  { re: /const ky=curPeriod\(\),dk=tonDauKy\(p,s,ky\)|tonDauKy\(P\.plant,P\.sloc,curPeriod\(\)\)/, mo: false, vi: 'Đếm đột xuất lấy mốc tồn đầu theo ngày 26 chứ không theo kỳ kho đang làm (sửa 26/12, bản 2612-03)' },
  { re: /function skBangKho\(k,o\)\{\s*if\(!o\.kp\)return null/, mo: false, vi: 'Bảng khớp SAP đọc hỏng mà màn thẩm định im lặng ẩn đi (sửa 26/12, bản 2612-03)' },
  { tep: 'api/mo-ky-kiem-ke.js', re: /kho_dong\?[^\n]*catch\(\(\) => \[\]\)/, mo: false, vi: 'Tổng kết mở kỳ coi như không có kho đóng khi đọc hỏng danh sách (sửa 26/12, bản 2612-03)' },
  { tep: 'vercel.json', re: /"crons"/, mo: false, canTruoc: 'X-Content-Type-Options', vi: 'Thiếu header bảo vệ nosniff / X-Frame-Options (sửa 26/11, bản 2611-01)' },
];
function kiemTaiPhat() {
  for (const m of MAU) {
    let ND = HTML;
    if (m.tep) { try { ND = fs.readFileSync(path.join(ROOT, m.tep), 'utf8'); } catch (e) { ghi('Lỗi đã biết', 'vang', 'Không đọc được ' + m.tep + ' để soát: ' + m.vi); continue; } }
    const co = m.re.test(ND) && !(m.canTruoc && ND.includes(m.canTruoc));
    if (co) ghi('Lỗi đã biết', m.mo ? 'vang' : 'do', (m.mo ? 'Chưa sửa: ' : 'TÁI PHÁT: ') + m.vi);
    else if (m.mo) ghi('Lỗi đã biết', 'ok', 'Đã hết: ' + m.vi + ' — có thể chuyển mẫu này sang "đã sửa"');
  }
}

/* Nhập phiếu giấy (28/12/2026, bản 2812-08): đường dự phòng CHỈ admin, máy chủ chặn vai, và chỉ ghi sổ qua approveTransferReq — thêm đường ghi riêng là một lần chuyển vào sổ hai lần. */
function kiemPhieuGiay() {
  const loi = [], khuc = (HTML.match(/\/\* NHẬP PHIẾU GIẤY[\s\S]*?(?=\/\* NHẬP KHO CỦA BỘ PHẬN)/) || [''])[0];
  const ham = ten => (khuc.match(new RegExp('function ' + ten + '\\([\\s\\S]*?\\n(?=(?:async )?function |let |const |/\\*)')) || [''])[0];
  if (!khuc) loi.push('không tìm thấy khối mã nhập phiếu giấy');
  if (!/session&&session\.role==='admin'&&\{k:'giay'/.test(HTML)) loi.push('thẻ hiện cho vai khác admin');
  for (const h of ['renderPhieuGiay', 'pgGhi']) if (!/session\.role!=='admin'/.test(ham(h))) loi.push(h + ' không chặn vai khác admin');
  if (!/approveTransferReq\(/.test(ham('pgGhi')) || /from\('transfers'\)/.test(khuc)) loi.push('ghi sổ không qua approveTransferReq');
  if (!/phiếu giấy số %/.test(ham('pgGhi'))) loi.push('không kiểm trùng số phiếu giấy trên máy chủ');
  if (/getDocument\(/.test(khuc) && !/isEvalSupported:false/.test(khuc)) loi.push('đọc PDF chưa tắt eval (CVE-2024-4367)');
  let api = ''; try { api = fs.readFileSync(path.join(ROOT, 'api/ocr.js'), 'utf8'); } catch (e) { /* báo ở dưới */ }
  if (!/vaiCua\([^)]*\)\)?\s*!==\s*'admin'/.test(api)) loi.push('api/ocr.js không chặn vai khác admin khi đọc phiếu giấy');
  if (loi.length) ghi('Lỗi đã biết', 'do', 'Nhập phiếu giấy: ' + loi.join('; '));
}

/* Duyệt nhiều phiếu, PIN một lần (Khoa 29/12/2026, bản 2912-01): hai màn duyệt dùng chung kkBoChon, và lô phiếu ký bằng MỘT lần gọi kyBienBan. */
function kiemDuyetLoat() {
  const loi = [], ham = ten => (HTML.match(new RegExp('\\n(?:async )?function ' + ten + '\\([\\s\\S]*?\\n\\}')) || [''])[0], loat = ham('kkDuyetLoat');
  for (const m of ['kkDashList', 'renderTonghop']) if (!/kkBoChon\(/.test(ham(m))) loi.push('màn ' + m + ' không có ô tick duyệt nhiều phiếu');
  if ((loat.match(/kyBienBan\(/g) || []).length !== 1 || !/kyBienBan\(can,'kt'\)/.test(loat) || loat.indexOf('kyBienBan(') > loat.indexOf('for(const s of arr)')) loi.push('lô phiếu không ký chung một lần, mỗi phiếu lại hỏi PIN');
  for (const h of ['kyBienBan', 'kySoPhieu']) if (!/if\(_veKy\)/.test(ham(h)) || !/if\(j\.veKy\)_veKy=j\.veKy/.test(ham(h))) loi.push(h + ' không giữ vé ký, lần ký sau lại hỏi PIN');
  if (loi.length) ghi('Lỗi đã biết', 'do', 'Duyệt nhiều phiếu, PIN một lần: ' + loi.join('; '));
}

/* Nhãn lý do giải trình (GT_LY trong app) phải khớp từng chữ với NHAN_CAU của agent đề xuất — lệch là agent âm thầm đoán theo chữ. */
function kiemNhanGiaiTrinh() {
  const tep = path.join(ROOT, '..', '..', 'agent-chenh-lech', 'de_xuat.py');
  if (!fs.existsSync(tep)) return;   // chạy trên GitHub: không có máy anh Khoa
  const py = fs.readFileSync(tep, 'utf8'), kh = (py.match(/NHAN_CAU = \{([\s\S]*?)\n\}/) || [])[1] || '';
  const ag = new Map([...kh.matchAll(/'([^']+)': '([a-z_]+)'/g)].map(m => [m[2], m[1]]));
  const kl = (HTML.match(/const GT_LY=\[([\s\S]*?)\n\];/) || [])[1] || '';
  const ap = new Map([...kl.matchAll(/\{k:'([a-z_]+)',h:[^,]+,t:'([^']+)'/g)].map(m => [m[1], m[2]]));
  const lech = [...new Set([...ag.keys(), ...ap.keys()])].filter(k => ag.get(k) !== ap.get(k));
  if (!ap.size || !ag.size) ghi('Lỗi đã biết', 'do', 'Không đọc được nhãn lý do giải trình để so app với agent đề xuất');
  else if (lech.length) ghi('Lỗi đã biết', 'do', 'Nhãn lý do giải trình lệch giữa app (GT_LY) và agent (NHAN_CAU): ' + lech.join(', '));
}

/* Bộ xét giải trình tức thì (clXet, 22/12/2026) chạy thật trên các ca mẫu — đổi luật là phải đổi có chủ ý ở đây.
   Đã so khớp 13.384 ca với agent de_xuat.py trước khi thay. */
/* Sai số kiểm kê được Khoa châm chước (31/12/2026): sửa phiếu kiểm kê + tồn đầu kỳ sau, xuất bán giữ nguyên, ký lại được mà không phải duyệt lại */
async function kiemChinhKiemKe() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [], P = (t, ok) => { if (!ok) sai.push(t); }, g = (a, b) => Math.abs((a || 0) - b) < 1e-6;
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({});
    vm.runInContext(['function _kdau(', 'function xKd(', 'function xBiaTuoi(', 'const _rd=', 'const CS_0D=', 'const _X_11=', 'const _X_CP=', 'function xMot(', 'function csCP(', 'function csPhan(', 'function csL0(', 'function csXuCu(', 'function csTinhDong(', 'function csTinh(', 'const PL_KK=', 'function kkKyCu(', 'function kkChinhGT(', 'function kkCoGT(', 'function kkGhiChinh(', 'function kkTinhChinh(', 'function kkTVDong(', 'function clKKSai('].map(lay).join('\n')
      + ';function fmtSL(x){return String(x)};globalThis.F={csTinh,kkChinhGT,kkGhiChinh,kkTinhChinh,clKKSai,kkKyCu};', X);
    const F = X.F, k = { plant: '1', sloc: '2' }, m = (code, cl, o) => Object.assign({ code, ten: 'M' + code, dvt: 'GOI', nhom: '', laNhom: false, td: 750, nhap: 4800, dc: 0, h0: 0, xb: 4050, kk: 1500 + cl, cl, clT: cl, treo: 0, nhan: 'Chấp nhận', pl: 'kiem_ke' }, o || {});
    const a = m('9', 2400, { dcZ55: [{ code: '9', cu: 3900, moi: 1500, sl: -2400 }] }), r = F.csTinh(k, [a])[0];
    P('Bước 4: chỉnh kiểm kê mà xuất bán vẫn đổi', g(r.xb, 4050) && g(r.kk, 1500) && g(r.cl, 0) && r.ok && r.loai === 'kk');
    const r2 = F.csTinh(k, [m('9', 2400, { dcZ55: [{ code: '9', cu: 3900, moi: 1900, sl: -2000 }] })])[0]; P('Bước 4: chỉnh một phần', g(r2.kk, 1900) && g(r2.xb, 3650) && g(r2.cl, 0) && r2.loai === 'kk+xb');
    const r3 = F.csTinh(k, [m('9', 2400, { nhan: 'Trả BP – giải trình lại', pl: '' })])[0]; P('trả lại: giữ chênh lệch', g(r3.cl, 2400) && g(r3.kk, 3900));
    const x = { id: 'KK', items: { 9: 3900, 8: 5 }, edits: [] }, t1 = F.kkTinhChinh(x, 'D9', [a], a.dcZ55);
    P('chỉnh phiếu sai số', t1.items && g(t1.items[9], 1500) && g(t1.items[8], 5) && t1.changes.length === 1 && t1.changes[0].from === 3900);
    const y = { id: 'KK', items: t1.items, edits: [{ kieu: 'gt', gt: 'D9', at: '12:00 31/12/2026', goc: t1.goc, changes: t1.changes }] };
    P('lưu lại lần hai trừ chồng', F.kkTinhChinh(y, 'D9', [a], a.dcZ55).changes.length === 0);
    P('đổi số lần hai phải tính từ số đếm gốc', g(F.kkTinhChinh(y, 'D9', [a], [{ code: '9', sl: -2000 }]).items[9], 1900));
    P('bỏ chấp nhận thì về số cũ', g(F.kkTinhChinh(y, 'D9', [a], null).items[9], 3900));
    P('biên bản thiếu ghi chú đính chính', /KT chấp nhận giải trình 31\/12\/2026, số cũ 3900/.test(F.kkGhiChinh(y, '9')) && F.kkGhiChinh(y, '8') === '');
    P('phiếu khác bảng (chia lại theo nhóm) mà vẫn sửa', !!F.kkTinhChinh({ id: 'KK', items: { 9: 191 }, edits: [] }, 'D9', [a], a.dcZ55).ly);
    P('nhận số chỉnh làm lệch không nhỏ đi / chặn số lệch lại chút ít', !F.clKKSai(a, null, [{ code: '9', cu: 3900, moi: 1400, sl: -2500 }]) && !!F.clKKSai(a, null, [{ code: '9', cu: 3900, moi: 4000, sl: 100 }]) && !F.clKKSai(a, null, a.dcZ55));
    // 4 dòng Khoa chấp nhận 31/12/2026: chỉnh xong lệch chút ít thì tự cân vào xuất bán, hết lệch
    [[3.5, 14.95, 17.1, 7.1, 1.1, 5.75, 17.35], [12.6, 7, 7.555556, 4.5, 10, -7.544, 9.6], [4.6, 2, 1.72, 1.8, 3.6, -3.08, 3], [4, 0, 0, 10, 0, 6, 4]].forEach(([td, nhap, xb, kk, moi, cl, xb1]) => {
      const sl = Math.round((moi - kk) * 1000) / 1000, z4 = F.csTinh({ plant: '2118', sloc: '2000' }, [{ code: '7', ten: 'x', dvt: 'KG', td, nhap, dc: 0, h0: 0, xb, kk, cl, nhan: 'Chấp nhận', pl: 'kiem_ke', dcZ55: [{ code: '7', cu: kk, moi, sl }] }])[0];
      P('chỉnh kiểm kê còn lệch chút mà không cân về 0 (' + kk + ' → ' + moi + ')', z4.cl === 0 && z4.ok && g(z4.kk, moi) && Math.abs(z4.xb - xb1) < 0.002);
    });
    // 3112-06: chỉnh số theo giải trình thì không ai phải ký lại; chữ ký hiện ra là chữ ký cũ, đối chiếu với đúng số lúc ký
    const z = { id: 'KK', status: 'Đã duyệt', items: { 9: 1500, 8: 2 }, chuKy: { kt: { ten: 'moi' } }, edits: [{ by: 'bp', changes: [{ code: '8', from: 1, to: 5 }] },
      { kieu: 'gt', gt: 'D9', goc: { 9: 3900 }, kyCu: { bp: { ten: 'B' }, kt: { ten: 'K' } }, changes: [{ code: '9', from: 3900, to: 1500 }] }, { kieu: 'gt', gt: 'D8', goc: { 8: 5 }, changes: [{ code: '8', from: 5, to: 2 }] }] };
    const kc = F.kkKyCu(z, 'bp');
    P('mất chữ ký cũ sau khi chỉnh số', kc && kc.sg.ten === 'B' && g(kc.s.items[9], 3900) && g(kc.s.items[8], 5) && g(z.items[9], 1500));
    P('đã có chữ ký mới mà vẫn lấy chữ ký cũ', F.kkKyCu(z, 'kt') === null);
    P('phiếu chưa duyệt / không chỉnh gì mà hiện chữ ký cũ', F.kkKyCu(Object.assign({}, z, { status: 'Chờ duyệt' }), 'bp') === null && F.kkKyCu({ status: 'Đã duyệt', items: {}, edits: [{ by: 'x' }] }, 'bp') === null);
    P('còn bắt ký lại phiếu đã chỉnh', !/kkCanKyLai|data-kylai|dataset\.kylai|Nhờ bộ phận ký lại biên bản kiểm kê/.test(src));
  } catch (e) { sai.push(String(e.message || e)); }
  if (sai.length) ghi('Số liệu', 'do', 'Chỉnh số kiểm kê theo giải trình sai', sai.join(' · ')); else ghi('Số liệu', 'ok', 'chỉnh số kiểm kê theo giải trình');
}

/* Hàng chi phí dư (Khoa 02/01/2027): không xuất bán, không nhập hàng thừa, không đòi đền; theo dõi và báo số dư lúc chốt tồn. Hàng 1:1 dư vẫn để nhập hàng thừa */
function kiemDuChiPhi() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [], P = (t, ok) => { if (!ok) sai.push(t); }, g = (a, b) => Math.abs((a || 0) - b) < 1e-6;
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({});
    vm.runInContext(['function _kdau(', 'function xKd(', 'function xBiaTuoi(', 'const _rd=', 'const CS_0D=', 'const _X_11=', 'const _X_CP=', 'function xMot(', 'function csCP(', 'function csPhan(', 'function csL0(', 'function csXuCu(', 'function csTinhDong(', 'function csTinh(', 'function csDem(', 'function ctTinh('].map(lay).join('\n')
      + ';const fmtSL=x=>String(x),ctNgoai=()=>false;globalThis.F={csTinh,csTinhDong,csDem,ctTinh};', X);
    const F = X.F, k = { plant: '1', sloc: '2' }, d = (ten, dvt, td, xb, kk, o) => Object.assign({ code: '9', ten, dvt, td, nhap: 0, dc: 0, h0: 0, xb, kk, cl: kk - (td - xb), nhan: 'Chấp nhận', pl: 'khac' }, o || {});
    const so7 = (r, kk) => F.ctTinh({ dong: [r] }, { 9: { ten: r.ten, dvt: r.dvt, cuoi: r.td + r.nhap + r.dc - r.h0 - r.xb } }, { kk: { 9: kk } }).ds[0];
    const a = F.csTinh(k, [d('Muỗng gỗ dùng một lần', 'CAI', 0, 5504, 3000)])[0], a7 = so7(a, 3000);
    P('hàng chi phí dư mà vẫn xuất bán', g(a.xb, 0) && g(a.cl, 3000) && a.loai === 'du');
    P('hàng chi phí dư bị đòi bộ phận xử lý lúc chốt tồn', a7 && a7.du === true && a7.chon === 'kt' && g(a7.lech, -3000));
    const b = F.csTinh(k, [d('Dĩa gỗ 16cm', 'CAI', 12650, 0, 16162, { code: '10082699' })])[0]; P('dư không có số bán', g(b.xb, 0) && g(b.cl, 3512) && b.loai === 'du' && F.csDem([b]).giu === 1);
    const c = F.csTinh(k, [d('Đường cát trắng', 'KG', 30, 58.885, 15)])[0]; P('dư ít hơn số bán thì giảm xuất bán cho khớp', g(c.xb, 15) && g(c.cl, 0) && c.loai === 'xb');
    const m = F.csTinh(k, [d('Nước ngọt 320ml Coca', 'LON', 10, 5, 20)])[0], m7 = so7(m, 20); P('hàng 1:1 dư bị coi là hàng chi phí', g(m.xb, 5) && g(m.cl, 15) && m.loai === 'am' && !m7.du && m7.chon === '');
    const l = F.csTinh(k, [d('Ly nhựa đáy bầu in logo 4 màu 500ml', 'CAI', 10853, 26, 10446, { h0: 683, cl: 302 })])[0]; P('ly 1:1 dư hơn số bán thì trừ tiếp hàng 0đ', g(l.xb, 0) && g(l.h0, 407) && g(l.cl, 0) && l.ok && l.loai === 'xb+h0');
    { const z = JSON.parse(JSON.stringify(l)); z.td = 10900; F.csTinhDong(z, '1|2'); P('áp số SAP lần nữa vẫn tính từ số gốc', g(z.h0, 454) && g(z.xb, 0) && g(z.cl, 0)); z.td = 10853; F.csTinhDong(z, '1|2'); P('SAP về số cũ thì ra lại đúng số', g(z.h0, 407)); z.td = 11200; F.csTinhDong(z, '1|2'); P('hết dư thì 0đ về số gốc', g(z.h0, 683) && g(z.xb, 71)); }
    const t = F.csTinh(k, [d('Muỗng gỗ dùng một lần', 'CAI', 100, 50, 10)])[0]; P('hàng chi phí thiếu vẫn vào xuất bán', g(t.xb, 90) && g(t.cl, 0) && t.loai === 'xb');
    const h = JSON.parse(JSON.stringify(a)); h.nhap = 3200; F.csTinhDong(h, '1|2'); P('SAP ghi thêm phiếu thì tính lại từ số gốc', g(h.xb, 200) && g(h.cl, 0) && h.loai === 'xb'); h.nhap = 0; F.csTinhDong(h, '1|2'); P('áp số SAP hai lần ra khác nhau', g(h.xb, 0) && g(h.cl, 3000) && h.loai === 'du');
    const q = F.csTinh(k, [d('Dĩa gỗ 16cm', 'CAI', 100, 0, 150, { nhan: 'Trả BP – giải trình lại' })])[0]; P('dòng chưa nhận thì giữ nguyên', q.loai === 'giu' && g(q.cl, 50));
    const gh = src.slice(src.indexOf('\nasync function ctGhi('), src.indexOf('const TRA_LS=')); P('chốt tồn không báo số dư cho kho', /Cảnh báo hàng dư/.test(gh) && /laDu\(x\)\?duTxt\(x\)/.test(gh));
  } catch (e) { sai.push(String(e.message || e)); }
  if (sai.length) ghi('Số liệu', 'do', 'Hàng chi phí dư xử sai luật', sai.join(' · ')); else ghi('Số liệu', 'ok', 'hàng chi phí dư: không xuất bán, theo dõi và báo số dư');
}

/* Chốt kết luận hàng loạt (Khoa 02/01/2027): kho còn dòng chưa kết luận không được lọt, dòng đã hết lệch không được chặn kho */
function kiemChotLoat() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({});
    vm.runInContext(['function _kdau(', 'function xKd(', 'const CL_NHAN_BS=', 'function clCanGT(', 'function clGiaThanh(', 'function clChiTreo(', 'function clChuaKL(', 'function clTuDong(', 'function clTomKL(', 'function clSSCua('].map(lay).join('\n') + ';var _clCache={},_clSS={ky:"k",t:1,m:{a:{n:1,chua:1}}};globalThis.F=clTomKL;globalThis.G=clSSCua;globalThis.S=m=>{_clSS.m=m;};', X);
    { const g = X.G({ id: 'b', period: 'k' }); if (!g || g.n !== 0 || g.chua !== 0) sai.push('kho khớp hết (không còn dòng lệch) không tick chốt được'); if (X.G({ id: 'a', period: 'k' }).chua !== 1) sai.push('kho còn dòng mà coi là khớp hết'); X.S(null); if (X.G({ id: 'b', period: 'k' })) sai.push('chưa đọc được máy chủ mà coi kho là khớp hết'); }
    const d = (nhan, cl, o) => Object.assign({ ten: 'Coca', nhan, cl, td: 1, gtT: 0, chotT: 0 }, o || {}), F = X.F;
    if (F([d('', -3)]).chua !== 1) sai.push('dòng còn lệch chưa kết luận mà coi là xong');
    if (F([d('Chấp nhận', -3, { gt: 'x', gtT: 2, chotT: 1 })]).chua !== 1) sai.push('kho vừa viết lại giải trình mà coi là xong');
    { const t = F([d('', 0), d('', 5, { ten: 'BNC_Bánh mì que' })]); if (t.chua !== 0 || t.tu !== 2) sai.push('dòng hết lệch / giá thành chặn kho'); }
    if (F([d('', 0, { laNhom: true, td: null })]).chua !== 1) sai.push('nhóm khác thước đo cộng ra 0 mà coi là xong');
    { const t = F([d('Trả BP – giải trình lại', 2), d('KT xử lý', 2)]); if (t.cho !== 1 || t.kt !== 1) sai.push('không đếm dòng chờ kho trả lời'); }
    const c = lay('async function clChotLoat('); if (!/await clTai\(/.test(c) || !/await clTuChot\(/.test(c) || !/await clChotGhi\(/.test(c) || !/t\.chua\+t\.tu/.test(c)) sai.push('chốt loạt không đọc lại máy chủ trước khi chốt');
  } catch (e) { sai.push(e.message); }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Chốt kết luận hàng loạt sai', sai.join(' · ')); else ghi('Lỗi đã biết', 'ok', 'chốt kết luận hàng loạt: chỉ chốt kho đã đủ kết luận');
}

/* Phần lệch chưa xử (cột khop, 25/12/2026): không bắt bộ phận giải trình, không lọt vào xuất bán, phiếu đã trừ riêng không dùng làm bằng chứng lần nữa */
function kiemPhanTreo() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({});
    vm.runInContext(['function _kdau(', 'function xKd(', 'function xBiaTuoi(', 'const _rd=', 'const CS_0D=', 'const _X_11=', 'const _X_CP=', 'function xMot(', 'function csCP(', 'function csPhan(', 'function csL0(', 'function csXuCu(', 'function csTinhDong(', 'function csTinh(', 'function csZBu(', 'function csApSap(', 'function _skTach(', 'function clChiTreo(', 'function clCanGT(', 'function ctTinh('].map(x => { try { return lay(x); } catch (e) { if (/csXuCu/.test(x)) return ''; throw e; } }).join('\n')
      + ';const fmtSL=x=>String(x),ctNgoai=()=>false;globalThis.F={csTinh,csApSap,_skTach,clChiTreo,clCanGT,ctTinh};', X);
    const F = X.F, k = { plant: '1', sloc: '2' }, g = (a, b) => Math.abs((a || 0) - b) < 1e-6, P = (t, ok) => { if (!ok) sai.push(t); };
    // tồn SAP 100, bán 40 → sổ 60; kiểm kê 20 → thiếu 40, trong đó 30 là lệch kỳ trước chưa xử
    const d = (cl, treo, ct, o) => Object.assign({ code: '1', ten: 'X', dvt: 'CAI', nhom: '', laNhom: false, td: 100, nhap: 0, dc: 0, h0: 0, xb: 40, kk: 60 + cl, nhan: 'Chấp nhận', pl: 'khac', kp: { treo, ct, muc: [] } }, F._skTach({ chenh_lech: cl, khop: { treo, ct } }), o || {});
    const a = d(-40, -30, { cu: -30 }), b = d(-30, -30, { cu: -30 }, { nhan: '' });
    P('tách số phải giải trình', g(a.cl, -10) && g(a.clT, -40)); P('dòng chỉ là lệch cũ vẫn bắt giải trình', F.clChiTreo(b) && F.clCanGT([a, b]).length === 1);
    const r = F.csTinh(k, [a])[0]; P('phần treo lọt vào xuất bán', g(r.xb, 50) && g(r.cl, -30) && g(r.tr, -30) && /treo/.test(r.loai));
    P('dòng chỉ là lệch cũ bị sửa số', (x => x.loai === 'treo' && g(x.xb, 40) && g(x.cl, -30))(F.csTinh(k, [b])[0]));
    const xu = F.csTinh(k, [d(-40, -30, { cu: -30 }, { kp: { ct: { cu: -30 }, xu: true } })])[0]; P('chọn xử luôn mà không vào xuất bán', g(xu.xb, 80) && g(xu.cl, 0) && !xu.tr);
    const cho = F.csTinh(k, [d(-40, -30, { cho: -30 }, { kp: { ct: { cho: -30 }, xu: true } })])[0]; P('phiếu chờ lên SAP lọt vào xuất bán', g(cho.xb, 50) && g(cho.tr, -30));
    const ap = dc => F.csApSap({ plant_code: '1', sloc_code: '2', dong: [r] }, { 1: { dau: 100, nhap: 0, cuoi: 100 + dc } }, true)[0];
    P('SAP ghi xong phần cũ mà vẫn treo hoặc đổi xuất bán', (x => g(x.xb, 50) && g(x.cl, 0) && !x.tr && !/treo/.test(x.loai))(ap(-30))); P('SAP không đổi mà số đổi', (x => g(x.xb, 50) && g(x.cl, -30) && x.loai === r.loai)(ap(0)));
    P('SAP ghi một phần thì treo không bớt đúng', g(ap(-12).tr, -18));
    /* TÁI PHÁT 26/12/2026 (2612-03): kế toán KHÔNG chấp nhận thì bộ phận chỉ chịu phần của kỳ này, không gánh cả lệch cũ */
    const DEN = 'Không chấp nhận – đền hàng', cu30 = { cu: -30 }, X7 = r => F.ctTinh({ dong: [r] }, { 1: { cuoi: r.td + r.nhap + r.dc - r.h0 - r.xb } }, { kk: { 1: 20 } }).ds[0] || {};
    const tc = F.csTinh(k, [d(-40, -30, cu30, { nhan: DEN })])[0], c7 = X7(tc);
    P('không chấp nhận, để treo: Bước 7 không tách phần lệch cũ', g(tc.xb, 40) && g(tc.cl, -40) && c7.chon === 'bp' && g(c7.lech, 40) && g(c7.treo, 30));
    const tx = F.csTinh(k, [d(-40, -30, cu30, { nhan: DEN, kp: { ct: cu30, xu: true } })])[0], x7 = X7(tx);
    P('không chấp nhận, xử luôn: lệch cũ chưa vào xuất bán', g(tx.xb, 70) && g(tx.cl, -10) && x7.chon === 'bp' && g(x7.lech, 10) && !x7.treo);
    const apx = q => F.csApSap({ plant_code: '1', sloc_code: '2', dong: [tx] }, { 1: { dau: 100, nhap: 0, cuoi: 100 + q } }, true)[0];
    P('không chấp nhận, xử luôn: áp số SAP trừ lệch cũ hai lần', [[0, 70], [-12, 58], [-30, 40]].every(([q, xb]) => g(apx(q).xb, xb) && g(apx(q).cl, -10)));
    P('áp lại số SAP ra số khác', g(F.csApSap({ plant_code: '1', sloc_code: '2', dong: [apx(-30)] }, { 1: { dau: 100, nhap: 0, cuoi: 100 } }, true)[0].xb, 70));
    const du = F.csTinh(k, [d(40, 45, { cu: 45 }, { nhan: DEN, xb: 40, td: 100, kp: { ct: { cu: 45 }, xu: true } })])[0]; P('xuất bán không đủ để trừ lệch cũ mà vẫn đổ sang bộ phận', g(du.xb, 40) && g(du.tr, 45) && !du.xu0);
    // họ hàng: hai mã, cả họ thiếu 40 trong đó 30 là lệch cũ
    const ho = F.ctTinh({ dong: [tc, Object.assign({}, tc, { code: '2', cl: 0, tr: 0, loai: 'khop' })] }, { 1: { cuoi: 60 }, 2: { cuoi: 5 } }, { kk: { 1: 20, 2: 5 }, nhom: { 1: ['Ly', 1, 'CAI'], 2: ['Ly', 1, 'CAI'] } }).ds[0] || {};
    P('họ hàng không tách phần lệch cũ', ho.chon === 'bp' && g(ho.lech, 40) && g(ho.treo, 30));
  } catch (e) { sai.push(e.message); }
  /* TÁI PHÁT 26/12/2026 (2612-03): chuông 17h đòi giải trình cả dòng chỉ là lệch cũ */
  const N = createRequire(import.meta.url)('../lib/nhac-giai-trinh.js').chiTreo;
  if (!N || !N({ chenh_lech: -30, khop: { treo: -30 } }) || N({ chenh_lech: -40, khop: { treo: -30 } }) || N({ chenh_lech: -40 }) || N({ chenh_lech: 0, khop: { treo: 0 } })) sai.push('chuông nhắc giải trình đòi cả dòng chỉ là lệch cũ');
  const i = src.indexOf('\nfunction clXet('), cx = i < 0 ? '' : src.slice(i, i + 1500);
  if (!cx.includes('bc.req.filter(r=>!da.has(r.id))') || !src.includes('bc.da&&bc.da.length')) sai.push('phiếu đã trừ riêng lại được dùng làm bằng chứng (chuyển hai lần)');
  return ghi('Số liệu', sai.length ? 'do' : 'ok', sai.length ? 'Phần lệch chưa xử: ' + sai.join('; ') : 'Phần lệch chưa xử tách đúng khỏi giải trình và xuất bán');
}
/* TÁI PHÁT 30/12/2026 (3012-03): bánh, xiên nướng nhập giá thành sau, Khoa chốt 04/12 là bộ phận không giải trình, vậy mà màn bộ phận và chuông vẫn đòi hơn 70 dòng.
   Gỡ ở bộ phận thôi: kế toán vẫn phải thấy để kết luận. Xúc xích, kem, que xiên tre không phải hàng giá thành. */
function kiemGiaThanh() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({}), CO = ['BNC_Bánh Croissant 70Gr', 'BNC_Croissant 50Gr', 'BNC_Pain Au Chocolate 50Gr', 'BNC_Raisins Danish 50Gr', '\ufeffBNC_Xiên gà Hoàng Kim 300gr', 'BNC_Cánh gà nướng lễ hội 300 gr', 'BNC_Tôm Nướng Mọi 150Gr'],
      KO = ['BNC_Xúc xích gà 130gr/ cái', 'BNC _Xúc xích bò 100g', 'BNC_Kem Vani Viên 60Gr', 'Que xiên tre dài 20cm', 'Túi bánh cam KT:13x20cm', 'Nước suối'];
    vm.runInContext("const CL_NHAN_BS=['Chấp nhận khi có chứng từ','Trả BP – giải trình lại'];" + ['function _kdau(', 'function xKd(', 'function clCanGT(', 'function clGiaThanh(', 'function clCanBP(', 'function clChiTreo('].map(lay).join('\n') + ';Object.assign(globalThis,{clGiaThanh,clCanGT,clCanBP});', X);
    const N = createRequire(import.meta.url)('../lib/nhac-giai-trinh.js').giaThanh;
    CO.forEach(ten => { if (!X.clGiaThanh({ ten })) sai.push('app không nhận hàng giá thành: ' + ten); if (!N || !N({ ten_hang: ten })) sai.push('chuông không nhận hàng giá thành: ' + ten); });
    KO.forEach(ten => { if (X.clGiaThanh({ ten }) || (N && N({ ten_hang: ten }))) sai.push('nhận nhầm thành hàng giá thành: ' + ten); });
    if (X.clGiaThanh({ ten: 'BNC_Bánh nhóm', laNhom: true })) sai.push('dòng nhóm không được coi là hàng giá thành');
    const d = (ten, t) => Object.assign({ ten, cl: 5, gt: '', nhan: '' }, t), ds = [d(CO[0]), d(KO[0]), d(CO[4], { gt: 'đã ghi' }), d(CO[5], { nhan: 'Trả BP – giải trình lại' })];
    if (X.clCanBP(ds).length !== 3 || X.clCanBP(ds).includes(ds[0])) sai.push('bộ phận vẫn bị đòi giải trình bánh, xiên (hoặc mất dòng kế toán trả lại)');
    if (X.clCanGT(ds).length !== 4) sai.push('kế toán mất dòng hàng giá thành, Bước 4 sẽ thiếu kết luận');
  } catch (e) { sai.push(e.message); }
  const than = a => { const i = src.indexOf('\n' + a); return i < 0 ? '' : src.slice(i, src.indexOf('\n}', i)); };
  if (!than('function gtVe(').includes('can=clCanBP(') || !than('async function clGuiKT(').includes('can=clCanBP(')) sai.push('màn giải trình / nút gửi của bộ phận không lọc hàng giá thành');
  return ghi('Lỗi đã biết', sai.length ? 'do' : 'ok', sai.length ? 'Hàng giá thành: ' + sai.join('; ') : 'Bánh, xiên nướng không đòi bộ phận giải trình, kế toán vẫn thấy');
}
/* Kỳ kiểm kê mặc định (Khoa 26/12/2026): kỳ mới chỉ hiện khi chốt tồn kỳ trước đã lên app; agent mở kỳ hỏng cũng không được nhảy kỳ */
function kiemKyMacDinh() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) return ''; return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({});
    vm.runInContext('let countLists={},submissions=[],closings=[];' + ['const KY_NGAY_CHOT=', 'const KY_MOC_YMD=', 'const KY_GIU_DEN=', 'function kyHetGiu(', 'function _p2(', 'function kyCuaYmd(', 'function curPeriod(', 'function kyTruoc(', 'function lockedSub(', 'function periodLocked(', 'function kyMacDinhKK(', 'function kkSaiKy(', 'function kyChuaChotTon(', 'function kyDangLam(', 'function kyKiemKe('].map(lay).join('\n')
      + ";globalThis.F=(ngay,mo,duyet,chot)=>{const k={plant:'1',sloc:'2',status:'Đã duyệt'};countLists=Object.fromEntries(mo.map(x=>['1|2|'+x,{}]));submissions=duyet.map(x=>({...k,period:x}));closings=chot.map(x=>({...k,period:x}));const h=new Date(ngay+'T09:00:00');return [kyMacDinhKK('1','2',h),kyKiemKe(h)];};globalThis.G=(ky,mo)=>{countLists=Object.fromEntries(mo.map(x=>['1|2|'+x,{}]));submissions=[];closings=[];return kkSaiKy({plant:'1',sloc:'2',status:'Chờ duyệt',period:ky});};", X);
    const C = '2026-11', T = '2026-12', S = '2027-01';
    [['2026-12-26', [], [], [], T, T], ['2026-12-31', [C], [C], [C], T, T], ['2026-12-26', [C], [], [], T, T], ['2026-12-27', [T], [], [], T, T],
      ['2026-12-29', [T], [T], [], T, T], ['2026-12-31', [T], [T], [T], S, S], ['2027-01-05', [T], [T], [], T, T], ['2027-01-05', [T], [T], [T], S, S],
      /* TÁI PHÁT 26/12/2026 (2612-03): 7 kho mở sổ T11 rồi bỏ dở, chốt tồn T12 xong bị kéo lùi về T11 */
      ['2026-12-31', [C, T], [T], [T], S, S], ['2027-01-16', [C, T], [T], [], S, S], ['2027-01-16', [C], [], [], S, S], ['2026-12-27', [C, T], [], [], T, T],
      ['2027-01-20', [T], [T], [], S, S], ['2027-01-25', [T, S], [T], [], S, S], ['2027-01-26', [T, S], [T], [T], S, S], ['2026-12-25', [C], [C], [], T, T]]
      .forEach(([ng, mo, du, ch, a, b]) => { const r = X.F(ng, mo, du, ch); if (r[0] !== a || r[1] !== b) sai.push(ng + ' mở [' + mo + '] duyệt [' + du + '] chốt tồn [' + ch + '] ra ' + r.join(' / ') + ', phải là ' + a + ' / ' + b); });
    /* phiếu ghi kỳ xa hơn kỳ kho đang mở thì phải bị nhận ra, và hai đường duyệt đều chặn (2612-02) */
    if (X.G('2099-01', ['2098-12']) !== '2098-12' || X.G('2098-12', ['2098-12']) !== '') sai.push('kkSaiKy không nhận ra phiếu ghi nhầm kỳ sau');
    if (!/async function approveSubmission\(s\)\{\n  \{const c=kkCauChan\(s\)/.test(src) || !/async function _duyetKK\(s,md\)\{\n  \{const c=kkCauChan\(s\)/.test(src)) sai.push('duyệt được phiếu ghi nhầm kỳ');
  } catch (e) { sai.push(e.message); }
  return ghi('Lỗi đã biết', sai.length ? 'do' : 'ok', sai.length ? 'TÁI PHÁT: app sang kỳ mới khi chưa up chốt tồn, tồn đầu kỳ sai theo (sửa 26/12, bản 2612-01): ' + sai.join('; ') : 'Kỳ mới chỉ hiện khi đã chốt tồn kỳ trước');
}
/* TÁI PHÁT 26/12/2026 (2612-04): 5 bếp nạp cùng một file 12 dòng, duyệt lọt cả 5; 4 bếp gửi lại số T11 ngày 03/12 bị ghi thành kỳ 12 → tồn đầu kỳ 12 sai */
function kiemPhieuNhamFile() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) { sai.push('không thấy ' + a); return ''; } return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*|\/\/))/)[0]; };
  try {
    const X = vm.createContext({});
    vm.runInContext('let countLists={},submissions=[],closings=[];const whName=(p,s)=>p+"/"+s;function periodVN(p){return p;}\n' + ['const KY_NGAY_CHOT=', 'const KY_MOC_YMD=', 'const KY_GIU_DEN=', 'function kyHetGiu(', 'function _p2(', 'function kyCuaYmd(', 'function curPeriod(', 'function kyTruoc(', 'function lockedSub(', 'function periodLocked(', 'function kyMacDinhKK(', 'function kkSaiKy(', 'function kyChuaChotTon(', 'function soGiongNhau(', ...(/\nfunction kkGioSo\(/.test(src) ? ['function kkGioSo('] : []), 'function kkGuiSom(', 'function kkTrungKho(', 'function kkCauChan('].map(lay).join('\n')
      + ";const it={a:1,b:2,c:3,d:4,e:5};globalThis.T=(time,khoa,chot,edits)=>{const k={plant:'1',sloc:'2'};countLists={'1|2|2098-12':{}};submissions=khoa?[{...k,id:'cu',period:'2098-11',status:'Đã duyệt',items:{}}]:[];closings=chot?[{...k,period:'2098-11',status:'Đã duyệt'}]:[];return kkGuiSom({...k,period:'2098-12',status:'Chờ duyệt',time,items:it,edits});};"
      + "globalThis.K=(items,sloc,per)=>{submissions=[{id:'kia',plant:'1',sloc:'3',period:'2098-12',status:'Đã duyệt',items:it}];closings=[];const r=kkTrungKho('1',sloc,per,items);return r?r.id:'';};globalThis.C=()=>{submissions=[{id:'kia',plant:'1',sloc:'3',period:'2098-12',status:'Chờ duyệt',items:it}];return kkCauChan({id:'x',plant:'1',sloc:'2',period:'2098-12',status:'Chờ duyệt',time:'08:00 26/12/2098',items:it});};globalThis.it=it;", X);
    [['16:47 03/12/2098', 1, 0, '2098-11'], ['16:47 3/12/2098', 1, 0, '2098-11'], ['08:00 27/11/2098', 1, 0, '2098-11'], ['08:00 26/12/2098', 1, 0, ''], ['08:00 25/12/2098', 1, 0, ''], ['08:00 20/12/2098', 1, 0, ''], ['16:47 03/12/2098', 1, 1, ''], ['16:47 03/12/2098', 0, 0, '']]
      .forEach(([t, k, c, ra]) => { const r = X.T(t, k, c); if (r !== ra) sai.push('gửi ' + t + (k ? ' kỳ trước đã khoá' : '') + (c ? ' đã chốt tồn' : '') + ' ra "' + r + '", phải là "' + ra + '"'); });
    /* TÁI PHÁT 28/12: bếp thay file ngày 28 đè lên phiếu 03/12 thì số đó là của kỳ này; lần chuyển kỳ (changes rỗng) không tính là sửa số */
    [[[{ at: '10:50 28/12/2098', changes: [{ code: 'a' }] }], ''], [[{ at: '10:50 04/12/2098', changes: [{ code: 'a' }] }], '2098-11'], [[{ at: '10:50 28/12/2098', changes: [] }], '2098-11']]
      .forEach(([e, ra]) => { const r = X.T('16:47 03/12/2098', 1, 0, e); if (r !== ra) sai.push('phiếu 03/12 sửa số ' + e[0].at + ' (' + e[0].changes.length + ' mã) ra "' + r + '", phải là "' + ra + '"'); });
    if (X.K(X.it, '2', '2098-12') !== 'kia' || X.K(X.it, '3', '2098-12') || X.K(X.it, '2', '2098-11') || X.K({ ...X.it, a: 9 }, '2', '2098-12') || X.K({ a: 1, b: 2 }, '2', '2098-12')) sai.push('kkTrungKho nhận sai phiếu trùng kho khác');
    if (!/giống hệt phiếu kia/.test(X.C())) sai.push('duyệt được phiếu giống hệt kho khác');
    if (!/if\(!tuan\)\{const _tr=kkTrungKho\(r\.plant,r\.sloc,period,r\.items\);\n\s+if\(_tr\)\{errBox/.test(src)) sai.push('nạp Excel không chặn file của kho khác');
  } catch (e) { sai.push(e.message); }
  return ghi('Lỗi đã biết', sai.length ? 'do' : 'ok', sai.length ? 'TÁI PHÁT: phiếu nhầm file / gửi sớm lọt vào tồn đầu kỳ (sửa 26/12, bản 2612-04): ' + sai.join('; ') : 'Phiếu nhầm file và phiếu gửi sớm bị chặn trước khi thành tồn đầu kỳ');
}
/* TÁI PHÁT 29/12/2026 (2912-02): kế toán định lượng được gán bếp mà thấy (và kết luận được) kho nhà hàng cùng điểm bán, vì lọc theo plant bỏ qua sloc */
function kiemPhamViDL() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) { sai.push('không thấy ' + a); return ''; } return src.slice(i + 1).match(/^[^\n]*\n/)[0]; };
  try {
    const X = vm.createContext({});
    vm.runInContext("let session=null;const allowedPlants=()=>[...new Set((session.wh||[]).map(w=>w.plant))].map(plant=>({plant}));\n"
      + ['function isPrivileged(', 'function isViewer(', 'function isScoped(', 'function ktTrongKho(', 'function clThu(', 'function clCua(', 'function clLaBP(', 'function clLaKT(', 'function xllLaKT(', 'function xllLaBP('].map(lay).join('')
      + ";globalThis.F=(role,wh,plant,sloc)=>{session={role,wh};const k={plant,sloc};return [clLaKT(k),xllLaKT(k)].map(Number).join('');};globalThis.B=(role,wh,plant,sloc)=>{session={role,wh};const k={plant,sloc};return [clLaBP(k),xllLaBP(k)].map(Number).join('');};", X);
    const BEP = [{ plant: '2118', sloc: '2001' }];
    [['ketoan_dl', BEP, '2118', '2000', '00'], ['ketoan_dl', BEP, '2118', '2001', '11'], ['ketoan_dl', BEP, '1050', '2001', '00'], ['ketoan_dl', [{ plant: '2118', sloc: null }], '2118', '2000', '11'], ['ketoan_dl', [], '2118', '2000', '00'],
      ['admin', [], '2118', '2000', '11'], ['ketoan_vien', [], '2118', '2000', '11'], ['nhan_vien', BEP, '2118', '2001', '00']]
      .forEach(([r, w, p, s, ra]) => { const x = X.F(r, w, p, s); if (x !== ra) sai.push(r + ' gán ' + (w.map(y => y.plant + '-' + (y.sloc || 'cả điểm')).join() || 'trống') + ' xem ' + p + '-' + s + ' ra ' + x + ', phải là ' + ra); });
    /* TÁI PHÁT 29/12/2026 (2912-03): bếp thấy và ghi hộ được dòng xử lý lệch của nhà hàng cùng điểm bán */
    ['nhan_vien', 'giam_sat', 'bep_truong'].forEach(r => [['2001', '11'], ['2000', '00']].forEach(([s, ra]) => { const x = X.B(r, BEP, '2118', s); if (x !== ra) sai.push(r + ' giữ bếp 2118-2001 giải trình / xử lý lệch kho 2118-' + s + ' ra ' + x + ', phải là ' + ra); }));
    if (!/Object\.values\(kho0d\)\.filter\(k=>isPrivileged\(\)&&ktTrongKho\(k\.plant,k\.sloc\)\)/.test(src)) sai.push('màn File hàng 0đ không lọc theo kho');
  } catch (e) { sai.push(e.message); }
  return ghi('Lỗi đã biết', sai.length ? 'do' : 'ok', sai.length ? 'TÁI PHÁT: thấy kho ngoài phạm vi được gán (sửa 29/12, bản 2912-02, 2912-03): ' + sai.join('; ') : 'Kế toán định lượng và bộ phận chỉ thấy lệch của đúng kho được gán');
}
function kiemKhoaDC() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*|\/\/))/)[0]; };
  try {
    const X = vm.createContext({});
    vm.runInContext('let _gio=0,countLists={},closings=[],submissions=[];const D0=Date;Date=class extends D0{constructor(...a){a.length?super(...a):super(_gio);}static now(){return _gio;}};const whName=(p,s)=>p+"/"+s;function periodVN(p){return p;}function periodLocked(){return false;}\n'
      + ['const KY_NGAY_CHOT=', 'const KY_MOC_YMD=', 'function _p2(', 'function _isoNgay(', 'function kyCuaYmd(', 'function periodOfDate(', 'function curPeriod(', 'function kyTruoc(', 'function ngayLapPhieu(', 'function ngayChuyenCuaPhieu(', 'const DC_KHOA_GIO=', 'function dcDaKhoa(', 'function dcKyGhi(', 'function dcBlockers('].map(lay).join('\n')
      + `;const k={fromPlant:'1',fromSloc:'2',toPlant:'3',toSloc:'4'},g=(d,h,m)=>new D0(2098,11,d,h,m||0).getTime();
      globalThis.K=(d,h,m,coGio)=>{countLists={'1|2|2098-12':coGio===false?{}:{moLuc:new D0(g(25,17)).toISOString()}};_gio=g(d,h,m);return dcBlockers('1','2','3','4','2098-12').length;};
      globalThis.G=(lapD,lapH,d,h,them,chot)=>{closings=chot?[{plant:'3',sloc:'4',period:'2098-12',status:'Đã duyệt'}]:[];_gio=g(d,h);return dcKyGhi({...k,kind:'xin',createdAt:new D0(g(lapD,lapH)).toISOString(),...(them||{})});};`, X);
    [[25, 17, 1, 0], [26, 4, 59, 0], [26, 5, 0, 1], [27, 9, 0, 1]].forEach(([d, h, m, ra]) => { if (X.K(d, h, m) !== ra) sai.push('mở kỳ 17h ngày 25, lúc ' + h + ':' + m + ' ngày ' + d + ' phải ' + (ra ? 'khóa' : 'mở')); });
    if (X.K(25, 18, 0, false) !== 1) sai.push('bản mở kỳ không có giờ phải coi là đã khóa');
    [[[25, 22, 26, 2], '2098-12'], [[25, 8, 26, 9], '2098-12'], [[26, 1, 26, 2], '2099-01'], [[25, 22, 25, 23], '2098-12'], [[25, 22, 26, 2, { _kyGhiSo: '2099-01' }], '2099-01'], [[25, 22, 29, 8, null, 1], '2099-01'], [[25, 22, 26, 8, { kind: 'du' }], '2098-12']]
      .forEach(([a, ra]) => { const r = X.G(...a); if (r !== ra) sai.push('phiếu lập ' + a[1] + 'h ngày ' + a[0] + ' duyệt ' + a[3] + 'h ngày ' + a[2] + ' ghi kỳ ' + r + ', phải là ' + ra); });
    if (!/const per=dcKyGhi\(r\);/.test(lay('function dcReqCard(')) || !/const _k=dcKyGhi\(r\)/.test(lay('async function _approveTransferReq('))) sai.push('thẻ duyệt và lúc ghi sổ không dùng chung dcKyGhi');
  } catch (e) { sai.push(e.message); }
  return ghi('Lỗi đã biết', sai.length ? 'do' : 'ok', sai.length ? 'TÁI PHÁT: phiếu điều chuyển ngày 25 bị khóa sớm / nhảy sang kỳ sau (sửa 28/12, bản 2812-02): ' + sai.join('; ') : 'Điều chuyển khóa sau khi mở kỳ 12 giờ, phiếu lập ngày 25 vẫn ở đúng kỳ');
}
/* TÁI PHÁT 29/12/2026 (2912-05): hai người cùng giải trình một dòng, người lưu sau xóa mất câu của người trước */
function kiemGiaiTrinhChung() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  try {
    const a = src.indexOf('const GT_TEN_RE='), b = src.indexOf('\n/* Kế toán trả lại dòng này và bộ phận chưa viết lại', a);
    if (a < 0 || b < 0) throw new Error('TÁI PHÁT: lưu giải trình đè câu của người khác (không thấy gtGop)');
    const lay = f => { const i = src.indexOf('\nfunction ' + f + '('); return src.slice(i + 1, src.indexOf('\n', i + 1)); };
    const X = new Function(lay('gtSach') + '\n' + lay('fmt') + '\n' + src.slice(a, b) + ';return {gtGop,gtCau,gtHien,gtBoTen};')();
    const A = X.gtGop(null, null, null, 'Lý do khác: 5 kg · ghi: hư', 'Chị An').het, B = X.gtGop(A, 'Chị An', null, 'Xả vòi bia: 2 lít', 'Anh Bình').het;
    if (!B.startsWith(A + '\n') || X.gtCau(B).map(c => c.ten).join() !== 'Chị An,Anh Bình') sai.push('người sau ghi thêm mà câu trước đổi hoặc mất tên');
    if (X.gtBoTen(B) !== 'Lý do khác: 5 kg · ghi: hư\nXả vòi bia: 2 lít') sai.push('bỏ tên ra không về đúng câu giải trình');
    if (X.gtGop(B, 'Anh Bình', null, '', 'Anh Bình').het !== A) sai.push('xóa phần mình mà đụng phần người khác');
    const cu = X.gtGop('Lý do khác: 5 kg · ghi: cũ', 'Chị An', '2026-12-29T01:00:00Z', 'Xả vòi bia: 2 lít', 'Anh Bình').het;
    if (X.gtCau(cu)[0].ten !== 'Chị An' || !/ghi: cũ/.test(cu)) sai.push('câu cũ chưa có tên phải giữ và gắn tên người lưu');
    const i = src.indexOf('async function clLuuGT('), l = src.slice(i, src.indexOf('let _clBSNhap', i)), j = src.indexOf('async function clLuuBS('), m = src.slice(j, src.indexOf('async function clGuiKT(', j));
    if (!/gtGop\(r\.giai_trinh/.test(l) || !/eq\('updated_at',r\.updated_at\)/.test(l)) sai.push('clLuuGT phải đọc lại, ghép và chỉ ghi khi dòng chưa đổi');
    if (!/cu\+'\\n'/.test(m) || !/eq\('updated_at',r\.updated_at\)/.test(m)) sai.push('clLuuBS phải ghi nối, không thay câu bổ sung cũ');
  } catch (e) { sai.push(e.message); }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Nhiều người cùng giải trình một dòng: ' + sai.join('; '));
}
/* Khoa 29/12/2026 (2912-07): app nhắc bộ phận việc gì thì admin thấy một dòng mỗi lượt; tin của người thật không bị gom */
function kiemNhacGom() {
  const src = HTML.replace(/\r\n/g, '\n');
  try {
    const a = src.indexOf('const NHAC_VIEC='), b = src.indexOf('\nfunction notifIds(', a);
    if (a < 0 || b < 0) throw new Error('không thấy nhacGom');
    const gom = new Function('const L=x=>x;' + src.slice(a, b) + ';return nhacGom;')(), t0 = 1.8e12;
    const t = (id, kind, by, luc, plant) => ({ id, kind, by, luc, plant, sloc: '1', message: 'x' });
    const r = gom([t(1, 'clgt', 'Chị An', t0, 'A'), t(2, 'clgt', 'Hệ thống', t0 - 1e3, 'A'), t(3, 'clgt', 'Hệ thống', t0 - 2e3, 'B'), t(4, 'transfer', 'Hệ thống', t0 - 3e3, 'A'), t(5, 'clgt', 'Hệ thống', t0 - 864e5, 'A')]);
    if (r.length !== 4 || r[0].nhac || !r[1].nhac || r[1].nhac.length !== 2 || !/2 kho/.test(r[1].message) || r[2].nhac || r[3].nhac.length !== 1) throw new Error('gom sai lượt');
    if (!/session\.role==='admin'\)arr=nhacGom\(arr\)/.test(src)) throw new Error('chuông admin không còn gom');
  } catch (e) { ghi('Lỗi đã biết', 'do', 'Tin nhắc bộ phận trong chuông admin: ' + e.message); }
}
/* 29/12/2026: từng gộp nhầm hai hàm vào một ô nên hàm sau không chạy mà vẫn báo xanh. Hàm kiem… nào khai ra cũng phải nằm trong VIEC */
function kiemDuViec() {
  const xau = VIEC.filter(v => v.length !== 2 || typeof v[1] !== 'function');
  if (xau.length) ghi('Lỗi đã biết', 'do', 'Danh sách kiểm tuần có ô sai khuôn, hàm bị bỏ qua: ' + xau.map(v => v.slice(1).map(f => f && f.name).join(' + ')).join('; '));
}
function kiemXetGiaiTrinh() {
  const src = HTML.replace(/\r\n/g, '\n'), tu = src.indexOf('/* ===== XÉT GIẢI TRÌNH TỨC THÌ'), den = src.indexOf('/* ===== HẾT XÉT GIẢI TRÌNH');
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); const m = src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/); return m[0]; };
  if (tu < 0 || den < 0) return ghi('Lỗi đã biết', 'do', 'Không thấy bộ xét giải trình tức thì (clXet) trong index.html');
  let sai = [];
  try {
    const X = vm.createContext({});
    vm.runInContext("const L=s=>s,DATA={warehouses:[]},_bangLoi=[],isScoped=()=>false,CL_NHAN_BS=['Chấp nhận khi có chứng từ','Trả BP – giải trình lại'];let closings=[],submissions=[],receipts=[],trReqs=[];\n" + ['function clGiaThanh(', 'function skMaCho(', 'const KY_NGAY_CHOT=', 'const KY_MOC_YMD=', 'function _p2(', 'function _isoNgay(', 'function kyCuaYmd(', 'function periodOfDate(', 'function ngayLapPhieu(', 'function kyPhieuDC(', 'const DC_HT_TAG=', 'function dcDaHT(', 'function whName(', 'function periodVN(', 'function kySau(', 'function kyTruoc(', 'function fmtSL(', 'function _kdau(', 'const GT_LY=', 'const GT_COT=', 'const GT_DVT=', 'function gtDvt(', 'function gtLy(', 'function gtSach(', 'function gtSo(', 'function gtNgayVN(', 'function gtPhan(', 'function gtTong(', 'function gtCon(', 'function gtDu(', 'function gtTach(', 'function gtBiTra('].map(lay).join('\n') + src.slice(tu, den)
      + `;globalThis.xet=(gt,cl,ten,dvt,ky,them)=>{trReqs=them&&them.req||[];const k={plant:'1',sloc:'2',period:ky||'2026-12'},d={id:'a',code:'99',nhom:'',ten:ten||'Bột mì',dvt:dvt||'KG',cl,gt,td:5,nhap:0,dc:0,h0:0,xb:20,kp:them&&them.kp||null,nhan:them&&them.tra?CL_NHAN_BS[1]:'',yc:'ảnh bill',chotT:them&&them.tra?9:0,gtT:1};
        const bc=xBangChung(k);if(them&&them.thieu)bc.thieu=['receipts'];return [clXet(k,d,[d,{code:'77',cl:3,ten:'X'}],bc).nhan,gtKQ(k,d,{ds:[d,{code:'77',cl:3,ten:'X'}],ct:them&&them.ct?[{dong_id:'a'}]:[]},bc).lop];};
      globalThis.mo=(gt,cl,ten,dvt,ky,them)=>{trReqs=them&&them.req||[];const k={plant:'1',sloc:'2',period:'2026-12'},d={id:'a',code:'99',nhom:'',ten:'Bột mì',dvt:'KG',cl,gt,td:5,nhap:0,dc:0,h0:0,xb:20,nhan:'',chotT:0,gtT:1};return clXet(k,d,[d],xBangChung(k)).mo||[];};
      globalThis.phieu=(gt,cl,ten,dvt,ky,them)=>{trReqs=them.req;const k={plant:'1',sloc:'2',period:'2026-12'},d={id:'a',code:'99',nhom:'',ten:'Bột mì',dvt:'KG',cl,gt,td:5,nhap:0,dc:0,h0:0,xb:20,nhan:'',chotT:0,gtT:1};return clXet(k,d,[d],xBangChung(k));};
      globalThis.tu=(gt,cl,ten,dvt,ky,them)=>{trReqs=them&&them.req||[];const k={plant:'1',sloc:'2',period:'2026-12'},d={id:'a',code:'99',nhom:'',ten:ten||'Bột mì',dvt:dvt||'KG',cl,gt,td:5,nhap:0,dc:0,h0:0,xb:20,laNhom:!!(them&&them.nhom),nhan:them&&them.nhan||'',pl:'',chotT:0,gtT:1,gc:them&&them.gc||''},bc=xBangChung(k);if(d.laNhom)d.td=null;
        if(them&&them.thieu)bc.thieu=['receipts'];d.dx=clXetKT(k,d,{ds:[d],ct:[]},bc);return clTuDuoc(d);};`, X);
    const CN = 'Chấp nhận', CT = 'Chấp nhận khi có chứng từ', TRA = 'Trả BP – giải trình lại', DC = 'Đã chuyển cho kho khác: 3 kg · kho: Y (3-4) · ngày: 01/12/2026';
    const req = [{ id: 'DC-1', status: 'Đã duyệt', period: '2026-12', fromPlant: '1', fromSloc: '2', toPlant: '3', toSloc: '4', items: { 99: { qtyReq: 3, qtyOk: 3 } } }];
    [[['', -3], TRA, 'no'], [['', 0.001], CN, 'ok'], [[DC, -3], TRA, 'no'], [[DC, -3, 0, 0, 0, { ct: 1 }], TRA, 'no'], [[DC + ' · phiếu: DC-1', -3, 0, 0, 0, { req }], CN, 'ok'],
      [['Xả vòi bia: 3 lít', -3, 'Bia tươi', 'LIT'], CN, 'ok'], [['Xả vòi bia: 9 lít', -3, 'Bia tươi', 'LIT'], CN, 'ct'], [['Đã bán nhưng chưa có số bán: 1 kg · ghi: POS lỗi', -3], TRA, 'no'],
      [['Dùng ít hơn định lượng: 3 kg · ghi: khách ít dùng', 3], CN, 'ok'], [['Dùng ít hơn định lượng: 3 cái · ghi: khách ít dùng', 3, 'Nước suối', 'CHA'], null, 'ct'],
      [['Dùng ít hơn định lượng: 3 cái · ghi: khách ít dùng, đã nhập kho', 3, 'Nước suối', 'CHA'], CN, 'ok'], ...['chưa nhập kho', 'chưa có phiếu nhập kho', 'sẽ nhập kho sau', 'quên nhập kho', 'chờ nhập kho', 'mai nhập kho'].map(g => [['Dùng ít hơn định lượng: 3 cái · ghi: ' + g, 3, 'Nước suối', 'CHA'], null, 'ct']),
      [['Dùng ít hơn định lượng: 3 cái · ghi: khách không dùng, đã nhập kho', 3, 'Nước suối', 'CHA'], CN, 'ok'],
      [['Nhầm với mã hàng khác: 3 kg · mã: 77 X', -3], CN, 'ok'], [['Nhầm với mã hàng khác: 3 kg · mã: 77 X', 3], null, 'ct'],
      [['Số trên sổ chưa đúng: Tồn đầu đúng là 2 kg (sổ ghi 5)', -3], 'KT xử lý', ''],
      [['Kiểm kê đếm sót hoặc ghi nhầm: 3 kg · ghi: sót kho lạnh', -3], 'Không chấp nhận – đền hàng', 'no'], [['Kiểm kê đếm sót hoặc ghi nhầm: 3 kg · ghi: sót kho lạnh', -3, 0, 0, '2026-11'], CN, 'ok'],
      [[DC, -10, 0, 0, 0, { ct: 1 }], TRA, 'no'], [['Số trên sổ chưa đúng: Tồn đầu đúng là 4 kg (sổ ghi 5)', -10], 'KT xử lý', 'ct'], [['Đã bán nhưng chưa có số bán: 3 kg · ghi: POS lỗi', -3, 0, 0, 0, { tra: 1 }], CN, 'no'],
      [['k nhập, kt lại', -3], 'KT xử lý', ''], [['Xả vòi bia: 3 lít', -3, 'Bia tươi', 'LIT', 0, { thieu: 1 }], CN, '']]
      .forEach(([a, nhan, lop]) => { const r = X.xet(...a); if (r[0] !== nhan || r[1] !== lop) sai.push('"' + String(a[0]).slice(0, 40) + '" ' + a[1] + ' → ' + r.join(' / ') + ' (đúng: ' + nhan + ' / ' + lop + ')'); });
    // TÁI PHÁT 30/12/2026: đọc sai ý bộ phận. Trả nhà cung cấp, khách xin thêm, nhập kho vì dùng ít, sai số nhập, chưa có mã trên app
    const LK = 'Lý do khác: 3 kg · ghi: ';
    [[[LK + 'cận date đã trả lại nhà cung cấp', -3], 'KT xử lý'], [[LK + 'cận date chuyển về nhà cung cấp', -3], 'KT xử lý'], [[LK + 'khách xin thêm để dùng', -3], CN], [[LK + 'xuất tiệc đoàn khách xin thêm', -3], CT],
      [[LK + 'nhập kho vì khách dùng ít đường hơn định lượng', 3], CN], [[LK + 'khách dùng ít hơn', 3, 'Nước suối', 'CHA'], null], [[LK + 'Sai số nhập, chỉ nhập 2 lần', -3], 'KT xử lý'],
      [[LK + 'xuất chi phí đoàn 4L, bữa kiểm kê chưa có mã bia mới', -3], 'KT xử lý'], [[LK + 'Có nhập thêm 3 kg ngày 10/12', 3], CT], [[LK + 'kiểm xót ở tủ lạnh', -3], 'Không chấp nhận – đền hàng'], [[LK + 'bán kèm xốt mayo', -3], CN], [[LK + 'xuất chi phí tiệc', -3], CT]]
      .forEach(([a, nhan]) => { const r = X.xet(...a); if (r[0] !== nhan) sai.push('TÁI PHÁT đọc sai ý "' + a[0].slice(24) + '" → ' + r[0] + ' (đúng: ' + nhan + ')'); });
    // TÁI PHÁT 30/12/2026: tương cà dư 11 chai mà xuất bán 0, "dùng ít hơn" vẫn được nhận và app tự chốt → giảm xuất bán thành số âm (mẫu có xuất bán 20)
    { const z = 'Dùng ít hơn định lượng: 25 kg · ghi: dùng ít hơn', r = X.xet(z, 25), h = X.xet(LK.replace('3', '25') + 'dùng ít hơn', 25); if (r[0] !== 'KT xử lý' || h[0] !== 'KT xử lý' || X.tu(z, 25)) sai.push('TÁI PHÁT dư nhiều hơn xuất bán vẫn nhận "dùng ít hơn": ' + [r, h].join(' / ')); }
    if (X.tu(LK + 'nhập kho vì khách dùng ít đường hơn định lượng', 3)) sai.push('câu gõ tay không được để app tự chốt');
    /* Phiếu DC-1 đã trừ riêng vì chờ lên SAP: dẫn lại làm lý do cho phần còn lại là chuyển hai lần; phiếu khác thì vẫn nhận; phần còn lại không giải trình thì trả */
    const kp = { ct: { cho: -3 }, muc: [{ loai: 'cho', ma: 'DC-1' }] }, req2 = req.concat({ ...req[0], id: 'DC-2' });
    [[[DC + ' · phiếu: DC-1', -3, 0, 0, 0, { req, kp }], TRA, 'no'], [[DC, -3, 0, 0, 0, { req, kp }], TRA, 'no'], [[DC + ' · phiếu: DC-2', -3, 0, 0, 0, { req: req2, kp }], CN, 'ok'],
      [['', -3, 0, 0, 0, { req, kp }], TRA, 'no'], [[DC + ' · phiếu: DC-1', -3, 0, 0, 0, { req, kp: { ct: { cu: -3 }, muc: [{ loai: 'cu', ma: '' }] } }], CN, 'ok']]
      .forEach(([a, nhan, lop]) => { const r = X.xet(...a); if (r[0] !== nhan || r[1] !== lop) sai.push('phiếu đã trừ riêng: "' + a[0].slice(-22) + '" → ' + r.join(' / ') + ' (đúng: ' + nhan + ' / ' + lop + ')'); });
    // Khoa 30/12: hàng tiệc SAP chưa trừ = chưa treo → đòi tờ trình gấp, cả lý do chọn sẵn lẫn câu gõ tay
    if ((HTML.match(/return kq\(CT,'D · Xuất chi phí',[^\n]*chưa treo hàng tiệc\. Nộp gấp tờ trình/g) || []).length !== 2) sai.push('hàng tiệc chưa treo phải đòi nộp gấp tờ trình (2 chỗ trong clXet)');
    // App chốt thay: chỉ dòng dư đúng loại; dòng thiếu, dòng đã có người chốt, dòng thiếu dữ liệu thì không bao giờ
    const reqDen = [{ ...req[0], fromPlant: '3', fromSloc: '4', toPlant: '1', toSloc: '2' }], KD = 'Mã này không còn dùng: 3 kg', DI = 'Dùng ít hơn định lượng: 3 kg · ghi: khách ít dùng', NH = 'Đã nhận hàng nhưng sổ chưa ghi nhập: 3 kg · phiếu: DC-1';
    [[[DI, 3], true], [[KD, 3], true], [['nhầm mã, mã này không dùng', -3], false], [[NH, 3, 0, 0, 0, { req: reqDen }], false], [[NH, 3, 0, 0, 0, { req: [{ ...reqDen[0], items: { 99: { qtyReq: 9, qtyOk: 9 } } }] }], false],
      [[DC + ' · phiếu: DC-1', -3, 0, 0, 0, { req }], false], [['Đã bán nhưng chưa có số bán: 3 kg · ghi: POS lỗi', -3], false], [['Dùng ít hơn định lượng: 2 kg · ghi: khách ít dùng', 3], false], [['', 0.001], true], [['', 3], false], [['', 0, 0, 0, 0, { nhom: 1 }], false],
      [[DI, 3, 0, 0, 0, { nhan: 'KT xử lý' }], false], [[DI, 3, 0, 0, 0, { thieu: 1 }], false]]
      .forEach(([a, dung]) => { if (X.tu(...a) !== dung) sai.push('tự chốt "' + String(a[0]).slice(0, 40) + '" ' + a[1] + ' phải là ' + dung); });
    /* Khoa 24/12/2026: thiếu điều chuyển phải có phiếu TRÊN APP. Phiếu chưa duyệt kịp (period RỖNG như máy chủ thật) thì nhận và mở ra duyệt bù; không có phiếu thì trả lại */
    const P = (o, q) => [{ ...req[0], status: 'Từ chối', period: null, createdAt: '2026-12-10T03:00:00Z', rejectNote: 'Quá hạn duyệt 48 giờ (hạn 10:00 12/12) — hệ thống tự hủy', items: { 99: { qtyReq: q || 3 } }, ...o }];
    const lat = { fromPlant: '3', fromSloc: '4', toPlant: '1', toSloc: '2' }, NK = 'Đã nhận hàng nhưng sổ chưa ghi nhập: 3 kg · kho: Y (3-4) · ngày: 10/12/2026', KD2 = 'Đã nhận hàng nhưng sổ chưa ghi nhập: 3 kg · kho: Kho tổng / nhà cung cấp · ngày: 10/12/2026';
    [[[DC, -3], P(), CN, 'ok', 1], [[DC + ' · phiếu: DC-1', -3], P(), CN, 'ok', 1], [[DC, -3], P({ status: 'Chờ duyệt', rejectNote: '' }), CN, 'ok', 1], [['chuyển cho bếp mượn 3 kg', -3], P(), CN, 'ok', 1],
      [['chuyển cho bếp mượn 3 kg', -3], [], TRA, 'no', 0], [['chuyển cho bếp, đã có phiếu', -3], [], TRA, 'no', 0], [[DC, -3], P({ rejectNote: 'không đúng' }), TRA, 'no', 0], [[DC + ' · phiếu: DC-1', -3], P({}, 5), CN, 'ok', 1], [[DC, -3], P({}, 5), null, 'ct', 0],
      [[DC + ' · phiếu: DC-1', -3], P({ toSloc: '9' }), null, 'ct', 0], [[DC + ' · phiếu: DC-1', -3], P({ createdAt: '2026-10-10T03:00:00Z' }), null, 'ct', 0], [[DC, -3], P({ toSloc: '9' }), TRA, 'no', 0], [[DC, -3], P().concat(P({ id: 'DC-2', status: 'Đã duyệt', period: '2026-12', rejectNote: '', reason: 'Gửi lại phiếu DC-1' })), CN, 'ok', 0],
      [[DC.replace(': 3', ': 10'), -10], P({}, 5).concat(P({ id: 'DC-2' }, 5)), CN, 'ok', 2], [[NK, 3], P(lat), CN, 'ok', 1], [[NK, 3], [], TRA, 'no', 0], [[KD2, 3], [], CT, 'ct', 0], [['', -3], P(), TRA, 'no', 0], [[DC, -3, 0, 0, 0, { thieu: 1 }], [], null, '', 0]]
      .forEach(([a, r, nhan, lop, mo], i) => { const t = [...a]; t[5] = { ...(a[5] || {}), req: r }; const x = X.xet(...t), z = X.mo(...t); if (x[0] !== nhan || x[1] !== lop || (nhan !== TRA && z.length !== mo)) sai.push('phiếu ca ' + (i + 1) + ' "' + a[0].slice(0, 30) + '" → ' + x.join(' / ') + ' · mở ' + z.length + ' (đúng: ' + nhan + ' / ' + lop + ' · ' + mo + ')'); });
    /* Khoa 31/12/2026: phiếu người từ chối thì trả lại kèm số phiếu, không mở duyệt bù. Dẫn nhầm phiếu khác hoặc phiếu quá hạn thì vẫn phải lần ra phiếu bị từ chối;
       phiếu cùng số đã lên SAP không được che phiếu bị từ chối; đã gửi lại bằng phiếu còn sống thì theo phiếu mới */
    const TC = o => ({ ...P({ id: 'DC-9', rejectNote: '', approvedBy: 'Dung', approvedAt: '15:54 26/12/2026', createdAt: '2026-12-20T03:00:00Z', ...o })[0] }), OK = o => ({ ...req[0], id: 'DC-8', createdAt: '2026-12-21T03:00:00Z', ...o });
    [[[DC, -3], [TC()], 'DC-9'], [[DC + ' · phiếu: DC-1', -3], P().concat(TC()), 'DC-9'], [[DC + ' · phiếu: DC-1', -3], P({ status: 'Đã duyệt', period: '2026-11', createdAt: '2026-11-24T03:00:00Z', rejectNote: '' }).concat(TC()), 'DC-9'], [['chuyển cho bếp mượn 3 kg', -3], [TC()], 'DC-9'],
      [[DC, -3], [TC(), OK({ rejectNote: 'Đã hạch toán SAP (Agent 24/12 10:53 · CT 49)' })], 'DC-9'], [['Thiếu phiếu điều chuyển từ kho Y', 3], [TC(lat)], 'DC-9'],
      [[DC, -3], [TC(), OK()], ''], [[DC, -3], [TC(), P({ id: 'DC-7', status: 'Chờ duyệt', rejectNote: '', createdAt: '2026-12-22T03:00:00Z' })[0]], ''], [[DC, -3], P({ createdAt: '2026-12-22T03:00:00Z' }).concat(TC()), '']]
      .forEach(([a, r, ma], i) => { const t = [...a]; t[5] = { req: r }; const x = X.phieu(...t), tra = x.loai === 'B · Phiếu bị từ chối'; if (tra !== !!ma || (ma && (x.nhan !== TRA || x.mo || !x.phan_hoi.includes(ma + ' đã bị Dung từ chối ngày 26/12/2026') || !x.yeu_cau))) sai.push('phiếu bị từ chối ca ' + (i + 1) + ' → ' + x.nhan + ' / ' + x.loai + ' / ' + x.phan_hoi); });
    if (!/dcChuLink\(el\('span'\),d\.yc\)/.test(HTML) || !/dcChuLink\(r\.firstChild,\[d\.ph/.test(HTML) || !/async function dcMoPhieu\([\s\S]{0,420}?q\.error[\s\S]{0,260}?errBox\([\s\S]{0,260}?q\.data/.test(HTML)) sai.push('số phiếu trong câu trả lại phải bấm mở được phiếu, tải lỗi phải báo');
    if (X.tu(DC, -3, 0, 0, 0, { req: P() })) sai.push('dòng phải duyệt bù phiếu mà app lại tự chốt');
    // TÁI PHÁT 24/12/2026: trà 250 g/hộp bộ phận đếm kg → dòng dư do sai đơn vị, app không được tự trừ vào xuất bán
    const DVT = ['Dùng ít hơn định lượng: 3 kg · ghi: khách ít dùng', 3, 0, 0, 0];
    if (!X.tu(...DVT) || X.tu(...DVT, { gc: 'Kiểm kê BP ghi 1.69 kg → quy 6.76 HOP (1 HOP = 0.25 kg)' })) sai.push('TÁI PHÁT: app tự chốt dòng bộ phận đếm kg cho hàng tính hộp');
  } catch (e) { sai = ['không chạy được: ' + e.message]; }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Bộ xét giải trình tức thì ra kết quả khác luật: ' + sai.join('; '));
}

// 23/12/2026 luồng "gửi thẳng": bảng lên app báo bộ phận ngay, tới tay anh Khoa khi họ gửi xong. Chạy thật phần gom tin + chuông.
async function kiemGuiThang() {
  const html = HTML.replace(/\r\n/g, '\n');
  const cat = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) throw new Error('không thấy ' + a); return html.slice(i, j); };
  const sai = [];
  try {
    const ma = cat("const TRA_LS='kk_tracho_v1';", "document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&navigator.maxTouchPoints>0)") + cat('function myNotifs(){', 'function unreadNotifs(){');
    const X = new Function(`const tin=[],kho={},ls={};let hong=0,luc=0,clMo='a',session={name:'KT',wh:[{plant:'1',sloc:'2'}],plants:[]},notifications=[],uu=true;const CL_NHAN_BS=['CT','TRA'];let _i=0;
      const Date={now:()=>luc},console={warn(){}},localStorage={getItem:k=>ls[k]||null,setItem:(k,v)=>{ls[k]=v},removeItem:k=>{delete ls[k]}},clThu=k=>!!k.thu,setInterval=()=>1,clearInterval=()=>{},uid=()=>'n'+(++_i),now=()=>'';
      const sb={from:()=>({insert:async r=>{if(hong)return {error:{message:'mạng'}};if(kho[r.id])return {error:{code:'23505'}};kho[r.id]=1;tin.push(r.message);return {error:null};}})},pushToWh=async()=>{};
      const periodVN=x=>x,whName=()=>'K',isPrivileged=()=>uu,chungHop=()=>true;${ma}
      return {tin,clTraXep,clTraGui,clTraBo,clTraXet,clTraNap,dat:(t,h,m)=>{luc=t;hong=h;clMo=m;},quen:()=>{_clTraCho={};},chuong:(u,ds)=>{uu=u;notifications=ds;return myNotifs().length;}};`)();
    const k = { id: 'a', plant: '1', sloc: '2', period: '12' }, doi = () => new Promise(r => setTimeout(r, 0));
    X.clTraXep(k, { id: 1, nhan: 'TRA', ten: 'A' }); X.dat(6e4, 0, 'a'); X.clTraXep(k, { id: 2, nhan: 'CT', ten: 'B' }); X.clTraXep(k, { id: 3, nhan: 'TRA', ten: 'C' }); X.clTraXep(k, { id: 3, nhan: 'Chấp nhận', ten: 'C' }); X.dat(12e4, 0, 'a'); X.clTraXet(); await doi();
    if (X.tin.length) sai.push('kế toán còn đang duyệt kho đó mà đã báo');
    X.dat(12e4, 1, null); X.clTraXet(); await doi(); X.quen(); X.clTraNap(); X.dat(13e4, 0, null); X.clTraXet(); X.clTraXet(); await doi(); X.clTraNap(); X.clTraXet(); await doi();
    if (X.tin.length !== 1 || !/bổ sung 2 dòng/.test(X.tin[0])) sai.push('trả nhiều dòng, mất mạng rồi mở lại app phải ra đúng 1 tin (ra ' + X.tin.length + ')');
    X.clTraXep(k, { id: 1, nhan: 'TRA' }); X.clTraBo('a'); await X.clTraGui('a'); X.clTraXep({ ...k, id: 't', thu: 1 }, { id: 1, nhan: 'TRA' }); await X.clTraGui('t');
    if (X.tin.length !== 1) sai.push('đã chốt hoặc bảng thử thì không báo trả lại');
    const n = [{ id: 1, plant: '1', sloc: '2', by: 'Agent chênh lệch' }, { id: 2, plant: '1', sloc: '2', by: 'BP' }];
    if (X.chuong(true, n) !== 1 || X.chuong(false, n) !== 2) sai.push('tin agent giao việc chỉ hiện ở chuông bộ phận');
    if (!/if\(tu&&!res\.error/.test(cat('async function clLuuKL(', 'async function clApDeXuat('))) sai.push('app tự chốt ra 0 dòng phải đọc lại trước khi báo lỗi');
    /* TÁI PHÁT 29/12/2026 (2912-04): hai kế toán cùng thẩm định một kho, người lưu sau đè mất kết luận của người lưu trước */
    { const lk = cat('async function clLuuKL(', 'async function clApDeXuat('); if (!/qr\.eq\('chot_at',d\.chotGoc\):qr\.is\('chot_at',null\)/.test(lk) || !/d\.chotGoc=x\.chot_at/.test(lk) || !/chotGoc:r\.chot_at\|\|null/.test(HTML)) sai.push('TÁI PHÁT: lưu kết luận đè lên kết luận người khác vừa ghi'); }
    /* Khoa 29/12/2026: kế toán viên thẩm định như admin; duyệt bù phiếu và SAP chỉ admin */
    if (!/\['admin','ketoan_vien'\]\.includes\(session\.role\)\|\|!clTD\(k\)/.test(HTML) || !/if\(bu\.length&&session\.role!=='admin'\)\{errBox\(/.test(HTML)) sai.push('quyền thẩm định của kế toán viên không còn như Khoa chốt 29/12');
    if (!/clTraXep\(k,d\)/.test(cat('async function clLuuKL(', 'async function clApDeXuat('))) sai.push('kết luận trả bộ phận mà không xếp tin báo');
  } catch (e) { sai.push('không chạy được: ' + e.message); }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Luồng gửi thẳng bộ phận sai: ' + sai.join('; '));
}

// 23/12/2026 luật hàng 0đ: chưa nạp file / chưa ghi đủ số thì không gửi được kiểm kê; danh sách kho tải trượt không được thành cửa hở.
async function kiem0d() {
  const html = HTML.replace(/\r\n/g, '\n'), sai = [];
  const cat = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) throw new Error('không thấy ' + a); return html.slice(i, j); };
  try {
    const X = new Function(`let kho0d={},file0d={},vai=false,session={},mangOK=false,clKho=[],may={},trut=false;const ls={},hop=[],k0dOK=true,F0D_COT='',clThu=()=>false,f0dDuocMien=()=>false,k0dMap=x=>x,f0dMap=x=>x,escHtml=x=>x,isViewer=()=>vai,f0dDocCua=()=>null,localStorage={getItem:k=>ls[k]||null,setItem:(k,v)=>{ls[k]=v}},
      sb={from:t=>{const q={select:()=>q,eq:()=>q,then:r=>r(trut?{error:{}}:{data:may[t]||[]})};return q;}},L=x=>x,errBox=t=>hop.push(t),fmtSL=x=>String(x);
      ${cat('function k0dNho(', "/* Mẫu tên sheet: '{M}'")}
      return {hop,chan:(mau,f,v)=>{vai=!!v;kho0d={'1|2':{bat:true,mau}};file0d=f?{'12|1|2':f}:{};return kkChan0d('1','2','12');},
        ngoaiTuyen:(kho,file)=>{vai=false;mangOK=false;kho0d=kho;file0d=file;k0dNho();kho0d={};file0d={};k0dNapNho();return kkChan0d('1','2','12');},
        hoi:async(kho,m,tr)=>{vai=false;mangOK=true;trut=!!tr;kho0d=kho;file0d={};may=m;hop.length=0;let lai=0;kkChan0d('1','2','12',()=>{lai++;});await new Promise(r=>setTimeout(r,0));return lai+'|'+hop.length;},
        dan:(ds)=>{clKho=ds;vai=false;return f0dGhiDuoc('1','2','12');}};`)();
    const M = 'nhập: Tổng lít bia lên cáp; Tổng lít bia combo 0đ', so = (a, b) => ({ kiem: { so: { 'Tổng lít bia lên cáp': a, 'Tổng lít bia combo 0đ': b } } });
    [['ghi số, chưa ghi gì', M, null, true], ['ghi số, thiếu một ô', M, so(5), true], ['ghi số, đủ hai ô', M, so(5, 7), false], ['ghi số, ô kia ghi rõ 0', M, so(5, 0), false], ['ghi số, số âm', M, so(5, -1), true], ['ghi số mà chỉ có file', M, { coFile: true }, true],
      ['nạp file, chưa có', 'tháng {M}', null, true], ['nạp file, đã có', 'tháng {M}', { coFile: true }, false], ['nạp file mà chỉ ghi số', '', so(5, 7), true], ['được miễn', M, { mien: true }, false]]
      .forEach(([t, mau, f, c]) => { if (X.chan(mau, f) !== c) sai.push(t + ' phải ' + (c ? 'chặn' : 'cho gửi')); });
    if (X.chan(M, null, true)) sai.push('kế toán gửi thay không bị chặn');
    const K = { '1|2': { bat: true, mau: M } }, D = { id: '12|1|2', ...so(5, 7) };
    if (X.ngoaiTuyen(K, {}) !== true || X.ngoaiTuyen(K, { '12|1|2': D }) !== false) sai.push('mở app lúc mất sóng phải giữ đúng luật 0đ');
    for (const [t, kho, m, tr, dung] of [['máy khác vừa ghi đủ: tự gửi tiếp', K, { kho_0d: [K['1|2']], file_0d: [D] }, 0, '1|0'], ['thiếu thật: báo 1 lần', K, { kho_0d: [K['1|2']] }, 0, '0|1'],
      ['chưa biết danh sách, kho không bắt buộc: gửi tiếp', {}, {}, 0, '1|0'], ['chưa biết danh sách mà hỏi trượt: không cho lọt', {}, {}, 1, '0|1']])
      { const r = await X.hoi(kho, m, tr); if (r !== dung) sai.push(t + ' (ra ' + r + ')'); }
    if (!X.dan([]) || X.dan([{ period: '12', plant: '1', sloc: '2' }])) sai.push('bộ phận sửa số 0đ được tới khi đổ chênh lệch, không hơn');
  } catch (e) { sai.push('không chạy được: ' + e.message); }
  if ((html.match(/&&kkChan0d\(/g) || []).length < 2) sai.push('có đường gửi kiểm kê không qua luật 0đ');
  if (!/else k0dNapNho\(\);/.test(html) || !/k0dNapNho\(\);[^\n]*\n  dangNgoaiTuyen=true/.test(html)) sai.push('tải trượt / mở lúc mất sóng mà không dùng bản luật 0đ đã nhớ trên máy');
  if (!/const LOI_KHONG_GHI=[^\n]*Chưa ghi số hàng 0đ/.test(html)) sai.push('hộp nhắc ghi số 0đ bị ghi thành lỗi app');
  try {   // TÁI PHÁT 23/12/2026: mở app lúc mất sóng không được nhảy về kỳ cũ đã duyệt
    const kho = {}, Y = new Function('localStorage', `let session={wh:[{plant:'1',sloc:'2'}]},countLists={'1|2|2026-10':{items:{}},'1|2|2026-11':{items:{}},'1|2|2026-09':{items:{}}},openingStock={},plantMaterials={},submissions=[],closings=[];const DATA={materials:[]},SNAP_LS='s',console={warn(){}},curPeriod=()=>'2026-12',kyTruoc=()=>'2026-11',periodLocked=(p,s,k)=>k!=='2026-09';
      ${cat('function snapSave(', '\nfunction ')};snapSave();`);
    Y({ setItem: (k, v) => { kho[k] = v; } });
    if (Object.keys(JSON.parse(kho.s).countLists).join() !== '1|2|2026-11,1|2|2026-09') sai.push('bản nhớ lúc mất sóng giữ sổ mở của kỳ đã duyệt → kho đếm vào kỳ cũ');
  } catch (e) { sai.push('snapSave: ' + e.message); }
  /* Khoa 23/12/2026: file 0đ hay gộp nhiều tháng / nhiều năm — chỉ được lấy đúng sheet của kỳ, không bao giờ lấy tạm sheet khác */
  try {
    const c = { window: {}, setTimeout, console }; vm.createContext(c);
    vm.runInContext([...HTML.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(x => x[1]).find(b => /sheet_to_json/.test(b) && b.length > 3e5 && !/const APP_VER/.test(b)), c);
    vm.runInContext(cat('function vnNorm(', '/* Chống chèn HTML') + ';let truoc=null;const L=x=>x,escHtml=x=>x,fmtSL=String,_rd=x=>Math.round((Number(x)||0)*1000)/1000,kyTruoc=()=>"2026-11",periodVN=x=>x,f0dCua=()=>truoc,masterByCode={10050361:{uom:"CUO"},10039149:{uom:"LIT"}},DATA={materials:[{code:"10999999",name:"Ghế nhựa thử",uom:"CAI"}]},gtDvt=d=>d.dvt;'
      + cat('const F0D_DOC=', '/* Bảng số cho bộ phận xem') + cat('function f0dDsTay(', '/* 1.250 theo luật') + ';this.X=XLSX;this.doc=f0dDoc;this.dat=x=>{truoc=x};this.mon=F0D_MON;this.mau=F0D_DOC;this.ds=f0dDsTay;', c);
    const X = c.X, ng = [...Array(20)].map((_, i) => String(i + 1)), dau = ['STT', 'MÃ HÀNG', 'TÊN HÀNG HOÁ', 'ĐƠN VỊ', 'ĐƠN GIÁ'];
    const bang = (n, cuoi) => [['BẢNG THEO DÕI'], [...dau, ...ng, cuoi], [1, '10168107', 'BIA GOLDEN BRIDGE', 'Lit', 9, ...ng.map(() => n), n * 20], [2, null, 'BIA TIME GATE', 'Lit', 9, ...ng.map(() => 1), 20], ['Thành tiền', null, null, null, null, 99999]];
    const wb = (ds, an) => { const w = X.utils.book_new(); ds.forEach(([t, r]) => X.utils.book_append_sheet(w, X.utils.aoa_to_sheet(r), t)); w.Workbook = { Sheets: ds.map(([t]) => ({ name: t, Hidden: (an || []).includes(t) ? 1 : 0 })) }; return X.read(X.write(w, { type: 'array', bookType: 'xlsx' }), { type: 'array' }); };
    const bo = (t, n) => [['KHÁCH LÊN CÁP ' + t, bang(n, 'TỔNG')], ['CB KÈM BIA ' + t, bang(n + 1, 'TỔNG')], ['XẢ VÒI ' + t, bang(n + 2, 'TỔNG')]];
    const tong = r => r.loi ? 'LỖI' : r.dong.map(x => x.cot[0] + x.ma.slice(-3) + '=' + x.sl).join(',');
    const d19 = (w) => tong(c.doc(w, '2329', '1000', '2026-12')), dung = 'K107=140,K490=20,C107=160,C490=20,X107=180,X490=20';
    const mua = (t, n) => [t, [...bang(n, null).slice(0, 4), [], [...dau, 'Tồn đầu', 'Nhập', 'Xuất', 'Tồn cuối', 'Tồn đầu', 'Nhập', 'Xuất', 'Tồn cuối'], [1, 10079504, 'Giấy ăn', 'Gói', 9, 500, 440, n, 1, 2, 3, n, 4]]];
    const d4 = w => tong(c.doc(w, '2228', '2001', '2026-12'));
    for (const [t, ra, mong] of [
      ['1901 gộp T10+T11+T12: đúng số T12', d19(wb([...bo('THÁNG 10', 1), ...bo('THÁNG 11', 3), ...bo('THÁNG 12', 7)])), dung],
      ['1901 chỉ có T11', d19(wb(bo('THÁNG 11', 3))), 'LỖI'], ['1901 T12 năm ngoái', d19(wb(bo('THÁNG 12.2025', 3))), 'LỖI'], ['1901 có T1 và T2, không có T12', d19(wb([...bo('THÁNG 1', 3), ...bo('T2', 5)])), 'LỖI'],
      ['1901 hai sheet cùng T12', d19(wb([...bo('THÁNG 12', 7), ['KHÁCH LÊN CÁP T12 (2)', bang(9, 'TỔNG')]])), 'LỖI'], ['1901 sheet T12 đang ẩn', d19(wb([...bo('THÁNG 12', 7), ...bo('THÁNG 11', 3)], ['XẢ VÒI THÁNG 12'])), 'LỖI'],
      ['1901 đổi tên T11 thành T12 mà quên thay số', d19(wb([...bo('THÁNG 11', 7), ...bo('THÁNG 12', 7)])), 'LỖI'],
      ['Bốn Mùa nhiều năm: đúng 12.2026', d4(wb([mua('Tháng 12.2025', 2), mua('Tháng 11.2026', 3), mua('tháng 12 2026', 5)])), 'N107=100,N=20,V504=10'],
      ['Bốn Mùa không ghi năm', d4(wb([mua('Tháng 12', 5)])), 'LỖI'], ['Bốn Mùa chỉ có 12.2025', d4(wb([mua('Tháng 12.2025', 5)])), 'LỖI']]) if (ra !== mong) sai.push(t + ' (ra ' + ra + ')');
    /* Hai mẫu Khoa gửi 23/12/2026. Bharata: cột tổng tên "ĐÃ SỬ DỤNG", chữ Xuất nằm ở dòng TRÊN dòng tiêu đề. Beer Plaza: tiêu đề là ngày, chạy quá ngày 25; mã bia trong file ghi đảo nên tra theo tên. */
    const db = (w, p, s) => tong(c.doc(w, p, s, '2026-12')), ds = [...Array(31)].map((_, i) => { const d = new Date(Date.UTC(2026, 10, 26 + i)); return i % 2 ? String(d.getUTCDate()).padStart(2, '0') + '/' + (d.getUTCMonth() + 1) + '/' + d.getUTCFullYear() : Math.round(d / 864e5) + 25569; });
    const bha = (t, n) => [t, [[...dau, ...ng, 'ĐÃ SỬ DỤNG'], [1, 10021286, 'Gừng Củ Lớn', 'KG', 9, ...ng.map(() => n), n * 20], [2, null, 'Ôi NBE 1KG', 'CHAI', 9, ...ng.map(() => 1), 20], ['Tổng Khách', null, null, null, null, 5000], [],
      ['BẢNG THEO DÕI HÀNG CHI PHÍ BUFFET', null, null, null, null, 'Nhập', 'Xuất', 'Tồn cuối', 'Nhập', 'Xuất', 'Tồn cuối'], ['STT', 'MÃ HÀNG', null, 'ĐƠN VỊ', 'TỒN ĐẦU', '26-2', null, null, '3-9'], [1, 10028182, 'Tăm tre', 'Gói', 900, 700, n, 1, 600, 3, 2]]];
    const bpz = (t, n, d) => [t, [['BẢNG THEO DÕI'], [...dau, ...(d || ds), null], [1, 10174040, 'Dark', 'Lít', 9, ...ds.map(() => n), n * 31], [2, 10168108, 'Pale Ale', 'Lít', 9, ...ds.map(() => 1), 31], ['TỔNG SỐ LÍT BEER SỬ DỤNG', null, null, null, null, ...ds.map(() => 77)], [],
      ['STT', 'MÃ HÀNG', 'TÊN HÀNG HOÁ', 'ĐƠN VỊ', 'ĐƠN GIÁ', 'Tồn đầu', 'Nhập', 'Xuất', 'Tồn cuối', 'Tồn đầu', 'Nhập', 'Xuất', 'Tồn cuối'], [1, null, 'Tương Cà', 'Chai', 9, 50, 60, '5', 1, 2, 3, n, 4]]];
    for (const [t, ra, mong] of [['Bharata gộp nhiều tháng', db(wb([bha('T.11', 2), bha('T.12', 5), bha('T5.2025', 9)]), '1034', '2005'), 'N286=100,N072=20,V182=8'], ['Bharata chưa có T.12', db(wb([bha('T.11', 2)]), '1034', '2005'), 'LỖI'],
      ['Beer Plaza bỏ ngày 26', db(wb([bpz('COST NƯỚC T11', 3), bpz('COST NƯỚC T12', 4)]), '1035', '2007'), 'N108=120,N040=30,V461=9'], ['Beer Plaza ngày trong bảng của tháng khác', db(wb([bpz('COST NƯỚC T12', 4, ds.map(x => typeof x === 'number' ? x - 60 : x.replace(/\/(11|12)\//, '/9/')))]), '1035', '2007'), 'LỖI'],
      ['Bharata T.12.25 là năm ngoái', db(wb([bha('T.12.25', 5)]), '1034', '2005'), 'LỖI'], ['Bharata T.12.26 đúng kỳ', db(wb([bha('T.12.25', 2), bha('T.12.26', 5)]), '1034', '2005'), 'N286=100,N072=20,V182=8'],
      ['nhầm file nhà hàng khác', db(wb([bpz('COST NƯỚC T12', 4)]), '1034', '2005'), 'LỖI']]) if (ra !== mong) sai.push(t + ' (ra ' + ra + ')');
    /* Khoa 29/12/2026: kho tạp vụ không có số bán, số xuất lấy nguyên file xuất kho theo nhà hàng. Giấy vệ sinh thùng × 10 cuộn, Rotocare can × 5 lít */
    const nhaH = ['Hội An', 'Hẩm Rượu', 'Doumer', 'Lâu Đài', 'Bốn Mùa', 'Taiga'];
    const tv = (t, n, sua) => { const r = [['BẢNG KIỂM KÊ'], ['Tên vật tư', null, 1, 2, 3, 4, 5, 6, 'Tổng'], [null, null, ...nhaH, null, null, 'hàng nhập kho T12', 'Tồn cuối'],
      [1, 'Giấy vệ sinh cuộn lớn An Khang Soft900', n, null, 2, null, null, null, n + 2, null, '1000 C', '197  T'], [2, 'Xà bông rửa tay Rotocare500', null, '3', null, null, null, null, 3, null, null, 15], [null, 'Ghế nhựa thử', 1, null, null, null, null, null, 1], [null, 'Vật tư lạ', null, null, 7, null, null, null, 7]]; if (sua) sua(r); return [t, r]; };
    const dt = (ds, an, per) => { const r = c.doc(wb(ds, an), '1075', '2113', per || '2026-12'); if (r.loi) return 'LỖI'; const g = {}; r.dong.forEach(x => { const m = x.ma ? x.ma.slice(-3) : '?'; g[m] = (g[m] || 0) + x.sl; }); return Object.entries(g).map(x => x.join('=')).sort().join() + '|' + (r.nhap || []).map(x => x.ma.slice(-3) + '=' + x.sl).join(); }, dungTV = '149=15,361=60,999=1,?=7|361=1000';
    for (const [t, ra, mong] of [['tạp vụ: đúng sheet, đúng quy đổi', dt([tv('T11', 9), tv('T12', 4)], ['T11']), dungTV], ['tạp vụ: sheet tháng khác', dt([tv('T11', 4)]), 'LỖI'], ['tạp vụ: ô số ghi chữ', dt([tv('T12', 4, r => { r[3][3] = '5 thùng'; })]), 'LỖI'], ['tạp vụ: số âm', dt([tv('T12', -4)]), 'LỖI'],
      ['tạp vụ: số nằm ở cột không tên nhà hàng', dt([tv('T12', 4, r => { r[2][4] = null; })]), 'LỖI'], ['tạp vụ: chép nguyên tháng trước', dt([tv('T11', 4), tv('T12', 4)], ['T11']), 'LỖI'], ['tạp vụ: nạp nhầm file nhà hàng', dt([bha('T.12', 5)]), 'LỖI'], ['tạp vụ: T1 năm sau', dt([tv('T1.2026', 4), tv('T1.2027', 5)], [], '2027-01'), dungTV.replace('60', '70')]]) if (ra !== mong) sai.push(t + ' (ra ' + ra + ')');
    if (!/tu=per&&\(f0dDocCua\(p,s\)\|\|\{\}\)\.tuKy/.test(html) || !/'1075\|2113':\{xuat:true,tuKy:'2027-01'/.test(html)) sai.push('file xuất kho tạp vụ chỉ bắt buộc từ kỳ 01/2027');
    for (const k in c.mau) { if (c.mau[k].xuat) continue; const [p, s] = k.split('|'), d = c.ds(p, s, '2026-12'); if (d.length < 10 || d.some(x => !/^\d{8}$/.test(x.ma) || !x.ten || !x.dvt) || c.mau[k].cot.some(([o]) => !d.some(x => x.cot === o)) || new Set(d.map(x => x.cot + x.ma)).size !== d.length) sai.push('danh sách tự điền của ' + k + ' thiếu hoặc trùng'); }
    c.dat({ kiem: { dong: c.doc(wb(bo('THÁNG 12', 7)), '2329', '1000', '2026-12').dong } });
    if (d19(wb(bo('THÁNG 12', 7))) !== 'LỖI') sai.push('số giống hệt kỳ trước phải chặn');
  } catch (e) { sai.push('đọc file 0đ: ' + e.message); }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Luật hàng 0đ sai: ' + sai.join('; '));
}

/* Khoa 24/12/2026: "điều chuyển chỉ được chuyển 1 lần". Phiếu bổ sung hạch toán tay nên không được lọt vào file Z55 hay file SAP cả tháng.
   Lời hướng dẫn (robot, video, màn giải trình) phải nói đúng luật app đang xét. */
/* TÁI PHÁT 31/12: phiếu kho tổng nhập máy trễ bị cổng SAP từ chối vì kho đã duyệt kiểm kê — app hụt 381 dòng nhập so với SAP */
async function kiemNhapTre() {
  const sai = [];
  try {
    const vao = [], M = { exports: {} }, NgayGia = class extends Date { constructor(...a) { super(...(a.length ? a : [Date.UTC(2026, 11, 31, 3)])); } static now() { return Date.UTC(2026, 11, 31, 3); } };
    const kho = (s, k) => ({ plant_code: '1048', sloc_code: s, period: k });
    const fetchGia = async (u, o) => {
      const b = /rest\/v1\/(\w+)/.exec(u)[1]; let d = [];
      if (o.method !== 'GET') { if (b === 'receipts') vao.push(...JSON.parse(o.body)); }
      else if (b === 'slocs') d = [kho('2025'), kho('2026'), kho('2027')];
      else if (b === 'submissions') d = [kho('2025', '2026-12'), kho('2026', '2026-12'), kho('2027', '2026-11')];
      else if (b === 'closing_stock') d = [kho('2026', '2026-12')];
      return { ok: true, status: 200, text: async () => JSON.stringify(d) };
    };
    const rq = createRequire(import.meta.url), gia = p => /ghi-loi/.test(p) ? { bocLoi: (_, f) => f } : /telegram/.test(p) ? { guiTelegram: async () => ({}) } : /^\./.test(p) ? new Proxy({}, { get: () => () => '' }) : rq(p);
    vm.runInNewContext('(function(require,module,process,fetch,Date){' + fs.readFileSync(path.join(ROOT, 'api/nhap-kho-sap.js'), 'utf8') + '\n})', { console, setTimeout, Buffer })(gia, M, { env: { SUPABASE_SERVICE_ROLE_KEY: 'x', NHAP_KHO_AGENT_KEY: 'k' } }, fetchGia, NgayGia);
    let kq; const res = { status() { return this; }, json(x) { kq = x; return x; }, setHeader() {} };
    const d = (ct, sloc, ngay) => ({ so_ct: ct, plant: '1048', sloc, ngay, ma: '10168107', sl: 5, dvt: 'LIT', ten: 'Bia' });
    await M.exports({ method: 'POST', headers: { authorization: 'Bearer k' }, body: { records: [d('A', '2025', '2026-12-20'), d('B', '2026', '2026-12-20'), d('C', '2027', '2026-11-20')] } }, res);
    const r = vao.map(x => x.sap_ct).join() + ' | ' + ((kq && kq.boQua) || []).map(x => x.so_ct + ':' + x.lyDo.replace(/^.*kho /, '')).join();
    if (r !== 'A | B:đã chốt tồn,C:đã duyệt kiểm kê') sai.push(r + ' ' + JSON.stringify(kq).slice(0, 200));
  } catch (e) { sai.push('không chạy được: ' + e.message); }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Cổng nhập kho SAP chặn sai phiếu nhập trễ: ' + sai.join('; '));
}
function kiemMotDuong() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({ toast() {}, log() {}, periodVN: x => x, L: x => x });
    vm.runInContext('var xuat=null;let trReqs=[],transfers=[];const HEADER_SAP=[[]];const sapTransferRow=t=>[t.id];const XLSX={utils:{aoa_to_sheet:a=>a,book_new:()=>({}),book_append_sheet(w,s){w.s=s;}},writeFile(w){xuat=w.s.length-1;}};' +
      ['const KY_NGAY_CHOT=', 'const KY_MOC_YMD=', 'function _p2(', 'function _isoNgay(', 'function kyCuaYmd(', 'function periodOfDate(', 'function ngayLapPhieu(', 'function kyPhieuDC(', 'function dcLaDongSoCua(', 'function dcBoSungKy(', 'const DC_HT_TAG=', 'function dcDaHT(', 'function dcDuongSap(', 'function exportTransfersSAP('].map(lay).join('\n'), X);
    const r = vm.runInContext(`trReqs=[{id:'DC-1',status:'Đã duyệt',period:'2026-12',fromPlant:'1',fromSloc:'2',toPlant:'3',toSloc:'4',rejectNote:'Quá hạn · Bổ sung sau giải trình kỳ 2026-12',items:{9:{qtyOk:3},8:{qtyOk:0}}},{id:'DC-2',status:'Đã duyệt',period:'2026-12',fromPlant:'1',fromSloc:'2',toPlant:'5',toSloc:'6',rejectNote:'',items:{9:{qtyOk:3}}},{id:'DC-3',status:'Đã duyệt',period:'2026-12',fromPlant:'7',fromSloc:'8',toPlant:'5',toSloc:'6',rejectNote:'Đã hạch toán SAP (Agent 24/12 18:05 · CT 4901000001)',items:{9:{qtyOk:3}}}];
      transfers=[{id:1,period:'2026-12',reason:'xin · DC-1'},{id:2,period:'2026-12',reason:'xin · DC-2'},{id:3,period:'2026-12',reason:'xin · DC-3'}];exportTransfersSAP('2026-12');
      const d=(den,code)=>{const z=dcDuongSap({tu:'1|2',den,code},'2026-12');return z.bs.length+'/'+z.app.length;};[xuat,d('3|4','9'),d('3|4','8'),d('5|6','9')].join()`, X);
    if (r !== '1,1/0,0/0,0/1') sai.push('dòng của phiếu bổ sung hoặc phiếu đã chuyển SAP có thể lên SAP hai lần (' + r + ')');
    for (const f of ['async function reopenTransferReq(', 'async function deleteTransferReq(', 'async function deleteTransferRow(']) if (!/await dcChanSAP\(/.test(lay(f))) sai.push(f.slice(15, -1) + ' không còn chặn phiếu đã lên SAP');
    // TÁI PHÁT 24/12: màn mở từ trước 18h mang bản phiếu cũ, đánh dấu tay đè mất số chứng từ agent vừa ghi / mở lại được phiếu đã lên SAP
    if (!/await dcDocLaiHT\(\[r\]\)/.test(lay('async function dcChanSAP(')) || !/await dcDocLaiHT\(\[r\]\)/.test(lay('async function dcDanhDauHT(')) || !/eq\('reject_note',cu\)/.test(lay('async function dcDanhDauHT('))) sai.push('dấu đã chuyển SAP không còn hỏi lại máy chủ trước khi ghi');
    if (!/else if\(sap\.length\)x\.khoa=/.test(lay('async function z55Tai('))) sai.push('file Z55 không còn khóa dòng có phiếu đã chuyển SAP');
    if (!/if\(d\.bs\.length\)x\.khoa=/.test(lay('async function z55Tai('))) sai.push('file Z55 không còn khóa dòng đã có phiếu bổ sung');
  } catch (e) { sai.push('không chạy được: ' + e.message); }
  if (/sổ theo dõi hàng của kho m/.test(src)) sai.push('còn lời cũ "sổ theo dõi hàng" trong khi app đòi phiếu trên app');
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Điều chuyển sau giải trình: ' + sai.join('; '));
}

/* TÁI PHÁT 23/12/2026: bia tươi dư của 1901 / Lễ Hội Bia / Beer Plaza phải chỉnh vào cột hàng 0đ, bước Chốt số không được trừ vào xuất bán (bán thường về CC 01). */
function kiemChotBia() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({ L: x => x, fmtSL: x => String(x) });
    vm.runInContext(['function _kdau(', 'function xKd(', 'function xBiaTuoi(', 'const _rd=', 'const CS_0D=', 'const _X_11=', 'const _X_CP=', 'function xMot(', 'function csCP(', 'function csPhan(', 'function csL0(', 'function csXuCu(', 'function csTinhDong(', 'function csTinh(', 'function csZBu(', 'function csSoSanh(', 'function csApSap('].map(lay).join('\n') + ';globalThis.t=csTinh;globalThis.ap=csApSap;globalThis.ss=csSoSanh;', X);
    // tồn 1000, bán 100, 0đ 700 → sổ còn 200; kiểm kê = 200 + chênh lệch
    const d = (cl, them) => ({ code: '1', ten: '\ufeffBia Wings Dark Lager', dvt: 'LIT', td: 1000, nhap: 0, dc: 0, h0: 700, xb: 100, kk: 200 + cl, cl, nhan: 'Chấp nhận', ...them });
    const c = (kho, x) => { const [plant, sloc] = kho.split('|'), r = X.t({ plant, sloc }, [x])[0]; return [r.xb, r.h0, r.cl].join('/'); };
    const B = '1035|2007', N = '2329|1000', H = '1048|2025', P = '1040|2017';
    for (const [t, ra, mong] of [['Beer Plaza dư', c(B, d(30)), '100/670/0'], ['Beer Plaza thiếu', c(B, d(-30)), '100/730/0'], ['1901 dư', c(N, d(30)), '100/670/0'], ['Lễ Hội Bia dư', c(H, d(30)), '100/670/0'], ['La Pensee dư (rót ít)', c(P, d(30)), '100/670/0'], ['La Pensee thiếu cộng xuất bán', c(P, d(-30)), '130/700/0'],
      ['1901 thiếu (xả vòi) cộng xuất bán', c(N, d(-30)), '130/700/0'], ['kho khác', c('1|2', d(30)), '70/700/0'], ['Beer Plaza bia lon', c(B, d(30, { dvt: 'LON' })), '70/700/0'], ['Beer Plaza dư hơn cả 0đ thì giữ', c(B, d(30, { h0: 20, td: 320 })), '100/20/30'],
      ['chưa chấp nhận thì giữ nguyên', c(B, d(-30, { nhan: 'KT xử lý' })), '100/700/-30'], ['hàng tiệc vẫn tách riêng', c(B, d(-30, { pl: 'tiec' })), '100/700/0'],
      ['điều chuyển một phần', c(B, d(-30, { pl: 'dieu_chuyen', dcZ55: [{ code: '1', tu: B, den: '3|4', sl: 10 }] })), '100/720/0']]) if (ra !== mong) sai.push(t + ' (ra ' + ra + ', đúng ' + mong + ')');
    const ap = (nhap) => { const r = X.ap({ dong: X.t({ plant: '1035', sloc: '2007' }, [d(30)]) }, { 1: { dau: 1000, nhap, cuoi: 1000 + nhap } }, true)[0]; return [r.xb, r.h0, r.cl].join('/'); };
    if (ap(50) !== '100/720/0') sai.push('áp số SAP: SAP thêm 50 phải vào 0đ (ra ' + ap(50) + ')');
    const F = vm.createContext({ nkHash: x => x }); vm.runInContext(lay('function ctBam(') + ';globalThis.b=ctBam', F);
    const d1 = X.t({ plant: '1035', sloc: '2007' }, [d(30)]), d2 = X.ap({ dong: d1 }, { 1: { dau: 1000, nhap: 50, cuoi: 1050 } }, true);
    if (F.b({ dong: d1 }) === F.b({ dong: d2 })) sai.push('áp số SAP đổi hàng 0đ mà file chốt cuối không báo cũ');
    if (JSON.stringify(d2[0].ap) !== '[0,50,0]') sai.push('áp số SAP không ghi phần nhập đổi cho file chốt cuối');
    const z = X.ap({ dong: X.t({ plant: '1035', sloc: '2007' }, [d(-30, { pl: 'dieu_chuyen', dcZ55: [{ code: '1', tu: B, den: '3|4', sl: 30 }] })]) }, { 1: { dau: 1000, nhap: 5, cuoi: 975 } }, true)[0];
    if ([z.xb, z.h0, z.cl].join('/') !== '100/705/0') sai.push('Beer Plaza đi hết Z55 rồi SAP thêm 5 phải vào 0đ (ra ' + [z.xb, z.h0, z.cl].join('/') + ')');
    if (ap(-900) !== '100/700/930') sai.push('áp số SAP làm 0đ âm thì phải giữ chênh lệch (ra ' + ap(-900) + ')');
    /* PHIEU-20261223-13C: áp số SAP luôn tính từ số GỐC lúc chốt (h00 / xb0) — 1901 không được cộng dồn 0đ, áp nhiều lần ra một kết quả, xem trước == áp thật. Thứ tự in: h0/xb/cl. */
    const rd = x => Math.round(x * 1000) / 1000, f3 = r => [r.h0, r.xb, r.cl].join('/'), f4 = r => [r.h0, r.xb, r.cl, r.loai].join('/');
    const chot = (kho, x) => { const [plant, sloc] = kho.split('|'); return { plant_code: plant, sloc_code: sloc, dong: X.t({ plant, sloc }, [x]) }; };
    // số SAP khớp bản chốt, nhập thêm `them`; zp = Z55 đã post (chưa post thì SAP cuối chưa có phần z)
    const sap = (r, them = 0, zp = true) => ({ [r.code]: { dau: r.td, nhap: rd(r.nhap + them), cuoi: rd(r.td + r.nhap + them + r.dc - (zp ? 0 : r.z)) } });
    const pt = r => Math.abs((r.kk - r.cl) - (r.td + r.nhap + r.dc - r.h0 - r.tiec - r.xb + (r.kh || 0))) < 1e-3;
    const bia = (h0, xb, cl, them) => ({ code: '1', ten: 'Bia Wings Dark Lager', dvt: 'LIT', td: 1000, nhap: 0, dc: 0, h0, xb, kk: 1000 - h0 - xb + cl, cl, nhan: 'Chấp nhận', ...them });
    // Ca 1 — lỗi S2-1: 1901 dư 10 rồi SAP thêm nhập 30 → 0đ về lại 100, xuất bán 70 (cấm 0đ 120)
    const C1 = chot(N, bia(100, 50, 10)), r1 = C1.dong[0], a1 = X.ap(C1, sap(r1, 30), true);
    if (f3(r1) !== '90/50/0') sai.push('1901 dư 10 lúc chốt phải ra 90/50/0 (ra ' + f3(r1) + ')');
    if (f3(a1[0]) !== '100/70/0') sai.push('1901 dư 10 rồi SAP thêm nhập 30 phải ra 100/70/0 (ra ' + f3(a1[0]) + (a1[0].h0 === 120 ? ' — 0đ bị cộng dồn' : '') + ')');
    // Ca 2 — áp lại cùng số SAP không cộng dồn; SAP quay về số cũ thì về đúng lúc mới chốt
    const a2 = X.ap({ ...C1, dong: a1 }, sap(r1, 30), true);
    if (JSON.stringify(a2) !== JSON.stringify(a1)) sai.push('áp số SAP lần 2 cùng số phải y hệt lần 1 (ra ' + f3(a2[0]) + ', lần 1 ' + f3(a1[0]) + ')');
    const a3 = X.ap({ ...C1, dong: a2 }, sap(r1, 0), true)[0];
    if (f4(a3) !== f4(r1)) sai.push('SAP quay về số cũ phải về đúng lúc mới chốt ' + f4(r1) + ' (ra ' + f4(a3) + ')');
    // Ca 3 — 1901 dư vượt 0đ thì phần còn lại trừ xuất bán; dư vượt cả 0đ + xuất bán thì giữ nguyên
    const r3 = chot(N, bia(20, 100, 30)).dong[0], r3b = chot(N, bia(20, 100, 130)).dong[0];
    if (f4(r3) !== '0/90/0/h0+xb') sai.push('1901 dư 30 khi 0đ 20 phải ra 0/90/0/h0+xb (ra ' + f4(r3) + ')');
    if (f4(r3b) !== '20/100/130/am') sai.push('1901 dư 130 khi 0đ 20 + xuất bán 100 phải giữ 20/100/130/am (ra ' + f4(r3b) + ')');
    // Ca 4 — Lễ Hội Bia có tiệc / điều chuyển + cột khác 15: áp SAP không đụng tiec / z / kh, 0đ không vượt số gốc
    for (const [t, them] of [['tiệc', { pl: 'tiec' }], ['điều chuyển', { pl: 'dieu_chuyen', dcZ55: [{ code: '1', tu: H, den: '3|4', sl: 10 }] }]]) {
      const C = chot(H, bia(700, 100, -30, { kk: 215 - 30, ...them })), r = C.dong[0];
      if (r.kh !== 15 || (them.pl === 'tiec' ? r.tiec !== 30 : r.z !== -10)) { sai.push('Lễ Hội Bia ' + t + ': dựng ca thử sai (kh ' + r.kh + ', tiệc ' + r.tiec + ', z ' + r.z + ')'); continue; }
      for (const n of [20, -20]) for (const zp of [true, false]) {
        const a = X.ap(C, sap(r, n, zp), zp)[0];
        if (a.tiec !== r.tiec || a.z !== r.z || a.kh !== r.kh || a.h0 > r.h00 + 5e-4 || !pt(a)) sai.push('Lễ Hội Bia ' + t + ' áp SAP ' + n + (zp ? '' : ' (Z55 chưa post)') + ' đổi sai: tiệc ' + a.tiec + ', z ' + a.z + ', kh ' + a.kh + ', 0đ ' + a.h0 + '/' + r.h00);
      }
    }
    const C4 = chot(B, d(30)), a4 = X.ap(C4, sap(C4.dong[0], 50), true)[0];
    if (f3(a4) !== '720/100/0') sai.push('Beer Plaza (có kho trong bản chốt) SAP thêm 50 phải vào 0đ 720/100/0 (ra ' + f3(a4) + ')');
    // Ca 5 — quét lưới D = −300..300 cho 4 kho bia + 1 kho thường, đổi tiệc / điều chuyển / cột khác, kiểm 5 bất biến mọi ca
    const loi5 = [], bat = (m) => { if (loi5.length < 6) loi5.push(m); }; let soCa = 0;
    for (const kho of [B, N, H, P, '1|2']) for (let D = -300; D <= 300; D++) {
      const pl = ['', 'tiec', 'dieu_chuyen'][((D % 3) + 3) % 3], kh = D & 1 ? 15 : 0, nt = ((D * 7) % 61);
      const C = chot(kho, bia(200, 150, D, { kk: 650 + kh + D, pl, dcZ55: pl === 'dieu_chuyen' ? [{ code: '1', tu: kho, den: '9|9', sl: 10 }] : [] })), r = C.dong[0];
      const sp = sap(r, nt), a = X.ap(C, sp, true)[0], aa = X.ap({ ...C, dong: [a] }, sp, true)[0], ve = X.ap({ ...C, dong: [a] }, sap(r, 0), true)[0], ss = X.ss(C, sp, true), id = kho + ' D=' + D + ' SAP+' + nt;
      soCa++;
      for (const [g, x] of [['chốt', r], ['áp', a]]) {
        if (!pt(x)) bat(id + ': phương trình kế toán sai sau ' + g);
        if (x.h0 < 0 || x.xb < 0) bat(id + ': âm sau ' + g + ' (' + f3(x) + ')');
        if ((kho === N || kho === H || kho === P) && x.h0 > 200 + 5e-4) bat(id + ': 0đ vượt số gốc sau ' + g + ' (' + x.h0 + ')');
      }
      if (JSON.stringify(aa) !== JSON.stringify(a)) bat(id + ': áp 2 lần ra khác (' + f3(a) + ' → ' + f3(aa) + ')');
      if (f4(ve) !== f4(r)) bat(id + ': SAP về số cũ không về lúc chốt (' + f4(r) + ' → ' + f4(ve) + ')');
      if (ss.length !== (nt ? 1 : 0) || (nt && f3(ss[0].sau) !== f3(a))) bat(id + ': xem trước khác áp thật (' + (ss[0] ? f3(ss[0].sau) : 'không có') + ' / ' + f3(a) + ')');
    }
    if (soCa !== 3005) bat('quét lưới thiếu ca (' + soCa + '/3005)');
    if (loi5.length) sai.push('quét lưới: ' + loi5.join(' | '));
  } catch (e) { sai.push('không chạy được: ' + e.message); }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'TÁI PHÁT: chốt số bia tươi sai cột: ' + sai.join('; '));
}

/* Nhắc hạn gửi kiểm kê (24/12/2026): chỉ nhắc kho chưa gửi, tới khi gửi xong; app KHÔNG khoá nhập (Khoa 25/12). */
async function kiemHanKiemKe() {
  const that = globalThis.fetch, cu = [process.env.SUPABASE_SERVICE_ROLE_KEY, process.env.VAPID_PRIVATE_KEY], sai = [];
  try {
    const { createRequire } = await import('module'), rq = createRequire(import.meta.url), f = rq.resolve('../lib/nhac-kiem-ke.js');
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'thu'; delete process.env.VAPID_PRIVATE_KEY; delete rq.cache[f]; delete rq.cache[rq.resolve('../lib/nhac-dc.js')];
    const { nhacKiemKe } = rq(f);
    if (/kkChanHan|KK_HAN/.test(rq('fs').readFileSync(rq.resolve('../index.html'), 'utf8'))) sai.push('app đang khoá nhập kiểm kê');
    const P = (s, status, ngay, period, ky) => ({ id: 'KK' + s, plant_code: '1', sloc_code: s, status, period: period || '2026-12', chu_ky: ky === 0 ? null : { bp: { ten: 'x' } }, created_at: ngay + 'T09:00:00Z', updated_at: ngay + 'T09:00:00Z' });
    const chay = async ngay => { const tin = [];
      globalThis.fetch = async (u, o = {}) => { u = String(u); let d = [];
        if (o.method === 'POST') tin.push(JSON.parse(o.body)); else if (/count_lists/.test(u)) d = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'z'].map(s => ({ plant_code: '1', sloc_code: s }));
        else if (/kho_dong/.test(u)) d = [{ plant_code: '1', sloc_code: 'z' }];
        else if (/submissions/.test(u)) d = [P('b', 'Chờ duyệt', '2026-12-25'), P('c', 'Đã duyệt', '2026-12-25'), P('d', 'Từ chối', '2026-12-25'), P('e', 'Chờ duyệt', '2026-12-03'), P('f', 'Chờ duyệt', '2026-12-26', '2027-01'), P('g', 'Chờ duyệt', '2026-12-26', '', 0)].filter(x => /in\.\(2026-12,2027-01\)/.test(u) || x.period === '2026-12');
        return { ok: true, status: 200, json: async () => d, text: async () => '' }; };
      await nhacKiemKe({ now: Date.parse(ngay) }); return tin; };
    const t = await chay('2026-12-26T01:00:00Z');
    if (t.map(x => x.sloc_code).join() !== 'a,d,e,f,g') sai.push('nhắc sai kho: ' + t.map(x => x.sloc_code).join());
    const [tf, tg] = ['f', 'g'].map(s => t.find(x => x.sloc_code === s) || { message: '' });   // TÁI PHÁT 28/12: gửi rồi mà báo "chưa gửi"
    if (/chưa gửi/.test(tf.message + tg.message) || !/ghi nhầm kỳ 01\/2027\. Không phải đếm lại/.test(tf.message) || !/CHƯA KÝ/.test(tg.message)) sai.push('TÁI PHÁT: kho đã gửi (ghi nhầm kỳ / chưa ký) vẫn bị báo chưa kiểm kê');
    if (t.slice(0, 3).some(x => x.kind !== 'hankk' || !/28\/12/.test(x.message)) || !/số gửi từ 03\/12/.test((t[2] || {}).message || '')) sai.push('câu nhắc sai');
    const q = await chay('2026-12-29T01:00:00Z'); if (q.map(x => x.sloc_code).join() !== 'a,d,e,f,g' || q.some(x => /app khoá/.test(x.message))) sai.push('qua 28/12 nhắc sai');
    if ((await chay('2026-12-10T01:00:00Z')).length) sai.push('chưa tới hạn đã nhắc');
  } catch (e) { sai.push('không chạy được: ' + e.message); }
  finally { globalThis.fetch = that; ['SUPABASE_SERVICE_ROLE_KEY', 'VAPID_PRIVATE_KEY'].forEach((k, i) => { if (cu[i] === undefined) delete process.env[k]; else process.env[k] = cu[i]; }); }
  ghi('Lỗi đã biết', sai.length ? 'do' : 'ok', 'Nhắc hạn gửi kiểm kê' + (sai.length ? ' sai' : ''), sai.join(' · '));
}

/* Bấm tin ở chuông phải vào thẳng việc (31/12/2026): kế toán / admin dùng màn '…Dash', chạy thật gotoNotif của app. */
function kiemMoTuChuong() {
  const src = HTML.replace(/\r\n/g, '\n'), i = src.indexOf('\nfunction gotoNotif('), sai = [];
  if (i < 0) return ghi('Lỗi đã biết', 'do', 'Mở việc từ chuông: không thấy gotoNotif');
  const ma = src.slice(i + 1, src.indexOf('\n}', i + 1) + 2);
  const mo = (viewer, kind) => { const X = vm.createContext({ session: { role: viewer ? 'admin' : 'nhan_vien' }, ROLES: { admin: { tabs: ['opening', 'dieuchuyen'] }, nhan_vien: { tabs: ['opening', 'dieuchuyen'] } },
    isViewer: () => viewer, hubOpen: {}, activeTab: '', renderNav() {}, renderView() {}, xllVaoKho() {} });
    vm.runInContext(ma + ';gotoNotif({kind:"' + kind + '",message:"Chờ tôi duyệt"})', X); return X.hubOpen; };
  try {
    if (mo(true, 'lechcl').openingDash !== 'xll') sai.push('kế toán bấm tin lệch sau chốt tồn không vào danh sách');
    if (mo(true, 'transfer').dieuchuyenDash !== 'duyet') sai.push('kế toán bấm tin phiếu chờ duyệt không vào màn duyệt');
    if (mo(false, 'lechcl').opening !== 'xem') sai.push('bộ phận bấm tin lệch không vào màn xem tồn đầu kỳ');
  } catch (e) { sai.push('không chạy được: ' + e.message); }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Mở việc từ chuông: ' + sai.join('; '));
}

/* Khoa 24/12/2026: lệch sau chốt tồn quá hạn thì CHƯA khoá, vẫn nhắc nguyên câu. Chạy thật lib/nhac-lech.js với máy chủ giả. */
async function kiemLechQuaHan() {
  const that = globalThis.fetch, cu = process.env.SUPABASE_SERVICE_ROLE_KEY, sai = [];
  try {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'thu';
    const { createRequire } = await import('module'), rq = createRequire(import.meta.url), f = rq.resolve('../lib/nhac-lech.js');
    const chay = async (ngay, khoa) => {
      delete rq.cache[f]; delete rq.cache[rq.resolve('../lib/nhac-dc.js')]; const sua = [], tin = [];
      globalThis.fetch = async (u, o = {}) => {
        u = String(u); const b = o.body ? JSON.parse(o.body) : null; let d = [];
        if (o.method === 'PATCH') { sua.push(b); d = [{ id: 'a' }]; } else if (o.method === 'POST') { if (/notifications/.test(u)) tin.push(b.message); }
        else if (/xu_ly_lech/.test(u)) d = [{ id: 'a', plant_code: '1', sloc_code: '2', period: '2026-11', code: '9', gia_tri: 5, lech: 1, han: '2026-12-25', nhac_lan: 3, nhac_cuoi: '2026-12-24' }];
        return { ok: true, status: 200, json: async () => d, text: async () => JSON.stringify(d) };
      };
      const kq = await rq(f).nhacXuLyLech({ appUrl: '', now: Date.parse(ngay + 'T10:00:00Z'), khoa }); return { kq, sua, tin };
    };
    const a = await chay('2026-12-25'), b = await chay('2026-12-26'), c = await chay('2026-12-26', true);
    if (b.kq.denHang || b.sua.some(x => x.trang_thai) || b.kq.nhac !== 1) sai.push('quá hạn mà vẫn tự chuyển đền hàng hoặc thôi nhắc');
    if (a.tin.length !== 1 || a.tin[0] !== b.tin[0] || !/chuyển ĐỀN HÀNG/.test(b.tin[0])) sai.push('lời nhắc trước và sau hạn phải giữ nguyên');
    if (c.kq.denHang !== 1 || !c.sua.some(x => x.trang_thai === 'den_hang')) sai.push('bật khoá lại mà không chuyển đền hàng');
  } catch (e) { sai.push('không chạy được: ' + e.message); }
  finally { globalThis.fetch = that; if (cu === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = cu; }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Lệch quá hạn: ' + sai.join('; '));
}

/* Khoa 25/12/2026: xử lý được phần nào thì chỉ trừ phần đó, phần còn lại vẫn hiện là còn lệch. App và lời nhắc phải đọc cùng một kiểu ghi. */
async function kiemDaXuLy() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [], lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({}); vm.runInContext(['const XLL_DXL=', 'function xllTach(', 'const xllGT='].map(lay).join('\n') + ';globalThis.F={xllTach,xllGT};', X);
    const t = X.F.xllTach('✔ Đã xử lý 20 CHA · SAP 1\n✔ Đã xử lý 30.5 CHA · SAP 2\nchờ kho', 60);
    if (t.da !== 50.5 || t.con !== 9.5 || t.kl !== 'chờ kho' || t.xl.length !== 2) sai.push('tính sai phần còn lệch (' + JSON.stringify(t) + ')');
    if (X.F.xllTach('✔ Đã xử lý 3 HOP · SAP 1', -3).con !== 0) sai.push('kho dư đã xử lý hết mà vẫn báo còn lệch');
    if (X.F.xllGT({ lech: 60, giaTri: 600, daXL: 50, con: 10 }) !== 100) sai.push('tiền phần còn lệch sai');
    if (!/kt_ket_luan:r\.xl\.concat\(txt/.test(lay('async function xllKetLuan('))) sai.push('kế toán ghi kết luận sẽ đè mất phần đã xử lý');
    const lib = fs.readFileSync(new URL('../lib/nhac-lech.js', import.meta.url), 'utf8'), m = lib.match(/function tienCon\(r\) \{[\s\S]*?\n\}/);
    if (!m || vm.runInNewContext('(' + m[0] + ')')({ lech: 60, gia_tri: 600, kt_ket_luan: '✔ Đã xử lý 20 CHA · a\n✔ Đã xử lý 30 CHA · b' }) !== 100) sai.push('lời nhắc 17h không trừ phần đã xử lý');
  } catch (e) { sai.push('không chạy được: ' + e.message); }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Kế toán đã xử lý: ' + sai.join('; '));
}

/* TÁI PHÁT 24/12/2026: chuỗi chốt tháng Bước 3 → 7 không được đưa số cũ / số trùng vào SAP. Chạy thật phần tính + soát cổng chặn ở từng nút. */
function kiemChotThang() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [], can = (d, c) => { if (!d) sai.push(c); };
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({ L: x => x, fmtSL: x => String(x), maAoMua: () => new Set(), clKho: [], trReqs: [] });
    vm.runInContext(['function _kdau(', 'function xKd(', 'function xBiaTuoi(', 'const _rd=', 'const CS_0D=', 'const _X_11=', 'const _X_CP=', 'function xMot(', 'function csCP(', 'function csPhan(', 'function csL0(', 'function csXuCu(', 'function csTinhDong(', 'function csTinh(', 'function csZBu(', 'function csSoSanh(', 'function csApSap(', 'function csKhacTD(', 'function csCu(',
      'function z55Soat(', 'function ctNgoai(', 'function ctTinh(', 'function xkKyCua(', 'function xkPostCuaKho(', 'function xkNghiPost(', 'function xkDaRa(', 'function xkNgayBu(', 'function xkSaiNgayGS('].map(lay).join('\n').replace(/^let _z55Lech.*$/m, '')
      + "\nlet _xk={ds:[],ngo:[]};const periodVN=x=>x,kyCuaYmd=(y,m,d)=>{if(d>=26){m++;if(m>12){m=1;y++;}}return y+'-'+String(m).padStart(2,'0');};globalThis.F={csTinh,csSoSanh,csApSap,csKhacTD,csCu,z55Soat,ctTinh,xkPostCuaKho,xkDaRa,xkSaiNgayGS,xkNgayBu,dat:x=>{_xk=x;}};", X);
    const F = X.F, k = { plant: '1', sloc: '2' }, d = (cl, them) => ({ code: '1', ten: 'Bột mì', dvt: 'KG', td: 100, nhap: 0, dc: 0, h0: 0, xb: 40, kk: 60 + cl, cl, nhan: 'Chấp nhận', ...them });
    // 1. Z55: file đã post thì tồn SAP đã trừ sẵn, dù cờ trên app còn cũ cũng không được trừ lần hai
    const c1 = { plant_code: '1', sloc_code: '2', dong: F.csTinh(k, [d(-10, { pl: 'dieu_chuyen', dcZ55: [{ code: '1', tu: '1|2', den: '3|4', sl: 10 }] })]) }, sap = cuoi => ({ 1: { dau: 100, nhap: 0, cuoi } });
    can(!F.csSoSanh(c1, sap(90), true).length && !F.csSoSanh(c1, sap(100), false).length, 'Z55 post rồi / chưa post đều phải khớp bản chốt');
    can(!F.csSoSanh(c1, sap(90), false).length && F.csApSap(c1, sap(90), false)[0].xb === c1.dong[0].xb, 'Z55 đã vào SAP mà cờ còn cũ: điều chuyển bị trừ hai lần');
    can(F.csSoSanh(c1, sap(100), true).length === 1, 'Z55 đã post mà SAP thiếu dòng này phải hiện lệch');
    // 2. Mã khớp lúc chốt (gom họ), SAP đổi làm nó lệch thì phải hiện là đang giữ chênh lệch; SAP về số cũ thì hết
    const c2 = { plant_code: '1', sloc_code: '2', dong: F.csTinh(k, [d(0, { nhan: '' })]) }, a2 = F.csApSap(c2, sap(105), true);
    can(c2.dong[0].loai !== 'khop' || (a2[0].loai === 'giu' && Math.abs(a2[0].cl) > 1e-3), 'SAP làm mã đang khớp thành lệch mà không hiện');
    can(F.csApSap({ ...c2, dong: a2 }, sap(100), true)[0].loai === c2.dong[0].loai, 'SAP về số cũ mà nhãn không về như cũ');
    // 3. Bản chốt cũ so với thẩm định
    can(!F.csKhacTD(k, c1, [d(-10, { pl: 'dieu_chuyen', dcZ55: [{ code: '1', tu: '1|2', den: '3|4', sl: 10 }] })]), 'thẩm định không đổi mà báo bản chốt cũ');
    can(F.csKhacTD(k, c1, [d(-10, { pl: 'khac' })]) && F.csKhacTD(k, c1, [d(-10, { nhan: 'KT xử lý' })]) && F.csKhacTD(k, c1, [d(-8, { pl: 'dieu_chuyen', dcZ55: [{ code: '1', tu: '1|2', den: '3|4', sl: 10 }] })]), 'thẩm định đổi phân loại / kết luận / số mà bản chốt không báo cũ');
    can(F.csCu({ tt: 'mo_lai' }) && !F.csCu({ tt: 'da_chot' }), 'kho mở lại thẩm định phải bị chặn');
    // 4. Soát dòng trước khi vào file Z55
    const z = (kho, them) => ({ k: Math.random(), kho, tu: '1|2', den: '3|4', code: '9', sl: 5, nhan: 'Chấp nhận', canh: [], ...them }), so = (ds, post, bang, lech) => F.z55Soat(ds, post || [], new Set(bang || []), lech || (() => true));
    can(so([z('1|2', { nhan: 'KT xử lý' })])[0].khoa, 'dòng không "Chấp nhận" vẫn vào được Z55');
    const p2 = so([z('1|2'), z('1|2', { sl: 6 })], [['1|2', '3|4', '9', 5, '2026-12-01']]);
    can(p2[0].khoa && !p2[1].khoa, 'dòng Z55 đã post vẫn vào được file mới');
    const p3 = so([z('1|2'), z('3|4')]); can(!p3[0].canh.length && p3[1].canh.length, 'hai kho cùng khai một lần chuyển phải chỉ lấy một dòng');
    can(so([z('1|2'), z('3|4', { sl: 7 })]).every(x => x.canh.length), 'hai kho khai khác số phải để anh chọn');
    can(so([z('1|2')], [], ['3|4'], () => false)[0].canh.length, 'kho nhận đang khớp mà không cảnh báo');
    can(!so([z('1|2')], [['1|2', '3|4', '9', 5, '', 'ngo']])[0].khoa && so([z('1|2')], [['1|2', '3|4', '9', 5, '', 'ngo']])[0].canh.length, 'dòng Z55 chưa rõ kết quả phải cảnh báo');
    // 5. Kho đã post: kể cả lần chưa rõ kết quả
    const ls = { loai: 'Z57', ten_file: 'XuatKho_Z57_2026-12_x.xlsx', tom_tat: { kho: [{ plant: '1', sloc: '2' }] } };
    F.dat({ ds: [ls], ngo: [] }); can(F.xkDaRa('2026-12', k).length === 1 && !F.xkDaRa('2026-11', k).length, 'không nhận ra kho đã post Z57');
    F.dat({ ds: [], ngo: [ls] }); can(F.xkDaRa('2026-12', k).length === 1, 'lần post chưa rõ kết quả bị coi như chưa post');
    // 6. Bước 7: chấp nhận mà không đủ xuất bán để trừ thì để anh quyết, không tự giao về bộ phận
    const c7 = { dong: F.csTinh(k, [d(90, { ten: 'Nước suối', dvt: 'CHAI' })]) }, t7 = F.ctTinh(c7, { 1: { dau: 100, nhap: 0, cuoi: 60 } }, { kk: { 1: 150 } }).ds[0];
    can(t7 && t7.cn && !t7.chon && !/không chấp nhận/i.test(t7.goi), 'dòng đã chấp nhận bị giao về bộ phận ở Bước 7');
    // 7. Ngày ghi sổ
    can(F.xkNgayBu('2026-12') === '01.01.2027' && !F.xkSaiNgayGS('2026-12', '') && !F.xkSaiNgayGS('2026-12', '01.01.2027') && !F.xkSaiNgayGS('2026-12', '25.12.2026'), 'ngày ghi sổ đúng mà bị chặn');
    can(['01.12.2026', '01.01.2026', '31.02.2027', '1.1.2027', '10.02.2027'].every(x => F.xkSaiNgayGS('2026-12', x)), 'ngày ghi sổ sai mà không chặn');
  } catch (e) { sai.push('không chạy được: ' + e.message); }
  // 8. Mỗi nút làm đổi số SAP / bản chốt phải đọc MỚI lịch sử post trước, đọc không được thì dừng
  const than = a => { const i = src.indexOf('\n' + a); return i < 0 ? '' : src.slice(i, src.indexOf('\n}\n', i)); };
  // TÁI PHÁT 25/12/2026: kế toán trả bảng khi hạn cũ đã qua thì bộ phận vừa nhận đã bị báo quá hạn
  can(/hanMoi/.test(than('async function clDoiTT(')), 'TÁI PHÁT: trả bảng mà không nới hạn đã qua');
  // TÁI PHÁT 25/12/2026: phiếu lập trước 7h sáng bị lùi một ngày khi vào file Z55 (cắt chữ giờ UTC)
  can(!/createdAt\|\|''\)\.slice\(0,10\)/.test(than('function clXet(')), 'TÁI PHÁT: ngày Z55 lấy theo giờ UTC');
  can(/_xk\.chot\.loi/.test(src) && /Chưa đọc được danh sách file chốt cuối/.test(src), 'TÁI PHÁT: đọc bản chốt / file chốt cuối lỗi mà hiện như chưa có');
  // TÁI PHÁT 25/12/2026: gỡ dòng lệch cũ hoặc lưu dấu chốt tồn không được mà app vẫn báo xong
  can(/chưa gỡ được dòng lệch cũ/.test(than('async function ctGhi(')) && /chưa ghi được dấu đã chốt tồn/.test(than('async function ctGhi(')), 'TÁI PHÁT: Bước 7 ghi hụt mà báo xong');
  // TÁI PHÁT 25/12/2026: đọc chứng từ / giải trình lỗi mà coi như "không có": đòi bộ phận nộp lại, file chốt cuối trống sheet Thẩm định
  can(/if\(!b\|\|b\.error\)throw/.test(than('async function clTai(')) && !/catch\(e\)\{o=\{ds:\[\]\};\}/.test(than('async function ctDungFinal(')) && /chưa đọc được giải trình của bộ phận/.test(than('async function ctGhi(')), 'TÁI PHÁT: nuốt lỗi đọc chứng từ / giải trình');
  for (const [f, ds] of [['async function csChot(', ['sapSoMoi(', 'xkChoLam(']], ['async function mb5bAp(', ['sapSoMoi(', 'xkChoLam(', 'csKiemTD(']], ['async function mb5bSo(', ['sapSoMoi(']], ['async function z57Dung(', ['sapSoMoi(', 'xkChoLam(', 'csKiemTD(']], ['async function ctGhi(', ['sapSoMoi(', 'csKiemTD(', 'xkNghiPost(', 'xkPostCuaKho(']]])
    for (const x of ds) if (!than(f).includes(x)) sai.push(f.replace('async function ', '') + ' thiếu cổng ' + x);
  can(/trung/.test(than('async function sapLenh(')) && /da_huy/.test(than('async function sapLenh(')), 'Đẩy SAP không hỏi khi agent báo trùng lần đã post');
  if (sai.length) ghi('Lỗi đã biết', 'do', 'TÁI PHÁT: chuỗi chốt tháng Bước 3 → 7: ' + sai.join('; '));
}

/* Trợ lý robot (2312-08): chỉ được chạy trên máy người dùng. Gọi máy chủ lúc hiện lên hay lặp theo giờ là cả trăm máy cùng gọi, dễ chạm trần Vercel / Supabase. */
// Phim quay màn thật: màn đã quay phải có, chỗ cần chỉ phải có trên đúng màn đó, chữ trên nút được bấm phải còn trong app
function kiemPhimThat(b, M, app, gon, sai) {
  if (!Array.isArray(b.o) || !b.o.length || !b.lam) sai.push('video ' + b.id + ' thiếu chỗ nằm trong menu hoặc câu "để làm gì"');
  let man = null; const xau = (i, c) => sai.push('video ' + b.id + ' bước ' + (i + 1) + ': ' + c);
  const mo = (id, i) => { man = M.man[id]; if (!man) xau(i, 'chưa quay màn ' + id); };
  b.b.forEach((x, i) => {
    if (x[1]) mo(x[1], i); else if (!i) xau(i, 'thiếu màn');
    String(x[2] || '').split(' ; ').filter(Boolean).forEach(c => {
      const m = c.match(/^(menu|man|bam|chi|go|chon|tep|ky|xa) ?([^=|]*)/); if (!m || !man) return xau(i, 'lệnh hỏng ' + c);
      if (m[1] === 'man') return mo(m[2], i);
      if (m[1] === 'xa') return;
      if (m[1] === 'menu') return (M.vo[man.v || 'nv'] || '').includes((/^sb\w+$/.test(m[2]) ? 'id="' : 'data-n="') + m[2] + '"') || xau(i, 'menu không có mục ' + m[2]);
      const h = man.h + (man.p || ''), v = h.match(new RegExp('<(\\w+)[^>]*data-v="(?:[^"]* )?' + m[2] + '(?: [^"]*)?"[^>]*>([\\s\\S]*?)</\\1>|data-v="(?:[^"]* )?' + m[2] + '(?: [^"]*)?"'));
      if (!v) return xau(i, 'màn không có chỗ ' + m[2]);
      if (m[1] === 'bam' && v[1] === 'button') { const chu = gon((v[2].split(/<[^>]+>/).map(t => t.replace(/&amp;/g, '&')).find(t => /\p{L}/u.test(t)) || '').replace(/([(\d]|KK-)[\s\S]*$/, ''));   /* dòng chữ đầu của nút; phần sau là chú thích */ if (chu && !app.includes(chu)) xau(i, 'nút không còn trong app: ' + chu); }
    });
  });
}

/* 3012-03: khối "Vì sao lệch". Các phần phải cộng bằng số lệch, các bước phải ra Sổ còn; lời giải thích cũ hơn số thì KHÔNG được hiện (nói sai cho bộ phận còn hại hơn không nói). */
function kiemViSaoLech() {
  const html = HTML.replace(/\r\n/g, '\n'), a = html.indexOf('function vsLay('), b = html.indexOf('/* ===== HẾT VÌ SAO LỆCH ===== */'), sai = [];
  if (a < 0 || b < a) return ghi('Số liệu', 'do', 'Mất khối "Vì sao lệch"', '');
  const kt = `const L=t=>t,kyTruoc=()=>'2026-11',fmtSL=v=>String(Math.round(v*1000)/1000).replace('.',','),gtDvt=()=>'chai',skDau=v=>(v>0?'+':v<0?'−':'')+fmtSL(Math.abs(v)),kyKhoang=()=>({tu:new Date(2026,10,26)}),_p2=n=>String(n).padStart(2,'0'),clXbN=()=>'Xuất bán',f0dXuat=()=>false;`;
  const { vsLay, vsPhan, vsBuoc } = vm.runInNewContext(kt + html.slice(a, html.indexOf('/* Khối dùng chung cho bộ phận', a)) + ';({vsLay,vsPhan,vsBuoc})', {});
  const k = { period: '2026-12', plant: '1', sloc: '2' }, vs = { cho: 0, cu: 24, sap: 0, ky: 0, tre: 19, la: 0, ct: { ct: '49', ngay_ct: '25/11', ngay_gs: '01/12' }, dau: 93, dau_sap: 88, nguon: 'dem', nhap: [], dc: [['23/12', 'BGG-1', 'BPZ', -5]], ban: [['SOJU', 63, 1]], b0: [], dem: [] };
  const d = { clT: 24, ts: 1, kk: 25, td: 88, nhap: 0, dc: -24, h0: 0, xb: 63, kp: { vs, muc: [] } };
  const v = vsLay(d); if (!v) return ghi('Số liệu', 'do', 'Vì sao lệch: dòng đúng số mà không hiện giải thích', '');
  const ph = vsPhan(k, d, v), buoc = vsBuoc(k, d, v);
  if (Math.abs(ph.reduce((t, p) => t + p.n, 0) - 24) > 0.01 || ph.length !== 1 || !/93 chai.*69 chai/.test(ph[0].vi)) sai.push('câu "có sẵn từ kỳ trước" sai số: ' + JSON.stringify(ph));
  if (Math.abs(buoc.reduce((t, x) => t + Number(x.n), 0) - 1) > 0.01) sai.push('các bước không ra Sổ còn');
  if (!buoc.some(x => x.tre && x.n === -19) || !buoc.some(x => !x.tre && x.f === 'dc' && x.n === -5)) sai.push('xuất kỳ trước ghi trễ bị lẫn vào Chuyển');
  if (vsLay({ ...d, clT: 19 })) sai.push('số đã đổi mà vẫn hiện lời giải thích cũ');
  if (vsLay({ ...d, kp: {} }) || vsLay({ ...d, kp: null })) sai.push('dòng không có giải thích mà vẫn hiện');
  const kyV = { ...vs, cu: 0, ky: 24, goi: ['Câu hỏi một', 'Câu hỏi hai'] }, pk = vsPhan(k, { ...d, kp: { vs: kyV, muc: [] } }, kyV)[0];
  if ([].concat(pk.do).join('|') !== 'Câu hỏi một|Câu hỏi hai') sai.push('không hiện câu hỏi đúng tình huống của agent');
  if (sai.length) ghi('Số liệu', 'do', 'Khối "Vì sao lệch" nói sai số', sai.join(' · ')); else ghi('Số liệu', 'ok', 'Vì sao lệch: các phần cộng đủ, xuất kỳ trước ghi trễ tách khỏi điều chuyển, lời cũ không hiện');
}
function kiemTroLy() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const khoi = t => (src.match(new RegExp('/\\* >>> TRO-LY:' + t + '[\\s\\S]*?<<< TRO-LY:' + t + ' \\*/')) || [])[0] || '';
  const js = khoi('JS'), noi = khoi('NOI'), css = khoi('CSS');
  if (!js || !noi || !css) sai.push('thiếu khối TRO-LY');
  else {
    // Được tải đúng MỘT thứ: file giọng đọc tĩnh /tieng/*.mp3, khi có người mở video (không hàm, không CSDL)
    const TAI = "fetch('/tieng/'+k+'.mp3')"; if (js.split(TAI).length !== 2) sai.push('chỗ tải giọng đọc không còn như đã duyệt');
    const cam = (js.replace(TAI, '') + noi).match(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|new WebSocket|EventSource|\bsb\s*\.|['"`]\/api\//);
    if (cam) sai.push('robot gọi máy chủ: ' + cam[0]);
    // TÁI PHÁT 23/12/2026: robot dựng lúc app ẩn sau màn PIN nên khung vẽ kẹt 300×150, hiện ra bị ép méo
    if (!/new ResizeObserver\(\(\)=>R\.co\(\)\)/.test(js) || !/doiCo\.observe\(cv\)/.test(js)) sai.push('TÁI PHÁT: khung vẽ robot không tự đo lại, sẽ méo sau màn PIN');
    if (/speechSynthesis/.test(js)) sai.push('video lại mượn giọng của máy: Khoa chốt chỉ một giọng nữ thu sẵn');
    // TÁI PHÁT 23/12/2026: robot đè nút "+" màn đếm kho (máy rộng 360) và nút Excel cuối màn Kiểm kê tuần của bếp
    if (!/G\.classList\.toggle\('lui',v\)/.test(js) || !/addEventListener\('scroll',cuon/.test(js) || !/\.tl\.lui[^{]*\.tl-nut\{transform:translateX\(/.test(css)) sai.push('TÁI PHÁT: robot không nép vào mép khi dưới chân có nút bấm');
    // Khoa 25/12/2026: robot chỉ đi trong nền trống ngoài vùng số liệu (#view), không đủ chỗ thì nép sát mép phải
    if (!/vung:'#view'/.test(noi) || !/le\(\)-102-cho0/.test(js) || !/G\.classList\.toggle\('nep',nep\)/.test(js) || !/\.tl\.nep[^{]*\.tl-nut\{transform:translateX\(/.test(css)) sai.push('TÁI PHÁT: robot lại đi vào vùng số liệu');
    if (/setInterval/.test(noi)) sai.push('phần nối vào app có vòng lặp theo giờ');
    try {
      const w = {}; vm.runInNewContext(js, { window: w, document: undefined, console });
      const K = w.TroLyKienThuc;
      for (const [q, id] of [['giải trình sao em', 'giai_trinh'], ['file excel chênh lệch đâu em', 'excel_app'], ['bấm gửi kế toán không được', 'gt_khong_gui'], ['kế toán trả lại thì làm gì', 'bi_tra'], ['kiểm kê sao em', 'kiem_ke'], ['cần chứng từ là sao', 'gt_mau'], ['hàng 0đ nhập ở đâu', 'hang_0d']]) {
        const r = K.traLoi(q, 'nhan_vien'); if (r.kieu !== 'chac' || r.k.id !== id) sai.push('"' + q + '" ra ' + (r.k ? r.k.id : r.kieu));
      }
      if (!K.viecRieng('doanh thu hôm nay bao nhiêu')) sai.push('câu hỏi số liệu nội bộ không bị chặn khỏi Gemini');
    } catch (e) { sai.push('kiến thức không chạy được: ' + e.message); }
    // Lời hướng dẫn nêu tên nút: đổi chữ trên màn thì phải sửa cả kien-thuc.js, không thì chỉ sai chỗ
    const ngoai = src.replace(js, '').replace(noi, '');
    for (const n of ['Chênh lệch cần giải trình', 'Lưu dòng này', 'Gửi kế toán', 'Thêm lý do cho phần còn lại', 'Giống dòng vừa ghi', 'Phiếu trên app có thể là lý do', 'Dòng chưa xong tiếp theo', 'Chụp ảnh / chọn file', 'Cần bổ sung', 'Gửi bổ sung', 'Cần chứng từ', 'Chưa đủ số lượng', 'Chưa đủ, sẽ bị trả lại', 'Còn dòng ghi dở', 'Xem từng mã trong nhóm', 'Nhầm với mã hàng khác', 'Đủ thông tin'])
      if (!new RegExp(n + '[^\'"`\\n]{0,60}[\'"`](?!\\s*:)').test(ngoai)) sai.push('trên màn không còn chữ "' + n + '"');
    // TÁI PHÁT 24/12/2026: robot còn dạy "quên PIN thì đăng nhập lại rồi tự đặt mã mới", trong khi app bắt quản trị duyệt trước
    try {
      const w = {}; vm.runInNewContext(js, { window: w, document: undefined, console });
      const hd = JSON.stringify([w.TroLyKienThuc.lay('quen_pin'), w.TroLyBai.find(b => b.id === 'quen_pin')]);
      if (!/duyệt/.test(hd) || !/anh Khoa/.test(hd)) sai.push('TÁI PHÁT: hướng dẫn quên PIN không nói phải chờ quản trị duyệt');
      const kho = w.TroLyKienThuc.KHO.map(k => k.id + JSON.stringify([k.dap, k.buoc, k.luu])).join('\n') + JSON.stringify(w.TroLyBai);
      if (/DC-\d{4}/.test(kho)) sai.push('hướng dẫn dùng mã phiếu kiểu cũ DC-…');
    } catch (e) { sai.push('không đọc được hướng dẫn quên PIN: ' + e.message); }
    // Video vẽ lại màn app: chữ trên từng nút, câu hỏi trỏ tới đoạn nào, lệnh bấm vào đâu đều phải có thật
    try {
      const w = {}; vm.runInNewContext(js, { window: w, document: undefined, console });
      const NGOAI_APP = ['Create API key'], gon = s => s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase(), app = gon(ngoai.replace(/"[^"\n]{2,200}"\s*:\s*"/g, ' ').replace(/<[^>]+>/g, ' '));   // bỏ từ điển dịch: chữ chỉ còn ở đó thì chưa chắc còn trên màn
      // Mỗi câu đọc phải có file giọng thu sẵn; sửa lời mà quên thu lại (thu-tieng.py) thì câu đó im tiếng
      const P = w.TroLyPhim, cam_ = new Set(); for (const c of ['gioithieu', 'motthang', '*'].concat(w.TroLyBai.map(b => b.id))) for (const x of P.ds(c)) for (const l of x.loi) { const k = P.khoa(l[1]); if (!w.TroLyTieng[k] || !fs.existsSync(path.join(ROOT, 'tieng', k + '.mp3'))) cam_.add(P.doc(l[1])); }
      if (cam_.size) sai.push(cam_.size + ' câu video chưa có giọng: ' + [...cam_].slice(0, 2).join(' · '));
      for (const b of w.TroLyBai) if (!Array.isArray(b.sd) || b.sd.length !== 2 || b.sd.some(x => !x || x.length > 48)) sai.push('video "' + b.ten + '" thiếu thẻ Sai / Đúng hoặc chữ quá dài');
      for (const b of w.TroLyBai) {
        if (typeof b.b[0][1] === 'string') { kiemPhimThat(b, w.TroLyMan, app, gon, sai); continue; }
        let co = new Set();
        b.b.forEach((x, i) => {
          if (x[1]) { co = new Set(); for (const d of x[1].slice(1)) { const a = d.split('|'); co.add(a[1]); if (a[0] === 'C') a.slice(2).forEach((_, j) => co.add(a[1] + '.' + (j + 1)));
            if (/^[TNP]$/.test(a[0])) { const c = gon(a[2].replace(/ \d+ mã$/, '')); if (!app.includes(c) && !NGOAI_APP.includes(a[2]) && a[0] + b.id !== 'Tkt_giaitrinh') sai.push('video "' + b.ten + '" có nút không còn trong app: ' + a[2]); } } }
          else if (!i) sai.push('video ' + b.id + ' bước 1 thiếu màn');
          String(x[2]).split(' ; ').forEach(c => { const m = c.match(/^(bam|chi|go|nhan|doi|day|bung|an) ([^=]+?)(=|$)/); if (!m || !co.has(m[2])) sai.push('video ' + b.id + ' bước ' + (i + 1) + ' lệnh hỏng: ' + c); });
        });
      }
      for (const k of w.TroLyKienThuc.KHO) if (k.phim) for (const v of k.vai || ['nhan_vien', 'admin']) {
        const m = k.phim.split(':'), n = m[1] ? (m[1].split('-')[1] || m[1].split('-')[0]) - m[1].split('-')[0] + 1 : 0, ds = w.TroLyPhim.ds(k.phim, v);
        if (!ds.length || (n && ds.length !== n)) sai.push('câu "' + k.hoi + '" trỏ tới đoạn video không có: ' + k.phim);
      }
    } catch (e) { sai.push('bộ video không chạy được: ' + e.message); }
  }
  if (sai.length) ghi('Trợ lý', 'do', 'Robot trợ lý: ' + sai.join('; '));
}

// ------------------------------------------------------------------ chạy
const NHAN = { ok: '✅', vang: '🟡', do: '🔴' };
// Mỗi hạng mục chạy riêng: một hạng mục hỏng không được làm mất kết quả các hạng mục khác.
// Bảng kê hàng tiệc (Khoa 31/12/2026): đọc đúng đoàn + ngày + kỳ, hàng kho khác không tính, nộp lại không nhân đôi, chưa chạy SQL thì ẩn thẻ, xét lỗi trước dữ liệu
function kiemBangKeTiec() {
  const src = HTML.replace(/\r\n/g, '\n'), sai = [];
  const lay = a => { const i = src.indexOf('\n' + a); if (i < 0) throw new Error('không thấy ' + a); return src.slice(i + 1).match(/^[\s\S]*?\n(?=(?:async )?(?:function|const|let|var|\/\*))/)[0]; };
  try {
    const X = vm.createContext({ L: x => x, escHtml: x => x, fmtSL: x => String(x), whName: () => 'NH Beer Plaza', DATA: { materials: [{ code: '10168107', uom: 'LIT' }, { code: '10234935', uom: 'CAI' }] }, XLSX: { utils: { sheet_to_json: w => w } } });
    vm.runInContext(['const KY_NGAY_CHOT=', 'const KY_MOC_YMD=', 'function _p2(', 'function kyCuaYmd(', 'function periodOfDate(', 'function periodVN(', 'function vnNorm(', 'const _rd=', 'const GT_DVT=', 'function clHanVN(', 'const bktDvt=', 'function bktKhoa(', 'function bktDoc(', 'function bktId('].map(lay).join('\n'), X);
    const H = ['STT', 'MÃ HÀNG', 'TÊN HÀNG', 'ĐVT', 'SỐ LƯỢNG', 'ĐƠN GIÁ', 'GHI CHÚ'], doc = (td, ...r) => { X.wb = { SheetNames: ['a'], Sheets: { a: [[td], ['Số lượng: 12 PAX'], H, ...r, ['TỔNG TIỀN', null, null, null, 99]] } }; return JSON.parse(vm.runInContext(`JSON.stringify(bktDoc(wb,'1035','2007','2026-12'))`, X)); };
    const a = doc('CHI PHÍ ĐOÀN RWS NGÀY 12/12/2026', [1, 10168107, 'Bia Helles', 'Lít', 2, 0, 'Xuất từ NH BEER PLAZA'], [2, '10234935', 'Khăn lạnh', 'Cái', '3', 0, 'Xuất từ CỔNG THÀNH 1'], [3, '', 'Suất Ăn Buffet', 'phần', 52, 0, ''], [4, '', 'Bia Sun Legacy', 'Lít', '1,5', 0, '']);
    const d = (a.bang || [])[0] || { dong: [] };
    if (d.doan !== 'ĐOÀN RWS' || d.ngay !== '2026-12-12' || d.dong.map(x => x.ma + ':' + x.sl + ':' + x.tinh).join() !== '10168107:2:true,10234935:3:false,:1.5:true') sai.push('đọc bảng kê hàng tiệc sai: ' + JSON.stringify(a).slice(0, 200));
    if (!doc('CHI PHÍ ĐOÀN A NGÀY 27/12/2026', [1, 10168107, 'Bia', 'Lít', 2, 0, '']).loi) sai.push('đoàn ngày 27/12 vẫn nhận vào kỳ 12');
    if (!doc('CHI PHÍ ĐOÀN A', [1, 10168107, 'Bia', 'Lít', 2, 0, '']).loi) sai.push('bảng kê không có ngày vẫn nhận');
    if (doc('CHI PHÍ ĐOÀN A NGÀY 25.12', [1, 10168107, 'Bia', 'Lít', 2, 0, '']).bang?.[0]?.ngay !== '2026-12-25') sai.push('ngày không ghi năm đọc sai');
    if (vm.runInContext(`bktId('1035','2007','2026-12',{ngay:'2026-12-12',doan:'ĐOÀN RWS'})===bktId('1035','2007','2026-12',{ngay:'2026-12-12',doan:'Đoàn  rws'})`, X) !== true) sai.push('nộp lại cùng đoàn có thể nhân đôi');
    if (!/r\.error\|\|\(r\.data\|\|\[\]\)\.length!==row\.length/.test(lay('async function bktNap('))) sai.push('lưu bảng kê không còn kiểm số dòng thật');
    if (!/PGRST205/.test(lay('async function bktTai('))) sai.push('chưa có bảng trên máy chủ mà không ẩn thẻ');
  } catch (e) { sai.push('không chạy được bộ đọc bảng kê: ' + e.message); }
  if (sai.length) ghi('Lỗi đã biết', 'do', 'Bảng kê hàng tiệc: ' + sai.join('; '));
}
const VIEC = [['Cú pháp', kiemCuPhap], ['Số liệu', kiemChinhKiemKe], ['Dữ liệu nhúng', kiemNhung], ['Lỗi đã biết', kiemTaiPhat], ['Lỗi đã biết', kiemNhanGiaiTrinh], ['Lỗi đã biết', kiemGiaThanh], ['Lỗi đã biết', kiemPhieuGiay], ['Lỗi đã biết', kiemDuyetLoat], ['Lỗi đã biết', kiemGiaiTrinhChung], ['Lỗi đã biết', kiemNhacGom], ['Lỗi đã biết', kiemDuViec], ['Lỗi đã biết', kiemXetGiaiTrinh], ['Số liệu', kiemDuChiPhi], ['Lỗi đã biết', kiemChotLoat], ['Số liệu', kiemPhanTreo], ['Lỗi đã biết', kiemKyMacDinh], ['Lỗi đã biết', kiemPhieuNhamFile], ['Lỗi đã biết', kiemKhoaDC], ['Lỗi đã biết', kiemPhamViDL], ['Lỗi đã biết', kiemHanKiemKe], ['Lỗi đã biết', kiemMotDuong], ['Lỗi đã biết', kiemNhapTre], ['Lỗi đã biết', kiemChotBia], ['Lỗi đã biết', kiemChotThang], ['Lỗi đã biết', kiemMoTuChuong], ['Lỗi đã biết', kiemLechQuaHan], ['Lỗi đã biết', kiemDaXuLy], ['Số liệu', kiemViSaoLech], ['Trợ lý', kiemTroLy], ['Lỗi đã biết', kiemGuiThang], ['Lỗi đã biết', kiem0d], ['Lỗi đã biết', kiemBangKeTiec], ['Máy chủ', kiemRaoApi], ['Số liệu', kiemPhanTrang], ['Số liệu', kiemXinQua1000]]
  .concat(OFFLINE ? [] : [['Máy chủ', kiemMayChu], ['CSDL', kiemCsdl], ['Số liệu', kiemSoLieu]]);
for (const [ten, f] of VIEC) {
  try { await f(); }
  catch (e) { ghi(ten, 'do', 'Không kiểm được hạng mục này', String(e && (e.cause && e.cause.code || e.message) || e)); console.error(ten, e); }
}

const dem = k => KQ.filter(x => x.muc === k).length;
const ngay = new Date().toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const dau = dem('do') ? `🔴 KIỂM TRA APP TUẦN ${ngay}: ${dem('do')} lỗi cần xử lý` : dem('vang') ? `🟡 KIỂM TRA APP TUẦN ${ngay}: chạy được, ${dem('vang')} điểm cần để ý` : `✅ KIỂM TRA APP TUẦN ${ngay}: mọi thứ ổn`;
const than = KQ.filter(x => x.muc !== 'ok').map(x => `${NHAN[x.muc]} [${x.nhom}] ${x.ten}${x.chi ? ' — ' + x.chi : ''}`)
  .concat([`(${dem('ok')} hạng mục đạt: ` + KQ.filter(x => x.muc === 'ok').map(x => x.nhom).filter((v, i, a) => a.indexOf(v) === i).join(', ') + ')']);
const tin = [dau, ...than].join('\n');
console.log(tin);
if (OFFLINE) { console.log('(--offline: không gọi Vercel / Supabase / Telegram)'); process.exit(dem('do') ? 1 : 0); }
try { const g = await guiTelegram(esc(tin), { muc: dem('do') ? 'S2' : 'INFO', boQuaGioNgu: true }); if (!g.ok) console.error('Không gửi được Telegram:', g.loi); }
catch (e) { console.error('Không gửi được Telegram:', e.message); }
process.exit(dem('do') ? 1 : 0);
