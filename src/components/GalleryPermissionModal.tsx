import {
  CheckCircle2,
  FolderKey,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { GalleryPermissionStatus } from '../types/swipe';
import { supportsDirectoryPicker } from '../utils/fileLoader';

interface GalleryPermissionModalProps {
  open: boolean;
  status: GalleryPermissionStatus;
  onAllowFolder: () => void;
  onImportFiles: (files: FileList) => void;
  onDeny: () => void;
  onClose: () => void;
  onRevoke?: () => void;
}

export function GalleryPermissionModal({
  open,
  status,
  onAllowFolder,
  onImportFiles,
  onDeny,
  onClose,
  onRevoke,
}: GalleryPermissionModalProps) {
  if (!open) return null;

  const canPickFolder = supportsDirectoryPicker();
  const isGranted = status === 'granted-readwrite' || status === 'granted-readonly';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B0D14]/85 p-0 backdrop-blur-md sm:items-center sm:p-4">
      <div className="w-full max-w-lg rounded-t-3xl border border-white/15 bg-[#171A24] p-6 text-white shadow-cardDark sm:rounded-3xl animate-pop-in">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#6366F1] shadow-glowPurple">
              <ShieldCheck className="h-6 w-6 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">
                Permissão de Acesso à Galeria
              </h2>
              <p className="text-xs text-white/60">
                Controle total e processamento 100% local
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-white/50 transition hover:bg-white/10 hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-white/75">
          Para organizar suas fotos e vídeos com o sistema de swipe, o{' '}
          <strong className="text-white">SWIPE GALLERY</strong> solicita sua autorização
          para acessar mídias locais:
        </p>

        {/* Transparent Scope Breakdown */}
        <div className="mt-4 space-y-2.5">
          <div className="flex items-start gap-3 rounded-2xl border border-white/8 bg-[#0B0D14]/70 p-3">
            <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5CF6]" />
            <div>
              <p className="text-xs font-bold text-white">Leitura em qualidade original</p>
              <p className="text-[11px] text-white/55">
                Exibe suas fotos e vídeos sem compressão e lê data/tamanho para ordenação.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-white/8 bg-[#0B0D14]/70 p-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" />
            <div>
              <p className="text-xs font-bold text-white">Privacidade garantida no dispositivo</p>
              <p className="text-[11px] text-white/55">
                Nenhuma foto ou vídeo é enviado pela internet; duplicatas e semelhanças são
                analisadas localmente no navegador.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-white/8 bg-[#0B0D14]/70 p-3">
            <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
            <div>
              <p className="text-xs font-bold text-white">Exclusão apenas com sua confirmação</p>
              <p className="text-[11px] text-white/55">
                Nada é apagado automaticamente. Tudo passa pela tela{' '}
                <em>Revisar exclusões</em> e por confirmação explícita.
              </p>
            </div>
          </div>
        </div>

        {/* Status Indicator if already granted */}
        {isGranted && (
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-[#22C55E]/30 bg-[#22C55E]/10 px-3.5 py-2.5 text-xs">
            <span className="flex items-center gap-2 font-bold text-[#22C55E]">
              <CheckCircle2 className="h-4 w-4" />
              {status === 'granted-readwrite'
                ? 'Acesso concedido (Leitura + Exclusão na pasta)'
                : 'Acesso concedido (Somente leitura na sessão)'}
            </span>
            {onRevoke && (
              <button
                type="button"
                onClick={onRevoke}
                className="font-bold text-white/75 underline hover:text-white"
              >
                Revogar
              </button>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-5 space-y-2.5">
          {canPickFolder && (
            <button
              type="button"
              onClick={onAllowFolder}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] px-5 py-3.5 text-xs font-black tracking-wide text-white shadow-glowPurple transition hover:brightness-110"
            >
              <FolderKey className="h-4 w-4" />
              <span>Permitir acesso à pasta (Leitura e exclusão)</span>
            </button>
          )}

          <label className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-white/15 bg-white/5 px-5 py-3.5 text-xs font-bold text-white transition hover:bg-white/15">
            <Upload className="h-4 w-4 text-[#22C55E]" />
            <span>Permitir seleção de fotos e vídeos (Somente leitura)</span>
            <input
              type="file"
              multiple
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onImportFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </label>

          <button
            type="button"
            onClick={onDeny}
            className="w-full rounded-2xl px-4 py-2.5 text-xs font-semibold text-white/55 transition hover:bg-white/5 hover:text-white"
          >
            {isGranted ? 'Fechar' : 'Negar / Agora não'}
          </button>
        </div>
      </div>
    </div>
  );
}
