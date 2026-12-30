// lib/nhac-giai-trinh.js — NHẮC BỘ PHẬN GIẢI TRÌNH CHÊNH LỆCH (Khoa 15/12/2026: "bot nhắc riêng việc giải trình, chuông + đẩy cho từng kho mỗi ngày").
//
// Mỗi kho MỘT tin / ngày (chuông kind 'clgt' — bấm vào mở màn Kiểm kê, nơi bộ phận có thẻ giải trình — + đẩy về máy), gom 2 việc:
//  1. Bảng chênh lệch 'cho_gt' (bộ phận chưa bấm Gửi kế toán): số dòng còn trống giải trình (đếm như app: clCanGT = dòng nhóm
//     hoặc dòng không thuộc nhóm), hạn nộp (cl_kho.han) — còn mấy ngày / đã quá hạn.
//  2. Bảng đã gửi ('da_gui' / 'dang_td') có dòng kế toán yêu cầu bổ sung chứng từ mà bộ phận chưa gửi (cl_dong.ct_trang_thai = 'cho').
// Bỏ qua bảng thử (nguon bắt đầu "thử" — chỉ admin thấy). Chống nhắc lặp KHÔNG cần cột mới: hôm nay đã có tin 'clgt' của
// "Hệ thống" cho kho đó thì bỏ qua (chạy lại trong ngày không gửi hai lần).
// Gọi từ: agent-bao-cao-app (máy anh Khoa, 17h, cùng nhắc duyệt ĐC + nhắc lệch) và api/nhac-dc.js (gọi tay).

const { tenKho, q } = require('./nhac-dc');
const { daySubs, coKhoaVapid } = require('./web-push');
const SUPA_URL = (process.env.SUPABASE_URL || 'https://jygrdbuwveitrlfuwigs.supabase.co').replace(/\/+$/, '');
const SVC = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const H = (them) => Object.assign({ apikey: SVC, Authorization: 'Bearer ' + SVC }, them || {});
const ngayVN = t => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);
const dmy = s => String(s || '').slice(8, 10) + '/' + String(s || '').slice(5, 7) + '/' + String(s || '').slice(0, 4);
const kyVN = p => String(p || '').slice(5, 7) + '/' + String(p || '').slice(0, 4);
const trong = x => !String(x == null ? '' : x).trim();
const KIND = 'clgt', BOT = 'Hệ thống';

