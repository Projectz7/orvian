-- ORVIAN — Adiantamento/recebimento real da obra lido do fluxo de caixa (DiGest).
-- Não usa percentual fixo: o valor vem dos lançamentos de ENTRADA (valor > 0)
-- da tabela compartilhada lancamentos_caixa.

create or replace function public.adiantamento_recebido_obra(p_obra_id uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(valor), 0)
  from public.lancamentos_caixa
  where obra_id = p_obra_id
    and coalesce(bpo_only, false) = false
    and valor > 0
$$;

grant execute on function public.adiantamento_recebido_obra(uuid) to authenticated, anon;

comment on function public.adiantamento_recebido_obra(uuid) is
  'Total recebido (adiantamento/pagamento) da obra no fluxo de caixa do DiGest. Usar no boletim de medição, sem percentual fixo.';
