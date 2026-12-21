-- SINERGY PIBG · 0100 · Core schema
-- Tables used by the existing frontend (names and columns must stay compatible).
-- Money is numeric(12,2). Times are timestamptz; display in Asia/Kuala_Lumpur.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Random code from an unambiguous alphabet (no 0/O/1/I/L).
create or replace function public.random_code(n int)
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(n);
  out text := '';
begin
  for i in 0 .. n - 1 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return out;
end $$;

create or replace function public.hash_token(t text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(upper(trim(t)), 'sha256'), 'hex')
$$;

create or replace function public.myt_year()
returns text language sql stable set search_path = '' as $$
  select to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYYY')
$$;

create sequence if not exists public.txn_ref_seq start 101;
create sequence if not exists public.notice_ref_seq start 101;
create sequence if not exists public.order_ref_seq start 101;

-- ---------------------------------------------------------------------------
-- Settings (key/value, some public)
-- ---------------------------------------------------------------------------
create table public.settings (
  key        text primary key check (key ~ '^[a-z_]{2,40}$'),
  value      jsonb not null default '{}'::jsonb,
  is_public  boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- ---------------------------------------------------------------------------
-- Admin users and roles
-- ---------------------------------------------------------------------------
create table public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null check (length(full_name) between 2 and 120),
  email      text not null unique check (email = lower(email)),
  roles      text[] not null default '{}' check (roles <@ array[
               'superadmin','ydp','bendahari','setiausaha','pic','pengetua',
               'aduan_penyaring','aduan_identiti','kedai']::text[]),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Projects and phases
-- ---------------------------------------------------------------------------
create table public.projects (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name           text not null check (length(name) between 3 and 160),
  pillar         text check (pillar in ('SAFE','EXCELLENT','SMART','CARE')),
  priority_label text,
  summary        text,
  description    text,
  budget         numeric(12,2) not null default 0 check (budget >= 0),
  budget_label   text,
  budget_status  text not null default 'anggaran' check (budget_status in ('anggaran','diluluskan')),
  status_text    text,
  pic_text       text,
  scope          jsonb not null default '[]'::jsonb,
  is_featured    boolean not null default false,
  is_fund        boolean not null default false,
  is_public      boolean not null default true,
  sort           int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.project_phases (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects (id) on delete cascade,
  phase_no          int not null check (phase_no > 0),
  name              text,
  budget            numeric(12,2) not null default 0 check (budget >= 0),
  status            text not null default 'cadangan' check (status in
                      ('cadangan','untuk_semakan','dalam_pelaksanaan','dilaporkan_siap','disahkan_siap')),
  progress_pct      int check (progress_pct between 0 and 100),
  progress_verified boolean not null default false,
  description       text,
  pic_text          text,
  target_date       date,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (project_id, phase_no)
);

-- ---------------------------------------------------------------------------
-- Transactions (financial records)
-- ---------------------------------------------------------------------------
create table public.transactions (
  id              uuid primary key default gen_random_uuid(),
  ref_no          text not null unique default
                    ('TX-' || public.myt_year() || '-' || lpad(nextval('public.txn_ref_seq')::text, 6, '0')),
  project_id      uuid not null references public.projects (id),
  phase_id        uuid references public.project_phases (id),
  txn_type        text not null check (txn_type in ('kutipan','komitmen','perbelanjaan','bayar_komitmen')),
  source_category text check (source_category in ('derma','tajaan','jualan_produk','yuran_program')),
  amount          numeric(12,2) not null check (amount > 0),
  txn_date        date not null,
  public_note     text check (length(public_note) <= 300),
  internal_note   text check (length(internal_note) <= 1000),
  bank_ref        text check (length(bank_ref) <= 120),
  status          text not null default 'draf' check (status in ('draf','menunggu','diluluskan','ditolak','dibatalkan')),
  created_by      uuid not null default auth.uid() references auth.users (id),
  created_at      timestamptz not null default now(),
  submitted_at    timestamptz,
  reviewed_by     uuid references auth.users (id),
  reviewed_at     timestamptz,
  review_note     text,
  voided_by       uuid references auth.users (id),
  voided_at       timestamptz,
  void_reason     text,
  updated_at      timestamptz not null default now(),
  constraint source_only_for_collections check (
    (txn_type = 'kutipan' and source_category is not null) or
    (txn_type <> 'kutipan' and source_category is null))
);
create index on public.transactions (project_id, phase_id, status);
create index on public.transactions (status, created_at desc);

-- ---------------------------------------------------------------------------
-- Documents and evidence (files live in storage bucket "bukti")
-- ---------------------------------------------------------------------------
create table public.documents (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid references public.projects (id) on delete set null,
  phase_id       uuid references public.project_phases (id) on delete set null,
  transaction_id uuid references public.transactions (id) on delete set null,
  title          text not null check (length(title) between 2 and 200),
  doc_type       text not null check (doc_type in ('resit','invois','sebut_harga','gambar_sebelum','gambar_semasa',
                   'gambar_selepas','minit','resolusi','penyata_bank','laporan','surat','lain')),
  storage_path   text not null unique,
  mime_type      text,
  size_bytes     bigint check (size_bytes between 0 and 10485760),
  is_public      boolean not null default false,
  published_by   uuid references auth.users (id),
  published_at   timestamptz,
  uploaded_by    uuid not null default auth.uid() references auth.users (id),
  created_at     timestamptz not null default now(),
  constraint bank_statement_never_public check (not (doc_type = 'penyata_bank' and is_public))
);

-- ---------------------------------------------------------------------------
-- Tasks (modules: projek, mat, pengesahan)
-- ---------------------------------------------------------------------------
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  module       text not null default 'projek' check (module in ('projek','mat','pengesahan')),
  project_id   uuid references public.projects (id) on delete cascade,
  title        text not null check (length(title) between 2 and 200),
  description  text,
  pic_text     text,
  due_date     date,
  status       text not null default 'belum_mula' check (status in ('belum_mula','dalam_tindakan','selesai','tertangguh')),
  status_label text,
  is_public    boolean not null default true,
  sort         int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Confidential complaints (aduan)
-- ---------------------------------------------------------------------------
create table public.complaints (
  id            uuid primary key default gen_random_uuid(),
  ref_code      text not null unique,
  access_hash   text not null,
  category      text not null check (category in ('keselamatan','kebajikan','disiplin','emosi','asrama','fasiliti','akademik','lain')),
  description   text not null check (length(description) between 10 and 4000),
  location      text check (length(location) <= 200),
  incident_date date,
  urgent_flag   boolean not null default false,
  priority      text check (priority in ('merah','kuning','hijau')),
  status        text not null default 'baru' check (status in ('baru','disaring','dirujuk','dalam_tindakan','selesai','ditutup')),
  due_at        timestamptz,
  screened_by   uuid references auth.users (id),
  screened_at   timestamptz,
  public_update text check (length(public_update) <= 1000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on public.complaints (status, due_at);

create table public.complaint_contacts (
  complaint_id uuid primary key references public.complaints (id) on delete cascade,
  name         text check (length(name) <= 120),
  phone        text check (length(phone) <= 30),
  email        text check (length(email) <= 160),
  relationship text check (relationship in ('ibu_bapa','murid','guru','staf','komuniti','lain'))
);

create table public.complaint_actions (
  id           uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  note         text not null check (length(note) between 1 and 2000),
  action_by    uuid not null default auth.uid() references auth.users (id),
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Donation notices (reported by donors, matched by Bendahari)
-- ---------------------------------------------------------------------------
create table public.donation_notices (
  id              uuid primary key default gen_random_uuid(),
  notice_no       text not null unique default
                    ('SBG-' || public.myt_year() || '-' || lpad(nextval('public.notice_ref_seq')::text, 5, '0')),
  project_id      uuid not null references public.projects (id),
  phase_id        uuid references public.project_phases (id),
  amount          numeric(12,2) not null check (amount > 0 and amount <= 1000000),
  paid_date       date not null,
  payment_ref     text check (length(payment_ref) <= 120),
  donor_name      text check (length(donor_name) <= 120),
  donor_phone     text check (length(donor_phone) <= 30),
  source_category text not null default 'derma' check (source_category in ('derma','tajaan')),
  status          text not null default 'baru' check (status in ('baru','dipadankan','tidak_dijumpai','pendua')),
  transaction_id  uuid references public.transactions (id),
  reviewed_by     uuid references auth.users (id),
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- PIBG shop
-- ---------------------------------------------------------------------------
create table public.products (
  id            uuid primary key default gen_random_uuid(),
  sku           text unique,
  name          text not null check (length(name) between 2 and 120),
  description   text,
  category      text,
  price         numeric(12,2) not null check (price >= 0),
  unit_cost     numeric(12,2) not null default 0 check (unit_cost >= 0),
  stock         int not null default 0 check (stock >= 0),
  max_per_order int not null default 10 check (max_per_order between 1 and 100),
  image_path    text,
  active        boolean not null default true,
  sort          int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  order_no          text not null unique default
                      ('KDP-' || public.myt_year() || '-' || lpad(nextval('public.order_ref_seq')::text, 4, '0')),
  access_hash       text not null,
  customer_name     text not null check (length(customer_name) between 2 and 120),
  customer_phone    text not null check (length(customer_phone) between 7 and 30),
  fulfilment        text not null check (fulfilment in ('ambil_sekolah','serah_kepada_anak')),
  student_note      text check (length(student_note) <= 200),
  notes             text check (length(notes) <= 500),
  total             numeric(12,2) not null check (total >= 0),
  cost_total        numeric(12,2) not null default 0 check (cost_total >= 0),
  status            text not null default 'menunggu_bayaran' check (status in
                      ('menunggu_bayaran','bayaran_dihantar','dibayar','sedia','selesai','dibatalkan')),
  payment_ref       text check (length(payment_ref) <= 120),
  paid_confirmed_by uuid references auth.users (id),
  paid_at           timestamptz,
  transaction_id    uuid references public.transactions (id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table public.order_items (
  id         bigint generated always as identity primary key,
  order_id   uuid not null references public.orders (id) on delete cascade,
  product_id uuid not null references public.products (id),
  name       text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  unit_cost  numeric(12,2) not null default 0 check (unit_cost >= 0),
  qty        int not null check (qty > 0)
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['settings','admin_users','projects','project_phases','transactions',
                           'tasks','complaints','products','orders'] loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Integrity: a phase must belong to the same project
-- ---------------------------------------------------------------------------
create or replace function public.check_phase_project()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.phase_id is not null and not exists (
    select 1 from public.project_phases ph where ph.id = new.phase_id and ph.project_id = new.project_id) then
    raise exception 'Fasa tidak sepadan dengan projek.';
  end if;
  return new;
end $$;

create trigger check_phase_project before insert or update of project_id, phase_id on public.transactions
  for each row execute function public.check_phase_project();
create trigger check_phase_project before insert or update of project_id, phase_id on public.donation_notices
  for each row execute function public.check_phase_project();
