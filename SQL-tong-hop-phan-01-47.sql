-- ============================================================
-- SQL-tong-hop PHẦN 1–47 (đưa vào git 18/12/2026, bản 1812-04)
-- Bản chính nằm ở repo này. PHẦN 48 trở đi ở SQL-tong-hop.sql cùng thư mục.
-- Chép nguyên văn từ D:\coder\Cost-master-sigma\SQL-tong-hop.sql (file đó từ nay KHÔNG sửa nữa).
-- ============================================================

-- ============================================================
--  KIỂM KÊ F&B — SUN WORLD BÀ NÀ HILLS
--  SQL TỔNG HỢP — chạy MỘT LẦN là đủ cho toàn bộ app
--  Cập nhật: 15/09/2026 (phân hệ Chênh lệch kho + siết quyền ghi sổ điều chuyển)
--
--  AN TOÀN: mọi câu đều dùng IF NOT EXISTS.
--  Chạy lại lần 2, lần 3 cũng không sao — cái nào đã có thì bỏ qua,
--  KHÔNG xoá bảng, KHÔNG xoá dữ liệu, KHÔNG đổi dữ liệu đang có.
--
--  CÁCH CHẠY: Supabase → SQL Editor → dán hết file này → Run.
-- ============================================================


-- ------------------------------------------------------------
-- PHẦN 1. BẢNG DỮ LIỆU
-- ------------------------------------------------------------

-- 1.1 Phiếu kiểm kê (đã có từ lâu — để đây cho đủ bộ)
create table if not exists submissions (
  id          text primary key,
  plant_code  text,
  sloc_code   text,
  user_name   text,
  role        text,
  status      text,
  count       int,
  items       jsonb,
  period      text,
  created_at  timestamptz default now()
);

-- 1.2 Sổ điều chuyển (ghi khi phiếu yêu cầu ĐƯỢC DUYỆT)
create table if not exists transfers (
  id         bigserial primary key,
  date       date,
  code       text,
  name       text,
  uom        text,
  qty        numeric,
  from_wh    text,
  to_wh      text,
  from_key   text,
  to_key     text,
  period     text,
  reason     text,
  user_name  text,
  created_at timestamptz default now()
);

-- 1.3 Phiếu yêu cầu điều chuyển / hủy (quy trình duyệt, từ 28/08/2026)
create table if not exists transfer_requests (
  id          text primary key,
  kind        text,
  from_plant  text,
  from_sloc   text,
  to_plant    text,
  to_sloc     text,
  items       jsonb,
  reason      text,
  status      text,
  period      text,
  reject_note text,
  created_by  text,
  approved_by text,
  approved_at timestamptz,
  created_at  timestamptz default now()
);

-- 1.4 Nhập kho mua mới
create table if not exists receipts (
  id         text primary key,
  plant_code text,
  sloc_code  text,
  code       text,
  name       text,
  uom        text,
  qty        numeric,
  date       date,
  period     text,
  note       text,
  created_by text,
  created_at timestamptz default now()
);

-- 1.5 Danh sách mã kế toán mở kỳ cho từng kho
create table if not exists count_lists (
  plant_code text not null,
  sloc_code  text not null,
  period     text not null,
  items      jsonb,
  created_by text,
  created_at timestamptz default now(),
  primary key (plant_code, sloc_code, period)
);

-- 1.6 TIỂU KHO (kho đếm) — MỚI 11/09/2026
--     Danh sách khu vực đếm của từng kho SAP, giám sát tự khai.
--     VD kho Cổng thành 1: ["Kho","Starbuck","Vé","Vườn"]
create table if not exists count_zones (
  plant_code text not null,
  sloc_code  text not null,
  zones      jsonb not null default '[]'::jsonb,
  updated_by text,
  updated_at timestamptz default now(),
  primary key (plant_code, sloc_code)
);

-- 1.7 Bản chốt tồn tháng của kế toán (đối chiếu)
create table if not exists closing_stock (
  id          text primary key,
  plant_code  text,
  sloc_code   text,
  period      text,
  items       jsonb,
  recon       jsonb,
  explain     text,
  status      text,
  created_by  text,
  approved_by text,
  approved_at timestamptz,
  created_at  timestamptz default now()
);

-- 1.8 Bàn giao ca
create table if not exists shifts (
  id          text primary key,
  plant_code  text,
  sloc_code   text,
  ca          text,
  date        date,
  from_user   text,
  items       jsonb,
  count       int,
  status      text,
  received_by text,
  received_at timestamptz,
  created_at  timestamptz default now()
);

-- 1.9 Kiểm kê đột xuất
create table if not exists spot_checks (
  id          text primary key,
  plant_code  text,
  sloc_code   text,
  created_by  text,
  description text,
  amount      numeric,
  status      text,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at  timestamptz default now()
);

-- 1.10 Thông báo trong app (chuông 🔔)
create table if not exists notifications (
  id         text primary key,
  plant_code text,
  sloc_code  text,
  message    text,
  kind       text,
  created_by text,
  read_flag  boolean default false,
  created_at timestamptz default now()
);

-- 1.11 MÁY NHẬN THÔNG BÁO ĐẨY — MỚI 14/09/2026
--      Mỗi điện thoại/máy tính đăng ký một "subscription" để nhận báo
--      kể cả khi app đã ĐÓNG HẲN. Một người mở app trên 2 máy = 2 dòng.
--      Gắn theo kho để chỉ báo đúng người phụ trách kho đó.
create table if not exists push_subs (
  endpoint   text not null,
  p256dh     text not null,
  auth       text not null,
  plant_code text not null default '',
  sloc_code  text not null default '',
  user_name  text,
  updated_at timestamptz default now(),
  primary key (endpoint, plant_code, sloc_code)
);

-- 1.13 CHÊNH LỆCH KHO — MỚI 15/09/2026
--      Đối chiếu "xuất theo định lượng" (từ doanh thu bán hàng) với
--      "xuất thực tế" (ĐK + nhập + ĐC đến − ĐC đi − số kiểm đếm).

-- 1.12 Nhật ký thao tác
create table if not exists audit_log (
  id         bigserial primary key,
  user_name  text,
  role       text,
  action     text,
  detail     text,
  created_at timestamptz default now()
);


-- ------------------------------------------------------------
-- PHẦN 2. BỔ SUNG CỘT CHO BẢNG ĐÃ CÓ
--   Đây là phần quan trọng nhất nếu bảng của anh tạo từ trước.
-- ------------------------------------------------------------

-- 2.1 Phiếu kiểm kê
alter table submissions add column if not exists period        text;
alter table submissions add column if not exists count         int;
alter table submissions add column if not exists items         jsonb;
alter table submissions add column if not exists approved_by   text;
alter table submissions add column if not exists approved_at   timestamptz;
alter table submissions add column if not exists prev_opening  jsonb;   -- để hủy duyệt trả lại tồn đầu kỳ cũ
alter table submissions add column if not exists edits         jsonb;   -- vết đếm bổ sung (04/09/2026)
alter table submissions add column if not exists zones         jsonb;   -- chi tiết theo TIỂU KHO (11/09/2026)

-- 2.2 Sổ điều chuyển — khoá kho phải là plant|sloc, không phải tên kho
alter table transfers add column if not exists from_key text;
alter table transfers add column if not exists to_key   text;
alter table transfers add column if not exists period   text;
alter table transfers add column if not exists reason   text;

-- 2.3 Phiếu yêu cầu điều chuyển
alter table transfer_requests add column if not exists period      text;
alter table transfer_requests add column if not exists reject_note text;
alter table transfer_requests add column if not exists approved_by text;
alter table transfer_requests add column if not exists approved_at timestamptz;

-- 2.4 Bản chốt tồn
alter table closing_stock add column if not exists recon        jsonb;
alter table closing_stock add column if not exists explain      text;
alter table closing_stock add column if not exists prev_opening jsonb;

-- 2.5 Bàn giao ca
alter table shifts add column if not exists ca          text;
alter table shifts add column if not exists from_user   text;
alter table shifts add column if not exists count       int;
alter table shifts add column if not exists received_by text;
alter table shifts add column if not exists received_at timestamptz;

-- 2.6 Kiểm kê đột xuất
alter table spot_checks add column if not exists description text;
alter table spot_checks add column if not exists amount      numeric;
alter table spot_checks add column if not exists reviewed_by text;
alter table spot_checks add column if not exists reviewed_at timestamptz;

-- 2.7 Thông báo
alter table notifications add column if not exists kind      text;
alter table notifications add column if not exists read_flag boolean default false;

-- 2.8 Hồ sơ người dùng — điểm bán người dùng tự khai lúc đăng ký
alter table profiles add column if not exists requested_plant text;
alter table profiles add column if not exists requested_sloc  text;
alter table profiles add column if not exists sloc_code       text;


-- ------------------------------------------------------------
-- PHẦN 3. QUYỀN (RLS) CHO BẢNG MỚI
--   Chỉ đụng 2 bảng mới. Các bảng cũ giữ nguyên policy đang chạy.
-- ------------------------------------------------------------

alter table count_zones enable row level security;
alter table count_lists enable row level security;
alter table push_subs  enable row level security;
do $$
begin
  -- Tiểu kho: ai đăng nhập cũng đọc/ghi được. App tự chặn ở giao diện
  -- (chỉ giám sát của điểm đó và admin mới sửa được danh sách).
  -- Sai lắm thì thừa một cái tên khu vực — không ảnh hưởng số liệu.
  begin
    create policy cz_read  on count_zones for select to authenticated using (true);
  exception when duplicate_object then null; end;
  begin
    create policy cz_write on count_zones for all    to authenticated using (true) with check (true);
  exception when duplicate_object then null; end;

  -- Danh sách mở kỳ: ai đăng nhập cũng đọc; kế toán/admin ghi (app chặn ở giao diện)
  begin
    create policy cl_read  on count_lists for select to authenticated using (true);
  exception when duplicate_object then null; end;
  begin
    create policy cl_write on count_lists for all    to authenticated using (true) with check (true);
  exception when duplicate_object then null; end;

  -- Máy nhận thông báo: người đăng nhập đọc được (để biết gửi báo cho ai) và tự đăng ký máy mình.
  -- Đây chỉ là địa chỉ nhận thông báo của trình duyệt, KHÔNG chứa số liệu kho.
  begin
    create policy ps_read  on push_subs for select to authenticated using (true);
  exception when duplicate_object then null; end;
  begin
    create policy ps_write on push_subs for all    to authenticated using (true) with check (true);
  exception when duplicate_object then null; end;

end $$;


-- ------------------------------------------------------------
-- PHẦN 4. KIỂM TRA LẠI SAU KHI CHẠY
--   Chạy riêng câu này, xem đủ cột chưa.
--   Phải thấy: zones, edits, prev_opening ở submissions;
--              from_key, to_key ở transfers; và bảng count_zones.
-- ------------------------------------------------------------

-- select table_name, column_name
-- from information_schema.columns
-- where table_schema='public'
--   and (   (table_name='submissions' and column_name in ('zones','edits','prev_opening','period','count'))
--        or (table_name='transfers'   and column_name in ('from_key','to_key','period','reason'))
--        or  table_name in ('count_zones','push_subs') )
-- order by table_name, column_name;


-- ============================================================
-- PHẦN 5. SIẾT QUYỀN GHI SỔ ĐIỀU CHUYỂN — chạy 15/09/2026
--
-- Bảng transfers trước đây có 2 policy điều kiện `true`:
--   tr_insert_auth (INSERT) và tr_delete_auth (DELETE).
-- Postgres nối các policy PERMISSIVE bằng HOẶC, nên 2 cái này vô hiệu hóa
-- hoàn toàn policy plant_rw -> BẤT KỲ AI ĐĂNG NHẬP cũng ghi thêm và xóa được
-- dòng sổ điều chuyển của MỌI kho. Sổ điều chuyển ra thẳng số tồn.
--
-- plant_rw viết đúng sẵn rồi:
--   is_privileged()  = role in ('admin','ketoan_vien') and status='active'
--   can_plant(p)     = is_privileged() or có dòng user_plants (user, plant_code=p)
--   plant_rw         = is_privileged() OR can_plant(plant của from_key)
--                                      OR can_plant(plant của to_key)
-- App quyết ai được bấm Duyệt bằng session.wh, mà session.wh cũng đọc từ
-- user_plants -> cùng một nguồn, ai bấm được nút thì chắc chắn qua policy.
--
-- Khối dưới TỰ KIỂM trước khi xóa: không có admin/ketoan_vien nào active
-- thì raise exception -> rollback, không đổi gì.
-- ------------------------------------------------------------

do $$
declare n int;
begin
  select count(*) into n from public.profiles
   where role in ('admin','ketoan_vien') and status = 'active';
  if n = 0 then
    raise exception 'DUNG LAI — khong co admin/ketoan_vien nao status=active. Xoa policy se khoa mat quyen ghi so cua ke toan. Khong doi gi ca.';
  end if;
  drop policy if exists tr_insert_auth on public.transfers;
  drop policy if exists tr_delete_auth on public.transfers;
  raise notice 'Da go 2 policy true. Quyen ghi so gio theo dung kho (% nguoi privileged).', n;
end $$;

-- GIỮ tr_select_auth (đọc thoải mái): kế toán cần nhìn sổ mọi kho để đối chiếu,
-- đọc thì không làm lệch số.

-- Kiểm lại — phải còn ĐÚNG 2 dòng: plant_rw (ALL) + tr_select_auth (SELECT)
-- select polname,
--        case polcmd when 'r' then 'SELECT' when 'a' then 'INSERT'
--                    when 'w' then 'UPDATE' when 'd' then 'DELETE' else 'ALL' end as lenh,
--        pg_get_expr(polqual, polrelid) as dieu_kien
-- from pg_policy where polrelid = 'public.transfers'::regclass order by polname;

-- HOÀN TÁC (nếu giám sát báo không ghi sổ được):
-- create policy tr_insert_auth on public.transfers for insert to authenticated with check (true);
-- create policy tr_delete_auth on public.transfers for delete to authenticated using (true);
-- ============================================================

-- ============================================================
-- PHẦN 6 — MỞ QUYỀN ĐỌC TỒN ĐẦU KỲ CHÉO KHO   (18/09/2026)
-- ============================================================
-- VÌ SAO:
--   Màn "Xin hàng từ kho khác" phải hiện tồn của KHO NGUỒN — kho mà người lập
--   phiếu KHÔNG được gán. Công thức tồn ước tính:
--       tồn đầu kỳ + nhập mua (receipts) + ĐC đến − ĐC đi (transfers)
--   Tồn đầu kỳ lấy từ opening_stock / closing_stock / submissions. Bảng transfers
--   đã mở select từ 15/09 (tr_select_auth), nhưng receipts thì chưa — thiếu nó thì
--   hàng kho nguồn vừa nhận về bị mất khỏi tồn.
--   Nếu RLS chỉ cho đọc kho được gán thì các bảng đó trả 0 dòng,
--   app tưởng kho không có số và báo "chưa có tồn mã nào" — trong khi kho có
--   tồn thật. RLS KHÔNG trả lỗi, chỉ trả rỗng, nên không có cách nào phân biệt
--   từ phía app.
--
-- CHỈ MỞ ĐỌC (select). KHÔNG đụng quyền ghi — ai ghi được kho nào vẫn y như cũ.
-- Đọc tồn không làm lệch số, và đó chính là số app phải hiện để xin hàng được.
--
-- Chạy lại bao nhiêu lần cũng an toàn. Khối này TỰ IN policy đang có trước khi
-- đổi, xem tab Messages/Notices của SQL Editor.
do $$
declare
  r record;
  dem int := 0;
begin
  raise notice '=== POLICY ĐANG CÓ (trước khi đổi) ===';
  for r in
    select tablename, policyname, cmd, permissive, coalesce(qual,'(không điều kiện)') as dk
    from pg_policies
    where schemaname = 'public'
      and tablename in ('submissions','opening_stock','closing_stock','receipts')
    order by tablename, cmd, policyname
  loop
    raise notice '% | % | % | % | %', r.tablename, r.policyname, r.cmd, r.permissive, r.dk;
    dem := dem + 1;
  end loop;
  if dem = 0 then
    raise notice '(không có policy nào — kiểm tra RLS có bật hay không ở phần cuối)';
  end if;

  raise notice '=== TẠO POLICY ĐỌC (nếu chưa có) ===';

  if not exists (select 1 from pg_policies
                 where schemaname='public' and tablename='submissions'
                   and policyname='sub_select_auth') then
    execute 'create policy sub_select_auth on public.submissions for select to authenticated using (true)';
    raise notice 'submissions: đã tạo sub_select_auth';
  else
    raise notice 'submissions: sub_select_auth đã có, bỏ qua';
  end if;

  if not exists (select 1 from pg_policies
                 where schemaname='public' and tablename='opening_stock'
                   and policyname='op_select_auth') then
    execute 'create policy op_select_auth on public.opening_stock for select to authenticated using (true)';
    raise notice 'opening_stock: đã tạo op_select_auth';
  else
    raise notice 'opening_stock: op_select_auth đã có, bỏ qua';
  end if;

  if not exists (select 1 from pg_policies
                 where schemaname='public' and tablename='closing_stock'
                   and policyname='cs_select_auth') then
    execute 'create policy cs_select_auth on public.closing_stock for select to authenticated using (true)';
    raise notice 'closing_stock: đã tạo cs_select_auth';
  else
    raise notice 'closing_stock: cs_select_auth đã có, bỏ qua';
  end if;

  -- receipts: phần "nhập mua" trong công thức tồn ước tính
  if not exists (select 1 from pg_policies
                 where schemaname='public' and tablename='receipts'
                   and policyname='rc_select_auth') then
    execute 'create policy rc_select_auth on public.receipts for select to authenticated using (true)';
    raise notice 'receipts: đã tạo rc_select_auth';
  else
    raise notice 'receipts: rc_select_auth đã có, bỏ qua';
  end if;
