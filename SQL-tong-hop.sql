-- PHẦN 1–47: xem SQL-tong-hop-phan-01-47.sql (cùng thư mục, đưa vào git 18/12/2026).

-- ============================================================
-- PHẦN 48 — KÝ SỐ PHIẾU ĐIỀU CHUYỂN (paperless) — 26/11/2026, bản 2611-04
-- Theo cách app BCSX-SKB ký phiếu nhập: chữ ký mẫu vẽ tay + nhập PIN lúc ký + mã băm SHA-256 nội dung phiếu.
-- (A) chu_ky_mau: mẫu chữ ký theo tài khoản, KHÔNG sửa / xoá (vẽ lại = thêm mẫu mới, phiếu cũ vẫn hiện nét ký cũ).
--     Chỉ cổng /api/ky (khoá service role) GHI được — vẽ lại phải qua PIN ở máy chủ. Người đăng nhập đọc được để hiện chữ ký.
-- (B) transfer_requests.chu_ky: { lap, giao, nhan, duyet } — chỉ cổng /api/ky ghi được (trigger chặn mọi đường khác).
--     Phiếu lập từ 27/11/2026: duyệt / nhận (sang Đã duyệt) phải có chữ ký người lập + chữ ký ô duyệt; quay về Chờ duyệt
--     (admin mở lại / bỏ từ chối) thì tự gỡ chữ ký giao · nhận · duyệt.
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
create table if not exists public.chu_ky_mau (
  id       text primary key,                 -- '<uid>_<yyyyMMddHHmmss>'
  user_id  uuid not null,
  ten      text,
  ma_nv    text,
  net      text not null,                    -- nét vẽ dạng đường SVG 'M x y L x y ...'
  rong     int,
  cao      int,
  bam      text,                             -- SHA-256 của 'ten|net'
  tao_luc  timestamptz not null default now()
);
create index if not exists chu_ky_mau_user_idx on public.chu_ky_mau (user_id, id desc);
alter table public.chu_ky_mau enable row level security;
alter table public.transfer_requests add column if not exists chu_ky jsonb;

do $$
begin
  execute 'drop policy if exists ckm_read on public.chu_ky_mau';
  execute 'create policy ckm_read on public.chu_ky_mau for select to authenticated using (true)';
  execute 'drop policy if exists pin_cong on public.chu_ky_mau';
  execute 'create policy pin_cong on public.chu_ky_mau as restrictive for all to authenticated using ((select public.pin_mo())) with check ((select public.pin_mo()))';
  execute 'drop policy if exists ver_cong on public.chu_ky_mau';
  execute 'create policy ver_cong on public.chu_ky_mau as restrictive for all to authenticated using ((select public.ver_ok())) with check ((select public.ver_ok()))';
end $$;

create or replace function public.dc_chu_ky_rao() returns trigger
language plpgsql as $fn$
declare
  may_chu boolean := coalesce(auth.role(), '') = 'service_role';
  moc timestamptz := '2026-11-27 00:00:00+07';
  o_duyet text;
begin
  if tg_op = 'INSERT' then
    if new.chu_ky is not null and not may_chu then raise exception 'CHU_KY_CHI_MAY_CHU' using errcode = '42501'; end if;
    return new;
  end if;
  if new.chu_ky is distinct from old.chu_ky and not may_chu then
    raise exception 'CHU_KY_CHI_MAY_CHU' using errcode = '42501';
  end if;
  -- Quay về Chờ duyệt: chữ ký duyệt / nhận cũ hết hiệu lực
  if new.status = 'Chờ duyệt' and old.status is distinct from 'Chờ duyệt' and new.chu_ky is not null then
    new.chu_ky := new.chu_ky - 'giao' - 'nhan' - 'duyet';
  end if;
  -- Duyệt / nhận phiếu lập từ ngày áp dụng: phải đủ chữ ký
  if new.status = 'Đã duyệt' and old.status is distinct from 'Đã duyệt' and not may_chu
     and coalesce(new.created_at, now()) >= moc then
    o_duyet := case new.kind when 'du' then 'nhan' when 'huy' then 'duyet' else 'giao' end;
    if new.chu_ky is null or (new.chu_ky -> 'lap') is null then
      raise exception 'CAN_KY_LAP: phiếu chưa có chữ ký người lập' using errcode = '42501';
    end if;
    if (new.chu_ky -> o_duyet) is null then
      raise exception 'CAN_KY_DUYET: phiếu chưa có chữ ký duyệt' using errcode = '42501';
    end if;
  end if;
  return new;
end $fn$;

drop trigger if exists dc_chu_ky_rao on public.transfer_requests;
create trigger dc_chu_ky_rao before insert or update on public.transfer_requests
  for each row execute function public.dc_chu_ky_rao();

-- Kiểm: bảng mẫu có 3 policy (ckm_read, pin_cong, ver_cong) · cột chu_ky có · trigger có
select (select count(*) from pg_policies where tablename = 'chu_ky_mau') as so_policy_mau,
       (select count(*) from information_schema.columns where table_name = 'transfer_requests' and column_name = 'chu_ky') as co_cot_chu_ky,
       (select count(*) from pg_trigger where tgname = 'dc_chu_ky_rao') as co_trigger;

-- ============================================================
-- PHẦN 49 — KÝ SỐ ĐIỀU CHUYỂN v2 + KẾ TOÁN CHỐT THÁNG — 26/11/2026, bản 2611-05 (thay trigger PHẦN 48)
-- Khoa: ai LẬP phiếu không quan trọng — chỉ cần chữ ký NGƯỜI XUẤT (giao) và NGƯỜI NHẬN (nhan); hủy: kho hủy (giao) + kế toán (duyet).
--   xin : giao (bên cho, lúc duyệt)  · nhan (bên xin, lúc nhận hàng)
--   du  : giao (bên chuyển, lúc lập) · nhan (bếp, lúc nhận = lúc duyệt)
--   huy : giao (kho hủy, lúc lập)    · duyet (kế toán, lúc duyệt)
-- Kế toán tải PDF phiếu cả tháng = CHỐT: ô 'kt' trong chu_ky. Phiếu đã chốt KHOÁ: không đổi trạng thái / số / chữ ký, không xoá.
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
create or replace function public.dc_chu_ky_rao() returns trigger
language plpgsql as $fn$
declare
  may_chu boolean := coalesce(auth.role(), '') = 'service_role';
  moc timestamptz := '2026-11-27 00:00:00+07';
  o_duyet text;
begin
  if tg_op = 'DELETE' then
    if old.chu_ky ? 'kt' then raise exception 'PHIEU_DA_CHOT: phiếu kế toán đã chốt, không xoá được' using errcode = '42501'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.chu_ky is not null and not may_chu then raise exception 'CHU_KY_CHI_MAY_CHU' using errcode = '42501'; end if;
    return new;
  end if;
  -- Phiếu kế toán đã chốt: khoá mọi thay đổi nội dung
  if old.chu_ky ? 'kt' and (new.status is distinct from old.status or new.items is distinct from old.items
       or new.period is distinct from old.period or new.chu_ky is distinct from old.chu_ky) then
    raise exception 'PHIEU_DA_CHOT: phiếu kế toán đã chốt, không sửa được' using errcode = '42501';
  end if;
  if new.chu_ky is distinct from old.chu_ky and not may_chu then
    raise exception 'CHU_KY_CHI_MAY_CHU' using errcode = '42501';
  end if;
  -- Quay về Chờ duyệt (mở lại / bỏ từ chối): chữ ký lúc duyệt / nhận cũ hết hiệu lực; chữ ký người xuất lúc lập (hàng dư / hủy) giữ
  if new.status = 'Chờ duyệt' and old.status is distinct from 'Chờ duyệt' and new.chu_ky is not null then
    if new.kind in ('du', 'huy') then new.chu_ky := new.chu_ky - 'nhan' - 'duyet';
    else new.chu_ky := new.chu_ky - 'giao' - 'nhan'; end if;
  end if;
  -- Duyệt / nhận phiếu lập từ ngày áp dụng: phải có chữ ký ô duyệt (hàng dư / hủy: thêm chữ ký người xuất lúc lập)
  if new.status = 'Đã duyệt' and old.status is distinct from 'Đã duyệt' and not may_chu
     and coalesce(new.created_at, now()) >= moc then
    o_duyet := case new.kind when 'du' then 'nhan' when 'huy' then 'duyet' else 'giao' end;
    if new.kind in ('du', 'huy') and (new.chu_ky is null or (new.chu_ky -> 'giao') is null) then
      raise exception 'CAN_KY_XUAT: phiếu chưa có chữ ký người xuất' using errcode = '42501';
    end if;
    if new.chu_ky is null or (new.chu_ky -> o_duyet) is null then
      raise exception 'CAN_KY_DUYET: phiếu chưa có chữ ký duyệt' using errcode = '42501';
    end if;
  end if;
  return new;
end $fn$;

drop trigger if exists dc_chu_ky_rao on public.transfer_requests;
create trigger dc_chu_ky_rao before insert or update or delete on public.transfer_requests
  for each row execute function public.dc_chu_ky_rao();

-- Kiểm: trigger bắt cả DELETE (ra 1)
select count(*) as trigger_co_delete from pg_trigger t join pg_class c on c.oid = t.tgrelid
 where t.tgname = 'dc_chu_ky_rao' and c.relname = 'transfer_requests' and (t.tgtype & 8) <> 0;