async function baoKho(appUrl, p, s, msg, kq) {
  try {
    const r = await fetch(SUPA_URL + '/rest/v1/notifications', { method: 'POST',
      headers: H({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
      body: JSON.stringify({ id: 'NGT' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), plant_code: p, sloc_code: s,
        message: msg, kind: KIND, created_by: BOT, read_flag: false }) });
    if (r.ok) kq.thongBao++; else { kq.loi.push('Ghi thông báo ' + p + '|' + s + ' HTTP ' + r.status); return; }
  } catch (e) { kq.loi.push('Ghi thông báo: ' + e.message); return; }
  if (!appUrl && !coKhoaVapid()) { kq.pushBoQua = (kq.pushBoQua || 0) + 1; return; }
  try {
    const subs = await q('push_subs?select=endpoint,p256dh,auth&plant_code=eq.' + p + '&sloc_code=eq.' + s);
    const uniq = [...new Map(subs.filter(z => z.endpoint).map(z => [z.endpoint, z])).values()];
    await daySubs(appUrl, uniq, { title: 'Giải trình chênh lệch', body: msg, url: '/', tag: 'clgt-nhac' });
  } catch (e) { kq.loi.push('Đẩy thông báo: ' + e.message); }
}

/* Dòng chỉ là lệch kỳ trước / phiếu chưa lên SAP: app không bắt giải trình (clChiTreo trong index.html) nên chuông cũng không được đòi (26/12/2026) */
const chiTreo = d => { const t = Number((d.khop || {}).treo) || 0; return Math.abs(t) >= 0.0015 && Math.abs((Number(d.chenh_lech) || 0) - t) < 0.0015; };
/* Bánh, xiên nướng do xưởng làm, nhập giá thành sau: bộ phận không giải trình nên không nhắc (clGiaThanh trong index.html, Khoa 30/12/2026) */
const kd = s => String(s || '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[^\x00-\x7f]/g, '').trim();
const giaThanh = d => { const t = kd(d.ten_hang); return !d.la_nhom && ((t.startsWith('bnc_') && /xien|que|nuong|banh|tau hu|croissant|pain au|danish/.test(t)) || t.includes('banh tieu')); };

/* opt: { appUrl, now (để thử), thu (chỉ đếm, không ghi) } */
async function nhacGiaiTrinh(opt) {
  const o = opt || {}, kq = { kho: 0, dongTrong: 0, dongBoSung: 0, thongBao: 0, daNhacHomNay: 0, loi: [] };
  if (!SVC) return Object.assign(kq, { boQua: 'thiếu khoá service' });
  const now = o.now || Date.now(), homNay = ngayVN(now);
  let khos;
  try { khos = await q('cl_kho?select=id,period,plant_code,sloc_code,trang_thai,han,nguon&trang_thai=in.(cho_gt,da_gui,dang_td)'); }
  catch (e) { if (/cl_kho|42P01|schema cache/i.test(e.message)) return Object.assign(kq, { boQua: 'chưa có bảng cl_kho' }); throw e; }
  khos = khos.filter(k => !/^thử/i.test(String(k.nguon || '')));
  if (!khos.length) return kq;
  // Dòng của các bảng đó (phân trang 1.000 — bảng chênh lệch cả công ty dễ quá 1.000 dòng)
  const ids = khos.map(k => k.id), dong = []; let cot = ',chenh_lech,khop';
  for (let i = 0; i < ids.length; i += 40) {
    const nhom = ids.slice(i, i + 40).map(x => '"' + x.replace(/"/g, '') + '"').join(',');
    for (let off = 0; ; off += 1000) {
      const doc = () => q('cl_dong?select=id,kho_id,ten_hang,la_nhom,nhom,giai_trinh,ct_trang_thai' + cot + '&kho_id=in.(' + encodeURIComponent(nhom) + ')&order=id&limit=1000&offset=' + off);
      let r; try { r = await doc(); } catch (e) { if (!cot || !/khop/.test(e.message)) throw e; cot = ''; r = await doc(); }   // máy chủ chưa chạy SQL PHẦN 66
      dong.push(...r); if (r.length < 1000) break;
    }
  }
  const theoBang = new Map(); dong.forEach(d => { if (!theoBang.has(d.kho_id)) theoBang.set(d.kho_id, []); theoBang.get(d.kho_id).push(d); });
  // Gom theo kho (một kho có thể có bảng nhiều kỳ)
  const viec = new Map();
  for (const k of khos) {
    const ds = theoBang.get(k.id) || [];
    const key = k.plant_code + '|' + k.sloc_code;
    if (!viec.has(key)) viec.set(key, []);
    if (k.trang_thai === 'cho_gt') {
      const n = ds.filter(d => (d.la_nhom || !d.nhom) && !chiTreo(d) && !giaThanh(d) && trong(d.giai_trinh)).length;
      viec.get(key).push({ loai: 'gt', ky: k.period, han: k.han, n });
    } else {
      const n = ds.filter(d => d.ct_trang_thai === 'cho').length;
      if (n) viec.get(key).push({ loai: 'ct', ky: k.period, n });
    }
  }
  for (const [key, v] of [...viec]) if (!v.length) viec.delete(key);
  if (!viec.size) return kq;
  // Hôm nay đã nhắc kho nào rồi (chống lặp khi chạy lại trong ngày)
  const dauNgay = new Date(Date.parse(homNay + 'T00:00:00+07:00')).toISOString();
  let daNhac = new Set();
  try {
    const nt = await q('notifications?select=plant_code,sloc_code&kind=eq.' + KIND + '&created_by=eq.' + encodeURIComponent(BOT) + '&created_at=gte.' + encodeURIComponent(dauNgay));
    daNhac = new Set(nt.map(x => x.plant_code + '|' + x.sloc_code));
  } catch (e) { kq.loi.push('Đọc thông báo hôm nay: ' + e.message); return kq; }   // không biết đã nhắc chưa thì KHÔNG gửi (tránh nhắc lặp)
  const { sname, pname } = await tenKho(o.appUrl, [...viec.keys()]);
  for (const [key, v] of viec) {
    const [p, s] = key.split('|');
    if (daNhac.has(key)) { kq.daNhacHomNay++; continue; }
    const cau = [];
    for (const x of v.sort((a, b) => String(a.ky).localeCompare(String(b.ky)))) {
      if (x.loai === 'gt') {
        kq.dongTrong += x.n;
        let hanTxt = '';
        if (x.han) { const con = Math.round((Date.parse(x.han + 'T00:00:00+07:00') - Date.parse(homNay + 'T00:00:00+07:00')) / 864e5);
          hanTxt = con < 0 ? ' — ĐÃ QUÁ HẠN ' + dmy(x.han) : con === 0 ? ' — HẠN HÔM NAY' : ' — hạn ' + dmy(x.han) + ' (còn ' + con + ' ngày)'; }
        cau.push('bảng chênh lệch kỳ ' + kyVN(x.ky) + (x.n ? ' còn ' + x.n + ' dòng CHƯA giải trình' : ' đã ghi đủ giải trình nhưng CHƯA bấm Gửi kế toán') + hanTxt);
      } else {
        kq.dongBoSung += x.n;
        cau.push('kỳ ' + kyVN(x.ky) + ' có ' + x.n + ' dòng kế toán yêu cầu BỔ SUNG CHỨNG TỪ');
      }
    }
    kq.kho++;
    if (o.thu) continue;
    await baoKho(o.appUrl, p, s, '📝 ' + pname(p) + ' · ' + sname(p, s) + ': ' + cau.join('; ')
      + '. Vào Kiểm kê → thẻ Giải trình chênh lệch, ghi lý do từng dòng / đính kèm chứng từ rồi bấm Gửi kế toán.', kq);
  }
  return kq;
}

module.exports = { nhacGiaiTrinh, chiTreo, giaThanh };