end $$;

-- Xem lại kết quả: mỗi bảng phải có ít nhất một dòng cmd = SELECT
select tablename, policyname, cmd, coalesce(qual,'(không điều kiện)') as dieu_kien
from pg_policies
where schemaname = 'public'
  and tablename in ('submissions','opening_stock','closing_stock','receipts')
order by tablename, cmd, policyname;

-- Và kiểm RLS có đang bật (rowsecurity = true là đúng)
select relname as bang, relrowsecurity as rls_bat
from pg_class
where oid in ('public.submissions'::regclass,
              'public.opening_stock'::regclass,
              'public.closing_stock'::regclass,
              'public.receipts'::regclass);

-- ---- HOÀN TÁC (chỉ chạy nếu muốn quay lại như trước) ----
-- drop policy if exists sub_select_auth on public.submissions;
-- drop policy if exists op_select_auth  on public.opening_stock;
-- drop policy if exists cs_select_auth  on public.closing_stock;
-- drop policy if exists rc_select_auth on public.receipts;

-- ============================================================
-- PHẦN 7. VAI MỚI: KẾ TOÁN ĐỊNH LƯỢNG (ketoan_dl) — 21/09/2026
--
-- Bếp có một kế toán riêng chỉ làm bếp. Trên app họ có quyền như kế toán viên
-- (duyệt phiếu kiểm kê, mở kỳ, chốt tồn, chênh lệch kho) NHƯNG phạm vi chỉ là
-- mấy kho bếp được tick trong user_plants.
--
-- CỐ Ý KHÔNG thêm 'ketoan_dl' vào is_privileged(): hàm đó mở toàn bộ kho của
-- công ty ở tầng máy chủ. Thay bằng hàm riêng can_ktdl(plant) — chỉ đúng khi
-- người đăng nhập là ketoan_dl đang active VÀ có dòng user_plants cho plant đó.
-- Các policy dưới là PERMISSIVE nên chỉ NỚI thêm cho đúng vai này, không đụng
-- gì tới quyền của các vai đang chạy.
--
-- Chạy lại bao nhiêu lần cũng an toàn.
-- ============================================================

-- 7.1 Xem hiện trạng TRƯỚC khi đổi (các bảng app ghi khi kế toán duyệt)
select tablename, policyname, cmd, roles::text as cho_vai,
       coalesce(qual,'(không điều kiện)') as dieu_kien
from pg_policies
where schemaname = 'public'
  and tablename in ('submissions','opening_stock','closing_stock','receipts','transfer_requests')
order by tablename, cmd, policyname;

-- 7.2 Hàm nhận diện kế toán định lượng của MỘT plant
create or replace function public.can_ktdl(p text)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1
    from profiles pr
    join user_plants up on up.user_id = pr.id
    where pr.id = auth.uid()
      and pr.role = 'ketoan_dl'
      and pr.status = 'active'
      and up.plant_code = p
  );
$fn$;

-- 7.3 Nới quyền ghi theo đúng kho được gán
do $$
declare v_co int;
begin
  -- phiếu kiểm kê: duyệt / từ chối / sửa phiếu của kho bếp
  if not exists (select 1 from pg_policies where schemaname='public'
                 and tablename='submissions' and policyname='sub_ktdl_rw') then
    execute 'create policy sub_ktdl_rw on public.submissions for all to authenticated
             using (can_ktdl(plant_code)) with check (can_ktdl(plant_code))';
    raise notice 'submissions: đã tạo sub_ktdl_rw';
  else raise notice 'submissions: sub_ktdl_rw đã có'; end if;

  -- tồn đầu kỳ: duyệt phiếu kiểm kê là ghi lại mốc tồn đầu kỳ mới
  if not exists (select 1 from pg_policies where schemaname='public'
                 and tablename='opening_stock' and policyname='op_ktdl_rw') then
    execute 'create policy op_ktdl_rw on public.opening_stock for all to authenticated
             using (can_ktdl(plant_code)) with check (can_ktdl(plant_code))';
    raise notice 'opening_stock: đã tạo op_ktdl_rw';
  else raise notice 'opening_stock: op_ktdl_rw đã có'; end if;

  -- chốt tồn tháng
  if not exists (select 1 from pg_policies where schemaname='public'
                 and tablename='closing_stock' and policyname='cs_ktdl_rw') then
    execute 'create policy cs_ktdl_rw on public.closing_stock for all to authenticated
             using (can_ktdl(plant_code)) with check (can_ktdl(plant_code))';
    raise notice 'closing_stock: đã tạo cs_ktdl_rw';
  else raise notice 'closing_stock: cs_ktdl_rw đã có'; end if;

  -- nhận hàng từ kho tổng
  if not exists (select 1 from pg_policies where schemaname='public'
                 and tablename='receipts' and policyname='rc_ktdl_rw') then
    execute 'create policy rc_ktdl_rw on public.receipts for all to authenticated
             using (can_ktdl(plant_code)) with check (can_ktdl(plant_code))';
    raise notice 'receipts: đã tạo rc_ktdl_rw';
  else raise notice 'receipts: rc_ktdl_rw đã có'; end if;

  -- phiếu yêu cầu điều chuyển: duyệt phiếu xin hàng của kho bếp (bên cho hàng)
  if not exists (select 1 from pg_policies where schemaname='public'
                 and tablename='transfer_requests' and policyname='trq_ktdl_rw') then
    execute 'create policy trq_ktdl_rw on public.transfer_requests for all to authenticated
             using (can_ktdl(from_plant) or can_ktdl(to_plant))
             with check (can_ktdl(from_plant) or can_ktdl(to_plant))';
    raise notice 'transfer_requests: đã tạo trq_ktdl_rw';
  else raise notice 'transfer_requests: trq_ktdl_rw đã có'; end if;
end $$;

-- 7.4 Sổ điều chuyển (transfers) KHÔNG cần policy mới.
--     plant_rw = is_privileged() OR can_plant(kho nguồn) OR can_plant(kho đích),
--     mà can_plant() chỉ cần có dòng user_plants -> kế toán định lượng đã qua.

-- 7.5 Xem lại kết quả
select tablename, policyname, cmd
from pg_policies
where schemaname='public' and policyname like '%ktdl%'
order by tablename;

-- ---- HOÀN TÁC (chỉ chạy nếu muốn bỏ vai này) ----
-- drop policy if exists sub_ktdl_rw on public.submissions;
-- drop policy if exists op_ktdl_rw  on public.opening_stock;
-- drop policy if exists cs_ktdl_rw  on public.closing_stock;
-- drop policy if exists rc_ktdl_rw  on public.receipts;
-- drop policy if exists trq_ktdl_rw on public.transfer_requests;
-- drop function if exists public.can_ktdl(text);

-- ============================================================
-- PHẦN 8. ĐĂNG KÝ NHIỀU KHO MỘT LÚC — 21/09/2026
--
-- Màn đăng ký trước đây chỉ chọn được MỘT kho. Kế toán định lượng và giám sát
-- bếp kiêm nhiệm nhiều bếp ở nhiều điểm bán khác nhau nên phải tick được nhiều.
-- Cột mới giữ danh sách kho người đó xin vào, dạng ["plant|sloc", ...].
-- Quyền thật vẫn nằm ở user_plants sau khi duyệt — cột này chỉ là nguyện vọng.
--
-- App chịu được khi CHƯA chạy câu này: gặp lỗi thiếu cột thì tự ghi lại hồ sơ
-- không kèm danh sách, đăng ký vẫn thành công, chỉ mất phần nhiều kho.
-- ============================================================

alter table public.profiles add column if not exists requested_slocs jsonb;

-- Kiểm tra
select column_name, data_type
from information_schema.columns
where table_schema='public' and table_name='profiles'
  and column_name in ('requested_plant','requested_sloc','requested_slocs')
order by column_name;

-- ---- HOÀN TÁC ----
-- alter table public.profiles drop column if exists requested_slocs;

-- ============================================================
-- PHẦN 9. KIỂM KÊ TUẦN CỦA BẾP — 21/09/2026
--
-- Bếp kiểm theo tuần để nắm hàng trong kho, và chốt MỘT ngày mỗi tháng gửi kế toán.
-- Số tuần là số NỘI BỘ: không tạo phiếu, không cần duyệt, không đụng tới
-- submissions / opening_stock / cách tính Xuất kho.
--
-- Mỗi kho mỗi tuần MỘT bản (id = KT-<plant>-<sloc>-<YYYY-Www>). Đếm lại tuần đó thì
-- ghi đè bản cũ — bếp đếm sót rồi đếm lại không nên đẻ ra hai bản.
--
-- App chịu được khi CHƯA chạy: tab Kiểm kê tuần báo "chưa được mở", phần còn lại
-- của app chạy như thường.
-- ============================================================

create table if not exists public.weekly_counts (
  id          text primary key,
  plant_code  text not null,
  sloc_code   text not null,
  week        text not null,             -- 'YYYY-Www' theo chuẩn ISO, VD 2026-W38
  items       jsonb not null default '{}'::jsonb,
  count       int  not null default 0,
  note        text,
  created_by  text,
  created_at  timestamptz not null default now()
);
create index if not exists weekly_counts_kho_idx  on public.weekly_counts (plant_code, sloc_code);
create index if not exists weekly_counts_week_idx on public.weekly_counts (week);

alter table public.weekly_counts enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public'
                 and tablename='weekly_counts' and policyname='wk_read') then
    execute 'create policy wk_read on public.weekly_counts for select to authenticated using (true)';
    raise notice 'weekly_counts: đã tạo wk_read';
  else raise notice 'weekly_counts: wk_read đã có'; end if;

  -- Ghi theo đúng kho được gán: can_plant() đã đúng cho giám sát bếp và kế toán
  -- định lượng (cả hai đều có dòng user_plants), is_privileged() cho kế toán/admin.
  if not exists (select 1 from pg_policies where schemaname='public'
                 and tablename='weekly_counts' and policyname='wk_write') then
    execute 'create policy wk_write on public.weekly_counts for all to authenticated
             using (can_plant(plant_code)) with check (can_plant(plant_code))';
    raise notice 'weekly_counts: đã tạo wk_write';
  else raise notice 'weekly_counts: wk_write đã có'; end if;
end $$;

-- Kiểm tra
select policyname, cmd from pg_policies
where schemaname='public' and tablename='weekly_counts' order by policyname;

-- ---- HOÀN TÁC ----
-- drop table if exists public.weekly_counts;

-- ============================================================
-- PHẦN 10. TÊN TIẾNG ANH CHO MÃ VẬT TƯ — 22/09/2026
--
-- Bếp trưởng là người nước ngoài. App đã có 3 ngôn ngữ (Việt / Anh / Ấn) nhưng
-- TÊN HÀNG vẫn tiếng Việt vì đó là dữ liệu SAP — mà với người đếm kho thì tên hàng
-- mới là phần quan trọng nhất. Cột này để kế toán điền tên tiếng Anh.
--
-- Chọn ngôn ngữ khác tiếng Việt + mã đã có tên tiếng Anh -> dòng hàng hiện tên Anh,
-- tên Việt lùi xuống dòng phụ (vẫn phải đối chiếu được với nhãn trên kệ và với SAP).
-- Không cần điền hết 7.436 mã: màn nhập lọc sẵn mã của kho bếp.
--
-- App chịu được khi CHƯA chạy: gặp lỗi thiếu cột thì tự bỏ cột ra khỏi truy vấn rồi
-- tải lại danh mục, phần còn lại chạy như cũ.
-- ============================================================

alter table public.materials add column if not exists name_en text;

-- Kiểm tra
select column_name, data_type
from information_schema.columns
where table_schema='public' and table_name='materials'
order by column_name;

-- Xem đã điền được bao nhiêu
select count(*) as tong_ma,
       count(name_en) filter (where btrim(coalesce(name_en,'')) <> '') as da_co_ten_anh
from public.materials;

-- ---- HOÀN TÁC ----
-- alter table public.materials drop column if exists name_en;

-- ============================================================================
-- PHẦN 11. CHỐNG TRÙNG MÃ PHIẾU ĐIỀU CHUYỂN — 24/09/2026
--
-- Triệu chứng Khoa báo: nhiều phiếu tạo trong cùng một ngày, khác hàng, khác giờ
-- nhưng MANG CHUNG MỘT MÃ PHIẾU.
--
-- Nguyên nhân: app cấp mã bằng cách đếm những phiếu nó ĐỌC ĐƯỢC, mà RLS giấu phiếu
-- của kho khác. Hai điểm bán cùng xin hàng của MỘT kho nguồn trong cùng ngày thì cả
-- hai đều tưởng mã gốc còn trống nên cùng lấy một mã. Bản app 2409-02 đã vá phía
-- client (trùng thì tự nhảy số rồi gửi lại), nhưng chỉ chắc chắn khi MÁY CHỦ cũng
-- chặn — đó là việc của khối SQL này.
--
-- Bảng transfer_requests dựng ngày 28/08/2026 bằng câu lệnh rời. Lệnh
-- `create table if not exists` trong file gộp sau này KHÔNG thêm khoá chính vào
-- bảng đã tồn tại, nên rất có thể cột id đang không có khoá nào cả.
--
-- CHẠY TỪNG BƯỚC, ĐỌC KẾT QUẢ RỒI MỚI CHẠY BƯỚC SAU.
-- ============================================================================

-- ---------------------------------------------------------------- BƯỚC 1
-- Cột id đã có khoá chính / khoá duy nhất chưa?
-- Ra 0 dòng  = CHƯA có  -> máy chủ đang không chặn gì, phải làm tiếp bước 2, 3.
-- Ra 1 dòng  = ĐÃ có    -> không thể có 2 phiếu chung mã; bước 2 sẽ ra rỗng.
select c.conname as ten_khoa,
       case c.contype when 'p' then 'khoá chính' when 'u' then 'khoá duy nhất' end as loai
from pg_constraint c
join pg_class t on t.oid = c.conrelid
join pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public'
  and t.relname = 'transfer_requests'
  and c.contype in ('p','u')
  and c.conkey = array[(select attnum from pg_attribute
                        where attrelid = t.oid and attname = 'id')];

-- ---------------------------------------------------------------- BƯỚC 2
-- Những mã phiếu đang bị trùng, kèm chi tiết từng phiếu để Khoa quyết.
-- Ra RỖNG = không có phiếu nào trùng, nhảy thẳng xuống bước 4.
select id,
       count(*)                                    as so_phieu,
       min(created_at)                             as lap_dau,
       max(created_at)                             as lap_cuoi,
       string_agg(coalesce(created_by,'?') || ' · ' ||
                  to_char(created_at,'HH24:MI DD/MM') || ' · ' ||
                  coalesce(status,'?') || ' · ' ||
                  (select count(*) from jsonb_object_keys(coalesce(items,'{}'::jsonb)))::text
                  || ' mã', E'\n' order by created_at) as chi_tiet
from public.transfer_requests
group by id
having count(*) > 1
order by max(created_at) desc;

