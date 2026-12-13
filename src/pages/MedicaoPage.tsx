import { useEffect, useState } from 'react';
import { ObrasService, MedicoesService } from '@/lib/orvianService';
import type { Obra } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { Plus, Trash2, ClipboardList, Download, Ruler, AlertTriangle } from 'lucide-react';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: any) => Number(v || 0);

export default function MedicaoPage() {
  const { empresaId } = useAuth();
  const [obras, setObras] = useState<Obra[]>([]);
  const [obraId, setObraId] = useState('');
  const [itens, setItens] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [novo, setNovo] = useState({ codigo: '', descricao: '', frente: 'LT', unidade: 'un', qtd: '1', valor: '0' });
  const [lanc, setLanc] = useState<Record<string, { qtd: string; obs: string; data: string }>>({});
  const [adiantamento, setAdiantamento] = useState(0);

  useEffect(() => { ObrasService.list(empresaId).then(setObras); }, [empresaId]);
  const load = async () => {
    if (obraId) {
      const [lista, ad] = await Promise.all([MedicoesService.list(empresaId, obraId), MedicoesService.adiantamento(obraId)]);
      setItens(lista); setAdiantamento(ad);
    } else { setItens([]); setAdiantamento(0); }
  };
  useEffect(() => { load(); }, [obraId, empresaId]);

  const importar = async () => {
    if (!empresaId || !obraId) return;
    const n = await MedicoesService.importarItens(empresaId, obraId);
    await load();
    setMsg(n ? `${n} item(ns) importado(s) do orçamento aprovado.` : 'Nenhum item com orçamento aprovado encontrado para esta obra.');
  };

  const addItem = async () => {
    if (!obraId || !novo.descricao.trim()) return;
    await MedicoesService.create({
      obra_id: obraId, codigo_item: novo.codigo || `ITEM-${Date.now().toString().slice(-5)}`,
      descricao: novo.descricao, frente: novo.frente, unidade: novo.unidade,
      qtd_contratada: num(novo.qtd), valor_unitario: num(novo.valor),
      valor_orcamento: num(novo.qtd) * num(novo.valor),
    }, empresaId);
    setNovo({ codigo: '', descricao: '', frente: 'LT', unidade: 'un', qtd: '1', valor: '0' });
    load();
  };

  const registrar = async (item: any) => {
    const l = lanc[item.id] || { qtd: '0', obs: '', data: new Date().toISOString().slice(0, 10) };
    const qtd = num(l.qtd);
    if (qtd <= 0) return;
    const acum = num(item.qtd_acumulada) + qtd;
    const valorPeriodo = qtd * num(item.valor_unitario);
    await MedicoesService.update(item.id, {
      qtd_executada_periodo: qtd, qtd_acumulada: acum,
      valor_medido_periodo: valorPeriodo,
      valor_acumulado: num(item.valor_acumulado) + valorPeriodo,
      data_medicao: l.data, observacao: l.obs || item.observacao,
      status: acum >= num(item.qtd_contratada) ? 'concluido' : 'em_execucao',
    });
    setLanc({ ...lanc, [item.id]: { qtd: '', obs: '', data: l.data } });
    load();
  };

  const totalContratado = itens.reduce((s, i) => s + num(i.valor_orcamento), 0);
  const totalMedido = itens.reduce((s, i) => s + num(i.valor_acumulado), 0);
  const sinal = adiantamento;
  const liquido = totalMedido - sinal;

  const boletim = () => {
    if (!obraId) return;
    let txt = 'BOLETIM DE MEDIÇÃO — ' + (obras.find(o => o.id === obraId)?.nome || '') + '\n\n';
    itens.forEach(i => { txt += `${i.codigo_item} | ${i.descricao} | ${num(i.qtd_acumulada)}/${num(i.qtd_contratada)} ${i.unidade} | ${brl(num(i.valor_acumulado))}\n`; });
    txt += `\nTotal medido: ${brl(totalMedido)}\n(-) Adiantamento recebido (caixa): ${brl(sinal)}\nTotal líquido a receber: ${brl(liquido)}\n`;
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'boletim_medicao.txt'; a.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-bold">Medição de Obra</h1>
        <Button size="sm" variant="outline" onClick={boletim} disabled={!itens.length}>
          <Download className="w-4 h-4 mr-1" /> Baixar boletim
        </Button>
      </div>
      <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
        Cada item aprovado no PreciCalc vira item de medição (descrição, quantidade e valor). Lance o executado no período; o app acumula e gera o boletim com desconto de sinal de 15%.
      </div>
      <div className="grid md:grid-cols-2 gap-2">
        <select className="border rounded p-2" value={obraId} onChange={(e) => setObraId(e.target.value)}>
          <option value="">Selecione a obra</option>
          {obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </select>
        <Button onClick={importar} disabled={!obraId}><ClipboardList className="w-4 h-4 mr-1" /> Importar itens aprovados</Button>
      </div>
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}

      {obraId && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card><CardContent className="p-4"><div className="text-xl font-bold">{brl(totalContratado)}</div><div className="text-xs text-muted-foreground">Contratado</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xl font-bold text-emerald-600">{brl(totalMedido)}</div><div className="text-xs text-muted-foreground">Medido acumulado</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xl font-bold text-amber-600">{brl(sinal)}</div><div className="text-xs text-muted-foreground">Adiantamento recebido (caixa)</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xl font-bold">{brl(liquido)}</div><div className="text-xs text-muted-foreground">Líquido</div></CardContent></Card>
          </div>

          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Ruler className="w-4 h-4" /> Itens de medição</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2 flex-wrap">
                <Input placeholder="Código" value={novo.codigo} onChange={(e) => setNovo({ ...novo, codigo: e.target.value })} className="w-28" />
                <Input placeholder="Descrição" value={novo.descricao} onChange={(e) => setNovo({ ...novo, descricao: e.target.value })} className="max-w-xs" />
                <Input placeholder="Frente" value={novo.frente} onChange={(e) => setNovo({ ...novo, frente: e.target.value })} className="w-20" />
                <Input placeholder="Un." value={novo.unidade} onChange={(e) => setNovo({ ...novo, unidade: e.target.value })} className="w-16" />
                <Input type="number" placeholder="Qtd" value={novo.qtd} onChange={(e) => setNovo({ ...novo, qtd: e.target.value })} className="w-20" />
                <Input type="number" placeholder="R$ unit." value={novo.valor} onChange={(e) => setNovo({ ...novo, valor: e.target.value })} className="w-28" />
                <Button onClick={addItem}><Plus className="w-4 h-4 mr-1" /> Adicionar</Button>
              </div>
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left"><th className="py-2">Item</th><th>Contratado</th><th>Acumulado</th><th>Medido</th><th>Lançar</th><th></th></tr></thead>
                <tbody>{itens.map((i) => {
                  const l = lanc[i.id] || { qtd: '', obs: '', data: new Date().toISOString().slice(0, 10) };
                  return (
                    <tr key={i.id} className="border-b">
                      <td className="py-2 pr-2"><div className="font-medium">{i.descricao}</div><div className="text-xs text-muted-foreground">{i.codigo_item} · {i.frente}</div></td>
                      <td>{num(i.qtd_contratada)} {i.unidade}<div className="text-xs text-muted-foreground">{brl(num(i.valor_orcamento))}</div></td>
                      <td>{num(i.qtd_acumulada)} {i.unidade}<div className="text-xs text-muted-foreground">{brl(num(i.valor_acumulado))}</div></td>
                      <td className={i.status === 'concluido' ? 'text-emerald-600' : ''}>{i.status}</td>
                      <td>
                        <div className="flex gap-1 items-center">
                          <Input type="date" className="h-8 w-32" value={l.data} onChange={(e) => setLanc({ ...lanc, [i.id]: { ...l, data: e.target.value } })} />
                          <Input type="number" placeholder="Qtd período" className="h-8 w-24" value={l.qtd} onChange={(e) => setLanc({ ...lanc, [i.id]: { ...l, qtd: e.target.value } })} />
                          <Button size="sm" onClick={() => registrar(i)}>Lançar</Button>
                        </div>
                      </td>
                      <td><button onClick={() => MedicoesService.remove(i.id).then(load)} className="text-destructive"><Trash2 className="w-4 h-4" /></button></td>
                    </tr>
                  );
                })}</tbody>
              </table>
              {itens.length === 0 && <p className="text-sm text-muted-foreground">Nenhum item. Importe os itens aprovados ou adicione manualmente.</p>}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}