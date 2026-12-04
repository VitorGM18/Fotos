import { useState } from 'react';
import { AlertCircle, KeyRound, Loader2, Lock, X } from 'lucide-react';
import { fetchAdminOverviewByPin } from '../services/authService';
import type { AdminOverview } from '../types/swipe';

interface AdminPinModalProps {
  open: boolean;
  onClose: () => void;
  onVerified: (pin: string, overview: AdminOverview) => void;
}

export function AdminPinModal({ open, onClose, onVerified }: AdminPinModalProps) {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) {
      setErrorMsg('Digite o PIN de administrador.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminOverviewByPin(pin.trim());
      if (res.error || !res.data) {
        setErrorMsg(res.error ?? 'PIN incorreto.');
        return;
      }
      const verifiedPin = pin.trim();
      setPin('');
      onVerified(verifiedPin, res.data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D14]/85 p-4 backdrop-blur-md">
      <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#171A24] p-6 text-white shadow-cardDark animate-pop-in">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#6366F1] shadow-glowPurple">
              <Lock className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Painel administrativo</h2>
              <p className="text-xs text-white/60">Digite o PIN de acesso restrito</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#EF4444]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="PIN do administrador"
              className="w-full rounded-2xl border border-white/10 bg-[#0B0D14] py-3 pl-10 pr-4 text-center text-base font-bold tracking-[0.35em] text-white placeholder:tracking-normal placeholder:font-normal placeholder:text-sm placeholder:text-white/30 outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/10"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] px-4 py-3 text-xs font-black text-white shadow-glowPurple transition hover:brightness-110 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Acessar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
