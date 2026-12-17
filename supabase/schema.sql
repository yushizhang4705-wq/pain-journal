-- 在 Supabase 项目的 SQL Editor 中执行以下语句，创建疼痛记录表和隐私隔离规则

create table if not exists public.pain_records (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  pain_type text not null,
  status text not null default 'resolved',
  start_time timestamptz not null,
  end_time timestamptz,
  duration_minutes integer,
  intensity integer not null default 5,
  medications jsonb not null default '[]'::jsonb,
  triggers jsonb not null default '[]'::jsonb,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

create index if not exists pain_records_user_start_idx
  on public.pain_records (user_id, start_time desc);

alter table public.pain_records enable row level security;

drop policy if exists "用户只能查看自己的记录" on public.pain_records;
create policy "用户只能查看自己的记录"
  on public.pain_records for select
  using (auth.uid() = user_id);

drop policy if exists "用户只能新增自己的记录" on public.pain_records;
create policy "用户只能新增自己的记录"
  on public.pain_records for insert
  with check (auth.uid() = user_id);

drop policy if exists "用户只能修改自己的记录" on public.pain_records;
create policy "用户只能修改自己的记录"
  on public.pain_records for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "用户只能删除自己的记录" on public.pain_records;
create policy "用户只能删除自己的记录"
  on public.pain_records for delete
  using (auth.uid() = user_id);