-- ---------------------------------------------------------------- BƯỚC 3
-- ĐỔI MÃ cho các phiếu trùng, GIỮ NGUYÊN phiếu lập sớm nhất.
--
-- ĐỌC KỸ TRƯỚC KHI CHẠY:
--   * Chỉ đổi mã những phiếu CÒN "Chờ duyệt" hoặc "Từ chối" — hai loại này CHƯA
--     xuống sổ nên đổi mã không làm lệch số kho.
--   * Phiếu "Đã duyệt" thì KHÔNG đụng: cột transfers.reason của sổ điều chuyển
--     đang mang mã phiếu, đổi mã ở đây là cắt đứt đường đối chiếu phiếu ↔ sổ.
--     Nếu bước 2 còn mã trùng mà cả hai phiếu đều "Đã duyệt" thì dừng lại, báo
--     em, phải dò sổ từng dòng mới gỡ được.
--   * Mã mới = mã cũ + hậu tố -2, -3… đúng quy ước app đang dùng.
--
-- Xem trước sẽ đổi thành gì (KHÔNG ghi gì cả):
with nhom as (
  select ctid, id, status, created_at,
         row_number() over (partition by id order by created_at) as thu_tu
  from public.transfer_requests
  where id in (select id from public.transfer_requests group by id having count(*) > 1)
)
select id as ma_cu, id || '-' || thu_tu as ma_moi, status, created_at
from nhom
where thu_tu > 1
order by id, thu_tu;

-- Chạy thật (bỏ dấu chú thích ở khối dưới):
-- with nhom as (
--   select ctid, id, status,
--          row_number() over (partition by id order by created_at) as thu_tu
--   from public.transfer_requests
--   where id in (select id from public.transfer_requests group by id having count(*) > 1)
-- )
-- update public.transfer_requests t
--    set id = n.id || '-' || n.thu_tu
--   from nhom n
--  where t.ctid = n.ctid
--    and n.thu_tu > 1
--    and coalesce(n.status,'') <> 'Đã duyệt';

-- ---------------------------------------------------------------- BƯỚC 4
-- Bắt máy chủ chặn từ nay. Chỉ chạy được khi bước 2 đã ra RỖNG.
-- Nếu báo lỗi "could not create unique index" thì quay lại bước 2, còn mã trùng.
create unique index if not exists transfer_requests_id_uniq
  on public.transfer_requests (id);

-- ---------------------------------------------------------------- BƯỚC 5
-- Kiểm lại: phải ra đúng 1 dòng.
select indexname from pg_indexes
where schemaname='public' and tablename='transfer_requests'
  and indexname='transfer_requests_id_uniq';

-- ---- HOÀN TÁC ----
-- drop index if exists public.transfer_requests_id_uniq;

-- ============================================================================
-- PHẦN 12. ĐỔI TOÀN BỘ MÃ PHIẾU CŨ SANG QUY ƯỚC MỚI — 24/09/2026
--   cũ:  DC-1048-2025-20260923      (chỉ có kho nguồn, ngày YYYYMMDD)
--   mới: LHB-BGG-092326             (kho cho - kho nhận - MMDDYY)
--
-- ĐỌC TRƯỚC KHI CHẠY — ba điều Khoa cần biết:
--
-- 1. Cột `transfers.reason` của SỔ điều chuyển đang mang mã phiếu. Đó là sợi dây
--    DUY NHẤT nối phiếu với sổ. Khối này đổi mã ở CẢ HAI bảng trong MỘT giao dịch;
--    nếu chỉ đổi một bên thì app mất đường đối chiếu, nút "Xóa phiếu" của admin sẽ
--    không tìm thấy dòng sổ để dọn.
--
-- 2. Mã cũ vẫn được GIỮ LẠI ở cột mới `id_cu`. Những thứ đã in ra hoặc đã gửi đi
--    (file Excel xuất cho SAP, tin nhắn Teams, nhật ký, thông báo cũ trong app)
--    vẫn đang ghi mã cũ — còn cột này thì tra ngược được. Đừng xoá nó.
--
-- 3. Nhật ký (`audit_log`) và thông báo (`notifications`) KHÔNG đổi: đó là bản ghi
--    lịch sử của việc đã xảy ra, sửa vào là làm sai chứng từ. Chúng sẽ còn nhắc mã
--    cũ — tra qua `id_cu`.
--
-- CHẠY BƯỚC 1, 2, 3 TRƯỚC. Đọc kỹ kết quả bước 3 rồi mới chạy bước 4.
-- ============================================================================

-- ---------------------------------------------------------------- BƯỚC 1
-- Cột giữ mã cũ.
alter table public.transfer_requests add column if not exists id_cu text;

-- ---------------------------------------------------------------- BƯỚC 2
-- Bảng viết tắt kho — PHẢI khớp y hệt KHO_TAT trong index.html.
-- Sửa ở đây mà quên sửa trong app (hoặc ngược lại) là mã phiếu mới sinh ra sẽ
-- khác mã vừa đổi.
-- Dùng bảng THẬT chứ không phải temp: Supabase SQL Editor mỗi lần Run có thể là
-- một kết nối khác, bảng temp tạo ở lần Run trước sẽ không còn. Bước 6 dọn nó đi.
drop table if exists public._kho_tat_tam;
create table public._kho_tat_tam(khoa text primary key, tat text);
insert into public._kho_tat_tam(khoa,tat) values
  ('2240|2000','RAN'),
  ('2240|2001','RAB'),
  ('2255|2002','SBB'),
  ('2255|2000','SHR'),
  ('2255|2001','SHN'),
  ('2336|1000','BGG'),
  ('1986|2206','CAH'),
  ('1986|2207','CAB'),
  ('1985|2205','CFG'),
  ('1984|2204','CHO'),
  ('1983|2202','TAI'),
  ('1983|2203','BTA'),
  ('2118|2000','LDA'),
  ('2118|2001','BLD'),
  ('2337|1000','BGB'),
  ('1032|2000','BAR'),
  ('1032|2001','ARA'),
  ('1035|2006','BBP'),
  ('1035|2007','BPE'),
  ('1038|2012','BBR'),
  ('1038|2013','BRA'),
  ('1040|2016','BCL'),
  ('1040|2017','CLP'),
  ('1043|2020','LPE'),
  ('1042|2019','LTE'),
  ('1044|2021','TVD'),
  ('1047|2024','RB10'),
  ('1046|2023','CFO'),
  ('1048|2025','LHB'),
  ('1048|2445','BLB'),
  ('1049|2026','BF3'),
  ('1049|2027','G4'),
  ('1049|2028','SUN'),
  ('1049|2029','MTA'),
  ('1049|2030','G12'),
  ('1049|2031','BF2'),
  ('1049|2032','BSU'),
  ('1049|2033','NOE'),
  ('1049|2034','MTD'),
  ('1050|2458','BG8'),
  ('1050|2035','DOU'),
  ('1050|2036','G10'),
  ('1050|2037','CVA'),
  ('1050|2038','G11'),
  ('1050|2039','G8'),
  ('1050|2040','HLD'),
  ('1050|2041','CCO'),
  ('1051|2042','HR1'),
  ('1052|2023','HAB'),
  ('1052|2044','CT1'),
  ('1052|2045','CT2'),
  ('1052|2046','G9'),
  ('1052|2047','BXA'),
  ('1052|2048','MTH'),
  ('1052|2049','HAN'),
  ('2192|2002','PTG'),
  ('2192|2004','RHO'),
  ('2192|2000','CDN'),
  ('2192|2001','TGR'),
  ('2218|2025','MOR'),
  ('2218|2445','BMO'),
  ('2228|2000','BBM'),
  ('2228|2001','BMU'),
  ('2229|2000','BMC'),
  ('2229|2001','MCA'),
  ('2114|2000','ROS'),
  ('2115|2000','RSC'),
  ('2116|2001','RGR'),
  ('2116|2000','BRG'),
  ('2117|2000','SUS'),
  ('2117|2001','BSS'),
  ('1034|2004','BHB'),
  ('1034|2005','BHA'),
  ('2339|1000','HR2'),
  ('2340|1000','HB2'),
  ('2329|1000','BFA'),
  ('2329|1001','BFB'),
  ('2341|1000','MKA'),
  ('2341|1001','MKB');

-- ---------------------------------------------------------------- BƯỚC 3
-- XEM TRƯỚC. Không ghi gì cả — chỉ liệt kê mã cũ sẽ thành mã gì.
-- Soi kỹ: có dòng nào cột `canh_bao` khác rỗng không.
drop view if exists public.v_doi_ma;
create view public.v_doi_ma as
with m as (
  select r.id                                as ma_cu,
         r.kind, r.status, r.created_at,
         coalesce(kc.tat, r.from_sloc, '?')  as cho,
         case when r.kind = 'huy' or coalesce(r.to_plant,'') = ''
              then 'HUY' else coalesce(kn.tat, r.to_sloc, '?') end as nhan,
         -- Ngày lấy từ CHÍNH MÃ CŨ (đoạn 8 chữ số) cho khớp cái mọi người đang đọc;
         -- mã nào không có thì lấy ngày tạo theo giờ Việt Nam.
         to_char(coalesce(
           to_date(substring(r.id from '(\d{8})'), 'YYYYMMDD'),
           (r.created_at at time zone 'Asia/Ho_Chi_Minh')::date
         ), 'MMDDYY')                        as ngay,
         (kc.tat is null)                    as thieu_kho_cho,
         (r.kind <> 'huy' and coalesce(r.to_plant,'') <> '' and kn.tat is null) as thieu_kho_nhan
  from public.transfer_requests r
  left join public._kho_tat_tam kc on kc.khoa = r.from_plant || '|' || r.from_sloc
  left join public._kho_tat_tam kn on kn.khoa = r.to_plant   || '|' || r.to_sloc
  where r.id ~ '^(DC|HH)-'          -- CHỈ đổi mã kiểu cũ; mã mới bỏ qua
), b as (
  select m.*,
         cho || '-' || nhan || '-' || ngay as base,
         row_number() over (partition by cho || '-' || nhan || '-' || ngay
                            order by created_at, ma_cu) as stt
  from m
), c as (
  select b.*,
         (select count(*) from public.transfer_requests t
           where t.id = b.base or t.id like b.base || '-%') as da_co
  from b
)
select ma_cu,
       base || case when (stt + da_co) > 1 then '-' || (stt + da_co) else '' end as ma_moi,
       status, created_at,
       (select count(*) from public.transfers t
         where t.reason is not null
           and right(t.reason, length(c.ma_cu)) = c.ma_cu)  as so_dong_so,
       case when thieu_kho_cho  then 'kho cho chưa có trong bảng viết tắt · ' else '' end ||
       case when thieu_kho_nhan then 'kho nhận chưa có trong bảng viết tắt'   else '' end
                                                            as canh_bao
from c;

-- Xem toàn bộ:
select * from public.v_doi_ma order by created_at;

-- Chỉ xem dòng có cảnh báo (phải ra RỖNG thì mới chạy bước 4):
select * from public.v_doi_ma where canh_bao <> '' order by created_at;

-- Kiểm mã mới có bị trùng nhau không (phải ra RỖNG):
select ma_moi, count(*) from public.v_doi_ma group by ma_moi having count(*) > 1;

-- ---------------------------------------------------------------- BƯỚC 4
-- ĐỔI THẬT. Bỏ dấu chú thích cả khối rồi chạy một lần.
-- Cả hai bảng đổi trong MỘT giao dịch: lỗi giữa chừng thì tự quay về như cũ.
--
-- begin;
--
-- create temp table doi_ma as select * from public.v_doi_ma;
--
-- -- 4a. phiếu: giữ mã cũ lại rồi mới đổi
-- update public.transfer_requests r
--    set id_cu = coalesce(r.id_cu, r.id),
--        id    = d.ma_moi
--   from doi_ma d
--  where r.id = d.ma_cu;
--
-- -- 4b. sổ điều chuyển: thay đúng đoạn đuôi mang mã phiếu.
-- --     So khớp bằng ĐUÔI CHÍNH XÁC, không dùng replace(): mã ngắn là tiền tố của
-- --     mã dài (…-20260923 nằm trong …-20260923-2), replace sẽ phá mã dài.
-- update public.transfers t
--    set reason = left(t.reason, length(t.reason) - length(d.ma_cu)) || d.ma_moi
--   from doi_ma d
--  where t.reason is not null
--    and right(t.reason, length(d.ma_cu)) = d.ma_cu;
--
-- commit;

-- ---------------------------------------------------------------- BƯỚC 5
-- Kiểm lại sau khi đổi.

-- 5a. Còn phiếu nào mang mã kiểu cũ không (phải ra 0):
select count(*) as con_ma_cu from public.transfer_requests where id ~ '^(DC|HH)-';

-- 5b. Còn dòng sổ nào trỏ tới mã không còn tồn tại không (phải ra RỖNG).
--     Bỏ qua dòng nạp từ Excel (reason là chữ tự do, vốn không mang mã phiếu).
select t.reason, count(*) as so_dong
from public.transfers t
where t.reason ~ '(DC|HH)-[0-9]{4}-[0-9]{4}-[0-9]{8}'
group by t.reason
order by 1;

-- 5c. Vài phiếu mới nhất để nhìn bằng mắt:
select id, id_cu, status, created_at
from public.transfer_requests
order by created_at desc
limit 20;

-- ---------------------------------------------------------------- BƯỚC 6
-- Dọn hai thứ tạm sau khi đã kiểm xong bước 5.
-- drop view  if exists public.v_doi_ma;
-- drop table if exists public._kho_tat_tam;

-- ---- HOÀN TÁC ----
-- Chỉ dùng được khi CHƯA có phiếu mới nào lập sau lúc đổi.
-- begin;
-- update public.transfers t
--    set reason = left(t.reason, length(t.reason) - length(r.id)) || r.id_cu
--   from public.transfer_requests r
--  where r.id_cu is not null and t.reason is not null
--    and right(t.reason, length(r.id)) = r.id;
-- update public.transfer_requests set id = id_cu, id_cu = null where id_cu is not null;
-- commit;

-- ============================================================================
-- PHẦN 13. ĐỔI MÃ PHIẾU TRÊN **TOÀN HỆ THỐNG** — 24/09/2026
--
-- PHẦN 12 chỉ đổi 2 bảng (phiếu + sổ). Khoa yêu cầu đổi hết, mọi tab đều thấy mã
-- mới mà vẫn giữ nguyên liên kết. Khối này làm ĐỦ 4 BẢNG trong MỘT giao dịch:
--
--   transfer_requests.id      -> mã mới (mã cũ cất vào id_cu)
--   transfers.reason          -> sổ điều chuyển, tab "Theo dõi sổ"
--   audit_log.detail          -> tab "Nhật ký"
--   notifications.message     -> chuông thông báo
--
-- KHÔNG CẦN chạy bước 4 của PHẦN 12 nữa — khối này thay thế nó và làm nhiều hơn.
-- Bước 1, 2, 3 của PHẦN 12 (cột id_cu, bảng viết tắt, view xem trước) vẫn dùng lại.
--
-- Chạy được nhiều lần: mã đã đổi rồi thì lần sau không khớp `^(DC|HH)-` nữa nên bỏ qua.
-- ============================================================================

-- ---------------------------------------------------------------- BƯỚC 1
-- Khối này dùng lại `public.v_doi_ma` và `public._kho_tat_tam` do PHẦN 12 tạo.
-- NẾU BÁO "relation public.v_doi_ma does not exist" thì chạy lại BƯỚC 1 → 3 của
-- PHẦN 12 trước (chỉ tạo cột, bảng viết tắt và view — không ghi gì vào dữ liệu).
--
-- Tắt cảnh báo CRITICAL "Security Definer View" mà Supabase vừa báo: cho view
-- chạy theo quyền của NGƯỜI TRUY VẤN thay vì quyền người tạo. Không đổi kết quả,
-- và đằng nào bước 5 cũng xoá view này đi.
do $$
begin
  execute 'alter view public.v_doi_ma set (security_invoker = true)';
exception when others then
  raise notice 'Bỏ qua security_invoker: %', sqlerrm;
end $$;

-- ---------------------------------------------------------------- BƯỚC 2
-- XEM TRƯỚC — cả ba câu phải sạch thì mới chạy bước 3.

-- 2a. Bao nhiêu phiếu sẽ đổi, và đổi thành gì:
select count(*) as so_phieu_se_doi from public.v_doi_ma;
select * from public.v_doi_ma order by created_at;

-- 2b. Dòng nào thiếu viết tắt kho (phải RỖNG):
select * from public.v_doi_ma where canh_bao <> '';

-- 2c. Mã mới có trùng nhau không (phải RỖNG):
select ma_moi, count(*) from public.v_doi_ma group by ma_moi having count(*) > 1;

-- 2d. Xem trước số dòng sẽ đụng ở từng bảng:
select
  (select count(*) from public.transfers t     join public.v_doi_ma d
     on t.reason is not null and right(t.reason, length(d.ma_cu)) = d.ma_cu)      as dong_so,
  (select count(*) from public.audit_log a     join public.v_doi_ma d
     on a.detail is not null and a.detail like '%' || d.ma_cu || '%')             as dong_nhat_ky,
  (select count(*) from public.notifications n join public.v_doi_ma d
     on n.message is not null and n.message like '%' || d.ma_cu || '%')           as dong_thong_bao;

