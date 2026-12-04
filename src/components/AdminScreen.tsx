import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import { fetchAdminOverviewByPin } from '../services/authService';
import type { AdminOverview } from '../types/swipe';
import { formatBytes, formatDateTime, formatSessionDate } from '../utils/format';

interface AdminScreenProps {
  adminPin: string;
  initialOverview?: AdminOverview | null;
  onBack: () => void;
}

export function AdminScreen({ adminPin, initialOverview = null, onBack }: AdminScreenProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(initialOverview);
  const [loading, setLoading] = useState(!initialOverview);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAdminOverviewByPin(adminPin);
    if (res.error || !res.data) {
      setErrorMsg(res.error ?? 'Não foi possível carregar os dados de administrador.');
    } else {
      setOverview(res.data);
    }
    setLoading(false);
  }, [adminPin]);

  useEffect(() => {
    if (!initialOverview) {
      void loadData();
    }
  }, [initialOverview, loadData]);

  const filteredUsers = useMemo(() => {
    if (!overview) return [];
    const q = search.trim().toLowerCase();
    if (!q) return overview.users;
    return overview.users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [overview, search]);

  return (
    <div className="relative min-h-screen bg-[#0B0D14] text-white">
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#8B5CF6]/15 blur-[130px]" />

      <div className="relative mx-auto max-w-4xl space-y-6 px-4 pb-16 pt-5 animate-fade-in">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-[#171A24] text-white transition hover:border-white/25"
              aria-label="Voltar"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold text-white">Painel do Administrador</h1>
                <span className="rounded-full bg-[#8B5CF6]/20 px-2.5 py-0.5 text-[10px] font-bold text-[#8B5CF6]">
                  ADMIN
                </span>
              </div>
              <p className="text-xs text-white/60">
                Controle de usuários com acesso ao SWIPE GALLERY
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-[#171A24] px-4 py-2.5 text-xs font-bold text-white transition hover:border-[#8B5CF6]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </header>

        {loading && !overview ? (
          <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 rounded-3xl border border-white/10 bg-[#171A24] p-10">
            <Loader2 className="h-8 w-8 animate-spin text-[#8B5CF6]" />
            <p className="text-xs font-semibold text-white/65">Carregando métricas de acesso...</p>
          </div>
        ) : errorMsg ? (
          <div className="rounded-3xl border border-[#EF4444]/30 bg-[#171A24] p-6 text-center">
            <Shield className="mx-auto h-10 w-10 text-[#EF4444]" />
            <p className="mt-3 text-sm font-bold text-white">{errorMsg}</p>
            <p className="mt-1 text-xs text-white/60">
              Verifique se a migration SQL de perfis foi executada no Supabase e se sua conta tem role = &apos;admin&apos;.
            </p>
          </div>
        ) : overview ? (
          <>
            {/* KPIs */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-3xl border border-[#8B5CF6]/35 bg-[#171A24] p-4 shadow-glowPurple">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/70">Total de usuários</span>
                  <Users className="h-4 w-4 text-[#8B5CF6]" />
                </div>
                <p className="mt-2 text-3xl font-black text-white">{overview.totalUsers}</p>
                <p className="mt-0.5 text-[11px] text-white/50">
                  {overview.adminCount} {overview.adminCount === 1 ? 'admin' : 'admins'}
                </p>
              </div>

              <div className="rounded-3xl border border-white/10 bg-[#171A24] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/65">Ativos (24h)</span>
                  <Activity className="h-4 w-4 text-[#22C55E]" />
                </div>
                <p className="mt-2 text-3xl font-black text-[#22C55E]">{overview.activeLast24h}</p>
                <p className="mt-0.5 text-[11px] text-white/50">
                  {overview.activeLast7d} nos últimos 7 dias
                </p>
              </div>

              <div className="rounded-3xl border border-white/10 bg-[#171A24] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/65">Sessões totais</span>
                  <Activity className="h-4 w-4 text-[#6366F1]" />
                </div>
                <p className="mt-2 text-3xl font-black text-white">{overview.totalSessions}</p>
                <p className="mt-0.5 text-[11px] text-white/50">Organizações feitas</p>
              </div>

              <div className="rounded-3xl border border-white/10 bg-[#171A24] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/65">Espaço liberado</span>
                  <HardDrive className="h-4 w-4 text-[#22C55E]" />
                </div>
                <p className="mt-2 text-2xl font-black text-white">
                  {formatBytes(overview.totalFreedBytes)}
                </p>
                <p className="mt-0.5 text-[11px] text-white/50">Total contabilizado</p>
              </div>
            </section>

            {/* Users Table */}
            <section className="rounded-3xl border border-white/10 bg-[#171A24] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-white">
                    Pessoas com acesso ({filteredUsers.length})
                  </h2>
                  <p className="text-xs text-white/55">
                    Lista de contas cadastradas no SWIPE GALLERY
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar nome ou e-mail..."
                    className="w-full rounded-2xl border border-white/10 bg-[#0B0D14] py-2 pl-9 pr-3 text-xs text-white placeholder:text-white/35 outline-none focus:border-[#8B5CF6]"
                  />
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <p className="rounded-2xl border border-white/5 bg-[#0B0D14]/60 p-6 text-center text-xs text-white/50">
                  Nenhum usuário encontrado.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filteredUsers.map((u) => (
                    <div
                      key={u.userId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/5 bg-[#0B0D14]/75 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-bold text-white">{u.fullName}</p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              u.role === 'admin'
                                ? 'bg-[#8B5CF6]/20 text-[#8B5CF6]'
                                : 'bg-white/10 text-white/70'
                            }`}
                          >
                            {u.role === 'admin' ? 'Admin' : 'Usuário'}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-white/55">{u.email}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-white/60">
                        <span>
                          Cadastro: <strong className="text-white/85">{formatDateTime(u.createdAt)}</strong>
                        </span>
                        <span>
                          Último acesso:{' '}
                          <strong className="text-[#22C55E]">{formatSessionDate(u.lastSeenAt)}</strong>
                        </span>
                        <span>
                          Sessões: <strong className="text-white">{u.sessionsCount}</strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
