// lib/pin-xin.js — XIN CẤP LẠI MÃ PIN, admin duyệt (Khoa 24/12/2026). Gọi từ api/pin.js sau khi đã xác thực người gọi.
// Không có số PIN nào đi qua đây: admin chỉ cho phép, người dùng tự đặt PIN mới nên admin cũng không biết PIN của họ.
const { guiTelegram, esc } = require('./telegram');
const { daySubs } = require('./web-push');
const UUID = /^[0-9a-f-]{36}$/i;

module.exports = async ({ action, b, req, res, me, ho, laAdmin, row, duocDat, supa, DUYET_GIO, XIN_LAI_PHUT }) => {
  const now = Date.now(), ghi = (uid, o, dk) => supa('user_pin?user_id=eq.' + encodeURIComponent(uid) + (dk || '') + '&select=user_id',
    { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(o) });
  const nhatKy = (viec, ct) => supa('audit_log', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ user_name: ho.full_name || me.email || '', role: ho.role || '', action: viec, detail: ct }) }).catch(() => {});
  /* push_subs chỉ lưu TÊN người dùng: tên trùng nhau thì thôi không đẩy, kẻo báo nhầm người */
  const dayToi = async (ten, tin) => { try {
    if (!ten || ((await supa('profiles?full_name=eq.' + encodeURIComponent(ten) + '&select=id&limit=2', { method: 'GET' })) || []).length !== 1) return;
    const s = await supa('push_subs?select=endpoint,p256dh,auth&user_name=eq.' + encodeURIComponent(ten), { method: 'GET' });
    await daySubs('', [...new Map((s || []).filter(x => x.endpoint).map(x => [x.endpoint, x])).values()], tin);
  } catch (e) { /* đẩy tin hỏng không chặn việc chính, yêu cầu vẫn nằm trong app */ } };

  if (action === 'xin') {
    if (!row) return res.status(400).json({ error: 'chua_co_pin' });
    if (laAdmin) return res.status(400).json({ error: 'admin_tu_dat' });
    if (duocDat) return res.status(200).json({ ok: true, duocDat: true });
    /* đã xin trong 15 phút thì không báo lại: chống bấm liên tục làm ngập Telegram. Điều kiện nằm trong lệnh ghi nên bấm song song cũng chỉ báo một lần */
    const cu = new Date(now - XIN_LAI_PHUT * 60e3).toISOString();
    const k = await ghi(me.id, { xin_luc: new Date(now).toISOString() }, '&or=(xin_luc.is.null,xin_luc.lt.' + encodeURIComponent(cu) + ')');
    if (k && k.length) {
      const ten = ho.full_name || me.email || '';
      await Promise.all([
        nhatKy('Xin cấp lại mã PIN', ten),
        guiTelegram('🔐 <b>Xin cấp lại mã PIN</b>\n' + esc(ten) + ' · ' + esc(me.email || '') + '\nGọi xác nhận đúng người rồi mở app → Phân quyền &amp; người dùng → Yêu cầu cấp lại mã PIN.', { hetGio: 4000 }).catch(() => {}),
        (async () => { const ad = await supa('profiles?role=eq.admin&status=eq.active&select=full_name', { method: 'GET' }).catch(() => []);
          for (const x of ad || []) await dayToi(x.full_name, { title: 'Xin cấp lại mã PIN', body: ten + ' đang chờ duyệt.', url: '/', tag: 'pinxin' }); })(),
      ]);
    }
    return res.status(200).json({ ok: true, xin: true });
  }

  /* từ đây chỉ admin đã nhập đúng PIN của chính mình */
  if (!laAdmin) return require('./ao').traAo(res, 'pin', 'tài khoản không phải admin cố duyệt mã PIN', req, b);
  if (!(await require('./xac-thuc').phienMoPin(req))) return res.status(403).json({ error: 'chua_mo_pin' });

  if (action === 'ds_xin') {
    const ds = await supa('user_pin?xin_luc=not.is.null&select=user_id,xin_luc,khoa,so_sai&order=xin_luc.asc&limit=200', { method: 'GET' }) || [];
    const p = ds.length ? await supa('profiles?id=in.(' + ds.map(x => x.user_id).join(',') + ')&select=id,full_name,email,role,status', { method: 'GET' }) : [];
    const theo = new Map((p || []).map(x => [x.id, x]));
    return res.status(200).json({ ds: ds.map(x => { const q = theo.get(x.user_id) || {}; return { id: x.user_id, ten: q.full_name || '', email: q.email || '', vai: q.role || '', luc: x.xin_luc, khoa: !!x.khoa && Number(x.so_sai) > 0 }; }) });
  }

  const uid = String(b.userId || '');
  if (!UUID.test(uid)) return res.status(400).json({ error: 'Thiếu userId' });
  const p = ((await supa('profiles?id=eq.' + uid + '&select=full_name,email,status', { method: 'GET' })) || [])[0] || {};
  const ten = p.full_name || p.email || uid;
  if (action === 'tu_choi') {
    const k = await ghi(uid, { xin_luc: null }, '&xin_luc=not.is.null');
    if (!k || !k.length) return res.status(409).json({ error: 'het_yeu_cau' });
    await nhatKy('Từ chối cấp lại mã PIN', 'Cho tài khoản: ' + ten);
    await dayToi(p.full_name, { title: 'Mã PIN', body: 'Quản trị chưa duyệt yêu cầu cấp lại mã PIN. Liên hệ anh Khoa để được hỗ trợ.', url: '/', tag: 'pinxin' });
    return res.status(200).json({ ok: true });
  }
  if (p.status !== 'active') return res.status(409).json({ error: 'tai_khoan_khoa' });
  /* chỉ duyệt khi còn yêu cầu; PIN cũ khoá ngay, máy đang mở app của người đó cũng khoá.
     Đóng phiên TRƯỚC: hỏng ở bước này thì chưa duyệt gì, bấm lại được; không có cảnh báo "chưa đổi gì" mà thật ra đã duyệt */
  const dongPhien = () => supa('user_pin_mo?user_id=eq.' + uid, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  if (!((await supa('user_pin?user_id=eq.' + uid + '&xin_luc=not.is.null&select=user_id', { method: 'GET' })) || []).length) return res.status(409).json({ error: 'het_yeu_cau' });
  await dongPhien();
  const k = await ghi(uid, { xin_luc: null, cho_den: new Date(now + DUYET_GIO * 3600e3).toISOString(), cho_by: ho.full_name || me.email || 'admin', khoa: true, so_sai: 0 }, '&xin_luc=not.is.null');
  if (!k || !k.length) return res.status(409).json({ error: 'het_yeu_cau' });
  await dongPhien().catch(() => {});   // phiên vừa mở xen giữa hai lệnh
  await nhatKy('Duyệt cấp lại mã PIN', 'Cho tài khoản: ' + ten);
  await dayToi(p.full_name, { title: 'Đã duyệt cấp lại mã PIN', body: 'Mở app, đăng nhập bằng email và mật khẩu rồi đặt mã PIN mới trong 24 giờ.', url: '/', tag: 'pinxin' });
  return res.status(200).json({ ok: true, ten });
};