-- ---------------------------------------------------------------- BƯỚC 3
-- ĐỔI THẬT. Bôi đen TỪ `begin;` ĐẾN `commit;` rồi Run một lần.
-- Lỗi giữa chừng thì cả khối tự quay về như cũ, không có chuyện đổi được một nửa.

begin;

-- Chốt bảng ánh xạ lại thành bảng thật: từ đây trở đi view sẽ đổi theo dữ liệu
-- vừa sửa, nên KHÔNG được đọc view nữa.
drop table if exists public._doi_ma_tam;
create table public._doi_ma_tam as select ma_cu, ma_moi from public.v_doi_ma;

-- 3a. Phiếu — cất mã cũ rồi mới đổi
update public.transfer_requests r
   set id_cu = coalesce(r.id_cu, r.id),
       id    = d.ma_moi
  from public._doi_ma_tam d
 where r.id = d.ma_cu;

-- 3b. Sổ điều chuyển — mã phiếu nằm ở ĐUÔI cột reason.
--     So khớp đuôi chính xác, KHÔNG dùng replace(): mã ngắn là tiền tố của mã dài
--     (…-20260923 nằm trong …-20260923-2), replace sẽ phá mã dài.
update public.transfers t
   set reason = left(t.reason, length(t.reason) - length(d.ma_cu)) || d.ma_moi
  from public._doi_ma_tam d
 where t.reason is not null
   and right(t.reason, length(d.ma_cu)) = d.ma_cu;

-- 3c + 3d. Nhật ký và thông báo — mã phiếu nằm GIỮA câu chữ, phải thay theo
--     từng mã một và ĐI TỪ MÃ DÀI ĐẾN MÃ NGẮN. Làm ngược lại thì thay
--     …-20260923 trước sẽ băm nát …-20260923-2 thành <mã mới>-2 sai.
--     Không gộp thành một UPDATE có join được: một dòng nhật ký có thể chứa hai
--     mã phiếu, mà join chỉ áp đúng một dòng ánh xạ.
do $$
declare r record; n int;
begin
  for r in select ma_cu, ma_moi from public._doi_ma_tam order by length(ma_cu) desc loop
    update public.audit_log
       set detail = replace(detail, r.ma_cu, r.ma_moi)
     where detail is not null and position(r.ma_cu in detail) > 0;
    update public.notifications
       set message = replace(message, r.ma_cu, r.ma_moi)
     where message is not null and position(r.ma_cu in message) > 0;
  end loop;
end $$;

commit;

-- ---------------------------------------------------------------- BƯỚC 4
-- KIỂM LẠI — bốn câu đầu phải ra 0.

select count(*) as con_ma_cu_o_phieu
  from public.transfer_requests where id ~ '^(DC|HH)-';

select count(*) as con_ma_cu_o_so
  from public.transfers where reason ~ '(DC|HH)-[0-9]{4}-[0-9]{4}-[0-9]{8}';

select count(*) as con_ma_cu_o_nhat_ky
  from public.audit_log where detail ~ '(DC|HH)-[0-9]{4}-[0-9]{4}-[0-9]{8}';

select count(*) as con_ma_cu_o_thong_bao
  from public.notifications where message ~ '(DC|HH)-[0-9]{4}-[0-9]{4}-[0-9]{8}';

-- Mỗi phiếu phải khớp đúng số dòng sổ như trước khi đổi:
select r.id, r.id_cu, r.status,
       (select count(*) from public.transfers t where right(t.reason, length(r.id)) = r.id) as so_dong_so
from public.transfer_requests r
order by r.created_at desc
limit 25;

-- ---------------------------------------------------------------- BƯỚC 5
-- Dọn. Chạy sau khi bước 4 đã sạch.
-- GIỮ LẠI public._doi_ma_tam một thời gian: đó là bảng tra mã cũ ↔ mã mới, cần
-- khi đối chiếu với file Excel / tin nhắn đã gửi đi trước hôm nay.
drop view  if exists public.v_doi_ma;
drop table if exists public._kho_tat_tam;

-- Khi nào không cần tra ngược nữa thì mới xoá bảng ánh xạ:
-- drop table if exists public._doi_ma_tam;

-- ---- HOÀN TÁC ----
-- Chỉ dùng được khi CHƯA có phiếu mới nào lập sau lúc đổi.
-- begin;
-- do $$
-- declare r record;
-- begin
--   for r in select ma_cu, ma_moi from public._doi_ma_tam order by length(ma_moi) desc loop
--     update public.audit_log     set detail  = replace(detail , r.ma_moi, r.ma_cu)
--      where detail  is not null and position(r.ma_moi in detail ) > 0;
--     update public.notifications set message = replace(message, r.ma_moi, r.ma_cu)
--      where message is not null and position(r.ma_moi in message) > 0;
--   end loop;
-- end $$;
-- update public.transfers t
--    set reason = left(t.reason, length(t.reason) - length(d.ma_moi)) || d.ma_cu
--   from public._doi_ma_tam d
--  where t.reason is not null and right(t.reason, length(d.ma_moi)) = d.ma_moi;
-- update public.transfer_requests set id = id_cu, id_cu = null where id_cu is not null;
-- commit;

-- ============================================================================
-- PHẦN 14. KHÓA AI THEO TÀI KHOẢN — 26/09/2026
-- Trước đây khóa quét ảnh chỉ nằm trong trình duyệt từng máy, nên ai dùng cả PC
-- lẫn điện thoại phải khai hai lần. Bảng này cho khai MỘT LẦN, đăng nhập máy nào
-- cũng dùng được. RLS chỉ cho CHÍNH CHỦ đọc/ghi dòng của mình.
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================================
create table if not exists public.user_ai_keys (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  gemini     text,
  updated_at timestamptz default now()
);

-- Khóa của màn Báo cáo AI cũng là bí mật, cũng không được nằm trong trình duyệt.
alter table public.user_ai_keys add column if not exists openrouter text;
alter table public.user_ai_keys add column if not exists claude     text;

alter table public.user_ai_keys enable row level security;

-- Mỗi người chỉ thấy và chỉ sửa được dòng của chính mình.
drop policy if exists uak_own on public.user_ai_keys;
create policy uak_own on public.user_ai_keys
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Kiểm lại: phải ra đúng 1 dòng policy tên uak_own
select tablename, policyname, cmd
from pg_policies where schemaname='public' and tablename='user_ai_keys';

-- Hoàn tác (nếu cần):
-- drop table if exists public.user_ai_keys;

-- ============================================================================
-- PHẦN 15 — NGÀY + GHI CHÚ THEO TỪNG MÃ KHI BẾP KIỂM KÊ (01/10/2026)
-- Khoa: "chỗ nhập kiểm kê bếp, em thêm date vs ghi chú tại chỗ kiểm kê".
-- Để ở CỘT RIÊNG, không nhét vào `items` — `items` là {mã: số} mà tồn đầu kỳ,
-- Xuất (tính), biên bản và file SAP đều đọc.
-- Dạng: {"10018087":{"d":"2026-10-20","g":"hàng cận date"}, ...}
-- Chưa chạy thì app vẫn gửi phiếu bình thường, chỉ mất phần ngày/ghi chú.
alter table public.submissions   add column if not exists item_notes jsonb;
alter table public.weekly_counts add column if not exists item_notes jsonb;

-- ============================================================
-- PHẦN 16 — KHO NGUỒN CÓ NGƯỜI DUYỆT KHÔNG (16/10/2026)
-- Bếp xin hàng từ một kho mà KHÔNG ai được gán kho đó thì phiếu nằm chờ mãi (chỉ admin thấy).
-- Tài khoản bếp không đọc được user_plants của người khác, nên app hỏi qua hàm này.
-- Hàm chỉ trả CÓ / KHÔNG — không lộ tên, không lộ danh sách người được gán.
-- Chưa chạy thì app bỏ qua cảnh báo, mọi thứ khác chạy như cũ.
-- ============================================================
create or replace function public.kho_co_nguoi_duyet(p_plant text, p_sloc text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_plants up
    join public.profiles p on p.id = up.user_id
    where up.plant_code = p_plant
      and (up.sloc_code = p_sloc or coalesce(up.sloc_code, '') = '')
      and p.status = 'active'
      and up.user_id <> auth.uid()
  );
$$;
revoke all on function public.kho_co_nguoi_duyet(text, text) from public, anon;
grant execute on function public.kho_co_nguoi_duyet(text, text) to authenticated;

-- Kiểm tra: kho HC Châu Âu-NH (1986 / 2206) — hiện chưa ai được gán nên ra false
-- select public.kho_co_nguoi_duyet('1986', '2206');

-- ---- HOÀN TÁC ----
-- drop function if exists public.kho_co_nguoi_duyet(text, text);

-- ============================================================
-- PHẦN 17 — THÊM 3 ĐIỂM BÁN + 6 KHO MỚI VÀO BẢNG MÁY CHỦ (16/10/2026)
-- user_plants.plant_code có khoá ngoại sang plants(plant_code). App thêm kho vào danh mục
-- nhúng (bản 1610-06) nhưng bảng plants trên máy chủ chưa có -> gán người bị từ chối (23503).
-- Chạy lại nhiều lần vẫn an toàn (không đẻ dòng trùng).
-- ============================================================
insert into public.plants (plant_code, plant_name) values
  ('1257', 'Bếp Xiên'),
  ('1054', 'Bếp Bánh'),
  ('1036', 'Nhà hàng Club')
on conflict (plant_code) do nothing;

insert into public.slocs (plant_code, sloc_code, sloc_name)
select v.plant_code, v.sloc_code, v.sloc_name
from (values
  ('1257', '2142', 'Kho bếp xiên'),
  ('1054', '2051', 'Bếp Bánh'),
  ('1054', '2462', 'Bếp Bánh - Mixuse'),
  ('1046', '2024', 'Bếp B1 FEC'),
  ('1036', '2008', 'Bếp Club'),
  ('1036', '2009', 'NH Club')
) as v(plant_code, sloc_code, sloc_name)
where not exists (select 1 from public.slocs s
                  where s.plant_code = v.plant_code and s.sloc_code = v.sloc_code);

-- Kiểm tra: phải ra 3 điểm bán và 6 kho
select 'plants' as bang, plant_code, plant_name as ten from public.plants where plant_code in ('1257','1054','1036')
union all
select 'slocs', plant_code || ' · ' || sloc_code, sloc_name from public.slocs
where (plant_code, sloc_code) in (('1257','2142'),('1054','2051'),('1054','2462'),('1046','2024'),('1036','2008'),('1036','2009'))
order by 1, 2;

-- ---- HOÀN TÁC (chỉ chạy khi chưa gán người nào vào các kho này) ----
-- delete from public.slocs where (plant_code, sloc_code) in (('1257','2142'),('1054','2051'),('1054','2462'),('1046','2024'),('1036','2008'),('1036','2009'));
-- delete from public.plants where plant_code in ('1257','1054','1036');

-- ============================================================
-- TRA CỨU (chỉ đọc) — KHÔI PHỤC KHO CHO NGƯỜI BỊ MẤT QUYỀN (16/10/2026)
-- Lỗi lưu phân quyền bản cũ (trước 1610-08) xoá sạch kho của người được sửa. App không lưu danh
-- sách kho cũ, nên suy từ DẤU VẾT LÀM VIỆC: người đó đã lập phiếu / nhập kho / đếm ở kho nào.
-- ============================================================
with nguoi as (
  select p.id, p.full_name from public.profiles p
  where p.status = 'active' and p.role not in ('admin','ketoan_vien')
    and not exists (select 1 from public.user_plants up where up.user_id = p.id)
), vet as (
  select user_name as ten, plant_code, sloc_code, 'phiếu kiểm kê' as nguon, created_at from public.submissions
  union all select created_by, plant_code, sloc_code, 'kiểm kê tuần', created_at from public.weekly_counts
  union all select created_by, plant_code, sloc_code, 'nhập kho', created_at from public.receipts
  union all select created_by, to_plant, to_sloc, 'lập phiếu xin hàng', created_at from public.transfer_requests where kind = 'xin'
  union all select approved_by, from_plant, from_sloc, 'duyệt phiếu xin hàng', approved_at from public.transfer_requests where approved_by is not null
  union all select from_user, plant_code, sloc_code, 'bàn giao ca', created_at from public.shifts
  union all select created_by, plant_code, sloc_code, 'kiểm kê đột xuất', created_at from public.spot_checks
)
select n.full_name, v.plant_code, v.sloc_code,
       string_agg(distinct v.nguon, ', ') as lam_gi, count(*) as so_lan, max(v.created_at) as lan_cuoi
from nguoi n
join vet v on v.ten = n.full_name or v.ten like n.full_name || ' (%'
group by n.full_name, v.plant_code, v.sloc_code
order by n.full_name, so_lan desc;

-- Nhật ký lúc DUYỆT tài khoản có ghi tên kho được gán:
select user_name as nguoi_duyet, detail
from public.audit_log
where action = 'Duyệt tài khoản'
  and (detail ilike '%Ngọc Quý%' or detail ilike '%Det%' or detail ilike '%Viết Huy%'
       or detail ilike '%Đình Linh%' or detail ilike '%Đình Duy%');

-- ============================================================
-- PHẦN 18 — THÊM ĐIỂM BÁN + KHO "BẾP BÁNH CUỐN" (16/10/2026, bản 1610-09)
-- Nguồn: kho Kinh Doanh.XLSX dòng 425 (plant 2265 · sloc 2051, PC AT046000).
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
insert into public.plants (plant_code, plant_name) values ('2265', 'Bếp Bánh Cuốn')
on conflict (plant_code) do nothing;

insert into public.slocs (plant_code, sloc_code, sloc_name)
select '2265', '2051', 'Bếp Bánh Cuốn'
where not exists (select 1 from public.slocs where plant_code = '2265' and sloc_code = '2051');

-- Kiểm tra: phải ra 2 dòng
select 'plants' as bang, plant_code as ma, plant_name as ten from public.plants where plant_code = '2265'
union all
select 'slocs', plant_code || ' · ' || sloc_code, sloc_name from public.slocs where plant_code = '2265' and sloc_code = '2051';

-- ---- HOÀN TÁC (chỉ chạy khi chưa gán người nào vào kho này) ----
-- delete from public.slocs where plant_code = '2265' and sloc_code = '2051';
-- delete from public.plants where plant_code = '2265';

-- ============================================================
-- PHẦN 19 — CHO PHÉP LOẠI PHIẾU "HÀNG DƯ CUỐI NGÀY" (kind = 'du') — 21/10/2026, bản 2110-01
-- Ràng buộc cũ transfer_requests_kind_check chỉ cho 'xin','day','huy'.
-- Chỉ NỚI thêm 'du', không đụng dữ liệu cũ. Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
alter table public.transfer_requests drop constraint if exists transfer_requests_kind_check;
alter table public.transfer_requests add constraint transfer_requests_kind_check
  check (kind = any (array['xin','day','huy','du']));

-- Kiểm tra: phải thấy 'du' trong điều kiện
select conname, pg_get_constraintdef(oid) as dieu_kien
from pg_constraint
where conrelid = 'public.transfer_requests'::regclass and conname = 'transfer_requests_kind_check';

-- ---- HOÀN TÁC (chỉ khi chưa có phiếu 'du' nào) ----
-- alter table public.transfer_requests drop constraint if exists transfer_requests_kind_check;
-- alter table public.transfer_requests add constraint transfer_requests_kind_check check (kind = any (array['xin','day','huy']));

-- ============================================================
-- PHẦN 20 — ADMIN XÓA ĐƯỢC MÃ KHỎI DANH MỤC TỔNG (materials) — 23/10/2026, bản 2310-02
-- Dùng cho nút "Xóa mã đã chọn / Xóa tất cả" ở màn "Mã chưa khai báo tên".
-- Chỉ THÊM quyền xóa cho admin đang hoạt động; không đụng quyền đọc/ghi khác.
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
-- Xem policy đang có trước khi đổi
select tablename, policyname, cmd, qual from pg_policies
where schemaname = 'public' and tablename in ('materials','plant_materials') order by tablename, policyname;

drop policy if exists mat_admin_del on public.materials;
create policy mat_admin_del on public.materials for delete to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.status = 'active'));

-- Kiểm tra: phải thấy mat_admin_del
select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'materials' and policyname = 'mat_admin_del';

-- ---- HOÀN TÁC ----
-- drop policy if exists mat_admin_del on public.materials;

-- =====================================================================
-- PHẦN 24 — KỲ CHỐT KHO 26 → 25 — 26/10/2026, bản 2610-07
-- Từ 26/10/2026 kỳ mang tên THÁNG KẾT THÚC: kỳ 11/2026 = 26/10 → 25/11 (kỳ 10/2026 = 01/10 → 25/10).
-- Dòng nhập kho / sổ điều chuyển ghi từ 26/10 trở đi mà còn mang kỳ theo tháng lịch (2026-10)
-- phải sang kỳ của tháng sau. Các kỳ trước 26/10/2026 KHÔNG đụng.
-- BƯỚC 1 chỉ XEM; xem đúng rồi mới chạy BƯỚC 2.
-- =====================================================================
-- BƯỚC 1 — xem các dòng sẽ đổi kỳ
select 'receipts' as bang, id::text, date, period as ky_cu,
       to_char(date + interval '1 month','YYYY-MM') as ky_moi
