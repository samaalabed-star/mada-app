-- ============================================================================
-- منصة مَدى (Mada v2) — قاعدة بيانات Supabase (PostgreSQL) مع أمان RLS
-- متوافقة بالكامل مع الخطة المجانية من Supabase
-- نفّذ هذا الملف داخل: Supabase Dashboard → SQL Editor → New Query → Run
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1) الباقات والحدود
create table if not exists public.plans (
  id text primary key,
  name text not null,
  price numeric(12,2) not null default 0,
  cycle text not null default 'شهرياً',
  max_items integer not null default 25,
  max_storage_mb integer not null default 50,
  allow_pin boolean not null default true,
  cloud_sync boolean not null default false,
  store_discount integer not null default 0,
  badge text,
  featured boolean not null default false,
  features jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 2) ملفات المستخدمين والعملاء (مرتبطة بـ Supabase Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  phone text,
  role text not null default 'customer' check (role in ('customer', 'staff', 'super_admin')),
  plan_id text not null default 'free' references public.plans(id),
  status text not null default 'active' check (status in ('active', 'suspended', 'banned')),
  custom_max_items integer,
  storage_used_bytes bigint not null default 0,
  plan_expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3) صلاحيات الموظفين المرنة (Granular RBAC)
create table if not exists public.staff_permissions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  job_title text not null default 'موظف',
  is_active boolean not null default true,
  permissions jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
-- أمثلة مفاتيح الصلاحيات:
-- ["view_reports","manage_orders","manage_users","manage_store","manage_services","manage_plans","manage_categories","manage_announcements","manage_settings","manage_staff"]

-- 4) دالة مساعدة للتحقق من صلاحية الموظف أو المدير العام
create or replace function public.has_permission(perm_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    left join public.staff_permissions sp on sp.user_id = p.id
    where p.id = auth.uid()
      and p.status = 'active'
      and (
        p.role = 'super_admin'
        or (
          p.role = 'staff'
          and coalesce(sp.is_active, false) = true
          and sp.permissions ? perm_key
        )
      )
  );
$$;

-- 5) الأقسام الافتراضية والخاصة بالعميل
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade, -- NULL = قسم افتراضي عام
  name text not null,
  icon text not null default '📁',
  sort_order integer not null default 1,
  locked boolean not null default false,
  created_at timestamptz not null default now()
);

-- 6) محتوى المكتبة الخاصة لكل عميل (معزول تماماً — الإدارة لا تطلع عليه!)
create table if not exists public.library_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  type text not null check (type in ('link', 'image', 'note')),
  title text not null,
  url text,
  image_path text,
  description text,
  tags text[] not null default '{}',
  favorite boolean not null default false,
  size_kb integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7) المتجر الرقمي والمجموعات الجاهزة (منتجات رقمية فقط)
create table if not exists public.digital_products (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'قوالب ومخططات',
  description text,
  price numeric(12,2) not null default 0,
  old_price numeric(12,2) not null default 0,
  file_type text not null default 'PDF',
  file_storage_path text, -- داخل Storage bucket الخاص "digital-products"
  cover_url text,
  badge text,
  pack_items jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  sales_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- 8) بند الخدمات المخصص
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  icon text not null default '🧰',
  description text,
  price numeric(12,2) not null default 0,
  duration text not null default '24 - 48 ساعة',
  badge text,
  active boolean not null default true,
  orders_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- 9) الطلبات والإيصالات (باقات + منتجات رقمية + خدمات)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('plan', 'product', 'service')),
  ref_id text not null,
  title text not null,
  amount numeric(12,2) not null,
  payment_method text not null,
  reference_no text,
  receipt_path text, -- داخل Storage bucket الخاص "receipts"
  notes text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- 10) الإشعارات والعروض
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  target text not null default 'all' check (target in ('all', 'free', 'paid')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 11) حسابات التحويل والمحافظ المحلية
create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  account_name text not null,
  account_number text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 12) إعدادات النظام والعملة وواتساب
