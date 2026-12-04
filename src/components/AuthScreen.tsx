import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  User,
} from 'lucide-react';
import { signInWithEmail, signUpWithEmail } from '../services/authService';

interface AuthScreenProps {
  onAuthenticated: () => void;
  onOpenAdmin: () => void;
}

export function AuthScreen({ onAuthenticated, onOpenAdmin }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('Preencha e-mail e senha.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await signInWithEmail(email, password);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Erro ao entrar.');
          return;
        }
        onAuthenticated();
      } else {
        const res = await signUpWithEmail(email, password, fullName);
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Erro ao criar conta.');
          return;
        }
        if (res.needsEmailConfirmation) {
          setInfoMsg(
            'Conta criada! Verifique seu e-mail para confirmar o cadastro e depois faça login.'
          );
          setMode('login');
        } else {
          onAuthenticated();
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0B0D14] px-4 py-10 text-white">
      {/* Ambient Glow */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#8B5CF6]/20 blur-[130px]" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-[#6366F1]/20 blur-[130px]" />

      <div className="relative w-full max-w-md rounded-3xl border border-white/10 bg-[#171A24]/95 p-6 shadow-cardDark backdrop-blur-xl sm:p-8 animate-pop-in">
        {/* Brand */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#6366F1] shadow-glowPurple">
            <Sparkles className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 text-xl font-black tracking-[0.14em] text-white">
            SWIPE GALLERY
          </h1>
          <p className="mt-1 text-xs text-white/60">
            {mode === 'login'
              ? 'Entre na sua conta para organizar sua galeria'
              : 'Crie sua conta individual para começar'}
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="mt-6 grid grid-cols-2 rounded-2xl border border-white/10 bg-[#0B0D14] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`rounded-xl py-2.5 text-xs font-bold transition ${
              mode === 'login'
                ? 'bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white shadow'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`rounded-xl py-2.5 text-xs font-bold transition ${
              mode === 'signup'
                ? 'bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white shadow'
                : 'text-white/60 hover:text-white'
            }`}
          >
            Criar conta
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#EF4444]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#22C55E]/40 bg-[#22C55E]/10 p-3 text-xs text-[#22C55E]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{infoMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="mb-1.5 block text-xs font-bold text-white/75">
                Nome completo
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Seu nome"
                  className="w-full rounded-2xl border border-white/10 bg-[#0B0D14] py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#8B5CF6]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-bold text-white/75">
              E-mail
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                className="w-full rounded-2xl border border-white/10 bg-[#0B0D14] py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#8B5CF6]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-white/75">
              Senha
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-2xl border border-white/10 bg-[#0B0D14] py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#8B5CF6]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] px-5 py-3.5 text-sm font-black text-white shadow-glowPurple transition hover:brightness-110 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Processando...</span>
              </>
            ) : mode === 'login' ? (
              <span>Entrar no SWIPE GALLERY</span>
            ) : (
              <span>Criar minha conta</span>
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] text-white/45">
          Suas fotos nunca saem do aparelho — apenas sua conta e histórico ficam salvos com segurança.
        </p>

        <div className="mt-5 flex justify-center border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0B0D14]/80 px-3.5 py-2 text-xs font-semibold text-white/70 transition hover:border-[#8B5CF6]/50 hover:text-white"
          >
            <Lock className="h-3.5 w-3.5 text-[#8B5CF6]" />
            <span>Painel administrativo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