-- ============================================================
-- PHẦN 50 — KÝ SỐ BIÊN BẢN KIỂM KÊ + CHỤP ẢNH CHỮ KÝ — 26/11/2026, bản 2611-10
-- (A) chu_ky_mau.anh: chữ ký CHỤP ẢNH trên giấy (PNG nền trong suốt) — thay cho nét vẽ tay khi người dùng vẽ xấu.
-- (B) submissions.chu_ky: { bp: bộ phận kiểm kê ký, kt: kế toán ký lúc duyệt } — chỉ cổng /api/ky (service role) ghi.
--     Sửa số / tiểu kho của phiếu sau khi ký -> chữ ký tự gỡ (phải ký lại). Hủy duyệt (về Chờ duyệt) -> gỡ chữ ký kế toán.
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
alter table public.chu_ky_mau add column if not exists anh text;
alter table public.submissions add column if not exists chu_ky jsonb;

create or replace function public.kk_chu_ky_rao() returns trigger
language plpgsql as $fn$
declare
  may_chu boolean := coalesce(auth.role(), '') = 'service_role';
begin
  if tg_op = 'INSERT' then
    if new.chu_ky is not null and not may_chu then new.chu_ky := null; end if;
    return new;
  end if;
  if new.chu_ky is distinct from old.chu_ky and not may_chu then
    raise exception 'CHU_KY_CHI_MAY_CHU' using errcode = '42501';
  end if;
  -- Số đếm đổi sau khi ký: chữ ký cũ hết hiệu lực
  if (new.items is distinct from old.items or new.zones is distinct from old.zones) and new.chu_ky is not null then
    new.chu_ky := null;
  end if;
  -- Hủy duyệt (về Chờ duyệt): gỡ chữ ký kế toán
  if new.status = 'Chờ duyệt' and old.status is distinct from 'Chờ duyệt' and new.chu_ky is not null then
    new.chu_ky := new.chu_ky - 'kt';
  end if;
  return new;
end $fn$;

drop trigger if exists kk_chu_ky_rao on public.submissions;
create trigger kk_chu_ky_rao before insert or update on public.submissions
  for each row execute function public.kk_chu_ky_rao();

-- Kiểm: ra 1 · 1 · 1
select (select count(*) from information_schema.columns where table_name = 'chu_ky_mau' and column_name = 'anh') as co_cot_anh,
       (select count(*) from information_schema.columns where table_name = 'submissions' and column_name = 'chu_ky') as co_cot_chu_ky_kk,
       (select count(*) from pg_trigger where tgname = 'kk_chu_ky_rao') as co_trigger;

-- ============================================================
-- PHẦN 51 — PHIẾU XIN: NGƯỜI XIN KÝ Ô "NGƯỜI NHẬN" LÚC LẬP — 27/11/2026, bản 2711-02
-- Khoa: người đi xin chính là người nhận hàng -> ký luôn khi lập phiếu, bỏ bước "Xác nhận đã nhận hàng" sau duyệt.
-- Chỉ đổi một chỗ của trigger PHẦN 49: mở lại / bỏ từ chối phiếu xin thì GIỮ chữ ký người nhận (đã ký lúc lập), chỉ gỡ người xuất.
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
create or replace function public.dc_chu_ky_rao() returns trigger
language plpgsql as $fn$
declare
  may_chu boolean := coalesce(auth.role(), '') = 'service_role';
  moc timestamptz := '2026-11-27 00:00:00+07';
  o_duyet text;
begin
  if tg_op = 'DELETE' then
    if old.chu_ky ? 'kt' then raise exception 'PHIEU_DA_CHOT: phiếu kế toán đã chốt, không xoá được' using errcode = '42501'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.chu_ky is not null and not may_chu then raise exception 'CHU_KY_CHI_MAY_CHU' using errcode = '42501'; end if;
    return new;
  end if;
  -- Phiếu kế toán đã chốt: khoá mọi thay đổi nội dung
  if old.chu_ky ? 'kt' and (new.status is distinct from old.status or new.items is distinct from old.items
       or new.period is distinct from old.period or new.chu_ky is distinct from old.chu_ky) then
    raise exception 'PHIEU_DA_CHOT: phiếu kế toán đã chốt, không sửa được' using errcode = '42501';
  end if;
  if new.chu_ky is distinct from old.chu_ky and not may_chu then
    raise exception 'CHU_KY_CHI_MAY_CHU' using errcode = '42501';
  end if;
  -- Quay về Chờ duyệt (mở lại / bỏ từ chối): chữ ký lúc duyệt / nhận cũ hết hiệu lực; chữ ký lúc lập (xin: người nhận · hàng dư / hủy: người xuất) giữ
  if new.status = 'Chờ duyệt' and old.status is distinct from 'Chờ duyệt' and new.chu_ky is not null then
    if new.kind in ('du', 'huy') then new.chu_ky := new.chu_ky - 'nhan' - 'duyet';
    elsif new.kind = 'xin' then new.chu_ky := new.chu_ky - 'giao';   -- giữ chữ ký người nhận (ký lúc lập)
    else new.chu_ky := new.chu_ky - 'giao' - 'nhan'; end if;
  end if;
  -- Duyệt / nhận phiếu lập từ ngày áp dụng: phải có chữ ký ô duyệt (hàng dư / hủy: thêm chữ ký người xuất lúc lập)
  if new.status = 'Đã duyệt' and old.status is distinct from 'Đã duyệt' and not may_chu
     and coalesce(new.created_at, now()) >= moc then
    o_duyet := case new.kind when 'du' then 'nhan' when 'huy' then 'duyet' else 'giao' end;
    if new.kind in ('du', 'huy') and (new.chu_ky is null or (new.chu_ky -> 'giao') is null) then
      raise exception 'CAN_KY_XUAT: phiếu chưa có chữ ký người xuất' using errcode = '42501';
    end if;
    if new.chu_ky is null or (new.chu_ky -> o_duyet) is null then
      raise exception 'CAN_KY_DUYET: phiếu chưa có chữ ký duyệt' using errcode = '42501';
    end if;
  end if;
  return new;
end $fn$;

-- Kiểm: ra 1
select count(*) as da_doi from pg_proc where proname = 'dc_chu_ky_rao' and prosrc like '%elsif new.kind = ''xin''%';

