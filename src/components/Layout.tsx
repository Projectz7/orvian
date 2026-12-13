import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  Home, BarChart3, Presentation, CalendarDays, Image, PlusCircle, BookOpen, CheckSquare,
  Building2, Settings, FileDown, Cog, Menu, X, Wallet, PiggyBank, MoreHorizontal, Eye, Zap, Ruler,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { EmpresaService } from "@/lib/orvianService";

type Item = { to: string; label: string; icon: any; short: string };

// AÇÕES PRINCIPAIS — viram os 5 botões do rodapé no celular
const principal: Item[] = [
  { to: "/lancamento", label: "Lançar Atividade", icon: PlusCircle, short: "Lançar" },
  { to: "/controle", label: "Controle de Execução", icon: CheckSquare, short: "Controle" },
  { to: "/apresentacao", label: "Apresentação", icon: Presentation, short: "Apres." },
  { to: "/relatorios", label: "Relatórios", icon: FileDown, short: "Relat." },
  { to: "/configuracoes", label: "Configurações", icon: Cog, short: "Config." },
];

// VISUALIZAÇÃO / CONSULTA — cor diferente, agrupados, abertos pelo menu
const visualizacao: Item[] = [
  { to: "/", label: "Início", icon: Home, short: "Início" },
  { to: "/dashboard", label: "Dashboard", icon: BarChart3, short: "Dash" },
  { to: "/historico", label: "Histórico", icon: Image, short: "Hist." },
  { to: "/planejamento", label: "Planejamento", icon: CalendarDays, short: "Plano" },
  { to: "/diario", label: "Diário de Obras", icon: BookOpen, short: "Diário" },
  { to: "/obras", label: "Obras e Serviços", icon: Building2, short: "Obras" },
  { to: "/cadastros", label: "Serviços da Obra", icon: Settings, short: "Serviços" },
  { to: "/custos", label: "Custos do Projeto", icon: Wallet, short: "Custos" },
  { to: "/provisionamento", label: "Provisionamento", icon: PiggyBank, short: "Prov." },
  { to: "/medicao", label: "Medição de Obra", icon: Ruler, short: "Medição" },
];

function Brand() {
  const { empresaId } = useAuth();
  const [empresa, setEmpresa] = useState<any>(null);
  useEffect(() => { EmpresaService.get(empresaId).then(setEmpresa); }, [empresaId]);
  return (
    <div className="flex items-center gap-2 min-w-0">
      {empresa?.logo_url ? (
        <img src={empresa.logo_url} alt="Logo" className="h-9 w-9 rounded-lg object-contain bg-white shrink-0" />
      ) : (
        <div className="h-9 w-9 rounded-lg bg-emerald-500 shrink-0" />
      )}
      <div className="min-w-0">
        <div className="font-bold leading-tight truncate">{empresa?.nome || 'Sistema'}</div>
        <div className="text-[10px] opacity-60 truncate">{empresa?.subtitle || 'Gestão de Obras'}</div>
      </div>
    </div>
  );
}

export default function Layout() {
  const loc = useLocation();
  const [open, setOpen] = useState(false);

  const NavItem = ({ m, onClick, kind }: { m: Item; onClick?: () => void; kind: "principal" | "visualizacao" }) => {
    const Icon = m.icon;
    const active = loc.pathname === m.to;
    const cor = kind === "principal"
      ? (active ? "bg-emerald-500/20 text-emerald-300" : "hover:bg-emerald-500/10 text-slate-100")
      : (active ? "bg-sky-500/20 text-sky-300" : "hover:bg-sky-500/10 text-slate-300");
    return (
      <Link to={m.to} onClick={onClick} className={`flex items-center gap-2 px-3 py-2 rounded text-sm ${cor}`}>
        <Icon className="w-4 h-4 shrink-0" /> <span>{m.label}</span>
      </Link>
    );
  };

  const viewAtivo = visualizacao.some((m) => m.to === loc.pathname);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 md:flex-row">
      {/* Topbar mobile */}
      <header className="md:hidden sticky top-0 z-30 bg-slate-900 text-white flex items-center justify-between px-3 py-2">
        <Brand />
        <button onClick={() => setOpen(!open)} aria-label="Menu" className="p-2 flex items-center gap-1">
          {viewAtivo && <Eye className="w-4 h-4 text-sky-400" />}
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Sidebar desktop */}
      <aside className="hidden md:flex md:flex-col w-60 shrink-0 bg-slate-900 text-white p-4">
        <div className="mb-6"><Brand /></div>
        <nav className="space-y-1 flex-1">
          <div className="flex items-center gap-2 px-3 py-1 text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">
            <Zap className="w-3 h-3" /> Ações
          </div>
          {principal.map((m) => <NavItem key={m.to} m={m} kind="principal" />)}
          <div className="flex items-center gap-2 px-3 py-1 mt-4 text-[10px] uppercase tracking-wider text-sky-400 font-semibold border-t border-slate-700 pt-4">
            <Eye className="w-3 h-3" /> Visualização
          </div>
          {visualizacao.map((m) => <NavItem key={m.to} m={m} kind="visualizacao" />)}
        </nav>
      </aside>

      {/* Drawer mobile — visualização */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <nav className="absolute left-0 top-0 h-full w-72 bg-slate-900 text-white p-4 pt-14 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-3 py-1 text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">
              <Zap className="w-3 h-3" /> Ações
            </div>
            {principal.map((m) => <NavItem key={m.to} m={m} kind="principal" onClick={() => setOpen(false)} />)}
            <div className="flex items-center gap-2 px-3 py-1 mt-4 text-[10px] uppercase tracking-wider text-sky-400 font-semibold border-t border-slate-700 pt-4">
              <Eye className="w-3 h-3" /> Visualização
            </div>
            {visualizacao.map((m) => <NavItem key={m.to} m={m} kind="visualizacao" onClick={() => setOpen(false)} />)}
          </nav>
        </div>
      )}

      <main className="flex-1 p-3 md:p-6 pb-20 md:pb-6">
        <Outlet />
      </main>

      {/* Rodapé mobile — exatamente os 5 botões principais */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-slate-900 text-white flex justify-around py-1.5 border-t border-slate-700">
        {principal.map((m) => {
          const Icon = m.icon;
          const active = loc.pathname === m.to;
          return (
            <Link key={m.to} to={m.to} className={`flex flex-col items-center gap-0.5 px-1 py-1 text-[10px] flex-1 ${active ? "text-emerald-400" : "text-slate-300"}`}>
              <Icon className="w-5 h-5" />
              <span>{m.short}</span>
            </Link>
          );
        })}
        <button onClick={() => setOpen(true)} className={`flex flex-col items-center gap-0.5 px-1 py-1 text-[10px] flex-1 ${viewAtivo ? "text-sky-400" : "text-slate-300"}`}>
          <MoreHorizontal className="w-5 h-5" />
          <span>Mais</span>
        </button>
      </nav>
    </div>
  );
}
