import { useState } from 'react';
import {
  ArrowDownUp,
  Clock,
  Copy,
  Download,
  Film,
  FolderOpen,
  HardDrive,
  Heart,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Play,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  GalleryPermissionStatus,
  OrganizationFilter,
  SessionHistoryItem,
  SortBy,
  SortOrder,
  UserProfile,
} from '../types/swipe';
import { supportsDirectoryPicker } from '../utils/fileLoader';
import { formatBytes, formatSessionDate, getGreeting } from '../utils/format';
import { usePwaInstall } from '../hooks/usePwaInstall';

interface DashboardScreenProps {
  metrics: {
    photoCount: number;
    videoCount: number;
    totalUsedBytes: number;
    potentiallyReclaimableBytes: number;
    reclaimableCount: number;
    keptCount: number;
    markedCount: number;
    markedBytes: number;
    filterCounts: Record<OrganizationFilter, number>;
  };
  filteredCount: number;
  isAnalyzing: boolean;
  analyzePercent: number;
  folderInfo: { name: string; hasWriteAccess: boolean } | null;
  permissionStatus: GalleryPermissionStatus;
  userProfile: UserProfile | null;
  filter: OrganizationFilter;
  sortBy: SortBy;
  sortOrder: SortOrder;
  history: SessionHistoryItem[];
  onFilterChange: (f: OrganizationFilter) => void;
  onSortByChange: (s: SortBy) => void;
  onSortOrderToggle: () => void;
  onOpenPermissions: () => void;
  onOpenAdmin: () => void;
  onSignOut: () => void;
  onConnectFolder: () => void;
  onImportFiles: (files: FileList, replace: boolean) => void;
  onStartOrganization: () => void;
  onSelectAllFiltered: () => void;
  onSelectReclaimable: () => void;
  onOpenReview: () => void;
}

const FILTER_OPTIONS: Array<{
  id: OrganizationFilter;
  label: string;
  icon: typeof ImageIcon;
}> = [
  { id: 'all', label: 'Todas as fotos', icon: ImageIcon },
  { id: 'old', label: 'Fotos antigas', icon: Clock },
  { id: 'screenshots', label: 'Capturas de tela', icon: Smartphone },
  { id: 'duplicates', label: 'Duplicadas', icon: Copy },
  { id: 'similar', label: 'Semelhantes', icon: Layers },
  { id: 'videos', label: 'Vídeos', icon: Film },
  { id: 'large', label: 'Arquivos grandes', icon: HardDrive },
];