-- ============================================================
-- PHẦN 52 — XỬ LÝ LỆCH SAU CHỐT TỒN (KT không chấp nhận) — 07/12/2026, bản 0712-01
-- Khoa: dòng lệch KT không chịu xuất -> giải trình trên app, báo ĐỎ, BP đề xuất / chốt phương án xử lý ngay trên app.
-- Chưa có phương án thì mỗi ngày nhắc kho 1 lần (cron 17h); quá hạn (cuối tháng) vẫn chưa xử lý -> chuyển "Đền hàng".
-- trang_thai: cho_bp (chờ BP) · bp_de_xuat (BP đã ghi phương án, chờ KT) · da_chot (KT chốt phương án)
--             · den_hang (quá hạn / KT kết luận đền) · kt_xu_ly (lỗi phía KT, BP không phải làm gì) · xong
-- BP (người được gán kho) chỉ sửa được phần phương án của mình; mọi cột khác chỉ KT / admin / máy chủ.
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
create table if not exists public.xu_ly_lech (
  id            text primary key,          -- 'XL-<kỳ>-<plant>-<sloc>-<mã>'
  plant_code    text not null,
  sloc_code     text not null,
  period        text not null,             -- kỳ chốt tồn (2026-11)
  code          text not null,
  ten_hang      text,
  dvt           text,
  so_chot       numeric,                   -- chốt tồn KT (SAP)
  so_bp         numeric,                   -- kiểm kê sau thẩm định
  lech          numeric,                   -- chốt − kiểm kê: phần KT không chấp nhận, dương = BP thiếu
  gia_tri       numeric,
  nhan_kt       text,                      -- Lệch SAP − kiểm kê
  ly_do_kt      text,
  giai_trinh_bp text,
  han           date,
  trang_thai    text not null default 'cho_bp',
  bp_phuong_an  text,
  bp_by         text,
  bp_at         timestamptz,
  kt_ket_luan   text,
  kt_by         text,
  kt_at         timestamptz,
  nhac_lan      int not null default 0,
  nhac_cuoi     date,
  tao_boi       text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists xu_ly_lech_kho_idx on public.xu_ly_lech (plant_code, sloc_code, period);
alter table public.xu_ly_lech enable row level security;

create or replace function public.xu_ly_lech_rao() returns trigger
language plpgsql as $fn$
begin
  new.updated_at := now();
  if coalesce(auth.role(), '') = 'service_role' or public.is_privileged() then return new; end if;
  -- BP: chỉ được ghi phương án của mình, trạng thái chỉ sang "bp_de_xuat"
  if (new.id, new.plant_code, new.sloc_code, new.period, new.code, new.so_chot, new.so_bp, new.lech, new.gia_tri,
      new.nhan_kt, new.ly_do_kt, new.han, new.kt_ket_luan, new.kt_by, new.kt_at, new.nhac_lan, new.nhac_cuoi)
     is distinct from
     (old.id, old.plant_code, old.sloc_code, old.period, old.code, old.so_chot, old.so_bp, old.lech, old.gia_tri,
      old.nhan_kt, old.ly_do_kt, old.han, old.kt_ket_luan, old.kt_by, old.kt_at, old.nhac_lan, old.nhac_cuoi) then
    raise exception 'XU_LY_LECH_CHI_KT: bộ phận chỉ ghi được phương án xử lý' using errcode = '42501';
  end if;
  if new.trang_thai is distinct from old.trang_thai and not (new.trang_thai = 'bp_de_xuat' and old.trang_thai in ('cho_bp', 'bp_de_xuat', 'den_hang')) then
    raise exception 'XU_LY_LECH_TRANG_THAI' using errcode = '42501';
  end if;
  return new;
end $fn$;
drop trigger if exists xu_ly_lech_rao on public.xu_ly_lech;
create trigger xu_ly_lech_rao before update on public.xu_ly_lech for each row execute function public.xu_ly_lech_rao();

do $$
begin
  execute 'drop policy if exists xll_read on public.xu_ly_lech';
  execute 'create policy xll_read on public.xu_ly_lech for select to authenticated using (true)';
  execute 'drop policy if exists xll_kt on public.xu_ly_lech';
  execute 'create policy xll_kt on public.xu_ly_lech for all to authenticated using (public.is_privileged()) with check (public.is_privileged())';
  execute 'drop policy if exists xll_bp on public.xu_ly_lech';
  execute 'create policy xll_bp on public.xu_ly_lech for update to authenticated using (public.can_plant(plant_code)) with check (public.can_plant(plant_code))';
  execute 'drop policy if exists pin_cong on public.xu_ly_lech';
  execute 'create policy pin_cong on public.xu_ly_lech as restrictive for all to authenticated using ((select public.pin_mo())) with check ((select public.pin_mo()))';
  execute 'drop policy if exists ver_cong on public.xu_ly_lech';
  execute 'create policy ver_cong on public.xu_ly_lech as restrictive for all to authenticated using ((select public.ver_ok())) with check ((select public.ver_ok()))';
end $$;

-- Kiểm: ra 5 policy · 1 trigger
select (select count(*) from pg_policies where tablename = 'xu_ly_lech') as so_policy,
       (select count(*) from pg_trigger where tgname = 'xu_ly_lech_rao') as so_trigger;

-- ============================================================
-- PHẦN 52b — XỬ LÝ LỆCH: chỉnh quyền theo Khoa (07/12/2026)
-- · Bộ phận chỉ XEM dòng lệch của điểm bán mình (bếp + nhà hàng cùng điểm bán xem / ghi hộ nhau được).
-- · Kế toán định lượng: xem + chốt phương án / kết luận đền hàng ở kho được gán (can_ktdl).
-- · Quá hạn (hết ngày 25) đã chuyển "Đền hàng" thì bộ phận KHÔNG gỡ lại được nữa.
-- ============================================================
create or replace function public.xu_ly_lech_rao() returns trigger
language plpgsql as $fn$
begin
  new.updated_at := now();
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.is_privileged() or public.can_ktdl(old.plant_code) then return new; end if;
  if (new.id, new.plant_code, new.sloc_code, new.period, new.code, new.so_chot, new.so_bp, new.lech, new.gia_tri,
      new.nhan_kt, new.ly_do_kt, new.han, new.kt_ket_luan, new.kt_by, new.kt_at, new.nhac_lan, new.nhac_cuoi)
     is distinct from
     (old.id, old.plant_code, old.sloc_code, old.period, old.code, old.so_chot, old.so_bp, old.lech, old.gia_tri,
      old.nhan_kt, old.ly_do_kt, old.han, old.kt_ket_luan, old.kt_by, old.kt_at, old.nhac_lan, old.nhac_cuoi) then
    raise exception 'XU_LY_LECH_CHI_KT: bộ phận chỉ ghi được phương án xử lý' using errcode = '42501';
  end if;
  if old.trang_thai not in ('cho_bp', 'bp_de_xuat') then
    raise exception 'XU_LY_LECH_DA_CHOT: dòng này đã chốt / đã chuyển đền hàng' using errcode = '42501';
  end if;
  if new.trang_thai is distinct from old.trang_thai and new.trang_thai <> 'bp_de_xuat' then
    raise exception 'XU_LY_LECH_TRANG_THAI' using errcode = '42501';
  end if;
  return new;
end $fn$;

do $$
begin
  execute 'drop policy if exists xll_read on public.xu_ly_lech';
  execute 'create policy xll_read on public.xu_ly_lech for select to authenticated using (public.is_privileged() or public.can_plant(plant_code) or public.can_ktdl(plant_code))';
  execute 'drop policy if exists xll_ktdl on public.xu_ly_lech';
  execute 'create policy xll_ktdl on public.xu_ly_lech for update to authenticated using (public.can_ktdl(plant_code)) with check (public.can_ktdl(plant_code))';
end $$;

-- Hạn kỳ 11/2026: hết ngày 25/12/2026
update public.xu_ly_lech set han = '2026-12-25' where period = '2026-11';

-- Kiểm: 6 policy · hạn 25/12 cho 137 dòng
select (select count(*) from pg_policies where tablename = 'xu_ly_lech') as so_policy,
       (select count(*) from public.xu_ly_lech where han = '2026-12-25') as so_dong_han_25;

-- ============================================================
-- PHẦN 53 — BỘ PHẬN KHÔNG ĐƯỢC XEM TỒN / KIỂM KÊ / NHẬP KHO CỦA KHO KHÁC (Khoa 07/12/2026)
-- Thay cho việc mở đọc chéo kho ở PHẦN 6 (18/09/2026). Dùng policy RESTRICTIVE chỉ cho SELECT:
-- AND với mọi policy đọc đang có, nên không cần biết policy cũ tên gì, và KHÔNG đụng quyền ghi.
-- Được đọc: admin / kế toán viên (is_privileged) · người được gán điểm bán đó (can_plant — bếp + nhà hàng
-- cùng điểm bán xem chung) · kế toán định lượng ở điểm bán được gán (can_ktdl).
-- Riêng kiểm kê tuần: kế toán định lượng xem mọi kho (rule 12/10/2026).
-- Hệ quả đã chấp nhận: màn Xin hàng của bộ phận không còn cột "Tồn ước tính" của kho điểm bán khác.
-- Hoàn tác: drop policy doc_kho on <bảng>;
-- ============================================================
create or replace function public.la_ktdl() returns boolean
language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'ketoan_dl' and status = 'active')
$fn$;
grant execute on function public.la_ktdl() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['submissions', 'opening_stock', 'closing_stock', 'receipts'] loop
    execute format('drop policy if exists doc_kho on public.%I', t);
    execute format('create policy doc_kho on public.%I as restrictive for select to authenticated using (public.is_privileged() or public.can_plant(plant_code) or public.can_ktdl(plant_code))', t);
  end loop;
  execute 'drop policy if exists doc_kho on public.weekly_counts';
  execute 'create policy doc_kho on public.weekly_counts as restrictive for select to authenticated using (public.is_privileged() or public.can_plant(plant_code) or public.la_ktdl())';
end $$;

-- Kiểm: phải ra 5
select count(*) as so_bang_da_khoa from pg_policies where policyname = 'doc_kho' and permissive = 'RESTRICTIVE';

-- ============================================================
-- PHẦN 54 — FILE HÀNG 0Đ BẮT BUỘC + GIẢI TRÌNH CHÊNH LỆCH TRÊN APP — 07/12/2026, bản 0712-05
-- · kho_0d: kho phải nạp file hàng 0đ trước khi gửi kiểm kê (NH 1901 + buffet). Admin tick / sửa mẫu sheet trên app.
-- · file_0d: file 0đ bộ phận nạp theo kỳ (lưu file gốc base64 cho agent lấy về) + cờ "miễn" do kế toán bật.
-- · cl_kho / cl_dong: bảng chênh lệch agent đổ sau khi kế toán duyệt kiểm kê (service key ghi), bộ phận giải trình.
-- · cl_chung_tu: ảnh / file chứng từ bộ phận đính kèm từng dòng.
-- Bộ phận chỉ ghi phần giải trình / bổ sung của mình; mọi cột số chỉ agent (service role), kế toán, admin.
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
create table if not exists public.kho_0d (
  plant_code text not null,
  sloc_code  text not null,
  bat        boolean not null default true,
  mau_sheet  text,            -- tên sheet bắt buộc, cách nhau dấu ; — {M} = tháng của kỳ, {YYYY} = năm
  ghi_chu    text,
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (plant_code, sloc_code)
);
insert into public.kho_0d (plant_code, sloc_code, bat, mau_sheet, ghi_chu, updated_by) values
  ('2329', '1000', true, 'khách lên cáp tháng {M};kèm bia tháng {M};xả vòi tháng {M}', 'NH Beer 1901', 'SQL PHẦN 54'),
  ('2228', '2001', true, 'tháng {M}.{YYYY}', 'Buffet Bốn Mùa', 'SQL PHẦN 54'),
  ('1035', '2007', true, null, 'Buffet Beer Plaza', 'SQL PHẦN 54'),
  ('1034', '2005', true, null, 'Buffet BHARATA', 'SQL PHẦN 54')
on conflict (plant_code, sloc_code) do nothing;

create table if not exists public.file_0d (
  id          text primary key,     -- '<kỳ>|<plant>|<sloc>'
  period      text not null,
  plant_code  text not null,
  sloc_code   text not null,
  ten_file    text,
  kich_thuoc  int,
  du_lieu     text,                 -- file gốc, base64
  kiem_tra    jsonb,
  nop_by      text,
  nop_uid     uuid,
  nop_at      timestamptz,
  mien        boolean not null default false,
  mien_by     text,
  mien_ly_do  text,
  mien_at     timestamptz,
  updated_at  timestamptz not null default now()
);
create index if not exists file_0d_kho_idx on public.file_0d (plant_code, sloc_code, period);

