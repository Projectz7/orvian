-- ORVIAN + PLANSEVEN — o mesmo serviço aprovado do PreciCalc também vira
-- TAREFA no plano do PlanSeven (tabelas compartilhadas planos/plano_tarefas).
-- Assim o Planejamento do PlanSeven reflete o controle básico do ORVIAN.

create or replace function public.orv_garantir_tarefa_planseven(
  p_empresa_id uuid,
  p_obra_id uuid,
  p_nome text,
  p_concluido boolean default false,
  p_etapa_id uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_plano_id uuid;
  v_tarefa_id uuid;
begin
  select id into v_plano_id from public.planos
   where obra_id = p_obra_id and empresa_id = p_empresa_id
   order by created_at limit 1;

  if v_plano_id is null then
    insert into public.planos (empresa_id, obra_id, nome, status)
    values (p_empresa_id, p_obra_id, 'Planejamento ORVIAN', 'rascunho')
    returning id into v_plano_id;
  end if;

  select id into v_tarefa_id from public.plano_tarefas
   where plano_id = v_plano_id and lower(trim(titulo)) = lower(trim(p_nome))
   limit 1;

  if v_tarefa_id is null then
    insert into public.plano_tarefas (
      empresa_id, plano_id, obra_id, titulo, descricao, status, prioridade,
      ordem, progresso, data_inicio_real, data_fim_real, etapa_id
    )
    values (
      p_empresa_id, v_plano_id, p_obra_id, p_nome, p_nome,
      case when p_concluido then 'concluida' else 'a_fazer' end,
      'media', 0,
      case when p_concluido then 100 else 0 end,
      case when p_concluido then current_date else null end,
      case when p_concluido then current_date else null end,
      p_etapa_id
    )
    returning id into v_tarefa_id;
  else
    update public.plano_tarefas
       set status = case when p_concluido then 'concluida' else status end,
           progresso = case when p_concluido then 100 else progresso end,
           data_fim_real = case when p_concluido then current_date else data_fim_real end,
           etapa_id = coalesce(p_etapa_id, etapa_id)
     where id = v_tarefa_id;
  end if;

  return v_tarefa_id;
end;
$$;

grant execute on function public.orv_garantir_tarefa_planseven(uuid, uuid, text, boolean, uuid) to authenticated, anon;

-- Integrar na garantia da etapa principal
create or replace function public.orv_garantir_etapa_principal(p_servico_id uuid, p_empresa_id uuid, p_concluido boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_nome text;
  v_obra_id uuid;
  v_etapa_id uuid;
begin
  select nome, obra_id into v_nome, v_obra_id from public.orv_servicos where id = p_servico_id;
  if v_nome is null then return null; end if;

  select id into v_etapa_id from public.orv_etapas
   where servico_id = p_servico_id and lower(coalesce(nome,'')) = lower(v_nome) limit 1;

  if v_etapa_id is null then
    insert into public.orv_etapas (empresa_id, servico_id, nome, ordem, peso, modelo)
    values (p_empresa_id, p_servico_id, v_nome, 0, 1, 'etapa')
    returning id into v_etapa_id;
  end if;

  if not exists (select 1 from public.orv_controle_execucao where etapa_id = v_etapa_id) then
    insert into public.orv_controle_execucao (empresa_id, etapa_id, status, percentual_avanco, data_conclusao_real)
    values (
      p_empresa_id, v_etapa_id,
      case when p_concluido then 'concluido' else 'nao_iniciado' end,
      case when p_concluido then 100 else 0 end,
      case when p_concluido then current_date else null end
    );
  end if;

  -- PlanSeven: mesma tarefa no plano da obra
  if v_obra_id is not null then
    perform public.orv_garantir_tarefa_planseven(p_empresa_id, v_obra_id, v_nome, p_concluido, v_etapa_id);
  end if;

  return v_etapa_id;
end;
$$;
