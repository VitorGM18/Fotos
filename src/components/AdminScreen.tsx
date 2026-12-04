import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Download,
  HardDrive,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  adminRemoveUserWithToken,
  adminSetUserRoleWithToken,
  fetchAdminOverviewByToken,
  updateAdminPinWithToken,
} from '../services/authService';
import type { AdminOverview, AdminUserSummary, UserRole } from '../types/swipe';
import { formatBytes, formatDateTime, formatSessionDate } from '../utils/format';

interface AdminScreenProps {
  adminToken: string;
  currentUserId?: string;
  initialOverview?: AdminOverview | null;
  onExitAdmin: () => void;
}

const INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000; // 5 min
const HIDDEN_TAB_TIMEOUT_MS = 2 * 60 * 1000; // 2 min

export function AdminScreen({
  adminToken,
  currentUserId,
  initialOverview = null,
  onExitAdmin,
}: AdminScreenProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(initialOverview);
  const [loading, setLoading] = useState(!initialOverview);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  // Change PIN modal state
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Confirm delete user state
  const [userToRemove, setUserToRemove] = useState<AdminUserSummary | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Auto-logout by inactivity or prolonged hidden tab
  const hiddenAtRef = useRef<number | null>(null);
  useEffect(() => {
    let inactivityTimer = window.setTimeout(onExitAdmin, INACTIVITY_TIMEOUT_MS);

    const resetTimer = () => {
      window.clearTimeout(inactivityTimer);
      inactivityTimer = window.setTimeout(onExitAdmin, INACTIVITY_TIMEOUT_MS);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
      } else if (hiddenAtRef.current) {
        const elapsed = Date.now() - hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (elapsed >= HIDDEN_TAB_TIMEOUT_MS) {
          onExitAdmin();
        }
      }
    };

    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    for (const ev of events) window.addEventListener(ev, resetTimer, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearTimeout(inactivityTimer);
      for (const ev of events) window.removeEventListener(ev, resetTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [onExitAdmin]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAdminOverviewByToken(adminToken);
    if (res.error || !res.data) {
      if (res.error?.toLowerCase().includes('expirada')) {
        onExitAdmin();
        return;
      }
      setErrorMsg(res.error ?? 'Não foi possível carregar os dados de administrador.');
    } else {
      setOverview(res.data);
    }
    setLoading(false);
  }, [adminToken, onExitAdmin]);

  useEffect(() => {
    if (!initialOverview) {
      void loadData();
    }
  }, [initialOverview, loadData]);

  const filteredUsers = useMemo(() => {
    if (!overview) return [];
    const q = search.trim().toLowerCase();
    return overview.users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });
  }, [overview, search, roleFilter]);

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const cleanNew = newPin.trim();
    if (!currentPinInput.trim()) {
      setPinError('Informe o PIN atual.');
      return;
    }
    if (cleanNew.length < 6) {
      setPinError('O novo PIN deve ter pelo menos 6 dígitos/caracteres.');
      return;
    }
    if (cleanNew !== confirmPin.trim()) {
      setPinError('Os dois PINs não coincidem.');
      return;
    }
    setPinSaving(true);
    try {
      const res = await updateAdminPinWithToken(adminToken, currentPinInput.trim(), cleanNew);
      if (!res.ok) {
        setPinError(res.error ?? 'Erro ao alterar o PIN.');
        return;
      }
      setPinModalOpen(false);
      setCurrentPinInput('');
      setNewPin('');
      setConfirmPin('');
      setNotice('PIN do administrador alterado com sucesso!');
      window.setTimeout(() => setNotice(null), 4000);
    } finally {
      setPinSaving(false);
    }
  };

  const handleToggleRole = async (user: AdminUserSummary) => {
    const nextRole: UserRole = user.role === 'admin' ? 'user' : 'admin';
    setActionBusyId(user.userId);
    try {
      const res = await adminSetUserRoleWithToken(adminToken, user.userId, nextRole);
      if (res.ok) {
        setNotice(`${user.fullName} agora é ${nextRole === 'admin' ? 'Admin' : 'Usuário'}.`);
        window.setTimeout(() => setNotice(null), 3500);
        await loadData();
      } else {
        setErrorMsg(res.error ?? 'Erro ao atualizar cargo.');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfirmRemoveUser = async () => {
    if (!userToRemove) return;
    setActionBusyId(userToRemove.userId);
    try {
      const res = await adminRemoveUserWithToken(adminToken, userToRemove.userId);
      if (res.ok) {
        setNotice(`Acesso de ${userToRemove.email} removido.`);
        window.setTimeout(() => setNotice(null), 3500);
        setUserToRemove(null);
        await loadData();
      } else {
        setErrorMsg(res.error ?? 'Erro ao remover usuário.');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleExportCsv = () => {
    if (!overview) return;
    const header = 'Nome,Email,Cargo,Cadastro,UltimoAcesso,Sessoes,EspacoLiberadoBytes';
    const rows = filteredUsers.map((u) =>
      [
        `"${u.fullName.replace(/"/g, '""')}"`,
        `"${u.email}"`,
        u.role,
        u.createdAt,
        u.lastSeenAt,
        u.sessionsCount,
        u.totalFreedBytes,
      ].join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swipe-gallery-usuarios-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative min-h-screen bg-[#0B0D14] text-white">
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#8B5CF6]/15 blur-[130px]" />

      <div className="relative mx-auto max-w-4xl space-y-6 px-4 pb-16 pt-5 animate-fade-in">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold text-white">Painel do Administrador</h1>
              <span className="rounded-full bg-[#8B5CF6]/20 px-2.5 py-0.5 text-[10px] font-bold text-[#8B5CF6]">
                ADMIN
              </span>
            </div>
            <p className="text-xs text-white/60">
              Sessão temporária (expira por inatividade ou ao sair)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPinError(null);
                setPinModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-[#8B5CF6]"
            >
              <KeyRound className="h-4 w-4" />
              <span>Alterar PIN</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!overview || filteredUsers.length === 0}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-[#171A24] px-3.5 py-2.5 text-xs font-bold text-white transition hover:border-white/25 disabled:opacity-45"
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">Exportar CSV</span>
            </button>

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-[#171A24] px-3.5 py-2.5 text-xs font-bold text-white transition hover:border-[#8B5CF6]"
              aria-label="Atualizar"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/15 px-4 py-2.5 text-xs font-bold text-[#EF4444] transition hover:bg-[#EF4444] hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair do Admin</span>
            </button>
          </div>
        </header>

        {notice && (
          <div className="flex items-center gap-2 rounded-2xl border border-[#22C55E]/40 bg-[#22C55E]/10 px-4 py-3 text-xs font-bold text-[#22C55E] animate-fade-in">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs font-bold text-[#EF4444]">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="p-1">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading && !overview ? (
          <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 rounded-3xl border border-white/10 bg-[#171A24] p-10">
            <Loader2 className="h-8 w-8 animate-spin text-[#8B5CF6]" />
            <p className="text-xs font-semibold text-white/65">Carregando métricas de acesso...</p>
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
                    Gerencie permissões e acompanhe acessos em tempo real
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex rounded-xl border border-white/10 bg-[#0B0D14] p-0.5 text-[11px] font-bold">
                    {(['all', 'admin', 'user'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRoleFilter(r)}
                        className={`rounded-lg px-2.5 py-1.5 transition ${
                          roleFilter === r
                            ? 'bg-[#8B5CF6] text-white'
                            : 'text-white/60 hover:text-white'
                        }`}
                      >
                        {r === 'all' ? 'Todos' : r === 'admin' ? 'Admins' : 'Usuários'}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-56">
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
              </div>

              {filteredUsers.length === 0 ? (
                <p className="rounded-2xl border border-white/5 bg-[#0B0D14]/60 p-6 text-center text-xs text-white/50">
                  Nenhum usuário encontrado.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filteredUsers.map((u) => {
                    const isSelf = currentUserId === u.userId;
                    const busy = actionBusyId === u.userId;
                    return (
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
                            {isSelf && (
                              <span className="rounded-full bg-[#22C55E]/15 px-2 py-0.5 text-[10px] font-bold text-[#22C55E]">
                                Você
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[11px] text-white/55">{u.email}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-white/55">
                            <span>Cadastro: {formatDateTime(u.createdAt)}</span>
                            <span>
                              Último acesso:{' '}
                              <strong className="text-[#22C55E]">
                                {formatSessionDate(u.lastSeenAt)}
                              </strong>
                            </span>
                            <span>
                              Sessões: <strong className="text-white">{u.sessionsCount}</strong>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleRole(u)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#171A24] px-3 py-1.5 text-[11px] font-bold text-white/80 transition hover:border-[#8B5CF6] hover:text-white disabled:opacity-50"
                          >
                            <UserCheck className="h-3.5 w-3.5 text-[#8B5CF6]" />
                            <span>{u.role === 'admin' ? 'Tornar Usuário' : 'Tornar Admin'}</span>
                          </button>

                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setUserToRemove(u)}
                              className="inline-flex items-center justify-center rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-2 text-[#EF4444] transition hover:bg-[#EF4444] hover:text-white disabled:opacity-50"
                              title="Remover acesso do usuário"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : (
          <div className="rounded-3xl border border-white/10 bg-[#171A24] p-6 text-center">
            <Shield className="mx-auto h-10 w-10 text-white/30" />
            <p className="mt-2 text-xs text-white/60">Sem dados carregados.</p>
          </div>
        )}
      </div>

      {/* Modal: Alterar PIN */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D14]/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#171A24] p-6 text-white shadow-cardDark animate-pop-in">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#8B5CF6]/20 text-[#8B5CF6]">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold">Alterar PIN do Admin</h3>
                  <p className="text-xs text-white/60">Mínimo de 6 dígitos/caracteres</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="rounded-xl p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {pinError && (
              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#EF4444]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <form onSubmit={handleChangePin} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-white/75">PIN atual</label>
                <input
                  type="password"
                  required
                  value={currentPinInput}
                  onChange={(e) => setCurrentPinInput(e.target.value)}
                  placeholder="Digite o PIN atual"
                  className="w-full rounded-2xl border border-white/10 bg-[#0B0D14] px-4 py-3 text-sm text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-white/75">Novo PIN</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-2xl border border-white/10 bg-[#0B0D14] px-4 py-3 text-sm text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-white/75">Confirmar novo PIN</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="Repita o novo PIN"
                  className="w-full rounded-2xl border border-white/10 bg-[#0B0D14] px-4 py-3 text-sm text-white outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPinModalOpen(false)}
                  className="flex-1 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-bold text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={pinSaving}
                  className="flex-1 rounded-2xl bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] px-4 py-3 text-xs font-black text-white shadow-glowPurple"
                >
                  {pinSaving ? 'Salvando...' : 'Salvar PIN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirmar Remoção de Usuário */}
      {userToRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D14]/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#171A24] p-6 text-white shadow-cardDark animate-pop-in">
            <h3 className="text-base font-extrabold text-white">Remover usuário?</h3>
            <p className="mt-2 text-xs text-white/70">
              Tem certeza que deseja excluir o acesso de{' '}
              <strong className="text-white">{userToRemove.email}</strong>?
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setUserToRemove(null)}
                className="flex-1 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-bold text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoveUser}
                disabled={actionBusyId === userToRemove.userId}
                className="flex-1 rounded-2xl bg-[#EF4444] px-4 py-3 text-xs font-black text-white shadow-glowRed"
              >
                {actionBusyId === userToRemove.userId ? 'Removendo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