create table if not exists public.cl_kho (
  id          text primary key,     -- '<kỳ>|<plant>|<sloc>'
  period      text not null,
  plant_code  text not null,
  sloc_code   text not null,
  trang_thai  text not null default 'cho_gt',   -- cho_gt · da_gui · dang_td · da_chot
  han         date,
  so_dong     int,
  so_ban      jsonb,                -- [{mon, sl, sl0d}]
  nguon       text,
  day_by      text,
  day_at      timestamptz,
  gui_by      text,
  gui_at      timestamptz,
  updated_at  timestamptz not null default now()
);
create index if not exists cl_kho_ky_idx on public.cl_kho (period);

create table if not exists public.cl_dong (
  id            text primary key,   -- '<kỳ>|<plant>|<sloc>|<mã hoặc NHOM:tên>'
  kho_id        text not null,
  period        text not null,
  plant_code    text not null,
  sloc_code     text not null,
  khoa          text not null,
  thu_tu        int,
  la_nhom       boolean not null default false,
  nhom          text,
  code          text,
  ten_hang      text,
  dvt           text,
  ton_dau       numeric, nhap numeric, dieu_chuyen numeric, hang_0d numeric, xuat_ban numeric,
  ton_so        numeric, kiem_ke numeric, chenh_lech numeric,
  ghi_chu_kt    text,
  giai_trinh    text, gt_by text, gt_at timestamptz,
  de_xuat       jsonb,              -- agent thẩm định: {loai, nhan, bang_chung, phan_hoi, yeu_cau, hoi, so_sau}
  nhan          text, phan_hoi text, yeu_cau text, y_kien text, chot_by text, chot_at timestamptz,
  bp_bo_sung    text, bs_by text, bs_at timestamptz,
  ct_trang_thai text,               -- '' · cho · da_gui · da_xac_nhan
  updated_at    timestamptz not null default now()
);
create index if not exists cl_dong_kho_idx on public.cl_dong (kho_id);

create table if not exists public.cl_chung_tu (
  id          text primary key default gen_random_uuid()::text,
  kho_id      text not null,
  dong_id     text not null,
  period      text not null,
  plant_code  text not null,
  sloc_code   text not null,
  ten         text,
  loai        text,
  kich_thuoc  int,
  du_lieu     text,
  nop_by      text,
  nop_uid     uuid default auth.uid(),
  nop_at      timestamptz not null default now()
);
create index if not exists cl_chung_tu_kho_idx on public.cl_chung_tu (kho_id);

alter table public.kho_0d enable row level security;
alter table public.file_0d enable row level security;
alter table public.cl_kho enable row level security;
alter table public.cl_dong enable row level security;
alter table public.cl_chung_tu enable row level security;

-- Bộ phận không tự bật / tắt cờ miễn file 0đ
create or replace function public.file_0d_rao() returns trigger
language plpgsql as $fn$
begin
  new.updated_at := now();
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.is_privileged() then return new; end if;
  if tg_op = 'INSERT' then
    if new.mien then raise exception 'FILE_0D_CHI_KT: chỉ kế toán bật miễn file 0đ' using errcode = '42501'; end if;
    return new;
  end if;
  if (new.mien, new.mien_by, new.mien_ly_do, new.mien_at) is distinct from (old.mien, old.mien_by, old.mien_ly_do, old.mien_at) then
    raise exception 'FILE_0D_CHI_KT: chỉ kế toán bật miễn file 0đ' using errcode = '42501';
  end if;
  return new;
end $fn$;
drop trigger if exists file_0d_rao on public.file_0d;
create trigger file_0d_rao before insert or update on public.file_0d for each row execute function public.file_0d_rao();

-- Bộ phận chỉ được chuyển bảng của mình từ "chờ giải trình" sang "đã gửi"
create or replace function public.cl_kho_rao() returns trigger
language plpgsql as $fn$
begin
  new.updated_at := now();
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.is_privileged() or public.can_ktdl(old.plant_code) then return new; end if;
  if (new.id, new.period, new.plant_code, new.sloc_code, new.han, new.so_dong, new.so_ban, new.nguon, new.day_by, new.day_at)
     is distinct from (old.id, old.period, old.plant_code, old.sloc_code, old.han, old.so_dong, old.so_ban, old.nguon, old.day_by, old.day_at) then
    raise exception 'CL_CHI_KT: bộ phận chỉ gửi được giải trình' using errcode = '42501';
  end if;
  if new.trang_thai is distinct from old.trang_thai and not (old.trang_thai = 'cho_gt' and new.trang_thai = 'da_gui') then
    raise exception 'CL_TRANG_THAI' using errcode = '42501';
  end if;
  return new;
end $fn$;
drop trigger if exists cl_kho_rao on public.cl_kho;
create trigger cl_kho_rao before update on public.cl_kho for each row execute function public.cl_kho_rao();

-- Bộ phận chỉ ghi giải trình (khi bảng còn "chờ giải trình") và phần bổ sung (dòng kế toán yêu cầu chứng từ / trả lại)
create or replace function public.cl_dong_rao() returns trigger
language plpgsql as $fn$
declare tt text;
begin
  new.updated_at := now();
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.is_privileged() or public.can_ktdl(old.plant_code) then return new; end if;
  if (new.id, new.kho_id, new.period, new.plant_code, new.sloc_code, new.khoa, new.thu_tu, new.la_nhom, new.nhom, new.code, new.ten_hang, new.dvt,
      new.ton_dau, new.nhap, new.dieu_chuyen, new.hang_0d, new.xuat_ban, new.ton_so, new.kiem_ke, new.chenh_lech, new.ghi_chu_kt,
      new.de_xuat, new.nhan, new.phan_hoi, new.yeu_cau, new.y_kien, new.chot_by, new.chot_at)
     is distinct from
     (old.id, old.kho_id, old.period, old.plant_code, old.sloc_code, old.khoa, old.thu_tu, old.la_nhom, old.nhom, old.code, old.ten_hang, old.dvt,
      old.ton_dau, old.nhap, old.dieu_chuyen, old.hang_0d, old.xuat_ban, old.ton_so, old.kiem_ke, old.chenh_lech, old.ghi_chu_kt,
      old.de_xuat, old.nhan, old.phan_hoi, old.yeu_cau, old.y_kien, old.chot_by, old.chot_at) then
    raise exception 'CL_CHI_KT: bộ phận chỉ ghi được giải trình' using errcode = '42501';
  end if;
  select trang_thai into tt from public.cl_kho where id = old.kho_id;
  if (new.giai_trinh, new.gt_by, new.gt_at) is distinct from (old.giai_trinh, old.gt_by, old.gt_at) and coalesce(tt, '') <> 'cho_gt' then
    raise exception 'CL_DA_GUI: bảng đã gửi kế toán' using errcode = '42501';
  end if;
  if (new.bp_bo_sung, new.bs_by, new.bs_at, new.ct_trang_thai) is distinct from (old.bp_bo_sung, old.bs_by, old.bs_at, old.ct_trang_thai)
     and not (coalesce(old.nhan, '') in ('Chấp nhận khi có chứng từ', 'Trả BP – giải trình lại') and coalesce(new.ct_trang_thai, '') in ('', 'cho', 'da_gui')) then
    raise exception 'CL_BO_SUNG: dòng này không cần bổ sung' using errcode = '42501';
  end if;
  return new;
end $fn$;
drop trigger if exists cl_dong_rao on public.cl_dong;
create trigger cl_dong_rao before update on public.cl_dong for each row execute function public.cl_dong_rao();