create table if not exists public.app_settings (
  id integer primary key check (id = 1),
  brand_name text not null default 'مَدى',
  brand_tag text not null default 'مكتبتك الرقمية للجميع',
  currency text not null default 'ر.ي',
  secondary_currency text not null default '$',
  exchange_rate numeric(12,4) not null default 530,
  show_secondary_price boolean not null default true,
  whatsapp_number text not null default '',
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- تفعيل Row Level Security (RLS) لحماية البيانات وخصوصية العملاء
-- ============================================================================
alter table public.plans enable row level security;
alter table public.profiles enable row level security;
alter table public.staff_permissions enable row level security;
alter table public.categories enable row level security;
alter table public.library_items enable row level security;
alter table public.digital_products enable row level security;
alter table public.services enable row level security;
alter table public.orders enable row level security;
alter table public.announcements enable row level security;
alter table public.payment_methods enable row level security;
alter table public.app_settings enable row level security;

-- الباقات: الجميع يقرأ، وتُعدَّل فقط بصلاحية manage_plans
create policy "plans_read_all" on public.plans for select using (true);
create policy "plans_admin_write" on public.plans for all using (public.has_permission('manage_plans'));

-- الملفات الشخصية: المستخدم يرى ملفه، ومن لديه manage_users يرى ويدير الحسابات
create policy "profiles_own_read" on public.profiles for select using (auth.uid() = id or public.has_permission('manage_users'));
create policy "profiles_admin_update" on public.profiles for update using (public.has_permission('manage_users'));

-- صلاحيات الموظفين: المدير العام أو من لديه manage_staff فقط
create policy "staff_perms_self_or_admin" on public.staff_permissions for select using (auth.uid() = user_id or public.has_permission('manage_staff'));
create policy "staff_perms_admin_write" on public.staff_permissions for all using (public.has_permission('manage_staff'));

-- الأقسام: المستخدم يرى الأقسام الافتراضية + أقسامه الخاصة فقط
create policy "categories_select" on public.categories for select using (owner_id is null or owner_id = auth.uid());
create policy "categories_own_write" on public.categories for all using (owner_id = auth.uid());
create policy "categories_admin_default_write" on public.categories for all using (owner_id is null and public.has_permission('manage_categories'));

-- محتوى المكتبة الخاصة: معزول تماماً لكل عميل! (حتى المديرة العامة لا تستطيع قراءته)
create policy "library_items_strict_owner_only" on public.library_items
  for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- المتجر الرقمي والخدمات
create policy "products_read_active" on public.digital_products for select using (active = true or public.has_permission('manage_store'));
create policy "products_admin_write" on public.digital_products for all using (public.has_permission('manage_store'));

create policy "services_read_active" on public.services for select using (active = true or public.has_permission('manage_services'));
create policy "services_admin_write" on public.services for all using (public.has_permission('manage_services'));

-- الطلبات
create policy "orders_own_read" on public.orders for select using (user_id = auth.uid() or public.has_permission('manage_orders'));
create policy "orders_own_insert" on public.orders for insert with check (user_id = auth.uid());
create policy "orders_admin_update" on public.orders for update using (public.has_permission('manage_orders'));

-- الإشعارات، وسائل الدفع، الإعدادات
create policy "announcements_read" on public.announcements for select using (active = true or public.has_permission('manage_announcements'));
create policy "announcements_admin_write" on public.announcements for all using (public.has_permission('manage_announcements'));

create policy "payment_methods_read" on public.payment_methods for select using (active = true or public.has_permission('manage_settings'));
create policy "payment_methods_admin_write" on public.payment_methods for all using (public.has_permission('manage_settings'));

create policy "settings_read" on public.app_settings for select using (true);
create policy "settings_admin_write" on public.app_settings for all using (public.has_permission('manage_settings'));

-- بيانات أولية مقترحة
insert into public.plans (id, name, price, cycle, max_items, max_storage_mb, allow_pin, cloud_sync, store_discount, badge, featured)
values
  ('free', 'الباقة المجانية', 0, 'مجاناً للأبد', 25, 50, true, false, 0, 'للبداية', false),
  ('plus', 'مَدى بلس', 2500, 'شهرياً', 300, 500, true, true, 10, 'الأكثر طلباً', true),
  ('pro', 'مَدى برو', 6000, 'شهرياً', 2000, 2048, true, true, 20, 'للمحترفين والأعمال', false)
on conflict (id) do nothing;

insert into public.app_settings (id, brand_name, brand_tag, currency, secondary_currency, exchange_rate, show_secondary_price)
values (1, 'مَدى', 'مكتبتك الرقمية للجميع', 'ر.ي', '$', 530, true)
on conflict (id) do nothing;

-- ============================================================================
-- إعداد Storage Buckets المقترح من واجهة Supabase → Storage:
-- 1) user-media       (خاص - Private): صور ملفات العملاء
-- 2) receipts         (خاص - Private): إيصالات التحويل البنكي/المحافظ
-- 3) digital-products (خاص - Private): ملفات PDF والمنتجات الرقمية المباعة
-- 4) public-covers    (عام - Public): صور أغلفة المتجر الرقمي
-- ============================================================================