export function DashboardScreen({
  metrics,
  filteredCount,
  isAnalyzing,
  analyzePercent,
  folderInfo,
  permissionStatus,
  userProfile,
  filter,
  sortBy,
  sortOrder,
  history,
  onFilterChange,
  onSortByChange,
  onSortOrderToggle,
  onOpenPermissions,
  onOpenAdmin,
  onSignOut,
  onConnectFolder,
  onImportFiles,
  onStartOrganization,
  onSelectAllFiltered,
  onSelectReclaimable,
  onOpenReview,
}: DashboardScreenProps) {
  const [dragOver, setDragOver] = useState(false);
  const canPickFolder = supportsDirectoryPicker();
  const hasMedia = metrics.photoCount + metrics.videoCount > 0;
  const { canInstall, showIosTip, dismissIosTip, triggerInstall } = usePwaInstall();

  return (
    <div
      className="relative min-h-screen overflow-hidden bg-[#0B0D14] text-white"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onImportFiles(e.dataTransfer.files, !hasMedia);
        }
      }}
    >
      {/* Subtle Ambient Gradients */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-[#8B5CF6]/18 blur-[130px]" />
      <div className="pointer-events-none absolute -right-24 top-40 h-[360px] w-[360px] rounded-full bg-[#6366F1]/15 blur-[130px]" />

      <div className="relative mx-auto max-w-4xl space-y-6 px-4 pb-16 pt-6">
        {/* Top Brand Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#6366F1] shadow-glowPurple">
              <Sparkles className="h-6 w-6 text-white" />
            </div>
            <div>
              <span className="block text-base font-black tracking-[0.14em] text-white">
                SWIPE GALLERY
              </span>
              <p className="text-xs font-medium text-white/60">
                {getGreeting()}
                {userProfile?.fullName ? `, ${userProfile.fullName}` : ''}! Organize sua galeria deslizando.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenPermissions}
              className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-bold backdrop-blur-xl transition ${
                permissionStatus === 'granted-readwrite' || permissionStatus === 'granted-readonly'
                  ? 'border-[#22C55E]/35 bg-[#22C55E]/10 text-[#22C55E] hover:bg-[#22C55E]/20'
                  : permissionStatus === 'denied'
                  ? 'border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444] hover:bg-[#EF4444]/25'
                  : 'border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-white hover:bg-[#8B5CF6]'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {permissionStatus === 'granted-readwrite'
                  ? 'Permissão: Leitura e exclusão'
                  : permissionStatus === 'granted-readonly'
                  ? 'Permissão: Somente leitura'
                  : permissionStatus === 'denied'
                  ? 'Permissão negada • Solicitar'
                  : 'Solicitar permissão'}
              </span>
            </button>

            {canInstall && (
              <button
                type="button"
                onClick={triggerInstall}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#6366F1]/40 bg-[#6366F1]/15 px-3.5 py-2.5 text-xs font-bold text-white backdrop-blur-xl transition hover:bg-[#6366F1]"
              >
                <Download className="h-4 w-4" />
                <span>Instalar App</span>
              </button>
            )}

            {userProfile?.role === 'admin' && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#8B5CF6]/50 bg-[#8B5CF6]/20 px-3.5 py-2.5 text-xs font-bold text-white backdrop-blur-xl transition hover:bg-[#8B5CF6]"
              >
                <Shield className="h-4 w-4 text-[#8B5CF6]" />
                <span>Painel Admin</span>
              </button>
            )}

            {userProfile && (
              <button
                type="button"
                onClick={onSignOut}
                title="Sair da conta"
                className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-[#171A24] px-3 py-2.5 text-xs font-bold text-white/75 transition hover:border-[#EF4444]/40 hover:text-[#EF4444]"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            )}

            {metrics.markedCount > 0 && (
              <button
                type="button"
                onClick={onOpenReview}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/15 px-4 py-2.5 text-xs font-bold text-[#EF4444] backdrop-blur-xl transition hover:bg-[#EF4444] hover:text-white"
              >
                <Trash2 className="h-4 w-4" />
                <span>Revisar exclusões ({metrics.markedCount})</span>
              </button>
            )}
          </div>
        </header>

        {showIosTip && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#6366F1]/40 bg-[#171A24]/95 px-4 py-3 text-xs text-white/85 animate-fade-in">
            <span>
              No iPhone (Safari): toque em <strong>Compartilhar (↑)</strong> e depois em{' '}
              <strong>Adicionar à Tela de Início</strong>.
            </span>
            <button
              type="button"
              onClick={dismissIosTip}
              className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white"
            >
              OK
            </button>
          </div>
        )}

        {/* Local Privacy-First Media Connection Card */}
        <section
          className={`rounded-3xl border p-5 backdrop-blur-xl transition ${
            dragOver
              ? 'border-[#8B5CF6] bg-[#8B5CF6]/15'
              : 'border-white/10 bg-[#171A24]/90'
          }`}
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#22C55E]/15 px-2.5 py-1 text-[11px] font-bold text-[#22C55E]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Processamento 100% local e privado</span>
              </div>
              <h2 className="text-base font-extrabold text-white">
                {hasMedia
                  ? folderInfo
                    ? `Pasta conectada: ${folderInfo.name}`
                    : `${metrics.photoCount + metrics.videoCount} mídias carregadas localmente`
                  : 'Conecte suas fotos e vídeos reais'}
              </h2>
              <p className="text-xs text-white/60">
                {hasMedia
                  ? folderInfo?.hasWriteAccess
                    ? 'Acesso local com permissão para remoção mediante confirmação.'
                    : 'Qualidade original preservada. Arquivos carregados apenas no navegador.'
                  : 'Selecione uma pasta do dispositivo ou arraste fotos e vídeos aqui para começar — nenhuma mídia sai do seu aparelho.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {canPickFolder && (
                <button
                  type="button"
                  onClick={onConnectFolder}
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#8B5CF6] disabled:opacity-50"
                >
                  <FolderOpen className="h-4 w-4" />
                  <span>{hasMedia ? 'Trocar pasta' : 'Selecionar pasta'}</span>
                </button>
              )}

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/15">
                <Upload className="h-4 w-4 text-[#6366F1]" />
                <span>{hasMedia ? 'Adicionar mídias' : 'Selecionar fotos/vídeos'}</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      onImportFiles(e.target.files, false);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>
          </div>

          {isAnalyzing && (
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-2 text-[#8B5CF6]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Analisando duplicatas, semelhança e metadados locais...
                </span>
                <span>{analyzePercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] transition-all duration-200"
                  style={{ width: `${analyzePercent}%` }}
                />
              </div>
            </div>
          )}
        </section>

        {/* Primary Metrics Grid */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-3xl border border-white/10 bg-[#171A24] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white/60">Fotos</span>
              <ImageIcon className="h-4 w-4 text-[#8B5CF6]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-white">{metrics.photoCount}</p>
            <p className="mt-0.5 text-[11px] text-white/45">Total carregado</p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#171A24] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white/60">Vídeos</span>
              <Film className="h-4 w-4 text-[#6366F1]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-white">{metrics.videoCount}</p>
            <p className="mt-0.5 text-[11px] text-white/45">Total carregado</p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#171A24] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white/60">Espaço usado</span>
              <HardDrive className="h-4 w-4 text-white/75" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-white">
              {formatBytes(metrics.totalUsedBytes)}
            </p>
            <p className="mt-0.5 text-[11px] text-white/45">Galeria atual</p>
          </div>

          <div className="rounded-3xl border border-[#22C55E]/25 bg-[#171A24] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#22C55E]">Recuperável</span>
              <Sparkles className="h-4 w-4 text-[#22C55E]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#22C55E]">
              {formatBytes(metrics.potentiallyReclaimableBytes)}
            </p>
            <p className="mt-0.5 text-[11px] text-white/50">Potencial de limpeza</p>
          </div>
        </section>

        {/* Session Decisions Stats */}
        <section className="grid grid-cols-2 gap-3">
          <div className="flex items-center justify-between rounded-2xl border border-[#22C55E]/20 bg-[#22C55E]/10 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Heart className="h-5 w-5 text-[#22C55E]" />
              <div>
                <p className="text-xs font-semibold text-white/75">Fotos mantidas</p>
                <p className="text-lg font-extrabold text-white">{metrics.keptCount}</p>
              </div>
            </div>
            <span className="rounded-full bg-[#22C55E]/20 px-2.5 py-1 text-[11px] font-bold text-[#22C55E]">
              Sessão atual
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenReview}
            className="flex items-center justify-between rounded-2xl border border-[#EF4444]/20 bg-[#EF4444]/10 px-4 py-3 text-left transition hover:border-[#EF4444]/50"
          >
            <div className="flex items-center gap-2.5">
              <Trash2 className="h-5 w-5 text-[#EF4444]" />
              <div>
                <p className="text-xs font-semibold text-white/75">Para exclusão</p>
                <p className="text-lg font-extrabold text-white">{metrics.markedCount}</p>
              </div>
            </div>
            <span className="rounded-full bg-[#EF4444]/20 px-2.5 py-1 text-[11px] font-bold text-[#EF4444]">
              {formatBytes(metrics.markedBytes)}
            </span>
          </button>
        </section>

        {/* Filters & Sorting Before Organization */}
        <section className="rounded-3xl border border-white/10 bg-[#171A24] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-white">Filtros de organização</h3>
              <p className="text-xs text-white/55">
                Escolha o recorte e a ordenação antes de deslizar
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={sortBy}
                onChange={(e) => onSortByChange(e.target.value as SortBy)}
                aria-label="Ordenar por"
                className="rounded-xl border border-white/10 bg-[#0B0D14] px-3 py-2 text-xs font-bold text-white outline-none focus:border-[#8B5CF6]"
              >
                <option value="date">Data</option>
                <option value="size">Tamanho</option>
                <option value="type">Tipo de arquivo</option>
              </select>

              <button
                type="button"
                onClick={onSortOrderToggle}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0B0D14] px-3 py-2 text-xs font-bold text-white transition hover:border-[#8B5CF6]"
              >
                <ArrowDownUp className="h-3.5 w-3.5 text-[#8B5CF6]" />
                <span>{sortOrder === 'desc' ? 'Decrescente' : 'Crescente'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {FILTER_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = filter === opt.id;
              const count = metrics.filterCounts[opt.id];
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onFilterChange(opt.id)}
                  className={`inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white shadow-glowPurple'
                      : 'border border-white/10 bg-[#0B0D14]/70 text-white/75 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-white/10 text-white/60'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Primary CTA */}
          <button
            type="button"
            onClick={onStartOrganization}
            disabled={!hasMedia || filteredCount === 0 || isAnalyzing}
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] px-6 py-4 text-sm font-black tracking-wide text-white shadow-glowPurple transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>
              COMEÇAR ORGANIZAÇÃO {filteredCount > 0 ? `(${filteredCount})` : ''}
            </span>
          </button>

          {hasMedia && (filteredCount > 0 || metrics.reclaimableCount > 0) && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {filteredCount > 0 && (
                <button
                  type="button"
                  onClick={onSelectAllFiltered}
                  disabled={isAnalyzing}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#0B0D14]/80 px-4 py-3 text-xs font-bold text-white/85 transition hover:border-[#EF4444]/40 hover:text-[#EF4444]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Selecionar todas deste filtro ({filteredCount})</span>
                </button>
              )}

              {metrics.reclaimableCount > 0 && (
                <button
                  type="button"
                  onClick={onSelectReclaimable}
                  disabled={isAnalyzing}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-[#22C55E]/30 bg-[#22C55E]/10 px-4 py-3 text-xs font-bold text-[#22C55E] transition hover:bg-[#22C55E] hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Marcar sugeridas pela IA ({metrics.reclaimableCount})</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Session History */}
        <section className="rounded-3xl border border-white/10 bg-[#171A24] p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-white">Histórico das últimas sessões</h3>
            <span className="text-[11px] font-semibold text-white/45">
              {history.length} {history.length === 1 ? 'registro' : 'registros'}
            </span>
          </div>

          {history.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-white/5 bg-[#0B0D14]/60 px-4 py-5 text-center text-xs text-white/50">
              Nenhuma sessão registrada ainda. Conecte suas mídias e organize sua primeira fila!
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {history.slice(0, 6).map((sess) => (
                <div
                  key={sess.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/5 bg-[#0B0D14]/70 px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-white">{sess.filterLabel}</p>
                    <p className="text-[11px] text-white/50">
                      {formatSessionDate(sess.endedAt)} • {sess.reviewedCount} analisadas
                    </p>
                  </div>
                  <div className="flex items-center gap-3 font-bold">
                    <span className="text-[#22C55E]">{sess.keptCount} mantidas</span>
                    <span className="text-[#EF4444]">
                      {sess.deletedCount > 0
                        ? `${sess.deletedCount} excluídas`
                        : `${sess.markedDeleteCount} marcadas`}
                    </span>
                    {sess.freedBytes > 0 && (
                      <span className="rounded-full bg-[#22C55E]/15 px-2.5 py-0.5 text-[11px] text-[#22C55E]">
                        -{formatBytes(sess.freedBytes)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Footer com botão discreto "Painel administrativo" */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-white/45">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#8B5CF6]" />
            <span className="font-bold tracking-wider text-white/75">SWIPE GALLERY</span>
            <span>• Privacidade local</span>
          </div>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#171A24]/90 px-3.5 py-2 text-xs font-semibold text-white/75 transition hover:border-[#8B5CF6]/50 hover:text-white"
          >
            <Lock className="h-3.5 w-3.5 text-white/60" />
            <span>Painel administrativo</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