do $$
declare t text;
begin
  -- kho_0d: mọi người đọc (để app biết kho nào phải nạp), chỉ admin / kế toán ghi
  execute 'drop policy if exists k0d_doc on public.kho_0d';
  execute 'create policy k0d_doc on public.kho_0d for select to authenticated using (true)';
  execute 'drop policy if exists k0d_kt on public.kho_0d';
  execute 'create policy k0d_kt on public.kho_0d for all to authenticated using (public.is_privileged()) with check (public.is_privileged())';
  -- file_0d
  execute 'drop policy if exists f0d_doc on public.file_0d';
  execute 'create policy f0d_doc on public.file_0d for select to authenticated using (public.is_privileged() or public.can_plant(plant_code) or public.can_ktdl(plant_code))';
  execute 'drop policy if exists f0d_them on public.file_0d';
  execute 'create policy f0d_them on public.file_0d for insert to authenticated with check (public.is_privileged() or public.can_plant(plant_code))';
  execute 'drop policy if exists f0d_sua on public.file_0d';
  execute 'create policy f0d_sua on public.file_0d for update to authenticated using (public.is_privileged() or public.can_plant(plant_code)) with check (public.is_privileged() or public.can_plant(plant_code))';
  execute 'drop policy if exists f0d_xoa on public.file_0d';
  execute 'create policy f0d_xoa on public.file_0d for delete to authenticated using (public.is_privileged())';
  -- cl_kho
  execute 'drop policy if exists clk_doc on public.cl_kho';
  execute 'create policy clk_doc on public.cl_kho for select to authenticated using (public.is_privileged() or public.can_plant(plant_code) or public.can_ktdl(plant_code))';
  execute 'drop policy if exists clk_kt on public.cl_kho';
  execute 'create policy clk_kt on public.cl_kho for all to authenticated using (public.is_privileged()) with check (public.is_privileged())';
  execute 'drop policy if exists clk_sua on public.cl_kho';
  execute 'create policy clk_sua on public.cl_kho for update to authenticated using (public.can_plant(plant_code) or public.can_ktdl(plant_code)) with check (public.can_plant(plant_code) or public.can_ktdl(plant_code))';
  -- cl_dong
  execute 'drop policy if exists cld_doc on public.cl_dong';
  execute 'create policy cld_doc on public.cl_dong for select to authenticated using (public.is_privileged() or public.can_plant(plant_code) or public.can_ktdl(plant_code))';
  execute 'drop policy if exists cld_kt on public.cl_dong';
  execute 'create policy cld_kt on public.cl_dong for all to authenticated using (public.is_privileged()) with check (public.is_privileged())';
  execute 'drop policy if exists cld_sua on public.cl_dong';
  execute 'create policy cld_sua on public.cl_dong for update to authenticated using (public.can_plant(plant_code) or public.can_ktdl(plant_code)) with check (public.can_plant(plant_code) or public.can_ktdl(plant_code))';
  -- cl_chung_tu
  execute 'drop policy if exists clct_doc on public.cl_chung_tu';
  execute 'create policy clct_doc on public.cl_chung_tu for select to authenticated using (public.is_privileged() or public.can_plant(plant_code) or public.can_ktdl(plant_code))';
  execute 'drop policy if exists clct_them on public.cl_chung_tu';
  execute 'create policy clct_them on public.cl_chung_tu for insert to authenticated with check ((public.is_privileged() or public.can_plant(plant_code)) and nop_uid = auth.uid())';
  execute 'drop policy if exists clct_xoa on public.cl_chung_tu';
  execute 'create policy clct_xoa on public.cl_chung_tu for delete to authenticated using (public.is_privileged() or nop_uid = auth.uid())';
  -- Cổng PIN (PHẦN 41) + cổng phiên bản (PHẦN 42)
  foreach t in array array['kho_0d', 'file_0d', 'cl_kho', 'cl_dong', 'cl_chung_tu'] loop
    execute format('drop policy if exists pin_cong on public.%I', t);
    execute format('create policy pin_cong on public.%I as restrictive for all to authenticated using ((select public.pin_mo())) with check ((select public.pin_mo()))', t);
    execute format('drop policy if exists ver_cong on public.%I', t);
    execute format('create policy ver_cong on public.%I as restrictive for all to authenticated using ((select public.ver_ok())) with check ((select public.ver_ok()))', t);
  end loop;
end $$;

-- Kiểm: 5 bảng · 4 kho phải nạp file 0đ · 3 trigger
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('kho_0d', 'file_0d', 'cl_kho', 'cl_dong', 'cl_chung_tu')) as so_bang,
       (select count(*) from public.kho_0d where bat) as so_kho_0d,
       (select count(*) from pg_trigger where tgname in ('file_0d_rao', 'cl_kho_rao', 'cl_dong_rao')) as so_trigger;

-- ============================================================
-- PHẦN 55 — XOÁ BẢNG CỦA PHÂN HỆ "CHÊNH LỆCH KHO" CŨ — 10/12/2026, bản 1012-05
-- Khoa bỏ phân hệ trên app (định lượng món, doanh thu POS, vé buffet, giải trình cũ, đối chiếu NXT SAP).
-- Chênh lệch giờ đổ bằng agent trên máy → bảng cl_kho / cl_dong (PHẦN 54) — KHÔNG đụng.
-- XOÁ VĨNH VIỄN, không hoàn tác được. Muốn giữ bản sao thì tải CSV từng bảng trên Supabase trước khi chạy.
-- ============================================================
-- Bước 1 — xem còn bao nhiêu dòng (chạy riêng, đọc trước khi xoá)
select 'recipes' bang, count(*) from public.recipes
union all select 'sales_usage', count(*) from public.sales_usage
union all select 'variance_notes', count(*) from public.variance_notes
union all select 'pos_diem_ban', count(*) from public.pos_diem_ban
union all select 'buffet_khach', count(*) from public.buffet_khach
union all select 'sap_nxt', count(*) from public.sap_nxt;

-- Bước 2 — xoá
drop table if exists public.recipes cascade;
drop table if exists public.sales_usage cascade;
drop table if exists public.variance_notes cascade;
drop table if exists public.pos_diem_ban cascade;
drop table if exists public.buffet_khach cascade;
drop table if exists public.sap_nxt cascade;

-- Kiểm — phải ra 0
select count(*) from information_schema.tables where table_schema = 'public'
  and table_name in ('recipes','sales_usage','variance_notes','pos_diem_ban','buffet_khach','sap_nxt');

-- ============================================================
-- PHẦN 56 — LỆNH ĐẨY SAP ZMM056X TỪ APP (chỉ admin) — 10/12/2026, bản 1012-06
-- Agent trên máy anh Khoa (D:\coder\agent-xuat-kho) đọc file upload trong thư mục chờ đẩy, ghi vào bảng này (trạng thái san_sang).
-- Admin bấm trên app → cho_sim (chỉ Simulate) hoặc cho_post (Simulate, xanh 100% thì Post). Agent chạy ZMM056X, ghi kết quả + số chứng từ.
-- Chỉ admin đọc / ghi (kế toán không thấy). Agent dùng service role. Chạy lại an toàn.
-- ============================================================
create table if not exists public.sap_lenh (
  id          text primary key,           -- 'f:<hash 16>' cho file; 'AGENT' = nhịp sống của agent
  loai        text,                       -- Z57 · Z55 · agent
  ten_file    text,
  duong_dan   text,
  hash        text,
  so_dong     int,
  so_ct       int,
  tom_tat     jsonb,                      -- {kho:[{plant,sloc,ten,dong}], ct:[{text,dong}], ngay:[…], loai_mv:[…]}
  kiem        jsonb,                      -- {loi:[…], canh_bao:[…]}
  trang_thai  text not null default 'san_sang',  -- san_sang · loi_file · cho_sim · cho_post · dang_chay · sim_xanh · sim_loi · da_post · post_chua_ro · loi · an
  ket_qua     jsonb,                      -- {sim:{total,errors,loi:[…]}, chung_tu:[…], so_dong_post}
  nhat_ky     text,
  lenh_by     text,
  lenh_at     timestamptz,
  chay_at     timestamptz,
  xong_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.sap_lenh enable row level security;
do $$
begin
  execute 'drop policy if exists sapl_admin on public.sap_lenh';
  execute 'create policy sapl_admin on public.sap_lenh for all to authenticated
    using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = ''admin'' and p.status = ''active''))
    with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = ''admin'' and p.status = ''active''))';
  execute 'drop policy if exists pin_cong on public.sap_lenh';
  execute 'create policy pin_cong on public.sap_lenh as restrictive for all to authenticated using ((select public.pin_mo())) with check ((select public.pin_mo()))';
  execute 'drop policy if exists ver_cong on public.sap_lenh';
  execute 'create policy ver_cong on public.sap_lenh as restrictive for all to authenticated using ((select public.ver_ok())) with check ((select public.ver_ok()))';
end $$;

-- Admin chỉ được đổi trạng thái sang cho_sim / cho_post / an (agent dùng service role thì tự do).
-- File đã post thì không ai đẩy lại được (chống hạch toán 2 lần).
create or replace function public.sap_lenh_rao() returns trigger
language plpgsql as $fn$
begin
  new.updated_at := now();
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' then return new; end if;
  if (new.id, new.loai, new.ten_file, new.duong_dan, new.hash, new.so_dong, new.so_ct, new.tom_tat, new.kiem, new.ket_qua, new.nhat_ky, new.chay_at, new.xong_at)
     is distinct from (old.id, old.loai, old.ten_file, old.duong_dan, old.hash, old.so_dong, old.so_ct, old.tom_tat, old.kiem, old.ket_qua, old.nhat_ky, old.chay_at, old.xong_at) then
    raise exception 'SAPL_CHI_AGENT' using errcode = '42501';
  end if;
  if new.trang_thai is distinct from old.trang_thai then
    if old.trang_thai in ('da_post', 'post_chua_ro', 'dang_chay') then raise exception 'SAPL_KHOA' using errcode = '42501'; end if;
    if new.trang_thai not in ('cho_sim', 'cho_post', 'an', 'san_sang') then raise exception 'SAPL_TRANG_THAI' using errcode = '42501'; end if;
    if new.trang_thai = 'cho_post' and exists (select 1 from public.sap_lenh x where x.hash = new.hash and x.trang_thai in ('da_post', 'post_chua_ro')) then
      raise exception 'SAPL_DA_POST' using errcode = '42501';
    end if;
  end if;
  return new;
end $fn$;
drop trigger if exists sap_lenh_rao on public.sap_lenh;
create trigger sap_lenh_rao before update on public.sap_lenh for each row execute function public.sap_lenh_rao();

-- Kiểm: 1 bảng · 3 policy · 1 trigger
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'sap_lenh') as so_bang,
       (select count(*) from pg_policies where tablename = 'sap_lenh') as so_policy,
       (select count(*) from pg_trigger where tgname = 'sap_lenh_rao') as so_trigger;

-- ============================================================
-- PHẦN 57 — PHÂN LOẠI DÒNG GIẢI TRÌNH + ĐIỀU CHUYỂN THEO GIẢI TRÌNH (Z55) — 10/12/2026, bản 1012-09
-- Admin / kế toán phân loại dòng đã đồng ý: dieu_chuyen (đưa vào file Z55) · tiec (hàng tiệc / chi phí chưa treo) · khac.
-- dc = [{code, ngay 'YYYY-MM-DD', tu 'plant|sloc', den 'plant|sloc', sl, may (máy đề xuất)}]. Bộ phận KHÔNG sửa được 2 cột này.
-- ============================================================
alter table public.cl_dong add column if not exists phan_loai text;
alter table public.cl_dong add column if not exists dc jsonb;
create index if not exists cl_dong_pl_idx on public.cl_dong (period, phan_loai);

