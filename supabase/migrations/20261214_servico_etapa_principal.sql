-- Colunas necessárias
alter table public.orv_servicos add column if not exists obra_id uuid references public.obras(id) on delete cascade;
alter table public.orv_servicos add column if not exists empresa_id uuid references public.empresa(id) on delete cascade;
alter table public.orv_etapas add column if not exists modelo text default 'etapa';

-- ORVIAN — Controle básico automático:
-- Ao vincular um serviço aprovado à obra, cria a ETAPA PRINCIPAL desse serviço
-- (nome = nome do serviço) + registro em orv_controle_execucao.
-- Se o orçamento estiver concluído/finalizado, a etapa já entra como 100%/concluída.
-- O usuário pode depois expandir (criar subtarefas no Planejamento) para controle avançado.

create or replace function public.orv_garantir_etapa_principal(p_servico_id uuid, p_empresa_id uuid, p_concluido boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_nome text;
  v_etapa_id uuid;
begin
  select nome into v_nome from public.orv_servicos where id = p_servico_id;
  if v_nome is null then return null; end if;

  select id into v_etapa_id from public.orv_etapas
   where servico_id = p_servico_id and lower(coalesce(nome,'')) = lower(v_nome) limit 1;

  if v_etapa_id is null then
    insert into public.orv_etapas (empresa_id, servico_id, nome, ordem, peso, modelo)
    values (p_empresa_id, p_servico_id, v_nome, 0, 1, 'etapa')
    returning id into v_etapa_id;
  end if;

  -- Controle de execução da etapa principal
  if not exists (select 1 from public.orv_controle_execucao where etapa_id = v_etapa_id) then
    insert into public.orv_controle_execucao (empresa_id, etapa_id, status, percentual_avanco, data_conclusao_real)
    values (
      p_empresa_id, v_etapa_id,
      case when p_concluido then 'concluido' else 'nao_iniciado' end,
      case when p_concluido then 100 else 0 end,
      case when p_concluido then current_date else null end
    );
  end if;

  return v_etapa_id;
end;
$$;

grant execute on function public.orv_garantir_etapa_principal(uuid, uuid, boolean) to authenticated, anon;

-- Ao criar serviço via vincular_servico_obra, cria etapa principal automaticamente.
create or replace function public.vincular_servico_obra(p_empresa_id uuid, p_obra_id uuid, p_nome_servico text, p_valor numeric DEFAULT 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
DECLARE
  v_obra record;
  v_nome text;
  v_projetos jsonb;
  v_existe int;
  v_total numeric;
  v_servico_id uuid;
  v_concluido boolean default false;
BEGIN
  SELECT * INTO v_obra FROM public.obras WHERE id = p_obra_id AND empresa_id = p_empresa_id;
  IF v_obra.id IS NULL THEN
    RAISE EXCEPTION 'vincular_servico_obra falhou: obra não encontrada nesta empresa';
  END IF;

  v_nome := trim(COALESCE(p_nome_servico, ''));
  IF v_nome = '' THEN
    RAISE EXCEPTION 'vincular_servico_obra falhou: informe o nome do serviço — nada foi salvo';
  END IF;
  IF lower(v_nome) = lower(trim(COALESCE(v_obra.titulo, ''))) THEN
    RAISE EXCEPTION 'vincular_servico_obra falhou: o serviço não pode ter o mesmo nome da obra';
  END IF;

  v_projetos := COALESCE(v_obra.projetos, '[]'::jsonb);
  v_existe := (SELECT count(*)::int FROM jsonb_array_elements(v_projetos) AS p
               WHERE lower(trim(p->>'nome')) = lower(v_nome));

  IF v_existe > 0 THEN
    v_projetos := (SELECT jsonb_agg(CASE WHEN lower(trim(p->>'nome')) = lower(v_nome)
                   THEN jsonb_set(p, '{valor}', to_jsonb(COALESCE(p_valor,0)::text)) ELSE p END)
                   FROM jsonb_array_elements(v_projetos) AS p);
  ELSE
    v_projetos := v_projetos || jsonb_build_object('nome', v_nome, 'valor', COALESCE(p_valor,0)::text);
  END IF;

  SELECT COALESCE(SUM((p->>'valor')::numeric),0) INTO v_total FROM jsonb_array_elements(v_projetos) AS p;

  UPDATE public.obras
     SET projetos = v_projetos,
         valor_total_previsto = CASE WHEN v_total > 0 THEN v_total ELSE valor_total_previsto END,
         updated_at = now()
   WHERE id = p_obra_id;

  -- Serviço ORVIAN espelho do projeto aprovado
  select id into v_servico_id from public.orv_servicos
   where proposta_id is null and obra_id = p_obra_id and lower(nome) = lower(v_nome) limit 1;
  if v_servico_id is null then
    insert into public.orv_servicos (empresa_id, obra_id, nome, modelo_acompanhamento, quantidade_prevista)
    values (p_empresa_id, p_obra_id, v_nome, 'etapas', 1)
    returning id into v_servico_id;
  end if;

  -- Etapa principal com controle (concluído se obra finalizada)
  v_concluido := v_obra.status in ('7-Concluído','finalizado','concluido');
  perform public.orv_garantir_etapa_principal(v_servico_id, p_empresa_id, v_concluido);

  RETURN jsonb_build_object('obra_id', p_obra_id, 'servico', v_nome, 'total', v_total, 'servico_id', v_servico_id);
END;
$$;
