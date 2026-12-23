create table public.transactions (
  id bigint generated always as identity primary key,
  type text not null check (type in ('income', 'expense')),
  amount bigint not null check (amount > 0),
  category text not null default '기타',
  memo text,
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index transactions_occurred_on_idx on public.transactions (occurred_on desc);

alter table public.transactions enable row level security;

-- 로그인 없이 공개 사용 (임시). 인증 도입 시 교체할 것.
create policy "public read" on public.transactions for select to anon, authenticated using (true);
create policy "public insert" on public.transactions for insert to anon, authenticated with check (true);
create policy "public delete" on public.transactions for delete to anon, authenticated using (true);