create or replace function public.cl_dong_rao() returns trigger
language plpgsql as $fn$
declare tt text;
begin
  new.updated_at := now();
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.is_privileged() or public.can_ktdl(old.plant_code) then return new; end if;
  if (new.id, new.kho_id, new.period, new.plant_code, new.sloc_code, new.khoa, new.thu_tu, new.la_nhom, new.nhom, new.code, new.ten_hang, new.dvt,
      new.ton_dau, new.nhap, new.dieu_chuyen, new.hang_0d, new.xuat_ban, new.ton_so, new.kiem_ke, new.chenh_lech, new.ghi_chu_kt,
      new.de_xuat, new.nhan, new.phan_hoi, new.yeu_cau, new.y_kien, new.chot_by, new.chot_at, new.phan_loai, new.dc)
     is distinct from
     (old.id, old.kho_id, old.period, old.plant_code, old.sloc_code, old.khoa, old.thu_tu, old.la_nhom, old.nhom, old.code, old.ten_hang, old.dvt,
      old.ton_dau, old.nhap, old.dieu_chuyen, old.hang_0d, old.xuat_ban, old.ton_so, old.kiem_ke, old.chenh_lech, old.ghi_chu_kt,
      old.de_xuat, old.nhan, old.phan_hoi, old.yeu_cau, old.y_kien, old.chot_by, old.chot_at, old.phan_loai, old.dc) then
    raise exception 'CL_CHI_KT: bộ phận chỉ ghi được giải trình' using errcode = '42501';
  end if;
  select trang_thai into tt from public.cl_kho where id = old.kho_id;
  if (new.giai_trinh, new.gt_by, new.gt_at) is distinct from (old.giai_trinh, old.gt_by, old.gt_at) and coalesce(tt, '') <> 'cho_gt' then
    raise exception 'CL_DA_GUI: bảng đã gửi kế toán' using errcode = '42501';
  end if;
  if (new.bp_bo_sung, new.bs_by, new.bs_at, new.ct_trang_thai) is distinct from (old.bp_bo_sung, old.bs_by, old.bs_at, old.ct_trang_thai)
     and not (coalesce(old.nhan, '') in ('Chấp nhận khi có chứng từ', 'Trả BP – giải trình lại') and coalesce(new.ct_trang_thai, '') in ('', 'cho', 'da_gui')) then
    raise exception 'CL_BO_SUNG: dòng này không cần bổ sung' using errcode = '42501';
  end if;
  return new;
end $fn$;

-- Kiểm: phải ra 2
select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cl_dong' and column_name in ('phan_loai', 'dc');

-- ============================================================
-- PHẦN 58 — CHỐT SỐ CHÊNH LỆCH + ĐỔ LẠI MB5B (chỉ admin ghi, KT đọc) — 11/12/2026, bản 1112-01
-- Mỗi kho một dòng: số final từng mã sau thẩm định (dong), ảnh chụp so sánh MB5B sau chốt (mb5b). Chạy lại an toàn.
-- ============================================================
create table if not exists public.cl_chot (
  id          text primary key,              -- = cl_kho.id
  period      text not null,
  plant_code  text not null,
  sloc_code   text not null,
  dong        jsonb not null default '[]'::jsonb,
  chot_by     text,
  chot_at     timestamptz,
  mb5b        jsonb,
  mb5b_at     timestamptz,
  ap_sap_by   text,
  ap_sap_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists cl_chot_ky_idx on public.cl_chot (period);
alter table public.cl_chot enable row level security;
do $$
begin
  execute 'drop policy if exists clc_doc on public.cl_chot';
  execute 'create policy clc_doc on public.cl_chot for select to authenticated using (public.is_privileged())';
  execute 'drop policy if exists clc_admin on public.cl_chot';
  execute 'create policy clc_admin on public.cl_chot for all to authenticated
    using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = ''admin'' and p.status = ''active''))
    with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = ''admin'' and p.status = ''active''))';
  execute 'drop policy if exists pin_cong on public.cl_chot';
  execute 'create policy pin_cong on public.cl_chot as restrictive for all to authenticated using ((select public.pin_mo())) with check ((select public.pin_mo()))';
  execute 'drop policy if exists ver_cong on public.cl_chot';
  execute 'create policy ver_cong on public.cl_chot as restrictive for all to authenticated using ((select public.ver_ok())) with check ((select public.ver_ok()))';
end $$;
create or replace function public.cl_chot_cham() returns trigger language plpgsql as $fn$
begin new.updated_at := now(); return new; end $fn$;
drop trigger if exists cl_chot_cham on public.cl_chot;
create trigger cl_chot_cham before update on public.cl_chot for each row execute function public.cl_chot_cham();
select count(*) from pg_policies where tablename = 'cl_chot';   -- phải ra 4

-- ============================================================
-- PHẦN 59 — BƯỚC 7 CHỐT TỒN SAU POST (11/12/2026, bản 1112-03)
-- cl_chot.chot_ton: tồn cuối SAP (MB5B sau post) + kiểm kê final + lựa chọn của admin từng mã lệch + dấu đã ghi chốt tồn.
-- Chạy lại an toàn.
-- ============================================================
alter table public.cl_chot add column if not exists chot_ton jsonb;
select count(*) from information_schema.columns where table_name = 'cl_chot' and column_name = 'chot_ton';   -- phải ra 1

-- ============================================================
-- PHẦN 60 — FILE CHỐT CUỐI CÙNG TỪNG KHO (14/12/2026, bản 1412-05)
-- Sau Bước 7 (chốt tồn) agent trên máy anh Khoa dựng file chênh lệch final (số đã chốt + thẩm định + chốt tồn),
-- app tải lên đây để lưu bằng chứng cho BKS. Bảng riêng — KHÔNG để file trong cl_chot (mỗi lần tải cl_chot sẽ kéo cả file).
-- Đọc: admin + kế toán; ghi: admin. Chạy lại an toàn.
-- ============================================================
create table if not exists public.cl_file_final (
  id          text primary key,              -- = cl_kho.id
  period      text not null,
  plant_code  text not null,
  sloc_code   text not null,
  ten_file    text not null,
  du_lieu     text not null,                 -- base64 của file .xlsx
  bam         text,                          -- mã băm số liệu bản chốt lúc dựng (app so để biết file đã cũ)
  kich_thuoc  integer,
  tao_by      text,
  tao_at      timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists cl_file_final_ky_idx on public.cl_file_final (period);
alter table public.cl_file_final enable row level security;
do $$
begin
  execute 'drop policy if exists clf_doc on public.cl_file_final';
  execute 'create policy clf_doc on public.cl_file_final for select to authenticated using (public.is_privileged())';
  execute 'drop policy if exists clf_admin on public.cl_file_final';
  execute 'create policy clf_admin on public.cl_file_final for all to authenticated
    using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = ''admin'' and p.status = ''active''))
    with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = ''admin'' and p.status = ''active''))';
  execute 'drop policy if exists pin_cong on public.cl_file_final';
  execute 'create policy pin_cong on public.cl_file_final as restrictive for all to authenticated using ((select public.pin_mo())) with check ((select public.pin_mo()))';
  execute 'drop policy if exists ver_cong on public.cl_file_final';
  execute 'create policy ver_cong on public.cl_file_final as restrictive for all to authenticated using ((select public.ver_ok())) with check ((select public.ver_ok()))';
end $$;
create or replace function public.cl_file_final_cham() returns trigger language plpgsql as $fn$
begin new.updated_at := now(); return new; end $fn$;
drop trigger if exists cl_file_final_cham on public.cl_file_final;
create trigger cl_file_final_cham before update on public.cl_file_final for each row execute function public.cl_file_final_cham();
select count(*) from pg_policies where tablename = 'cl_file_final';   -- phải ra 4

-- ================== PHẦN 61 — push_subs ghi loại máy (14/12/2026) ==================
-- App bắt buộc mọi tài khoản (trừ admin) cài app + bật thông báo. Ghi loại máy để admin xem ai còn thiếu điện thoại / máy tính.
alter table public.push_subs add column if not exists loai_may text;   -- 'mobi' | 'pc'
alter table public.push_subs add column if not exists mo_ta   text;   -- VD 'Android · Chrome · app cài'
select count(*) from information_schema.columns where table_name='push_subs' and column_name in ('loai_may','mo_ta');   -- phải ra 2

-- ================== PHẦN 62 — RÀO TÀI KHOẢN CHƯA DUYỆT + CHỐNG TỰ NÂNG QUYỀN (14/12/2026) ============
-- Vì sao: máy chủ đang cho TỰ ĐĂNG KÝ và KHÔNG cần xác nhận email (mailer_autoconfirm = true). Người lạ đăng ký là có
-- phiên đăng nhập thật + tự đặt được mã PIN lần đầu -> qua được cổng PIN -> đọc được mọi bảng có policy "authenticated
-- using (true)" (chữ ký mẫu, sổ điều chuyển, lệch cần xử lý…). Phần này:
--   A. Cổng "tài khoản phải ĐANG HOẠT ĐỘNG" (RESTRICTIVE) cho mọi bảng có RLS — trừ profiles / bảng kín / nhật ký lỗi.
--   B. Rào bảng profiles: chỉ admin (hoặc giám sát duyệt nhân viên / bếp trưởng) đổi được vai, trạng thái;
--      chỉ admin gắn mã nhân viên; không ai tự đổi tên / email sau khi đã được duyệt; đăng ký mới luôn là 'pending'.
-- Không đụng dữ liệu nào. Hoàn tác ở cuối phần.

