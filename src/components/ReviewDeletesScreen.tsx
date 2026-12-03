import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Info,
  Play,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { AnalyzedMedia } from '../types/swipe';
import { formatBytes, formatDateTime, formatDuration } from '../utils/format';

interface ReviewDeletesScreenProps {
  markedItems: AnalyzedMedia[];
  hasFolderWriteAccess: boolean;
  onToggleItem: (id: string) => void;
  onCancelSelection: () => void;
  onConfirmDelete: (ids: string[]) => Promise<void>;
  onBack: () => void;
}

export function ReviewDeletesScreen({
  markedItems,
  hasFolderWriteAccess,
  onToggleItem,
  onCancelSelection,
  onConfirmDelete,
  onBack,
}: ReviewDeletesScreenProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const totalBytes = markedItems.reduce((s, i) => s + i.sizeBytes, 0);

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onConfirmDelete(markedItems.map((i) => i.id));
      setConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#0B0D14] text-white">
      <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#EF4444]/10 blur-[120px]" />

      <div className="relative mx-auto max-w-4xl space-y-5 px-4 pb-28 pt-5 animate-fade-in">
        {/* Top Bar */}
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
              <h1 className="text-lg font-extrabold text-white">Revisar exclusões</h1>
              <p className="text-xs text-white/60">
                {markedItems.length}{' '}
                {markedItems.length === 1 ? 'arquivo marcado' : 'arquivos marcados'} •{' '}
                <strong className="text-[#EF4444]">{formatBytes(totalBytes)}</strong>
              </p>
            </div>
          </div>

          {markedItems.length > 0 && (
            <button
              type="button"
              onClick={onCancelSelection}
              className="rounded-2xl border border-white/10 bg-[#171A24] px-4 py-2.5 text-xs font-bold text-white/80 transition hover:bg-white/10 hover:text-white"
            >
              Cancelar seleção
            </button>
          )}
        </header>

        {/* Honest Platform Notice */}
        <div className="flex items-start gap-3 rounded-2xl border border-[#6366F1]/25 bg-[#171A24]/90 p-4 text-xs text-white/75">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#6366F1]" />
          <p>
            {hasFolderWriteAccess
              ? 'Pasta local conectada com permissão de escrita. Ao confirmar, apenas os arquivos listados abaixo serão removidos da pasta selecionada (respeitando as confirmações do navegador/sistema).'
              : 'Na versão web, arquivos importados manualmente são removidos apenas desta lista de sessão — o navegador não exclui diretamente da galeria nativa do celular sem uma integração compatível (disponível no app nativo Android/iOS com Expo Media Library).'}
          </p>
        </div>

        {/* Empty State */}
        {markedItems.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-[#171A24] p-10 text-center">
            <Trash2 className="mx-auto h-10 w-10 text-white/25" />
            <h2 className="mt-3 text-base font-bold text-white">Nenhum arquivo para excluir</h2>
            <p className="mt-1 text-xs text-white/55">
              Deslize fotos para a esquerda durante a organização para marcá-las aqui.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-5 rounded-2xl bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] px-5 py-3 text-xs font-bold text-white"
            >
              Voltar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {markedItems.map((item) => (
              <div
                key={item.id}
                onClick={() => onToggleItem(item.id)}
                className="group relative cursor-pointer overflow-hidden rounded-2xl border border-[#EF4444]/40 bg-[#171A24] transition hover:border-[#EF4444]"
              >
                <div className="relative aspect-square w-full bg-black">
                  {item.kind === 'video' ? (
                    <>
                      <video
                        src={item.objectUrl}
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold">
                        <Play className="h-2.5 w-2.5 fill-current" />
                        {formatDuration(item.durationSeconds)}
                      </span>
                    </>
                  ) : (
                    <img
                      src={item.objectUrl}
                      alt={item.name}
                      className="h-full w-full object-cover transition group-hover:scale-105"
                    />
                  )}

                  <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#EF4444] text-white shadow">
                    <Check className="h-4 w-4" />
                  </span>

                  <span className="absolute bottom-2 right-2 rounded-lg bg-[#0B0D14]/85 px-2 py-0.5 text-[10px] font-bold text-white">
                    {formatBytes(item.sizeBytes)}
                  </span>
                </div>

                <div className="p-2.5">
                  <p className="truncate text-xs font-bold text-white">{item.name}</p>
                  <p className="text-[11px] text-white/50">
                    {formatDateTime(item.createdAt)} • Clique para desmarcar
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Sticky Confirm Bar */}
      {markedItems.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#171A24]/95 px-4 py-4 backdrop-blur-xl">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
            <div>
              <p className="text-xs text-white/60">Espaço total a liberar</p>
              <p className="text-lg font-extrabold text-[#22C55E]">{formatBytes(totalBytes)}</p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#EF4444] px-6 py-3.5 text-xs font-black tracking-wide text-white shadow-glowRed transition hover:bg-red-500"
            >
              <Trash2 className="h-4 w-4" />
              <span>Confirmar exclusão ({markedItems.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Mandatory Final Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D14]/80 p-4 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#171A24] p-6 shadow-cardDark animate-pop-in">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EF4444]/15 text-[#EF4444]">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-white">Confirmar exclusão?</h3>
                  <p className="text-xs text-white/60">Ação protegida por autorização</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={deleting}
                className="rounded-xl p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/10 bg-[#0B0D14] p-3.5">
                <p className="text-[11px] font-semibold uppercase text-white/50">Arquivos</p>
                <p className="mt-1 text-xl font-extrabold text-white">{markedItems.length}</p>
              </div>
              <div className="rounded-2xl border border-[#22C55E]/25 bg-[#22C55E]/10 p-3.5">
                <p className="text-[11px] font-semibold uppercase text-[#22C55E]">Espaço</p>
                <p className="mt-1 text-xl font-extrabold text-[#22C55E]">
                  {formatBytes(totalBytes)}
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-white/10 bg-[#0B0D14]/70 p-3 text-xs text-white/70">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5CF6]" />
              <span>
                {hasFolderWriteAccess
                  ? 'Os arquivos serão excluídos da pasta local conectada. Verifique se não há itens importantes antes de confirmar.'
                  : 'Os arquivos serão removidos da fila de organização atual no navegador.'}
              </span>
            </div>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={deleting}
                className="flex-1 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={deleting}
                className="flex-1 rounded-2xl bg-[#EF4444] px-4 py-3 text-xs font-black text-white shadow-glowRed transition hover:bg-red-500 disabled:opacity-60"
              >
                {deleting ? 'Excluindo...' : 'Excluir agora'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
