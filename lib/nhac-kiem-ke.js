// lib/nhac-kiem-ke.js — NHẮC KHO CHƯA GỬI KIỂM KÊ KHI THÁNG CÓ HẠN GẤP (Khoa 24/12/2026)
// Tháng cuối năm báo hạn sáng 28/12. Đây CHỈ là lời nhắc: app KHÔNG khoá nhập (Khoa 25/12). Bot PC chạy 08:00 và 17:00, nhắc kho CHƯA gửi
// tới khi gửi xong; `dung` = ngày kiểm kê kỳ sau, để không nhắc mãi. Chạy trên máy anh Khoa (agent-bao-cao-app), 0 gọi Vercel.
const { daySubs, coKhoaVapid } = require('./web-push');
const { q, tenKho } = require('./nhac-dc');
const HAN = { '2026-12': { tu: '2026-12-24T00:00:00+07:00', han: '2026-12-28T08:00:00+07:00', dung: '2027-01-25T00:00:00+07:00' } };
const kyTruoc = p => { const [y, m] = p.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); };
const kySau = p => { const [y, m] = p.split('-').map(Number); return m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0'); };
const kyVN = p => p.slice(5) + '/' + p.slice(0, 4);
const khoaKho = r => r.plant_code + '|' + r.sloc_code;

/* Đã gửi = phiếu đã duyệt, hoặc đang chờ duyệt và có số ghi từ ngày `tu` trở đi (phiếu gửi nhầm từ đầu tháng không tính là số ngày 25). */
const daGui = (x, tu) => x.status === 'Đã duyệt' || (x.status === 'Chờ duyệt' && Math.max(Date.parse(x.created_at) || 0, Date.parse(x.updated_at) || 0) >= tu);
function cau(ten, ky, cu, tre) {
  return '⏰ ' + ten + ' chưa gửi kiểm kê kỳ ' + ky.slice(5) + '/' + ky.slice(0, 4) + (tre ? '. Đã quá hạn sáng 28/12, kế toán đang chờ số để chốt sổ cuối năm. ' : '. Tháng cuối năm nên đúng sáng 28/12 app khoá, không nhập được nữa để kịp chốt sổ. ')
    + (cu ? 'Phiếu ' + cu.id + ' đang có là số gửi từ ' + new Date(Date.parse(cu.created_at) + 7 * 36e5).toISOString().slice(8, 10) + '/' + cu.created_at.slice(5, 7)
      + ', không phải số ngày 25/12: vào Kiểm kê, bấm "Hủy số cũ, up file mới" (bếp) hoặc "Sửa số / đếm bổ sung phiếu này". ' : '')
    + (tre ? 'Vui lòng gửi ngay.' : 'Vui lòng đếm và gửi xong trong ngày 27/12.');
}
/* Khoa 28/12/2026: nhắc ĐÚNG BỆNH. NH Trú Vũ Đài gửi từ 26/12 nhưng phiếu ghi nhầm kỳ 01, bị báo "chưa gửi" nên đi đếm lại từ đầu.
   Đã gửi mà ghi nhầm kỳ sau -> nói không phải đếm lại; đã gửi mà chưa ký -> bảo ký. Chỉ ai chưa gửi thật mới báo chưa gửi. */
const cauSaiKy = (ten, ky, x) => '⏰ ' + ten + ' ĐÃ gửi kiểm kê, nhưng phiếu ' + x.id + ' đang ghi nhầm kỳ ' + kyVN(x.period) + '. Không phải đếm lại: kế toán sẽ chuyển phiếu về kỳ ' + kyVN(ky) + ', chuyển xong thì vào Kiểm kê, bấm Ký biên bản.';
const cauChuaKy = (ten, ky) => '✍ ' + ten + ' ĐÃ gửi kiểm kê kỳ ' + kyVN(ky) + ' nhưng CHƯA KÝ biên bản. Số đã đếm còn nguyên, không phải đếm lại. Vào Kiểm kê, bấm Ký biên bản.';
/* opt: { now, thu (chỉ xem, không ghi) }. Lỗi đọc dữ liệu thì ném ra, không đoán "chưa gửi". */
async function nhacKiemKe(opt) {
  const o = opt || {}, now = o.now || Date.now(), kq = { phai: 0, daGui: 0, nhac: 0, may: 0, chuaCoMay: [], loi: [], tin: [], saiKy: [], chuaKy: [] };
  const ky = Object.keys(HAN).find(k => now >= Date.parse(HAN[k].tu) && now < Date.parse(HAN[k].dung));
  if (!ky) return Object.assign(kq, { boQua: 'không có kỳ nào đang trong hạn' });
  const [mo, dong, phieu, subs] = await Promise.all([
    q('count_lists?select=plant_code,sloc_code&period=in.(' + ky + ',' + kyTruoc(ky) + ')&limit=1000'), q('kho_dong?select=plant_code,sloc_code&dong=eq.true&limit=1000'),
    q('submissions?select=id,plant_code,sloc_code,status,period,created_at,updated_at,chu_ky&period=in.(' + ky + ',' + kySau(ky) + ')&limit=1000'),
    q('push_subs?select=endpoint,p256dh,auth,plant_code,sloc_code&limit=1000')]);
  for (const [t, d] of [['push_subs', subs], ['submissions', phieu], ['count_lists', mo]]) if (d.length >= 1000) kq.loi.push(t + ' chạm 1.000 dòng, có thể sót kho');
  const nghi = new Set(dong.map(khoaKho)), ds = [...new Set(mo.map(khoaKho))].filter(k => !nghi.has(k)).sort(); kq.phai = ds.length;
  const { sname, pname } = await tenKho('', ds), tu = Date.parse(HAN[ky].tu);
  for (const k of ds) {
    const cua = phieu.filter(x => khoaKho(x) === k), p = cua.filter(x => x.period === ky), g = p.find(x => daGui(x, tu));
    const thieuKy = g && g.status === 'Chờ duyệt' && !(g.chu_ky && g.chu_ky.bp);
    if (g) { kq.daGui++; if (!thieuKy) continue; }
    const [pl, sl] = k.split('|'), ten = pname(pl) + ' · ' + sname(pl, sl);
    const nham = !g && cua.find(x => x.period !== ky && x.status !== 'Từ chối' && Date.parse(x.created_at) >= tu);
    if (thieuKy) kq.chuaKy.push(ten); if (nham) kq.saiKy.push(ten + ' (' + nham.id + ')');
    const msg = thieuKy ? cauChuaKy(ten, ky) : nham ? cauSaiKy(ten, ky, nham) : cau(ten, ky, p.find(x => x.status === 'Chờ duyệt'), now >= Date.parse(HAN[ky].han));
    kq.tin.push(msg); if (o.thu) { kq.nhac++; continue; }
    const r = await fetch((process.env.SUPABASE_URL || '').replace(/\/+$/, '') + '/rest/v1/notifications', { method: 'POST',
      headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + process.env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ id: 'NHK' + now.toString(36) + Math.random().toString(36).slice(2, 6), plant_code: pl, sloc_code: sl, message: msg, kind: thieuKy ? 'kkky' : 'hankk', created_by: 'Nhắc kiểm kê', read_flag: false }) }).catch(e => ({ ok: false, status: e.message }));
    if (!r.ok) { kq.loi.push('Chuông ' + ten + ': HTTP ' + r.status); continue; }
    kq.nhac++;
    const may = [...new Map(subs.filter(z => z.endpoint && khoaKho(z) === k).map(z => [z.endpoint, z])).values()];
    if (!may.length) { kq.chuaCoMay.push(ten); continue; }
    if (!coKhoaVapid()) { kq.loi.push('Thiếu khoá đẩy thông báo'); continue; }
    try { const g = await daySubs('', may, { title: thieuKy ? 'Cần ký biên bản kiểm kê' : nham ? 'Phiếu kiểm kê ghi nhầm kỳ' : 'Hạn gửi kiểm kê', body: msg, url: '/', tag: 'hankk' }); if (g.sent) kq.may += g.sent; else kq.chuaCoMay.push(ten); }
    catch (e) { kq.loi.push('Đẩy máy ' + ten + ': ' + e.message); }
  }
  return kq;
}
module.exports = { nhacKiemKe, HAN };