from public.receipts
where date >= date '2026-10-26' and extract(day from date) >= 26 and period = to_char(date,'YYYY-MM')
union all
select 'transfers', id::text, date, period, to_char(date + interval '1 month','YYYY-MM')
from public.transfers
where date >= date '2026-10-26' and extract(day from date) >= 26 and period = to_char(date,'YYYY-MM')
order by 1, 3;

-- BƯỚC 2 — đổi kỳ (chạy sau khi xem BƯỚC 1)
-- update public.receipts  set period = to_char(date + interval '1 month','YYYY-MM')
--  where date >= date '2026-10-26' and extract(day from date) >= 26 and period = to_char(date,'YYYY-MM');
-- update public.transfers set period = to_char(date + interval '1 month','YYYY-MM')
--  where date >= date '2026-10-26' and extract(day from date) >= 26 and period = to_char(date,'YYYY-MM');
-- -- Phiếu điều chuyển đã duyệt: kỳ của phiếu theo kỳ dòng sổ của chính nó (khớp ĐUÔI mã phiếu)
-- update public.transfer_requests r set period = s.ky
--   from (select r2.id, max(t.period) as ky from public.transfer_requests r2
--           join public.transfers t on (t.reason = r2.id or t.reason like '% · ' || r2.id)
--          where r2.status = 'Đã duyệt' and r2.period = '2026-10' group by r2.id) s
--  where r.id = s.id and s.ky is not null and s.ky <> r.period;

-- =====================================================================
-- PHẦN 25 — KỲ 26 → 25 CHO TOÀN BỘ LỊCH SỬ — 26/10/2026, bản 2610-08
-- Khoa chốt: kỳ 10/2026 = 26/09 → 25/10, MỌI kỳ đều 26 → 25 (không giữ tháng lịch cho kỳ cũ).
-- Dòng ngày 26–31 đang mang kỳ của chính tháng đó → sang kỳ tháng sau.
-- NGOẠI LỆ: dòng sổ ĐC "ghi lùi về kỳ trước" (app cũ đặt ngày = ngày CUỐI tháng, ghi sổ sau ngày đó) — giữ nguyên kỳ đã chọn.
-- BƯỚC 1 + 2 chỉ XEM. BƯỚC 3 mới sửa.
-- =====================================================================
-- BƯỚC 1 — đếm số dòng sẽ đổi kỳ, theo kỳ cũ
select 'receipts' as bang, period as ky_cu, count(*) as so_dong
from public.receipts
where extract(day from date) >= 26 and period = to_char(date,'YYYY-MM')
group by 1,2
union all
select 'transfers', period, count(*)
from public.transfers
where extract(day from date) >= 26 and period = to_char(date,'YYYY-MM')
  and not (date = (date_trunc('month',date) + interval '1 month - 1 day')::date
           and (created_at at time zone 'Asia/Ho_Chi_Minh')::date > date)
group by 1,2
order by 1,2;

-- BƯỚC 2 — kỳ nào ĐÃ DUYỆT kiểm kê sẽ bị đổi số Xuất (tính) (vì nhập/ĐC ngày 26–31 dịch sang kỳ sau)
select s.plant_code, s.sloc_code, s.period, s.status
from public.submissions s
where s.status = 'Đã duyệt'
  and exists (select 1 from public.receipts r where r.plant_code = s.plant_code and r.sloc_code = s.sloc_code
              and extract(day from r.date) >= 26 and r.period = to_char(r.date,'YYYY-MM')
              and (r.period = s.period or to_char(r.date + interval '1 month','YYYY-MM') = s.period))
order by 3,1,2;

-- BƯỚC 3 — sửa (chạy sau khi xem BƯỚC 1 + 2)
-- update public.receipts set period = to_char(date + interval '1 month','YYYY-MM')
--  where extract(day from date) >= 26 and period = to_char(date,'YYYY-MM');
-- update public.transfers set period = to_char(date + interval '1 month','YYYY-MM')
--  where extract(day from date) >= 26 and period = to_char(date,'YYYY-MM')
--    and not (date = (date_trunc('month',date) + interval '1 month - 1 day')::date
--             and (created_at at time zone 'Asia/Ho_Chi_Minh')::date > date);
-- update public.transfer_requests r set period = s.ky
--   from (select r2.id, max(t.period) as ky from public.transfer_requests r2
--           join public.transfers t on (t.reason = r2.id or t.reason like '% · ' || r2.id)
--          where r2.status = 'Đã duyệt' group by r2.id) s
--  where r.id = s.id and s.ky is not null and s.ky <> r.period;

-- =====================================================================
-- PHẦN 26 — NHẬP KHO: KỲ PHẢI KHỚP NGÀY NHẬP — 26/10/2026, bản 2610-13
-- Trước bản 2610-13, nhập kho GÕ TAY và QUÉT ẢNH lưu kỳ theo chip kỳ trên màn, không theo ngày nhập — dòng nhập bù
-- (ngày 25 nhập vào sáng 26) hoặc app để mở qua đêm có thể mang kỳ lệch với ngày. Từ bản này kỳ tính theo ngày.
-- BƯỚC 1 chỉ XEM. BƯỚC 2 mới sửa (chạy sau khi xem).
-- =====================================================================
-- BƯỚC 1 — các dòng nhập kho có kỳ KHÁC kỳ của ngày nhập (kỳ 26 → 25)
select id, plant_code, sloc_code, code, qty, date, period as ky_dang_luu,
       to_char(date + case when extract(day from date) > 25 then interval '1 month' else interval '0 day' end, 'YYYY-MM') as ky_dung,
       note, created_by, created_at
from public.receipts
where period is distinct from to_char(date + case when extract(day from date) > 25 then interval '1 month' else interval '0 day' end, 'YYYY-MM')
order by created_at desc;

-- BƯỚC 2 — sửa kỳ theo ngày nhập
-- update public.receipts
--    set period = to_char(date + case when extract(day from date) > 25 then interval '1 month' else interval '0 day' end, 'YYYY-MM')
--  where period is distinct from to_char(date + case when extract(day from date) > 25 then interval '1 month' else interval '0 day' end, 'YYYY-MM');

-- =====================================================================
-- PHẦN 27 — ĐỒNG BỘ TĂNG DẦN (giảm Egress Supabase) — 30/10/2026, bản 3010-03
-- App trước đây tải LẠI TOÀN BỘ dữ liệu mỗi 45 giây trên mọi máy -> vượt hạn mức Egress gói Free.
-- Phần này thêm cột updated_at (tự cập nhật khi sửa dòng) + bảng xoa_log (ghi dòng bị xóa) để app chỉ kéo
-- phần thay đổi. KHÔNG đổi dữ liệu nào. Chạy lại bao nhiêu lần cũng an toàn.
-- Chưa chạy thì app vẫn chạy như cũ (tải đủ, 2 phút một lần).
-- =====================================================================
create or replace function public.dong_bo_cham() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create table if not exists public.xoa_log(
  id bigserial primary key, bang text not null, khoa text not null, at timestamptz not null default now());
alter table public.xoa_log enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='xoa_log' and policyname='xl_read') then
    execute 'create policy xl_read on public.xoa_log for select to authenticated using (true)';
  end if;
end $$;

create or replace function public.dong_bo_xoa() returns trigger language plpgsql security definer set search_path=public as $$
declare j jsonb := to_jsonb(old); k text;
begin
  select string_agg(coalesce(j->>a.c,''), '|' order by a.n) into k from unnest(tg_argv) with ordinality as a(c,n);
  insert into public.xoa_log(bang,khoa) values (tg_table_name, k);
  delete from public.xoa_log where at < now() - interval '30 days';
  return old;
end $$;

do $$
declare t record; ds text;
begin
  for t in select * from (values
      ('submissions','id'),('transfers','id'),('shifts','id'),('spot_checks','id'),('closing_stock','id'),
      ('receipts','id'),('transfer_requests','id'),('weekly_counts','id'),
      ('opening_stock','plant_code,sloc_code'),('count_lists','plant_code,sloc_code,period')) v(bang,khoa)
  loop
    if to_regclass('public.'||t.bang) is null then raise notice '% chưa có — bỏ qua', t.bang; continue; end if;
    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', t.bang);
    execute format('create index if not exists %I on public.%I(updated_at)', t.bang||'_updated_at_idx', t.bang);
    execute format('drop trigger if exists dong_bo_cham on public.%I', t.bang);
    execute format('create trigger dong_bo_cham before update on public.%I for each row execute function public.dong_bo_cham()', t.bang);
    select string_agg(quote_literal(x), ',') into ds from unnest(string_to_array(t.khoa, ',')) x;
    execute format('drop trigger if exists dong_bo_xoa on public.%I', t.bang);
    execute format('create trigger dong_bo_xoa after delete on public.%I for each row execute function public.dong_bo_xoa(%s)', t.bang, ds);
    raise notice '% — xong', t.bang;
  end loop;
end $$;

-- Kiểm lại: phải ra 10 dòng
select event_object_table as bang, string_agg(trigger_name, ', ') as trigger
from information_schema.triggers where trigger_name in ('dong_bo_cham','dong_bo_xoa')
group by event_object_table order by 1;


-- =====================================================================
-- PHẦN 28 — BỘ PHẬN XÓA PHIẾU KIỂM KÊ CHỜ DUYỆT CỦA KHO MÌNH — 30/10/2026, bản 3010-07
-- Chỉ phiếu status = 'Chờ duyệt', chỉ kho tài khoản được gán (user_plants đúng sloc hoặc sloc trống).
-- Phiếu ĐÃ DUYỆT không xóa được bằng policy này. Chạy lại an toàn.
-- =====================================================================
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='submissions' and policyname='sub_bp_xoa_cho') then
    execute $p$create policy sub_bp_xoa_cho on public.submissions for delete to authenticated
      using (status = 'Chờ duyệt' and exists (select 1 from public.user_plants up
              where up.user_id = auth.uid() and up.plant_code = submissions.plant_code
                and (up.sloc_code is null or up.sloc_code = submissions.sloc_code)))$p$;
  end if;
end $$;
-- Kiểm lại: phải ra 1 dòng
select policyname, cmd from pg_policies where tablename='submissions' and policyname='sub_bp_xoa_cho';


-- =====================================================================
-- PHẦN 29 — ĐÓNG / MỞ KHO — 30/10/2026, bản 3010-10
-- Kho tạm đóng cửa không tính vào tiến độ kiểm kê (app + tin Teams).
-- Kế toán viên + admin đóng / mở mọi kho; bộ phận được gán kho chỉ MỞ lại được. Chạy lại an toàn.
-- =====================================================================
create table if not exists public.kho_dong (
  plant_code text not null,
  sloc_code  text not null default '',
  dong       boolean not null default true,
  ly_do      text,
  updated_by text,
  updated_at timestamptz default now(),
  primary key (plant_code, sloc_code)
);
alter table public.kho_dong enable row level security;
drop policy if exists kd_read on public.kho_dong;
create policy kd_read on public.kho_dong for select to authenticated using (true);
drop policy if exists kd_ketoan on public.kho_dong;
create policy kd_ketoan on public.kho_dong for all to authenticated
  using (public.is_privileged()) with check (public.is_privileged());
drop policy if exists kd_bp_mo on public.kho_dong;
create policy kd_bp_mo on public.kho_dong for update to authenticated
  using (exists (select 1 from public.user_plants up
          where up.user_id = auth.uid() and up.plant_code = kho_dong.plant_code
            and (up.sloc_code is null or up.sloc_code = '' or up.sloc_code = kho_dong.sloc_code)))
  with check (dong = false);
-- Kiểm lại: phải ra 3 dòng
select policyname, cmd from pg_policies where tablename = 'kho_dong' order by 1;


-- =====================================================================
-- PHẦN 31 — KỲ 26 -> 25 CHỈ ÁP TỪ KỲ 10/2026 — 02/11/2026, bản 0211-03
-- Trước 26/09/2026 kỳ = tháng lịch. Dòng nhập kho / sổ điều chuyển ngày 26–31 của các tháng TRƯỚC 26/09/2026
-- mà đang mang kỳ tháng sau (do PHẦN 25 hoặc app bản 2610-08 → 0211-02 ghi) thì trả về tháng lịch.
-- BƯỚC 1 (chỉ xem):
select 'receipts' bang, id, date, period, to_char(date::date,'YYYY-MM') ky_dung from public.receipts
 where date::date < '2026-09-26' and period is distinct from to_char(date::date,'YYYY-MM')
union all
select 'transfers', id::text, date, period, to_char(date::date,'YYYY-MM') from public.transfers
 where date::date < '2026-09-26' and period is distinct from to_char(date::date,'YYYY-MM')
order by 1,3;
-- BƯỚC 2 (sửa — chỉ chạy khi bước 1 có dòng):
-- update public.receipts  set period = to_char(date::date,'YYYY-MM') where date::date < '2026-09-26' and period is distinct from to_char(date::date,'YYYY-MM');
-- update public.transfers set period = to_char(date::date,'YYYY-MM') where date::date < '2026-09-26' and period is distinct from to_char(date::date,'YYYY-MM');

-- =====================================================================
-- PHẦN 32 — KIỂM ĐẾM ĐỘT XUẤT CÓ DANH SÁCH MÃ — 12/11/2026, bản 1211-02
-- Phiếu kiểm kê đột xuất lưu thêm bảng đếm từng mã (items), kỳ căn cứ (ky) và căn cứ rủi ro (ly_do).
-- Chưa chạy: app vẫn lưu được phiếu, bảng đếm ghi dạng chữ trong mô tả và không nối về bản đồ rủi ro.
-- Chạy lại an toàn.
-- =====================================================================
alter table public.spot_checks add column if not exists items jsonb;
alter table public.spot_checks add column if not exists ky text;
alter table public.spot_checks add column if not exists ly_do text;
-- Kiểm lại: phải ra 3 dòng
select column_name from information_schema.columns where table_name = 'spot_checks' and column_name in ('items','ky','ly_do');

-- =====================================================================================================
-- PHẦN 33 — THƯ VIỆN NHÂN SỰ (danh bạ MySun, chỉ địa điểm "Vp Bà Nà") — 16/11/2026
-- Agent trên máy Khoa kéo danh bạ mỗi tuần, gửi qua /api/nhan-su (khóa service role chỉ nằm trên Vercel).
-- Chỉ giữ trường cần dùng: KHÔNG lưu ngày sinh, email cá nhân, giới tính, ảnh.
-- Đọc: kế toán viên/admin thấy hết; người khác chỉ thấy dòng của chính mình (qua profiles.ma_nv).
-- Ghi: KHÔNG có policy ghi — chỉ máy chủ (service role) ghi được.
-- =====================================================================================================
create table if not exists public.nhan_su(
  ma_nv        text primary key,
  ho_ten       text not null,
  email_cty    text,
  sdt          text,
  bo_phan      text,
  chuc_danh    text,
  cap_do       text,
  dang_lam     boolean not null default true,
  cap_nhat_luc timestamptz not null default now()
);
alter table public.nhan_su enable row level security;
alter table public.profiles add column if not exists ma_nv text;
drop policy if exists ns_doc on public.nhan_su;
create policy ns_doc on public.nhan_su for select to authenticated using (
  public.is_privileged()
  or ma_nv = (select p.ma_nv from public.profiles p where p.id = auth.uid())
);
-- Kiểm lại:
select count(*) as so_dong from public.nhan_su;

-- =====================================================================================================
-- PHẦN 34 — HỒ SƠ NHÂN VIÊN + SƠ ĐỒ VỊ TRÍ — 16/11/2026
-- Thêm chuỗi quản lý (quan_ly: [{ma_nv,ho_ten,chuc_danh,so_duoi}], trên xuống) + số người dưới quyền.
-- Quyền xem (Khoa 16/11): ADMIN thấy toàn bộ danh bạ; người khác chỉ thấy nhân viên ĐÃ CÓ tài khoản app (đang hoạt động).
-- Hai hàm security definer để policy đọc được profiles mà không lộ bảng profiles cho người thường.
-- =====================================================================================================
alter table public.nhan_su add column if not exists quan_ly jsonb;
alter table public.nhan_su add column if not exists so_cap_duoi int;
create or replace function public.ns_la_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin' and status = 'active');
$$;
create or replace function public.ns_co_tai_khoan(p text) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where ma_nv = p and status = 'active');
$$;
revoke all on function public.ns_la_admin() from public, anon;
revoke all on function public.ns_co_tai_khoan(text) from public, anon;
grant execute on function public.ns_la_admin() to authenticated;
grant execute on function public.ns_co_tai_khoan(text) to authenticated;
drop policy if exists ns_doc on public.nhan_su;
create policy ns_doc on public.nhan_su for select to authenticated using (
  public.ns_la_admin() or public.ns_co_tai_khoan(ma_nv)
);

