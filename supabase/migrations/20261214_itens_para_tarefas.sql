-- ORVIAN/PLANSEVEN — Quando um orçamento com TABELA DE ITENS é aprovado,
-- cada item da proposta (descrição, quantidade, valor) vira uma TAREFA no
-- plano_tarefas (tabela existente do PlanSeven), como subtarefa do serviço.
-- Usa apenas tabelas existentes — nenhuma tabela nova.

create or replace function public.orv_itens_para_tarefas(p_budget_id uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_budget record;
  v_servico_tarefa_id uuid;
  v_item record;
  v_tarefa_id uuid;
  v_n int default 0;
  v_concluido boolean;
begin
  select * into v_budget from public.precicalc_budgets where id = p_budget_id;
  if v_budget.id is null then return 0; end if;
  if v_budget.status not in ('aprovado','approved','converted','concluida') then return 0; end if;

  v_concluido := v_budget.status in ('concluida','converted');

  -- Tarefa do SERVIÇO (pai)
  perform public.orv_garantir_tarefa_planseven(
    v_budget.empresa_id,
    nullif(v_budget.data->>'obraId','')::uuid,
    coalesce(v_budget.data->'client'->>'servico', v_budget.data->'client'->>'obra', 'Serviço'),
    v_concluido,
    null
  );

  select t.id into v_servico_tarefa_id
  from public.plano_tarefas t
  where t.obra_id = nullif(v_budget.data->>'obraId','')::uuid
    and lower(trim(t.titulo)) = lower(trim(coalesce(v_budget.data->'client'->>'servico','')))
  limit 1;

  -- Cada item da tabela vira SUBTAREFA
  for v_item in
    select i->>'id' as codigo, i->>'descricao' as descricao,
           coalesce((i->>'quantidade')::numeric,0) as quantidade,
           coalesce((i->>'precoUnitario')::numeric,0) as preco
    from jsonb_array_elements(coalesce(v_budget.data->'client'->'propostaItens','[]'::jsonb)) i
  loop
    select id into v_tarefa_id from public.plano_tarefas
     where obra_id = nullif(v_budget.data->>'obraId','')::uuid
       and lower(trim(titulo)) = lower(trim(v_item.descricao))
     limit 1;

    if v_tarefa_id is null then
      insert into public.plano_tarefas (
        empresa_id, obra_id, plano_id, parent_id, titulo, descricao, status,
        prioridade, ordem, progresso, horas_estimadas, peso, data_fim_real
      )
      select
        v_budget.empresa_id,
        nullif(v_budget.data->>'obraId','')::uuid,
        p.id,
        v_servico_tarefa_id,
        v_item.descricao,
        'Qtd: ' || v_item.quantidade::text || ' | R$ ' || v_item.preco::text,
        case when v_concluido then 'concluida' else 'a_fazer' end,
        'media', v_n,
        case when v_concluido then 100 else 0 end,
        v_item.quantidade::int, v_item.quantidade,
        case when v_concluido then current_date else null end
      from public.planos p
      where p.obra_id = nullif(v_budget.data->>'obraId','')::uuid
      limit 1
      returning id into v_tarefa_id;
      v_n := v_n + 1;
    end if;
  end loop;

  return v_n;
end;
$$;

grant execute on function public.orv_itens_para_tarefas(uuid) to authenticated, anon;

-- Disparar automaticamente quando o orçamento é aprovado
create or replace function public.trigger_budget_itens_tarefas()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('aprovado','approved','converted','concluida')
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.orv_itens_para_tarefas(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_budget_itens_tarefas on public.precicalc_budgets;
create trigger trg_budget_itens_tarefas
after insert or update on public.precicalc_budgets
for each row execute function public.trigger_budget_itens_tarefas();
