-- ORVIAN — Medição física-financeira de obra
-- Cada item aprovado do orçamento PreciCalc vira item de medição.
-- Lançamentos por período alimentam o boletim de medição.

create table if not exists public.orv_medicoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa(id) on delete cascade,
  obra_id uuid not null references public.obras(id) on delete cascade,
  servico_id uuid,
  codigo_item text,
  descricao text not null,
  frente text default 'LT',
  unidade text default 'un',
  qtd_contratada numeric(14,4) default 0,
  qtd_executada_periodo numeric(14,4) default 0,
  qtd_acumulada numeric(14,4) default 0,
  valor_unitario numeric(14,2) default 0,
  valor_orcamento numeric(14,2) default 0,
  valor_medido_periodo numeric(14,2) default 0,
  valor_acumulado numeric(14,2) default 0,
  data_medicao date,
  observacao text,
  status text default 'em_execucao',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_orv_medicoes_empresa_obra on public.orv_medicoes(empresa_id, obra_id);
create index if not exists idx_orv_medicoes_item on public.orv_medicoes(obra_id, codigo_item);

alter table public.orv_medicoes enable row level security;
drop policy if exists orv_medicoes_select on public.orv_medicoes;
drop policy if exists orv_medicoes_insert on public.orv_medicoes;
drop policy if exists orv_medicoes_update on public.orv_medicoes;
drop policy if exists orv_medicoes_delete on public.orv_medicoes;
create policy orv_medicoes_select on public.orv_medicoes for select using (empresa_id = public.get_empresa_id_orv());
create policy orv_medicoes_insert on public.orv_medicoes for insert with check (empresa_id = public.get_empresa_id_orv());
create policy orv_medicoes_update on public.orv_medicoes for update using (empresa_id = public.get_empresa_id_orv());
create policy orv_medicoes_delete on public.orv_medicoes for delete using (empresa_id = public.get_empresa_id_orv());

-- RPC: itens de orçamento APROVADO de uma obra (propostaItens do PreciCalc)
create or replace function public.listar_itens_aprovados_obra(p_obra_id uuid)
returns table (budget_id uuid, codigo text, descricao text, quantidade numeric, valor_unitario numeric, valor_total numeric, frente text)
language sql stable security definer set search_path = '' as $$
  select
    b.id as budget_id,
    coalesce(i->>'id', i->>'descricao') as codigo,
    coalesce(i->>'descricao','Item') as descricao,
    coalesce((i->>'quantidade')::numeric,0) as quantidade,
    coalesce((i->>'precoUnitario')::numeric,0) as valor_unitario,
    coalesce((i->>'quantidade')::numeric,0) * coalesce((i->>'precoUnitario')::numeric,0) as valor_total,
    coalesce(b.data->'client'->>'servico', b.data->'client'->>'obra','LT') as frente
  from public.precicalc_budgets b
  cross join lateral jsonb_array_elements(coalesce(b.data->'client'->'propostaItens','[]'::jsonb)) i
  where b.status in ('aprovado','approved','converted','concluida')
    and nullif(b.data->>'obraId','')::uuid = p_obra_id
  order by descricao
$$;

grant execute on function public.listar_itens_aprovados_obra(uuid) to authenticated, anon;