-- =====================================================================================================
-- PHẦN 35 — HỒ SƠ KHAI TAY NGOÀI MYSUN (kế toán của Khoa) — 16/11/2026
-- nguon = 'mysun' (agent kéo) | 'app' (admin khai tay). Agent không cập nhật / không đánh dấu nghỉ hồ sơ 'app'.
-- Admin được thêm / sửa / xóa ĐÚNG các dòng nguon='app'; dòng MySun vẫn chỉ máy chủ ghi.
-- =====================================================================================================
alter table public.nhan_su add column if not exists nguon text not null default 'mysun';
drop policy if exists ns_admin_them on public.nhan_su;
drop policy if exists ns_admin_sua on public.nhan_su;
drop policy if exists ns_admin_xoa on public.nhan_su;
create policy ns_admin_them on public.nhan_su for insert to authenticated with check (public.ns_la_admin() and nguon = 'app');
create policy ns_admin_sua on public.nhan_su for update to authenticated using (public.ns_la_admin() and nguon = 'app') with check (public.ns_la_admin() and nguon = 'app');
create policy ns_admin_xoa on public.nhan_su for delete to authenticated using (public.ns_la_admin() and nguon = 'app');

-- =====================================================================================================
-- PHẦN 36 — MÃ PIN LƯU TRÊN MÁY CHỦ — 16/11/2026
-- Chỉ lưu MÃ BĂM scrypt (kèm salt riêng + "gia vị" bí mật nằm ở Vercel) — không lưu số PIN. RLS bật, KHÔNG policy nào:
-- không tài khoản nào (kể cả admin) đọc được bảng này qua app; chỉ /api/pin (service role) đọc/ghi.
-- =====================================================================================================
create table if not exists public.user_pin(
  user_id  uuid primary key references auth.users(id) on delete cascade,
  hash     text not null,
  salt     text not null,
  so_sai   int  not null default 0,
  khoa     boolean not null default false,
  cap_nhat timestamptz not null default now()
);
alter table public.user_pin enable row level security;
revoke all on public.user_pin from anon, authenticated;