create or replace function public.tk_hoat_dong() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active')
$$;
revoke all on function public.tk_hoat_dong() from public, anon;
grant execute on function public.tk_hoat_dong() to authenticated;

do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
             and c.relname not in ('profiles', 'user_pin', 'user_pin_mo', 'bao_mat_cau_hinh', 'loi_app', 'egress_ngay')
  loop
    execute format('drop policy if exists tk_cong on public.%I', t.relname);
    execute format('create policy tk_cong on public.%I as restrictive for all to authenticated using ((select public.tk_hoat_dong())) with check ((select public.tk_hoat_dong()))', t.relname);
  end loop;
end $$;

create or replace function public.profiles_rao() returns trigger
language plpgsql security definer set search_path = public as $$
declare vai text; tt text;
begin
  -- khoá service role (agent, /api) và SQL Editor (không có người đăng nhập) được làm mọi thứ
  if auth.uid() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role' then return new; end if;
  select role, status into vai, tt from public.profiles where id = auth.uid();
  if vai = 'admin' and tt = 'active' then return new; end if;
  if tg_op = 'INSERT' then
    if coalesce(new.status, 'pending') <> 'pending' or new.role in ('admin', 'ketoan_vien', 'ketoan_dl', 'giam_sat') or new.ma_nv is not null then
      raise exception 'Không được tự đặt vai / trạng thái / mã nhân viên khi đăng ký' using errcode = '42501';
    end if;
    return new;
  end if;
  -- UPDATE
  if new.ma_nv is distinct from old.ma_nv then
    raise exception 'Chỉ quản trị viên gắn được mã nhân viên' using errcode = '42501';
  end if;
  if old.status = 'active' and (new.full_name is distinct from old.full_name or new.email is distinct from old.email) then
    raise exception 'Không tự đổi tên / email sau khi đã được duyệt — nhờ quản trị viên' using errcode = '42501';
  end if;
  if new.role is distinct from old.role or new.status is distinct from old.status then
    -- giám sát đang hoạt động duyệt / từ chối nhân viên, bếp trưởng (không đụng được vai quản lý, không tự duyệt mình)
    if vai = 'giam_sat' and tt = 'active' and new.id <> auth.uid()
       and coalesce(old.role, '') not in ('admin', 'ketoan_vien', 'ketoan_dl', 'giam_sat')
       and coalesce(new.role, '') in ('', 'nhan_vien', 'bep_truong') then
      return new;
    end if;
    raise exception 'Không có quyền đổi vai / trạng thái tài khoản' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists profiles_rao on public.profiles;
create trigger profiles_rao before insert or update on public.profiles for each row execute function public.profiles_rao();

-- KIỂM: phải ra 2 dòng (số bảng có cổng tk_cong >= 30, và trigger profiles_rao)
select 'so bang co cong tai khoan hoat dong' as muc, count(*)::text as kq from pg_policies where policyname = 'tk_cong'
union all select 'trigger profiles_rao', count(*)::text from pg_trigger where tgname = 'profiles_rao';

-- HOÀN TÁC (chỉ chạy khi cần gỡ):
-- do $$ declare t record; begin for t in select tablename from pg_policies where policyname='tk_cong' loop
--   execute format('drop policy tk_cong on public.%I', t.tablename); end loop; end $$;
-- drop trigger if exists profiles_rao on public.profiles;

-- ================== PHẦN 63 — CHỈ ADMIN DUYỆT TÀI KHOẢN / CẤP QUYỀN / GÁN KHO (14/12/2026) ============
-- Khoa: "chỉ có mình anh mới được duyệt — không ai ngoài anh được duyệt hay nâng quyền".
-- A. profiles: bỏ nhánh "giám sát duyệt nhân viên" của PHẦN 62 -> chỉ admin đang hoạt động đổi được vai / trạng thái.
-- B. user_plants (quyền kho): chỉ admin đang hoạt động thêm / sửa / xoá — kể cả khi đi qua hàm security definer
--    (vd duyet_doi_kho gọi bởi giám sát) vì trigger xét NGƯỜI GỌI (auth.uid()), không xét quyền của hàm.
-- Khoá service role (agent, /api) và SQL Editor vẫn làm được. Không đụng dữ liệu. Hoàn tác ở cuối phần.

create or replace function public.profiles_rao() returns trigger
language plpgsql security definer set search_path = public as $$
declare vai text; tt text;
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role' then return new; end if;
  select role, status into vai, tt from public.profiles where id = auth.uid();
  if vai = 'admin' and tt = 'active' then return new; end if;
  if tg_op = 'INSERT' then
    if coalesce(new.status, 'pending') <> 'pending' or new.role in ('admin', 'ketoan_vien', 'ketoan_dl', 'giam_sat') or new.ma_nv is not null then
      raise exception 'Không được tự đặt vai / trạng thái / mã nhân viên khi đăng ký' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.ma_nv is distinct from old.ma_nv then
    raise exception 'Chỉ quản trị viên gắn được mã nhân viên' using errcode = '42501';
  end if;
  if old.status = 'active' and (new.full_name is distinct from old.full_name or new.email is distinct from old.email) then
    raise exception 'Không tự đổi tên / email sau khi đã được duyệt — nhờ quản trị viên' using errcode = '42501';
  end if;
  if new.role is distinct from old.role or new.status is distinct from old.status then
    raise exception 'Chỉ quản trị viên đổi được vai / trạng thái tài khoản' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.user_plants_rao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and status = 'active') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  raise exception 'Chỉ quản trị viên gán / gỡ được kho cho tài khoản' using errcode = '42501';
end $$;
drop trigger if exists user_plants_rao on public.user_plants;
create trigger user_plants_rao before insert or update or delete on public.user_plants
  for each row execute function public.user_plants_rao();

-- KIỂM: phải ra 2 dòng kq = 1
select 'trigger profiles_rao' as muc, count(*)::text as kq from pg_trigger where tgname = 'profiles_rao'
union all select 'trigger user_plants_rao', count(*)::text from pg_trigger where tgname = 'user_plants_rao';

-- HOÀN TÁC (chỉ khi cần): drop trigger if exists user_plants_rao on public.user_plants;

