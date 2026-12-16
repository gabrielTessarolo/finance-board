-- Cartões e Parcelamentos
-- cards: CRUD com soft-inativação (inactivated_at)
-- installments: parcelamento mensal — sempre categorizado como despesa (não receita, não transferência)
-- installment_items: parcelas individuais, materializadas no momento da criação do parcelamento

------------------------------------------------------------------
-- cards
------------------------------------------------------------------
create table public.cards (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users(id) on delete cascade,
  name           text not null check (length(btrim(name)) > 0),
  closing_day    int  not null check (closing_day between 1 and 31),
  inactivated_at timestamptz,
  created_at     timestamptz not null default now()
);

-- Nome único por usuário apenas entre cartões ativos (permite reusar nome após inativação)
create unique index cards_user_active_name_key
  on public.cards (user_id, lower(name))
  where inactivated_at is null;

create index cards_user_idx on public.cards (user_id);

alter table public.cards enable row level security;

create policy cards_select on public.cards
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy cards_insert on public.cards
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy cards_update on public.cards
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

------------------------------------------------------------------
-- installments (parcelamentos)
------------------------------------------------------------------
create table public.installments (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references public.users(id) on delete cascade,
  card_id                uuid not null references public.cards(id),
  classification_id      uuid not null references public.items_classes(id),
  description            text not null check (length(btrim(description)) > 0),
  installments_count     int  not null check (installments_count between 1 and 360),
  installment_value      numeric(14, 2) not null check (installment_value > 0),
  first_installment_date date not null,
  cancelled_at           timestamptz,
  created_at             timestamptz not null default now()
);

create index installments_user_idx on public.installments (user_id);
create index installments_card_idx on public.installments (card_id);

alter table public.installments enable row level security;

create policy installments_select on public.installments
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy installments_insert on public.installments
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.cards c
      where c.id = card_id
        and c.user_id = (select auth.uid())
        and c.inactivated_at is null
    )
    and exists (
      select 1 from public.items_classes cl
      where cl.id = classification_id
        and (cl.is_default or cl.user_id = (select auth.uid()))
        and cl.is_receipt = false
        and cl.type <> 'TRANSFERENCIA_INTERNA'
    )
  );

create policy installments_update on public.installments
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.cards c
      where c.id = card_id and c.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.items_classes cl
      where cl.id = classification_id
        and (cl.is_default or cl.user_id = (select auth.uid()))
        and cl.is_receipt = false
        and cl.type <> 'TRANSFERENCIA_INTERNA'
    )
  );

------------------------------------------------------------------
-- installment_items (parcelas materializadas)
------------------------------------------------------------------
create table public.installment_items (
  id                uuid primary key default gen_random_uuid(),
  installment_id    uuid not null references public.installments(id) on delete cascade,
  user_id           uuid not null references public.users(id) on delete cascade,
  sequence          int  not null check (sequence >= 1),
  description       text not null,
  classification_id uuid not null references public.items_classes(id),
  value             numeric(14, 2) not null check (value > 0),
  transaction_date  date not null,
  custom_data       jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  constraint installment_items_sequence_key unique (installment_id, sequence)
);

create index installment_items_user_date_idx on public.installment_items (user_id, transaction_date desc);
create index installment_items_classification_idx on public.installment_items (classification_id);
create index installment_items_installment_idx on public.installment_items (installment_id);

alter table public.installment_items enable row level security;

create policy installment_items_select on public.installment_items
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy installment_items_insert on public.installment_items
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy installment_items_update on public.installment_items
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.items_classes cl
      where cl.id = classification_id
        and (cl.is_default or cl.user_id = (select auth.uid()))
    )
  );

create policy installment_items_delete on public.installment_items
  for delete to authenticated
  using (user_id = (select auth.uid()));

------------------------------------------------------------------
-- Atualiza transaction_summary para unir transações + parcelas
------------------------------------------------------------------
create or replace function public.transaction_summary(p_from date, p_to date)
returns table (
  classification_id uuid,
  name              text,
  type              text,
  is_receipt        boolean,
  total             numeric,
  count             bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with items as (
    select classification_id, value
    from public.transaction_items
    where transaction_date between p_from and p_to
    union all
    select classification_id, value
    from public.installment_items
    where transaction_date between p_from and p_to
  )
  select c.id, c.name, c.type, c.is_receipt, sum(i.value), count(*)
  from items i
  join public.items_classes c on c.id = i.classification_id
  group by c.id, c.name, c.type, c.is_receipt
  order by sum(i.value) desc;
$$;