-- =====================================================================
-- PHẦN 37 — THEO DÕI LỖI APP + ĐẾM EGRESS — 16/11/2026
-- loi_app     : lỗi trên máy người dùng (lỗi JS, hộp lỗi) và lỗi của hàm máy chủ /api/*.
--               Người đăng nhập chỉ GHI được dòng của chính mình; chỉ ADMIN đọc. Hàm máy chủ ghi bằng service role.
-- egress_ngay : mỗi máy · mỗi người · mỗi ngày MỘT dòng, số byte app tải về (cộng dồn), tách theo bảng.
-- Chạy lại bao nhiêu lần cũng an toàn.
-- =====================================================================
create table if not exists public.loi_app (
  id bigserial primary key,
  at timestamptz not null default now(),
  nguon text not null default 'app',          -- app | may_chu
  loai text,                                  -- js | promise | hop_loi | api
  thong_diep text,
  ma text,
  chi_tiet text,
  man text,
  ver text,
  may text,
  loai_may text,
  so_lan int not null default 1,
  user_id uuid default auth.uid(),
  ten text,
  vai text,
  da_xu_ly boolean not null default false
);
create index if not exists loi_app_at_idx on public.loi_app (at desc);
alter table public.loi_app enable row level security;
drop policy if exists loi_ghi on public.loi_app;
create policy loi_ghi on public.loi_app for insert to authenticated with check (user_id = auth.uid());
drop policy if exists loi_doc on public.loi_app;
create policy loi_doc on public.loi_app for select to authenticated using (public.ns_la_admin());
drop policy if exists loi_sua on public.loi_app;
create policy loi_sua on public.loi_app for update to authenticated using (public.ns_la_admin()) with check (public.ns_la_admin());

create table if not exists public.egress_ngay (
  ngay date not null,
  may text not null,
  user_id uuid not null default auth.uid(),
  ten text,
  bytes bigint not null default 0,
  so_yc int not null default 0,
  bang jsonb,
  ver text,
  loai_may text,
  cap_nhat timestamptz not null default now(),
  primary key (ngay, may, user_id)
);
alter table public.egress_ngay enable row level security;
drop policy if exists eg_ghi on public.egress_ngay;
create policy eg_ghi on public.egress_ngay for insert to authenticated with check (user_id = auth.uid());
drop policy if exists eg_sua on public.egress_ngay;
create policy eg_sua on public.egress_ngay for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists eg_doc on public.egress_ngay;
create policy eg_doc on public.egress_ngay for select to authenticated using (user_id = auth.uid() or public.ns_la_admin());
-- Kiểm: select count(*) from public.loi_app; select * from public.egress_ngay order by ngay desc limit 20;

-- =====================================================================
-- PHẦN 38 — SỔ SỰ CỐ cho bot cảnh báo (agent/canh-bao.mjs) — 16/11/2026
-- Bot ghi bằng service role. Admin đọc / đánh dấu đã xử lý (dải thông báo sự cố trong app dùng sau).
-- =====================================================================
create table if not exists public.su_co (
  id text primary key,                -- khoá dấu hiệu, VD 'so_thieu|LDA-MTD-111626'
  ma text,                            -- SC-ddmm-NN
  muc text,                           -- S1 | S2 | S3
  tieu_de text,
  anh_huong text,
  chi_tiet text,
  viec text,
  trang_thai text not null default 'mo',   -- nghi | mo | dong
  mo_at timestamptz not null default now(),
  cap_nhat_at timestamptz,
  dong_at timestamptz,
  da_bao_muc text,
  so_nguoi int,
  da_xu_ly boolean not null default false
);
create index if not exists su_co_tt_idx on public.su_co (trang_thai, mo_at desc);
alter table public.su_co enable row level security;
drop policy if exists sc_doc on public.su_co;
create policy sc_doc on public.su_co for select to authenticated using (public.ns_la_admin());
drop policy if exists sc_sua on public.su_co;
create policy sc_sua on public.su_co for update to authenticated using (public.ns_la_admin()) with check (public.ns_la_admin());

-- =====================================================================
-- PHẦN 39 — DẢI THÔNG BÁO SỰ CỐ CHO BỘ PHẬN — 16/11/2026
-- Mọi người đăng nhập ĐỌC dòng đang bật; chỉ ADMIN thêm / tắt (màn Sự cố hệ thống).
-- =====================================================================
create table if not exists public.thong_bao_app (
  id bigserial primary key,
  noi_dung text not null,
  muc text not null default 'loi',          -- loi | xong
  bat boolean not null default true,
  tao_at timestamptz not null default now(),
  tao_boi text,
  tat_at timestamptz
);
alter table public.thong_bao_app enable row level security;
drop policy if exists tba_doc on public.thong_bao_app;
create policy tba_doc on public.thong_bao_app for select to authenticated using (true);
drop policy if exists tba_them on public.thong_bao_app;
create policy tba_them on public.thong_bao_app for insert to authenticated with check (public.ns_la_admin());
drop policy if exists tba_sua on public.thong_bao_app;
create policy tba_sua on public.thong_bao_app for update to authenticated using (public.ns_la_admin()) with check (public.ns_la_admin());

-- =====================================================================
-- PHẦN 40 — SỔ TAY XỬ LÝ LỖI + BÀI HỌC ĐÃ SỬA — 16/11/2026
-- Một bảng cho cả hai loại mục:
--   loai = 'huong_dan' : gặp triệu chứng X thì kiểm gì, xử lý thế nào
--   loai = 'bai_hoc'   : lỗi đã sửa — nguyên nhân gốc, cách sửa, cách chặn tái phát
-- khoa_nhan_dien: chuỗi bot dùng để nhận ra lỗi QUAY LẠI (khớp trong câu lỗi loi_app, hoặc đầu mã dấu hiệu su_co).
-- Bot (service role) đọc để canh tái phát + xuất ra docs/SO-TAY-SU-CO.md trong repo. Chỉ ADMIN đọc / sửa trong app.
-- Dữ liệu mẫu dưới đây chèn "on conflict do nothing" — admin sửa trong app rồi chạy lại cũng không bị đè.
-- =====================================================================
create table if not exists public.so_tay (
  id text primary key,
  loai text not null default 'bai_hoc',
  tieu_de text not null,
  muc text,
  trieu_chung text,
  kiem_tra text,
  xu_ly text,
  nguyen_nhan text,
  chan_tai_phat text,
  ban_sua text,
  ngay_sua date,
  ma_su_co text,
  khoa_nhan_dien text,
  tai_phat_lan int not null default 0,
  tai_phat_cuoi timestamptz,
  cap_nhat_at timestamptz not null default now(),
  cap_nhat_boi text
);
alter table public.so_tay enable row level security;
drop policy if exists st_admin on public.so_tay;
create policy st_admin on public.so_tay for all to authenticated using (public.ns_la_admin()) with check (public.ns_la_admin());

insert into public.so_tay (id, loai, tieu_de, muc, trieu_chung, kiem_tra, xu_ly, chan_tai_phat) values
('hd-ban-cu','huong_dan','Bộ phận báo lỗi đã sửa rồi mà vẫn gặp','S3',
 $$BP báo đúng lỗi đã sửa; câu chữ trên màn khác với bản hiện tại.$$,
 $$Hỏi số "Phiên bản" cuối thanh bên; so với APP_VER mới nhất. Tin tóm tắt 8h có mục "Phiên bản" liệt kê ai còn bản cũ.$$,
 $$Điện thoại: vuốt tắt hẳn app rồi mở lại. Máy tính: Ctrl+Shift+R. Vẫn không lên thì xem Vercel đã deploy xong chưa (1–2 phút sau khi đẩy).$$,
 $$Mỗi lần đẩy phải tăng APP_VER. Bật thông báo cho bộ phận mẫu "phiên bản app" khi có bản sửa quan trọng.$$),
('hd-jwt','huong_dan','Không gửi được phiếu: "JWT expired" / phiên hết hạn','S2',
 $$Hộp lỗi có chữ JWT expired hoặc PGRST301, thường sau khi máy khoá màn lâu.$$,
 $$Lỗi ghi nhận 24 giờ: có nhiều người cùng lỗi không; họ đang chạy bản nào (bản cũ trước 3010-06 chưa có tự gia hạn).$$,
 $$Bảo BP đóng hẳn app mở lại (số vẫn ở nháp, đừng nhập lại). Nếu vẫn lỗi: đăng xuất rồi đăng nhập lại.$$,
 $$fetchGiaHan tự gia hạn phiên một lần rồi gửi lại — đừng gỡ khi sửa phần kết nối Supabase.$$),
('hd-402','huong_dan','Không ai đăng nhập được / Supabase trả 402','S1',
 $$Mọi người cùng lỗi; tin S1 "Máy chủ dữ liệu không trả lời"; Supabase báo vượt hạn mức.$$,
 $$Supabase → Usage: Egress kỳ này. Tin tóm tắt 8h mục Egress (dự báo, bảng tải nhiều nhất).$$,
 $$Nâng gói Pro ngay (có hiệu lực tức thì). Bật thông báo cho bộ phận mẫu "đăng nhập".$$,
 $$Theo dõi dự báo Egress mỗi sáng; >80% thì xem bảng egress_ngay để giảm tải trước khi vượt.$$),
('hd-deploy','huong_dan','Vercel vẫn chạy bản cũ / trang không mở được','S1',
 $$Tin S1 "Vercel vẫn chạy bản cũ" hoặc "Trang app không mở được".$$,
 $$Vercel → Deployments: bản mới nhất có trạng thái Error không, đọc log build.$$,
 $$Lỗi build: sửa rồi đẩy lại. Cần gấp: Vercel → bản trước đó → Promote to Production (quay lại bản chạy được).$$,
 $$Trước khi đẩy luôn chạy kiểm cú pháp (ck.js) cho index.html và node --check cho api/*.js.$$),
('hd-quet-anh','huong_dan','Quét ảnh nhập kho không chạy','S2',
 $$BP báo quét ảnh lỗi; tin "Hàm máy chủ /api/ocr lỗi liên tục".$$,
 $$Nhờ BP bấm "📋 Sao chép chi tiết lỗi". Đọc mã: chưa có khóa → khai khóa; Gemini 400/401/403 → khóa sai; 429 → hết lượt ngày; 503 → Google quá tải; 504 → ảnh quá nhiều / quá lâu.$$,
 $$Bật thông báo cho bộ phận mẫu "quét ảnh" (tạm nhập Excel / gõ tay). Sửa theo đúng mã lỗi ở trên.$$,
 $$Không ghi cứng tên model Gemini; giữ cơ chế tự tìm model và giới hạn 54 giây trong api/ocr.js.$$),
('hd-so-trung','huong_dan','Sổ điều chuyển ghi trùng','S1',
 $$Tin S1 "Sổ điều chuyển bị ghi trùng"; kho nguồn bị trừ hai lần.$$,
 $$App → Nhập kho & ĐC → Theo dõi sổ điều chuyển: dòng có nhãn "ghi trùng".$$,
 $$Admin xoá đúng dòng thừa (nút 🗑 trên dòng ghi trùng). KHÔNG mở lại rồi duyệt lại phiếu — làm vậy ghi lại cả phiếu với ngày mới.$$,
 $$Nút duyệt phải khoá trong lúc ghi; ghi sổ một lệnh cả phiếu; kiểm phiếu đã duyệt / sổ đã có dòng trước khi ghi.$$),
('hd-so-thieu','huong_dan','Phiếu đã duyệt mà sổ thiếu dòng','S1',
 $$Tin S1 "Phiếu đã duyệt mà sổ thiếu dòng" kèm danh sách mã chưa vào sổ.$$,
 $$App → Nhập kho & ĐC → Toàn bộ phiếu yêu cầu → tìm mã phiếu; đối chiếu SL thực giao với sổ.$$,
 $$Chèn đúng dòng còn thiếu, sao chép ngày / kho / lý do từ dòng anh em cùng phiếu (có điều kiện not exists để không chèn trùng).$$,
 $$Khớp mã phiếu bằng đuôi chính xác (dcLaDongSoCua), không dùng includes / like '%…%' — phiếu -2 dính phiếu gốc.$$),
('hd-mat-mang','huong_dan','Hàng đợi chờ gửi kẹt / chip "Mất mạng" không tắt','S2',
 $$Chip mất mạng còn hiện dù có sóng; phiếu "(chờ gửi)" nằm nhiều ngày.$$,
 $$Bấm chip để xem hàng đợi; Lỗi ghi nhận 24 giờ có lỗi máy chủ từ chối không (mục bị từ chối 3 lần thì kẹt).$$,
 $$Mục bị máy chủ từ chối: đọc lý do, sửa dữ liệu rồi gửi lại hoặc nhờ BP nhập lại phần đó. KHÔNG xoá dữ liệu app trên máy BP khi còn mục chờ gửi.$$,
 $$Mọi lệnh ghi phải phân biệt lỗi MẠNG (xếp hàng đợi) với lỗi MÁY CHỦ TỪ CHỐI (báo ngay).$$),
('hd-pin','huong_dan','Người dùng quên PIN / PIN bị khoá','S3',
 $$Màn "Mã PIN đang bị khóa" sau 5 lần sai.$$,
 $$Không cần kiểm gì thêm — khoá là đúng thiết kế.$$,
 $$Người dùng bấm "Đăng nhập lại bằng mật khẩu" rồi đặt PIN mới. Quên cả mật khẩu: "Quên mật khẩu?" hoặc admin cấp lại mật khẩu.$$,
 $$Không tắt khoá 5 lần sai; không lưu PIN dạng đọc được ở bất kỳ đâu.$$),
('hd-quay-ban','huong_dan','Cần quay lại bản trước gấp','S1',
 $$Bản vừa đẩy gây lỗi diện rộng, chưa kịp sửa.$$,
 $$Xác định bản cuối chạy ổn (số APP_VER, commit).$$,
 $$Vercel → Deployments → bản chạy ổn → Promote to Production. Nếu bản lỗi có chạy SQL mới: chạy câu hoàn tác ghi kèm trong SQL-tong-hop.sql. Bật thông báo cho bộ phận.$$,
 $$Bản có SQL: ghi sẵn câu hoàn tác và dấu hiệu phải quay bản trước khi đẩy.$$)
on conflict (id) do nothing;

insert into public.so_tay (id, loai, tieu_de, muc, trieu_chung, nguyen_nhan, xu_ly, chan_tai_phat, ban_sua, ngay_sua, khoa_nhan_dien) values
('bh-ghi-so-2-lan','bai_hoc','Phiếu điều chuyển ghi sổ hai lần','S1',
 $$Phiếu DC-1040-2017-20260915 nằm hai lần trong sổ, hàng bị trừ kho gấp đôi.$$,
 $$Nút Duyệt không khoá trong lúc ghi; ghi từng mã mất vài giây, người duyệt bấm lại.$$,
 $$Khoá nút + cờ _dangDuyet + kiểm phiếu đã duyệt / sổ đã có dòng trước khi ghi.$$,
 $$Mọi nút ghi dữ liệu phải khoá trong lúc chạy; kiểm trạng thái trên máy chủ trước khi ghi.$$,'1509','2026-09-15','so_trung|'),
('bh-trung-ma-phieu','bai_hoc','Hai điểm bán trùng mã phiếu điều chuyển','S1',
 $$Nhiều phiếu khác hàng nhưng cùng một mã trong một ngày.$$,
 $$nextDCId đếm phiếu nó đọc được, mà RLS giấu phiếu kho khác → hai kho cùng lấy một mã.$$,
 $$insTrReqSafe tự nhảy hậu tố khi trùng khoá + unique index trên máy chủ + mã mới mang cả hai đầu kho.$$,
 $$Không bao giờ cấp mã bằng cách đếm dữ liệu client đọc được; máy chủ phải có ràng buộc unique.$$,'2409-02','2026-09-24','transfer_requests_id_uniq'),
('bh-phieu-2-dinh-goc','bai_hoc','Phiếu gốc và phiếu -2 dính dòng sổ của nhau','S1',
 $$Duyệt phiếu gốc bị chặn oan; xoá phiếu gốc xoá luôn dòng sổ của phiếu -2.$$,
 $$Tìm dòng sổ bằng reason.includes(id) — mã gốc nằm trọn trong mã -2.$$,
 $$Helper dcLaDongSoCua khớp đuôi chính xác, thay 6 chỗ; máy chủ dùng like '%'||id rồi lọc lại.$$,
 $$Mã có hậu tố -2/-3: không so khớp bằng includes / like '%…%' / replace.$$,'2409-11','2026-09-24','so_thieu|'),
('bh-mat-quyen-kho','bai_hoc','Lưu phân quyền làm người dùng mất sạch kho','S1',
 $$Gán kho mới cho người dùng thì họ mất cả kho cũ, app vẫn báo "Đã lưu".$$,
 $$Lưu bằng xoá rồi chèn, không kiểm lỗi chèn; kho mới chưa có trong bảng plants (khoá ngoại) nên chèn trượt.$$,
 $$Chèn phần thêm trước, lỗi thì dừng; chèn được mới gỡ phần bỏ tick. SQL thêm plants/slocs cho kho mới.$$,
 $$Thao tác "xoá rồi ghi lại" phải đảo thành "ghi trước, xoá sau" và kiểm error từng bước. Thêm kho vào DATA thì thêm cả plants/slocs.$$,'1610-08','2026-10-16','user_plants_plant_code_fkey'),
('bh-uid-trung','bai_hoc','Lưu nhập kho lỗi trùng khoá receipts_pkey','S2',
 $$Thêm tất cả sau quét ảnh báo duplicate key receipts_pkey.$$,
 $$uid() quá ngắn (5 ký tự thời gian + 2 số ngẫu nhiên) → 20 dòng cùng mili-giây trùng 89%.$$,
 $$uid mới: thời gian đầy đủ + bộ đếm + 3 ký tự ngẫu nhiên; ghi từng dòng, dòng trượt ở lại bảng xem trước.$$,
 $$Mã sinh ở client phải có bộ đếm tăng dần, không chỉ dựa thời gian + ngẫu nhiên ngắn.$$,'1610-02','2026-10-16','receipts_pkey'),
('bh-1000-dong','bai_hoc','Danh mục kho / nhập kho thiếu dữ liệu vì giới hạn 1.000 dòng','S2',
 $$Lỗi trùng khoá plant_materials_pkey khi nhập kho; tồn ước tính thiếu phần nhập cũ.$$,
 $$select('*') không phân trang — Supabase chỉ trả 1.000 dòng đầu.$$,
 $$Tải qua fetchAllRows (phân trang, sắp theo khoá ổn định).$$,
 $$Mọi bảng có thể quá 1.000 dòng phải đi qua fetchAllRows.$$,'1910-01','2026-10-19','plant_materials_pkey'),
('bh-jwt','bai_hoc','Không gửi được phiếu vì phiên hết hạn','S2',
 $$Gửi phiếu kiểm kê báo "JWT expired" sau khi điện thoại khoá màn lâu.$$,
 $$Bộ hẹn giờ tự gia hạn phiên của supabase-js bị trình duyệt tạm dừng khi app chạy nền.$$,
 $$fetchGiaHan: gặp 401 JWT expired thì gia hạn một lần rồi gửi lại.$$,
 $$Không gỡ fetchGiaHan khi sửa phần khởi tạo Supabase.$$,'3010-06','2026-10-30','JWT expired'),
('bh-ocr-504','bai_hoc','Quét ảnh lỗi 504 vì quá giờ','S2',
 $$Quét phiếu dài trả 504, không có lý do.$$,
 $$Gemini 2.5/3.x mặc định "suy nghĩ" trước khi trả lời → vượt 60 giây của Vercel.$$,
 $$Hạ mức suy nghĩ theo model; mỗi lượt gọi có hạn giờ, tự trả 504 kèm lý do trước mốc 54 giây.$$,
 $$Giữ thinkCfg và giới hạn giờ trong api/ocr.js; phiếu dài thì chụp từng tờ.$$,'2010-01','2026-10-20','Đọc ảnh quá lâu'),
('bh-quet-dup','bai_hoc','Nhập kho bị quét lặp nhiều lần','S2',
 $$Cùng ngày + mã + SL lưu 5–7 lần ở 4 kho bếp.$$,
 $$Lưu một phần mà báo lỗi đỏ (uid trùng) + không thấy hàng đã nhập (giới hạn 1.000 dòng) → BP quét lại cả phiếu.$$,
 $$Sửa uid + phân trang; thêm cột Người nhập để truy ai quét lúc nào; dọn 1.639 dòng (có bảng sao lưu).$$,
 $$Báo lỗi phải nói đúng phần nào đã lên máy chủ, phần nào chưa — báo sai làm người dùng nhập lại.$$,'1910-03','2026-10-19',null)
on conflict (id) do nothing;

-- =====================================================================
-- PHẦN 41 — CỔNG PIN Ở TẦNG MÁY CHỦ (RLS) — 16/11/2026
-- Vấn đề: PIN trước đây chỉ là màn khoá phía trình duyệt. Ai cầm máy tính đang đăng nhập sẵn mở F12 gọi thẳng hàm
-- trong app (hoặc lấy token trong localStorage) là đọc / ghi được dữ liệu mà không cần PIN.
-- Cách chặn: /api/pin nhập đúng PIN → ghi user_pin_mo(session_id của phiên, hạn 12 giờ). Mỗi bảng thêm MỘT policy
-- RESTRICTIVE "pin_cong" (Postgres nối restrictive bằng VÀ với các policy cũ) → phiên chưa mở khoá PIN bị từ chối
-- với lỗi PIN_KHOA; app bắt lỗi đó và hiện màn nhập PIN. Bot / agent dùng service role → không bị ảnh hưởng.
-- Ngoại lệ trước khi nhập PIN: đọc hồ sơ + phân quyền kho CỦA CHÍNH MÌNH, ghi lỗi / đếm Egress của chính mình.
-- CÔNG TẮC: bao_mat_cau_hinh.cong_pin mặc định TẮT. Bật khi mọi máy đã lên bản 1611-20 trở lên (tin tóm tắt 8h mục
-- "Phiên bản"), rồi:   update public.bao_mat_cau_hinh set bat = true where k = 'cong_pin';
-- HOÀN TÁC TỨC THÌ nếu có sự cố:   update public.bao_mat_cau_hinh set bat = false where k = 'cong_pin';
-- =====================================================================
create table if not exists public.user_pin_mo (
  session_id uuid primary key,
  user_id uuid not null,
  mo_den timestamptz not null
);
alter table public.user_pin_mo enable row level security;
revoke all on public.user_pin_mo from anon, authenticated;

create table if not exists public.bao_mat_cau_hinh (k text primary key, bat boolean not null default false);
insert into public.bao_mat_cau_hinh (k, bat) values ('cong_pin', false) on conflict (k) do nothing;
alter table public.bao_mat_cau_hinh enable row level security;
revoke all on public.bao_mat_cau_hinh from anon, authenticated;

create or replace function public.pin_mo_bool() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select not bat from public.bao_mat_cau_hinh where k = 'cong_pin'), true)
      or exists (select 1 from public.user_pin_mo
                 where session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
                   and user_id = auth.uid() and mo_den > now());
$$;
create or replace function public.pin_mo() returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if public.pin_mo_bool() then return true; end if;
  raise exception 'PIN_KHOA' using errcode = '42501', hint = 'Nhập mã PIN để mở khoá';
end $$;
revoke all on function public.pin_mo_bool() from public, anon;
revoke all on function public.pin_mo() from public, anon;
grant execute on function public.pin_mo_bool() to authenticated;
grant execute on function public.pin_mo() to authenticated;

do $$
declare t record; dk text;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
             and c.relname not in ('user_pin', 'user_pin_mo', 'bao_mat_cau_hinh')
  loop
    dk := case t.relname
      when 'profiles'    then '(select public.pin_mo_bool()) or id = auth.uid()'
      when 'user_plants' then '(select public.pin_mo_bool()) or user_id = auth.uid()'
      when 'loi_app'     then '(select public.pin_mo_bool()) or user_id = auth.uid()'
      when 'egress_ngay' then '(select public.pin_mo_bool()) or user_id = auth.uid()'
      else '(select public.pin_mo())' end;
    execute format('drop policy if exists pin_cong on public.%I', t.relname);
    execute format('create policy pin_cong on public.%I as restrictive for all to authenticated using (%s) with check (%s)', t.relname, dk, dk);
    raise notice 'pin_cong: %', t.relname;
  end loop;
end $$;
-- Kiểm: select tablename from pg_policies where policyname = 'pin_cong' order by 1;
-- Dọn phiên hết hạn (tuỳ chọn, chạy định kỳ): delete from public.user_pin_mo where mo_den < now() - interval '7 days';
-- 3 bài học bảo mật 16/11/2026 (commit a6a2aa0, e3bc189, 87a1fcf). Ghi trước với dấu hiệu nhận diện TRỐNG để bot không
-- báo tái phát nhầm (lỗi máy chủ thường ở /api/pin không phải là tái phát lỗ dò PIN). Bot thấy đã có thì không ghi đè.
insert into public.so_tay (id, loai, tieu_de, muc, trieu_chung, nguyen_nhan, xu_ly, chan_tai_phat, ban_sua, ngay_sua, khoa_nhan_dien) values
('git-a6a2aa0','bai_hoc','Mã PIN dò được bằng nhiều yêu cầu song song','S1',
 $$Gửi hàng loạt yêu cầu kiểm PIN cùng lúc thì bộ đếm sai 5 lần không khoá kịp.$$,
 $$api/pin.js đọc so_sai rồi mới ghi so_sai+1 — các yêu cầu song song cùng thấy so_sai = 0.$$,
 $$Mỗi lần thử phải tăng so_sai bằng lệnh có điều kiện rồi mới được so PIN; thử 60 yêu cầu song song chỉ so 5 lần.$$,
 $$Mọi bộ đếm giới hạn số lần (PIN, mật khẩu, OTP) phải giành lượt bằng cập nhật có điều kiện trên máy chủ TRƯỚC khi kiểm.$$,'1611-19','2026-11-16',null),
('git-e3bc189','bai_hoc','Lách được màn PIN khi chặn yêu cầu kiểm PIN hoặc gọi hàm bằng F12','S1',
 $$Máy chưa có bản kiểm ngoại tuyến mà /api/pin lỗi thì app cho vào thẳng; 401 cũng cho qua; F12 gọi thẳng hàm là vào app.$$,
 $$pinQua có nhánh cho qua khi không kiểm được; PIN chỉ là màn khoá phía trình duyệt, dữ liệu không đòi PIN.$$,
 $$Bỏ mọi nhánh cho qua; cổng RLS PHẦN 41 chỉ trả dữ liệu cho phiên đã nhập đúng PIN, app bắt lỗi PIN_KHOA để hỏi lại PIN.$$,
 $$Lớp bảo mật nào cũng phải được máy chủ cưỡng chế; nhánh lỗi của bước xác thực luôn là TỪ CHỐI.$$,'1611-20','2026-11-16',null),
('git-87a1fcf','bai_hoc','Ai cũng gửi được thông báo đẩy kèm đường link tuỳ ý','S2',
 $$/api/push-send nhận yêu cầu không cần đăng nhập, link có thể dẫn ra trang lừa đảo.$$,
 $$Hàm máy chủ không kiểm người gọi, không lọc url; service worker mở mọi url.$$,
 $$Bắt buộc phiên đăng nhập hoặc khoá service role của bot; url chỉ nhận đường dẫn nội bộ; service worker chặn link khác origin.$$,
 $$Mọi hàm /api phải xác thực người gọi ở máy chủ; link do dữ liệu bên ngoài đưa vào phải ép về đường dẫn nội bộ.$$,'1611-20','2026-11-16',null)
on conflict (id) do nothing;

-- =====================================================================
-- PHẦN 42 — CHẶN BẢN APP CŨ Ở MÁY CHỦ — 16/11/2026
-- Khoa: "ông nào không phải ver mới thì không đăng nhập được". App gửi header x-app-ver = YYYYMMDDNN (bản 1611-22 trở đi).
-- Policy RESTRICTIVE ver_cong trên MỌI bảng public có RLS: header thấp hơn bản tối thiểu (hoặc không có header = bản cũ)
-- → lỗi CAN_CAP_NHAT; app bản mới thấy lỗi đó thì tự tải lại. Bot dat-ver-toi-thieu.yml nâng mốc sau mỗi lần đẩy bản mới,
-- CHỈ SAU KHI Vercel đã chạy bản đó. Bot / agent dùng service role → không bị ảnh hưởng.
-- TẮT KHẨN CẤP:  update public.bao_mat_cau_hinh set bat = false where k = 'cong_ver';
-- =====================================================================
alter table public.bao_mat_cau_hinh add column if not exists gia_tri text;
insert into public.bao_mat_cau_hinh (k, bat, gia_tri) values ('cong_ver', true, '2026111622') on conflict (k) do nothing;

create or replace function public.ver_toi_thieu() returns text
language sql stable security definer set search_path = public as $$
  select gia_tri from public.bao_mat_cau_hinh where k = 'cong_ver' and bat;
$$;
revoke all on function public.ver_toi_thieu() from public;
grant execute on function public.ver_toi_thieu() to anon, authenticated;

create or replace function public.ver_ok() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare toi text; v text;
begin
  select gia_tri into toi from public.bao_mat_cau_hinh where k = 'cong_ver' and bat;
  if toi is null or toi = '' then return true; end if;
  begin v := current_setting('request.headers', true)::json ->> 'x-app-ver'; exception when others then v := null; end;
  if v is not null and v ~ '^\d{10}$' and v >= toi then return true; end if;
  raise exception 'CAN_CAP_NHAT' using errcode = '42501', hint = 'App đã có bản mới — tải lại app';
end $$;
revoke all on function public.ver_ok() from public, anon;
grant execute on function public.ver_ok() to authenticated;

do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
             and c.relname not in ('user_pin', 'user_pin_mo', 'bao_mat_cau_hinh')
  loop
    execute format('drop policy if exists ver_cong on public.%I', t.relname);
    execute format('create policy ver_cong on public.%I as restrictive for all to authenticated using ((select public.ver_ok())) with check ((select public.ver_ok()))', t.relname);
  end loop;
end $$;

-- =====================================================================================================
-- PHẦN 43 — NHẬP KHO TỪ SAP (agent ZSMMQ002) + ĐỐI CHIẾU ẢNH QUÉT — 20/11/2026
-- Số SAP do agent đẩy qua /api/nhap-kho-sap vào thẳng receipts (sap_ct = số chứng từ, sap_sl = số SAP gốc;
-- qty = số đang tính, BP chọn số thực nhận khác thì qty ≠ sap_sl). Ảnh BP quét → doi_chieu_nhap (KHÔNG cộng tồn).
-- Chạy lại an toàn.
-- =====================================================================================================
alter table public.receipts add column if not exists sap_ct text;
alter table public.receipts add column if not exists sap_sl numeric;
create index if not exists receipts_sap_kho_ngay on public.receipts(plant_code, sloc_code, date) where sap_ct is not null;

create table if not exists public.doi_chieu_nhap (
  id text primary key,
  plant_code text not null,
  sloc_code text not null,
  date date not null,
  code text not null,
  name text, uom text,
  sl_anh numeric not null,
  sl_sap numeric,
  sl_chon numeric,
  trang_thai text not null default 'cho_sap'
    check (trang_thai in ('cho_sap','khop','lech','chi_anh','xong','bo')),
  ghi_chu text,
  created_by text,
  created_at timestamptz default now(),
  xu_ly_by text,
  xu_ly_at timestamptz,
  updated_at timestamptz default now()
);
create index if not exists dcn_kho_ngay on public.doi_chieu_nhap(plant_code, sloc_code, date);
alter table public.doi_chieu_nhap enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='doi_chieu_nhap' and policyname='dcn_read') then
    execute 'create policy dcn_read on public.doi_chieu_nhap for select to authenticated using (true)';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='doi_chieu_nhap' and policyname='dcn_write') then
    execute 'create policy dcn_write on public.doi_chieu_nhap for all to authenticated
             using (can_plant(plant_code)) with check (can_plant(plant_code))';
  end if;
  -- Cổng PIN (PHẦN 41) + cổng phiên bản (PHẦN 42) cho bảng mới
  execute 'drop policy if exists pin_cong on public.doi_chieu_nhap';
  execute 'create policy pin_cong on public.doi_chieu_nhap as restrictive for all to authenticated using ((select public.pin_mo())) with check ((select public.pin_mo()))';
  execute 'drop policy if exists ver_cong on public.doi_chieu_nhap';
  execute 'create policy ver_cong on public.doi_chieu_nhap as restrictive for all to authenticated using ((select public.ver_ok())) with check ((select public.ver_ok()))';
end $$;

-- Kiểm:
select column_name from information_schema.columns where table_schema='public' and table_name='receipts' and column_name in ('sap_ct','sap_sl');
select policyname, cmd from pg_policies where tablename='doi_chieu_nhap' order by 1;

-- ============================================================
-- PHẦN 44 — THÊM KHO "BP ẨM THỰC - VỆ SINH NH" (1075 · 2113) — 23/11/2026, bản 2311-02
-- Nguồn: kho Kinh Doanh.XLSX (plant 1075 "Kho BP Khối Ẩm thực", sloc 2113 "BP ẨmThực-VS NH", PC AT046000).
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
insert into public.plants (plant_code, plant_name) values ('1075', 'Kho BP Khối Ẩm thực')
on conflict (plant_code) do nothing;

insert into public.slocs (plant_code, sloc_code, sloc_name)
select '1075', '2113', 'BP Ẩm thực - Vệ sinh NH'
where not exists (select 1 from public.slocs where plant_code = '1075' and sloc_code = '2113');

-- Kiểm tra: phải ra 2 dòng
select 'plants' as bang, plant_code as ma, plant_name as ten from public.plants where plant_code = '1075'
union all
select 'slocs', plant_code || ' · ' || sloc_code, sloc_name from public.slocs where plant_code = '1075' and sloc_code = '2113';

-- ============================================================
-- PHẦN 45 — YÊU CẦU ĐỔI KHO PHỤ TRÁCH — 25/11/2026, bản 2511-01
-- Người được điều chuyển tự gửi danh sách kho mới trên app. Người duyệt:
--   · nhân viên / bếp trưởng  → giám sát đang phụ trách TẤT CẢ kho mới (hoặc admin)
--   · giám sát / KT định lượng → chỉ admin
-- Duyệt = hàm duyet_doi_kho (security definer): gán kho mới, gỡ kho không còn trong danh sách,
-- tất cả trong MỘT giao dịch → không có lúc nửa vời (mất hết kho, hoặc giữ cả kho cũ lẫn mới).
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
create table if not exists public.yeu_cau_doi_kho (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ho_ten text,
  vai text,
  kho_cu jsonb not null default '[]'::jsonb,
  kho_moi jsonb not null,
  ly_do text,
  trang_thai text not null default 'cho' check (trang_thai in ('cho','duyet','tu_choi','huy')),
  nguoi_duyet text,
  duyet_luc timestamptz,
  ly_do_tc text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create unique index if not exists ycdk_mot_cho on public.yeu_cau_doi_kho(user_id) where trang_thai = 'cho';
alter table public.yeu_cau_doi_kho enable row level security;

-- Người đăng nhập có phụ trách MỌI kho trong danh sách không (sloc trống = cả điểm bán)
create or replace function public.ycdk_trong_pham_vi(p_kho jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select jsonb_array_length(p_kho) > 0 and not exists (
    select 1 from jsonb_array_elements(p_kho) k
    where not exists (select 1 from public.user_plants up
                      where up.user_id = auth.uid() and up.plant_code = k->>'plant'
                        and (up.sloc_code is null or up.sloc_code = '' or up.sloc_code = k->>'sloc')));
$$;
revoke all on function public.ycdk_trong_pham_vi(jsonb) from public, anon;
grant execute on function public.ycdk_trong_pham_vi(jsonb) to authenticated;

do $$
begin
  execute 'drop policy if exists ycdk_doc on public.yeu_cau_doi_kho';
  execute 'create policy ycdk_doc on public.yeu_cau_doi_kho for select to authenticated using (
      user_id = auth.uid()
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = ''active'' and p.role = ''admin'')
      or (vai in (''nhan_vien'',''bep_truong'')
          and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = ''active'' and p.role = ''giam_sat'')
          and public.ycdk_trong_pham_vi(kho_moi)))';
  execute 'drop policy if exists ycdk_gui on public.yeu_cau_doi_kho';
  execute 'create policy ycdk_gui on public.yeu_cau_doi_kho for insert to authenticated
      with check (user_id = auth.uid() and trang_thai = ''cho'' and nguoi_duyet is null)';
  -- Người gửi chỉ được tự HUỶ yêu cầu còn chờ; duyệt / từ chối đi qua hàm duyet_doi_kho
  execute 'drop policy if exists ycdk_huy on public.yeu_cau_doi_kho';
  execute 'create policy ycdk_huy on public.yeu_cau_doi_kho for update to authenticated
      using (user_id = auth.uid() and trang_thai = ''cho'') with check (user_id = auth.uid() and trang_thai = ''huy'')';
  execute 'drop policy if exists pin_cong on public.yeu_cau_doi_kho';
  execute 'create policy pin_cong on public.yeu_cau_doi_kho as restrictive for all to authenticated using ((select public.pin_mo())) with check ((select public.pin_mo()))';
  execute 'drop policy if exists ver_cong on public.yeu_cau_doi_kho';
  execute 'create policy ver_cong on public.yeu_cau_doi_kho as restrictive for all to authenticated using ((select public.ver_ok())) with check ((select public.ver_ok()))';
end $$;

create or replace function public.duyet_doi_kho(p_id uuid, p_dong_y boolean, p_ly_do text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.yeu_cau_doi_kho;  toi public.profiles;  ng public.profiles;
  k jsonb;  dau jsonb;  them int := 0;  bo int := 0;
begin
  perform public.pin_mo();  perform public.ver_ok();
  select * into toi from public.profiles where id = auth.uid();
  if toi.id is null or toi.status <> 'active' then return jsonb_build_object('ok',false,'loi','khong_quyen'); end if;
  select * into r from public.yeu_cau_doi_kho where id = p_id for update;
  if r.id is null then return jsonb_build_object('ok',false,'loi','khong_thay'); end if;
  if r.trang_thai <> 'cho' then return jsonb_build_object('ok',false,'loi','da_xu_ly','trang_thai',r.trang_thai); end if;
  if r.user_id = auth.uid() then return jsonb_build_object('ok',false,'loi','tu_duyet'); end if;
  select * into ng from public.profiles where id = r.user_id;
  if ng.id is null then return jsonb_build_object('ok',false,'loi','khong_thay_nguoi'); end if;
  -- Quyền duyệt xét theo VAI HIỆN TẠI của người gửi
  if toi.role <> 'admin' then
    if toi.role <> 'giam_sat' or ng.role not in ('nhan_vien','bep_truong')
       or not public.ycdk_trong_pham_vi(r.kho_moi) then
      return jsonb_build_object('ok',false,'loi','khong_quyen');
    end if;
  end if;
  if not p_dong_y then
    update public.yeu_cau_doi_kho set trang_thai = 'tu_choi', nguoi_duyet = coalesce(toi.full_name, toi.email),
      duyet_luc = now(), ly_do_tc = p_ly_do, updated_at = now() where id = p_id;
    return jsonb_build_object('ok',true,'trang_thai','tu_choi');
  end if;
  for k in select * from jsonb_array_elements(r.kho_moi) loop
    if not exists (select 1 from public.user_plants where user_id = r.user_id
                   and plant_code = k->>'plant' and coalesce(sloc_code,'') = coalesce(k->>'sloc','')) then
      insert into public.user_plants (user_id, plant_code, sloc_code) values (r.user_id, k->>'plant', nullif(k->>'sloc',''));
      them := them + 1;
    end if;
  end loop;
  delete from public.user_plants up where up.user_id = r.user_id and not exists (
    select 1 from jsonb_array_elements(r.kho_moi) k
    where k->>'plant' = up.plant_code and coalesce(k->>'sloc','') = coalesce(up.sloc_code,''));
  get diagnostics bo = row_count;
  dau := r.kho_moi -> 0;
  update public.profiles set plant_code = dau->>'plant', sloc_code = nullif(dau->>'sloc','') where id = r.user_id;
  update public.yeu_cau_doi_kho set trang_thai = 'duyet', nguoi_duyet = coalesce(toi.full_name, toi.email),
    duyet_luc = now(), updated_at = now() where id = p_id;
  return jsonb_build_object('ok',true,'trang_thai','duyet','them',them,'bo',bo);
end $$;
revoke all on function public.duyet_doi_kho(uuid, boolean, text) from public, anon;
grant execute on function public.duyet_doi_kho(uuid, boolean, text) to authenticated;

-- Kiểm: phải ra 5 policy (pin_cong, ver_cong, ycdk_doc, ycdk_gui, ycdk_huy)
select policyname, cmd from pg_policies where tablename = 'yeu_cau_doi_kho' order by 1;

-- ============================================================
-- PHẦN 46 — MỞ NHẬP KHO SAP CHO MỌI NGƯỜI — 25/11/2026, bản 2511-03
-- (A) Dòng nhập kho bộ phận tự nhập (quét ảnh / Excel / gõ tay) ở kho + ngày ĐÃ có số SAP, từ 20/11/2026:
--     chuyển sang doi_chieu_nhap (chỉ để đối chiếu) rồi xoá khỏi receipts — nếu không, tồn bị cộng 2 lần.
--     Giữ lại dòng "[ngoài SAP]" (bộ phận xác nhận hàng có thật mà SAP không có). Có bảng sao lưu.
-- Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
-- (A1) Sao lưu các dòng sẽ chuyển
create table if not exists public.receipts_sao_luu_mo_sap_2511 as select * from public.receipts where false;
insert into public.receipts_sao_luu_mo_sap_2511
select r.* from public.receipts r
where r.sap_ct is null and r.date >= '2026-11-20'
  and coalesce(r.note,'') not like '%[ngoài SAP]%'
  and exists (select 1 from public.receipts s where s.sap_ct is not null
              and s.plant_code = r.plant_code and s.sloc_code = r.sloc_code and s.date = r.date)
  and not exists (select 1 from public.receipts_sao_luu_mo_sap_2511 b where b.id = r.id);

-- (A2) Đưa sang bảng đối chiếu (gộp theo kho + ngày + mã), so với số SAP cùng ngày
insert into public.doi_chieu_nhap (id, plant_code, sloc_code, date, code, name, uom, sl_anh, sl_sap, trang_thai, ghi_chu, created_by)
select 'MO-SAP-' || g.plant_code || '-' || g.sloc_code || '-' || g.date || '-' || g.code,
       g.plant_code, g.sloc_code, g.date, g.code, g.name, g.uom, g.sl, sap.sl,
       case when sap.sl is null then 'chi_anh' when abs(sap.sl - g.sl) < 0.000001 then 'khop' else 'lech' end,
       'Chuyển từ nhập kho bộ phận khi mở SAP 25/11/2026', g.nguoi
from (select b.plant_code, b.sloc_code, b.date, b.code, max(b.name) name, max(b.uom) uom, sum(b.qty) sl, max(b.created_by) nguoi
      from public.receipts_sao_luu_mo_sap_2511 b group by 1,2,3,4) g
left join lateral (select sum(coalesce(s.sap_sl, s.qty)) sl from public.receipts s
                   where s.sap_ct is not null and s.plant_code = g.plant_code and s.sloc_code = g.sloc_code
                     and s.date = g.date and s.code = g.code) sap on true
on conflict (id) do nothing;

-- (A3) Xoá khỏi receipts (chỉ đúng các dòng đã sao lưu)
delete from public.receipts r using public.receipts_sao_luu_mo_sap_2511 b where r.id = b.id and r.sap_ct is null;

-- Kiểm: số dòng đã chuyển · còn sót (phải = 0)
select (select count(*) from public.receipts_sao_luu_mo_sap_2511) da_chuyen,
       (select count(*) from public.receipts r where r.sap_ct is null and r.date >= '2026-11-20'
          and coalesce(r.note,'') not like '%[ngoài SAP]%'
          and exists (select 1 from public.receipts s where s.sap_ct is not null and s.plant_code = r.plant_code
                      and s.sloc_code = r.sloc_code and s.date = r.date)) con_sot;

-- ============================================================
-- PHẦN 47 — SIẾT QUYỀN GHI 4 BẢNG (RLS) — 26/11/2026, bản 2611-01
-- Trước: count_zones, count_lists, push_subs cho MỌI tài khoản đăng nhập
-- GHI / XÓA tự do (policy for all using(true) with check(true)) — app chỉ chặn ở giao diện.
-- Sau: quyền ĐỌC giữ nguyên (app cần đọc chéo kho: khóa điều chuyển, tồn kho); quyền GHI theo vai / kho:
--   count_lists        : admin, kế toán viên (is_privileged) hoặc kế toán định lượng đúng kho (can_ktdl) — mở / xóa kỳ
--   count_zones        : người được gán điểm bán đó (can_plant — đã gồm admin, kế toán)
--   push_subs          : chỉ đăng ký máy cho kho mình được gán (kênh '*' chỉ admin/kế toán); XÓA giữ mở để app dọn máy chết
-- Agent / cổng /api dùng service role nên không bị ảnh hưởng. Chạy lại nhiều lần vẫn an toàn.
-- ============================================================
do $$
begin
  execute 'drop policy if exists cl_write on public.count_lists';
  execute 'create policy cl_write on public.count_lists for all to authenticated
    using (public.is_privileged() or public.can_ktdl(plant_code))
    with check (public.is_privileged() or public.can_ktdl(plant_code))';

  execute 'drop policy if exists cz_write on public.count_zones';
  execute 'create policy cz_write on public.count_zones for all to authenticated
    using (public.can_plant(plant_code)) with check (public.can_plant(plant_code))';

  execute 'drop policy if exists ps_write on public.push_subs';
  execute 'drop policy if exists ps_ins on public.push_subs';
  execute 'drop policy if exists ps_upd on public.push_subs';
  execute 'drop policy if exists ps_del on public.push_subs';
  execute 'create policy ps_ins on public.push_subs for insert to authenticated
    with check ((plant_code = ''*'' and public.is_privileged()) or plant_code = '''' or public.can_plant(plant_code))';
  execute 'create policy ps_upd on public.push_subs for update to authenticated
    using ((plant_code = ''*'' and public.is_privileged()) or plant_code = '''' or public.can_plant(plant_code))
    with check ((plant_code = ''*'' and public.is_privileged()) or plant_code = '''' or public.can_plant(plant_code))';
  execute 'create policy ps_del on public.push_subs for delete to authenticated using (true)';
end $$;

-- Kiểm: quyền ghi từng bảng (phải KHÔNG còn dòng nào ghi "true" ở cột dieu_kien, trừ ps_del và các policy *_read / tr_select_auth)
select tablename, policyname, cmd, permissive, qual as dieu_kien
from pg_policies
where schemaname = 'public'
  and tablename in ('count_zones','count_lists','push_subs','transfers')
order by tablename, policyname;
-- Máy nhận thông báo đang lưu: mọi dòng phải là máy chủ push chuẩn (fcm / notify.windows / push.apple / mozilla)
select split_part(split_part(endpoint, '://', 2), '/', 1) as may_chu_push, count(*) from public.push_subs group by 1 order by 2 desc;

-- HOÀN TÁC (chỉ khi app báo lỗi ghi): chạy lại 3 câu create policy ... using (true) with check (true) ở PHẦN 3.