-- ============================================================================
-- جداول النظام المحاسبي الكامل (Accounting Module — Double-Entry)
-- تتطلب صلاحية: manage_accounting
-- ============================================================================

create table if not exists public.acc_accounts (
  code text primary key,
  name text not null,
  type text not null check (type in ('asset','liability','equity','revenue','expense')),
  payment_method_id uuid references public.payment_methods(id) on delete set null,
  is_system boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.acc_journal_entries (
  id uuid primary key default gen_random_uuid(),
  entry_no text not null unique,
  entry_date timestamptz not null default now(),
  description text not null,
  reference text,
  source text not null default 'manual' check (source in ('order','invoice','expense','commission','manual')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.acc_journal_lines (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.acc_journal_entries(id) on delete cascade,
  account_code text not null references public.acc_accounts(code),
  debit numeric(14,2) not null default 0 check (debit >= 0),
  credit numeric(14,2) not null default 0 check (credit >= 0)
);

create table if not exists public.acc_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,
  order_id uuid references public.orders(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  kind text not null check (kind in ('plan','product','service')),
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0,
  tax numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  payment_method text,
  reference_no text,
  status text not null default 'paid' check (status in ('paid','unpaid','cancelled')),
  issued_at timestamptz not null default now()
);

create table if not exists public.acc_commissions (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid references public.profiles(id) on delete set null,
  invoice_no text not null,
  order_title text,
  sale_amount numeric(14,2) not null default 0,
  pct numeric(5,2) not null default 0,
  amount numeric(14,2) not null default 0,
  status text not null default 'pending' check (status in ('pending','paid')),
  paid_from_account text references public.acc_accounts(code),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

alter table public.acc_accounts enable row level security;
alter table public.acc_journal_entries enable row level security;
alter table public.acc_journal_lines enable row level security;
alter table public.acc_invoices enable row level security;
alter table public.acc_commissions enable row level security;

create policy "acc_accounts_admin" on public.acc_accounts for all using (public.has_permission('manage_accounting'));
create policy "acc_je_admin" on public.acc_journal_entries for all using (public.has_permission('manage_accounting'));
create policy "acc_lines_admin" on public.acc_journal_lines for all using (public.has_permission('manage_accounting'));
create policy "acc_invoices_read" on public.acc_invoices for select using (user_id = auth.uid() or public.has_permission('manage_accounting'));
create policy "acc_invoices_write" on public.acc_invoices for all using (public.has_permission('manage_accounting'));
create policy "acc_comm_admin" on public.acc_commissions for all using (staff_id = auth.uid() or public.has_permission('manage_accounting'));