-- ================== PHẦN 64 — push_subs: KHÔNG CÒN AI CŨNG XOÁ ĐƯỢC MÁY NGƯỜI KHÁC (18/12/2026) ==================
-- Trước: ps_del using(true) — tài khoản nào cũng xoá được toàn bộ đăng ký thông báo của công ty (cả công ty mất push im lặng).
-- Từ bản 1812-04, máy chủ /api/push-send tự dọn máy chết bằng khoá service, app không cần quyền xoá rộng nữa.
-- Sau: xoá được dòng của kho mình được gán (can_plant), dòng chưa gán kho (''), admin/kế toán xoá hết. Chạy lại an toàn.
do $$
begin
  execute 'drop policy if exists ps_del on public.push_subs';
  execute 'create policy ps_del on public.push_subs for delete to authenticated
    using (public.is_privileged() or plant_code = '''' or public.can_plant(plant_code))';
end $$;
-- KIỂM: phải ra 1 dòng, cột qual KHÔNG còn là "true"
select policyname, qual from pg_policies where tablename = 'push_subs' and policyname = 'ps_del';

-- ================== PHẦN 65 — QUÊN MÃ PIN PHẢI CÓ ADMIN DUYỆT (24/12/2026) ==================
-- xin_luc: lúc gửi yêu cầu cấp lại · cho_den: admin duyệt, được đặt PIN mới tới giờ này · cho_by: ai duyệt.
-- Bảng user_pin vẫn chỉ service role đọc / ghi (PHẦN 36), không thêm quyền nào. Chạy lại an toàn.
alter table public.user_pin add column if not exists xin_luc timestamptz;
alter table public.user_pin add column if not exists cho_den timestamptz;
alter table public.user_pin add column if not exists cho_by text;
notify pgrst, 'reload schema';
-- KIỂM: phải ra 3 dòng, và dòng sau ra 0 (không ai ngoài service role có quyền)
select column_name from information_schema.columns where table_name = 'user_pin' and column_name in ('xin_luc','cho_den','cho_by');
select count(*) as quyen_thua from information_schema.role_table_grants where table_name = 'user_pin' and grantee in ('anon','authenticated');

-- ================== PHẦN 66 — KHỚP SỐ SAP ↔ APP TRONG MÀN CHÊNH LỆCH (25/12/2026) ==================
-- cl_dong.khop: vì sao tồn SAP khác app + phần lệch chưa xử của từng dòng · cl_kho.khop: bảng SAP ↔ app mọi mã của kho.
-- Agent ghi, kế toán đọc / chọn cách xử; bộ phận không sửa được (thêm khop vào hai hàm chặn, các cột khác giữ nguyên). Chạy lại an toàn.
alter table public.cl_dong add column if not exists khop jsonb;
alter table public.cl_kho add column if not exists khop jsonb;

create or replace function public.cl_kho_rao() returns trigger
language plpgsql as $fn$
begin
  new.updated_at := now();
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.is_privileged() or public.can_ktdl(old.plant_code) then return new; end if;
  if (new.id, new.period, new.plant_code, new.sloc_code, new.han, new.so_dong, new.so_ban, new.nguon, new.day_by, new.day_at, new.khop)
     is distinct from (old.id, old.period, old.plant_code, old.sloc_code, old.han, old.so_dong, old.so_ban, old.nguon, old.day_by, old.day_at, old.khop) then
    raise exception 'CL_CHI_KT: bộ phận chỉ gửi được giải trình' using errcode = '42501';
  end if;
  if new.trang_thai is distinct from old.trang_thai and not (old.trang_thai = 'cho_gt' and new.trang_thai = 'da_gui') then
    raise exception 'CL_TRANG_THAI' using errcode = '42501';
  end if;
  return new;
end $fn$;

create or replace function public.cl_dong_rao() returns trigger
language plpgsql as $fn$
declare tt text;
begin
  new.updated_at := now();
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.is_privileged() or public.can_ktdl(old.plant_code) then return new; end if;
  if (new.id, new.kho_id, new.period, new.plant_code, new.sloc_code, new.khoa, new.thu_tu, new.la_nhom, new.nhom, new.code, new.ten_hang, new.dvt,
      new.ton_dau, new.nhap, new.dieu_chuyen, new.hang_0d, new.xuat_ban, new.ton_so, new.kiem_ke, new.chenh_lech, new.ghi_chu_kt,
      new.de_xuat, new.nhan, new.phan_hoi, new.yeu_cau, new.y_kien, new.chot_by, new.chot_at, new.phan_loai, new.dc, new.khop)
     is distinct from
     (old.id, old.kho_id, old.period, old.plant_code, old.sloc_code, old.khoa, old.thu_tu, old.la_nhom, old.nhom, old.code, old.ten_hang, old.dvt,
      old.ton_dau, old.nhap, old.dieu_chuyen, old.hang_0d, old.xuat_ban, old.ton_so, old.kiem_ke, old.chenh_lech, old.ghi_chu_kt,
      old.de_xuat, old.nhan, old.phan_hoi, old.yeu_cau, old.y_kien, old.chot_by, old.chot_at, old.phan_loai, old.dc, old.khop) then
    raise exception 'CL_CHI_KT: bộ phận chỉ ghi được giải trình' using errcode = '42501';
  end if;
  select trang_thai into tt from public.cl_kho where id = old.kho_id;
  if (new.giai_trinh, new.gt_by, new.gt_at) is distinct from (old.giai_trinh, old.gt_by, old.gt_at) and coalesce(tt, '') <> 'cho_gt' then
    raise exception 'CL_DA_GUI: bảng đã gửi kế toán' using errcode = '42501';
  end if;
  if (new.bp_bo_sung, new.bs_by, new.bs_at, new.ct_trang_thai) is distinct from (old.bp_bo_sung, old.bs_by, old.bs_at, old.ct_trang_thai)
     and not (coalesce(old.nhan, '') in ('Chấp nhận khi có chứng từ', 'Trả BP – giải trình lại') and coalesce(new.ct_trang_thai, '') in ('', 'cho', 'da_gui')) then
    raise exception 'CL_BO_SUNG: dòng này không cần bổ sung' using errcode = '42501';
  end if;
  return new;
end $fn$;

notify pgrst, 'reload schema';
-- KIỂM: phải ra so_cot = 2, so_ham = 2
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name in ('cl_dong', 'cl_kho') and column_name = 'khop') as so_cot,
       (select count(*) from pg_proc where proname in ('cl_dong_rao', 'cl_kho_rao') and prosrc like '%new.khop%') as so_ham;

-- ================== PHẦN 67 — THÊM ĐIỂM BÁN NOEL 3743 (28/12/2026, đã chạy qua API) ==================
insert into public.plants(plant_code,plant_name) values ('3743','Điểm bán Noel') on conflict do nothing;
insert into public.slocs(plant_code,sloc_code,sloc_name)
select v.p,v.s,v.t from (values ('3743','1000','Điểm bán Noel-NH'),('3743','1001','Đ.bán Noel-Bếp')) v(p,s,t)
where not exists (select 1 from public.slocs k where k.plant_code=v.p and k.sloc_code=v.s);

-- ================== PHẦN 68 — CHÊNH LỆCH: KHO NÀO NGƯỜI ĐÓ XEM / GIẢI TRÌNH (Khoa 29/12/2026) ==================
-- Trước đây máy chủ cho theo điểm bán (plant): giữ bếp thì đọc / ghi được cả nhà hàng cùng điểm bán. Nay thêm cổng RESTRICTIVE
-- theo plant + sloc, AND với mọi policy đang có nên không đụng policy cũ. Admin, kế toán viên vẫn thấy hết. Agent dùng service key, không ảnh hưởng.
-- Chạy lại an toàn. Hoàn tác: drop policy dung_kho on từng bảng.
create or replace function public.trong_kho(p text, s text) returns boolean
language sql stable security definer set search_path = public as $fn$
  select public.is_privileged() or exists (
    select 1 from public.user_plants up join public.profiles pr on pr.id = up.user_id
    where pr.id = auth.uid() and pr.status = 'active' and up.plant_code = p and (coalesce(up.sloc_code, '') = '' or up.sloc_code = s))
$fn$;
revoke all on function public.trong_kho(text, text) from public, anon;
grant execute on function public.trong_kho(text, text) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['cl_kho', 'cl_dong', 'cl_chung_tu', 'xu_ly_lech', 'file_0d'] loop
    execute format('drop policy if exists dung_kho on public.%I', t);
    execute format('create policy dung_kho on public.%I as restrictive for all to authenticated using (public.trong_kho(plant_code, sloc_code)) with check (public.trong_kho(plant_code, sloc_code))', t);
  end loop;
end $$;

-- KIỂM: phải ra 5
select count(*) as so_bang_da_khoa from pg_policies where policyname = 'dung_kho' and permissive = 'RESTRICTIVE';

-- ================== PHẦN 69 — BẢNG KÊ HÀNG TIỆC (Khoa 31/12/2026, bản 3112-07) ==================
-- Kho nộp bảng kê chi phí đoàn / tiệc ngay lúc kiểm kê, mỗi đoàn một dòng. Agent xuất kho lấy bảng này để ghi G/L 1381100000 + tên đoàn.
-- Bộ phận chỉ đọc / ghi kho của mình; kỳ đã chốt thì bộ phận không sửa được nữa. Chạy lại an toàn. Hoàn tác: drop table public.bang_ke_tiec.
create table if not exists public.bang_ke_tiec (
  id          text primary key,              -- <kỳ>|<plant>|<sloc>|<ngày>|<tên đoàn>
  period      text not null,
  plant_code  text not null,
  sloc_code   text not null,
  doan        text not null,
  ngay        date not null,
  ten_file    text,
  kich_thuoc  integer,
  du_lieu     text,                          -- base64 của file gốc, trần ~1 MB
  dong        jsonb not null default '[]'::jsonb,   -- [{ma,ten,dvt,sl,gc,tinh}]
  nop_by      text,
  nop_uid     uuid,
  nop_at      timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (length(coalesce(du_lieu, '')) <= 1500000)
);
create index if not exists bang_ke_tiec_kho_idx on public.bang_ke_tiec (period, plant_code, sloc_code);
alter table public.bang_ke_tiec enable row level security;
revoke all on public.bang_ke_tiec from anon;
grant select, insert, update, delete on public.bang_ke_tiec to authenticated;

create or replace function public.bang_ke_tiec_rao() returns trigger
language plpgsql security definer set search_path = public as $fn$
declare r public.bang_ke_tiec;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if auth.uid() is not null and not public.is_privileged()
     and exists (select 1 from public.cl_kho k where k.period = r.period and k.plant_code = r.plant_code and k.sloc_code = r.sloc_code and k.trang_thai = 'da_chot') then
    raise exception 'ky_da_chot';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if auth.uid() is not null then new.nop_uid := auth.uid(); end if;
  new.updated_at := now();
  return new;
end $fn$;
drop trigger if exists bang_ke_tiec_rao on public.bang_ke_tiec;
create trigger bang_ke_tiec_rao before insert or update or delete on public.bang_ke_tiec for each row execute function public.bang_ke_tiec_rao();

do $$
begin
  execute 'drop policy if exists bkt_all on public.bang_ke_tiec';
  execute 'create policy bkt_all on public.bang_ke_tiec for all to authenticated using (public.trong_kho(plant_code, sloc_code)) with check (public.trong_kho(plant_code, sloc_code))';
  execute 'drop policy if exists dung_kho on public.bang_ke_tiec';
  execute 'create policy dung_kho on public.bang_ke_tiec as restrictive for all to authenticated using (public.trong_kho(plant_code, sloc_code)) with check (public.trong_kho(plant_code, sloc_code))';
  execute 'drop policy if exists pin_cong on public.bang_ke_tiec';
  execute 'create policy pin_cong on public.bang_ke_tiec as restrictive for all to authenticated using ((select public.pin_mo())) with check ((select public.pin_mo()))';
  execute 'drop policy if exists ver_cong on public.bang_ke_tiec';
  execute 'create policy ver_cong on public.bang_ke_tiec as restrictive for all to authenticated using ((select public.ver_ok())) with check ((select public.ver_ok()))';
  execute 'drop policy if exists tk_cong on public.bang_ke_tiec';
  execute 'create policy tk_cong on public.bang_ke_tiec as restrictive for all to authenticated using ((select public.tk_hoat_dong())) with check ((select public.tk_hoat_dong()))';
end $$;
notify pgrst, 'reload schema';

-- KIỂM: phải ra 5
select count(*) as so_cong from pg_policies where tablename = 'bang_ke_tiec';
