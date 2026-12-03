import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  HardDrive,
  Heart,
  Keyboard,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AnalyzedMedia, SwipeDecision } from '../types/swipe';
import { formatBytes, formatDateTime, formatDuration } from '../utils/format';

interface SwipeStageProps {
  queue: AnalyzedMedia[];
  totalInSession: number;
  keptCount: number;
  markedDeleteCount: number;
  markedDeleteBytes: number;
  canUndo: boolean;
  showGestureHint: boolean;
  onDismissHint: () => void;
  onSwipe: (itemId: string, decision: SwipeDecision) => void;
  onUndo: () => void;
  onBack: () => void;
  onOpenReview: () => void;
}

const SWIPE_THRESHOLD = 115;

export function SwipeStage({
  queue,
  totalInSession,
  keptCount,
  markedDeleteCount,
  markedDeleteBytes,
  canUndo,
  showGestureHint,
  onDismissHint,
  onSwipe,
  onUndo,
  onBack,
  onOpenReview,
}: SwipeStageProps) {
  const currentCard = queue[0] ?? null;
  const nextCard = queue[1] ?? null;
  const thirdCard = queue[2] ?? null;

  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [flyOutDir, setFlyOutDir] = useState<'left' | 'right' | null>(null);
  const [undoFlash, setUndoFlash] = useState(false);

  const pointerStart = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const lockedRef = useRef(false);

  const reviewedInPool = Math.max(0, totalInSession - queue.length);
  const progressPct =
    totalInSession > 0 ? Math.min(100, Math.round((reviewedInPool / totalInSession) * 100)) : 100;

  const triggerDecision = useCallback(
    (decision: SwipeDecision) => {
      if (!currentCard || lockedRef.current) return;
      lockedRef.current = true;
      setIsDragging(false);
      setFlyOutDir(decision === 'delete' ? 'left' : 'right');

      window.setTimeout(() => {
        onSwipe(currentCard.id, decision);
        setFlyOutDir(null);
        setDragOffset({ x: 0, y: 0 });
        lockedRef.current = false;
      }, 240);
    },
    [currentCard, onSwipe]
  );

  const triggerUndo = useCallback(() => {
    if (!canUndo || lockedRef.current) return;
    setUndoFlash(true);
    onUndo();
    window.setTimeout(() => setUndoFlash(false), 320);
  }, [canUndo, onUndo]);

  // Keyboard shortcuts for desktop: ArrowLeft (Delete), ArrowRight (Keep), Z / Backspace (Undo), Escape (Back)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerDecision('delete');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        triggerDecision('keep');
      } else if (
        e.key.toLowerCase() === 'z' ||
        e.key === 'Backspace' ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        triggerUndo();
      } else if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, triggerDecision, triggerUndo]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lockedRef.current || !currentCard) return;
    // Allow video controls interaction without capturing drag
    if ((e.target as HTMLElement).tagName === 'VIDEO') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerStart.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !pointerStart.current) return;
    const dx = e.clientX - pointerStart.current.x;
    const dy = (e.clientY - pointerStart.current.y) * 0.25;
    setDragOffset({ x: dx, y: dy });
  };

  const handlePointerEnd = () => {
    if (!isDragging) return;
    setIsDragging(false);
    pointerStart.current = null;

    if (dragOffset.x <= -SWIPE_THRESHOLD) {
      triggerDecision('delete');
    } else if (dragOffset.x >= SWIPE_THRESHOLD) {
      triggerDecision('keep');
    } else {
      setDragOffset({ x: 0, y: 0 });
    }
  };

  // Visual interpolation values
  const effectiveX =
    flyOutDir === 'left' ? -680 : flyOutDir === 'right' ? 680 : dragOffset.x;
  const effectiveY = flyOutDir ? 40 : dragOffset.y;
  const rotation = effectiveX * 0.04;
  const dragRatio = Math.min(1, Math.abs(effectiveX) / SWIPE_THRESHOLD);
  const keepOpacity = effectiveX > 16 ? Math.min(1, (effectiveX - 16) / (SWIPE_THRESHOLD * 0.8)) : 0;
  const deleteOpacity = effectiveX < -16 ? Math.min(1, (-effectiveX - 16) / (SWIPE_THRESHOLD * 0.8)) : 0;

  // Depth card progression
  const nextScale = 0.94 + dragRatio * 0.06;
  const nextTranslateY = 16 - dragRatio * 16;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#0B0D14] text-white">
      {/* Subtle Ambient Purple/Blue Gradients */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#8B5CF6]/20 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-[#6366F1]/20 blur-[120px]" />

      {/* Top Navigation & Session Progress */}
      <header className="relative z-20 mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 pb-2 pt-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-[#171A24]/80 px-3.5 py-2.5 text-xs font-bold text-white backdrop-blur-xl transition hover:border-white/25 hover:bg-[#171A24]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar</span>
        </button>

        {/* Progress Center */}
        <div className="flex flex-1 flex-col items-center max-w-sm">
          <div className="mb-1.5 flex w-full items-center justify-between text-[11px] font-semibold text-white/75">
            <span>{reviewedInPool} analisadas</span>
            <span className="font-bold text-white">{queue.length} restantes</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenReview}
          className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-[#171A24]/80 px-3.5 py-2.5 text-xs font-bold backdrop-blur-xl transition hover:border-[#EF4444]/50"
        >
          <Trash2 className={`h-4 w-4 ${markedDeleteCount > 0 ? 'text-[#EF4444]' : 'text-white/60'}`} />
          <span>{markedDeleteCount}</span>
          {markedDeleteCount > 0 && (
            <span className="hidden text-[11px] text-[#EF4444] sm:inline">
              ({formatBytes(markedDeleteBytes)})
            </span>
          )}
        </button>
      </header>

      {/* First-Time Gesture Legend */}
      {showGestureHint && currentCard && (
        <div className="relative z-20 mx-auto mt-1 w-[calc(100%-2rem)] max-w-lg animate-fade-in">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#171A24]/85 px-4 py-2.5 text-xs backdrop-blur-xl">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-white/85">
              <span>
                <strong className="text-[#EF4444]">← Esquerda</strong> Excluir
              </span>
              <span className="text-white/30">•</span>
              <span>
                <strong className="text-[#22C55E]">Direita →</strong> Manter
              </span>
            </div>
            <button
              type="button"
              onClick={onDismissHint}
              className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white"
              aria-label="Fechar legenda"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Card Stage */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-3">
        {!currentCard ? (
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#171A24]/90 p-8 text-center shadow-cardDark backdrop-blur-xl animate-pop-in">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#6366F1] shadow-glowPurple">
              <Sparkles className="h-8 w-8 text-white" />
            </div>
            <h2 className="mt-5 text-2xl font-extrabold text-white">Sessão concluída!</h2>
            <p className="mt-2 text-sm text-white/65">
              Você revisou todas as mídias desta fila.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-[#22C55E]/25 bg-[#22C55E]/10 p-3.5">
                <p className="text-xs font-semibold text-[#22C55E]">Mantidas</p>
                <p className="mt-1 text-2xl font-extrabold text-white">{keptCount}</p>
              </div>
              <div className="rounded-2xl border border-[#EF4444]/25 bg-[#EF4444]/10 p-3.5">
                <p className="text-xs font-semibold text-[#EF4444]">Para excluir</p>
                <p className="mt-1 text-2xl font-extrabold text-white">{markedDeleteCount}</p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3">
              {markedDeleteCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenReview}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#EF4444] px-5 py-3.5 text-sm font-bold text-white shadow-glowRed transition hover:bg-red-500"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Revisar exclusões ({markedDeleteCount})</span>
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="w-full rounded-2xl border border-white/10 bg-white/5 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-white/10"
              >
                Voltar ao Dashboard
              </button>
            </div>
          </div>
        ) : (
          <div className="relative h-[62vh] min-h-[380px] max-h-[640px] w-full max-w-[460px] select-none sm:max-w-[520px]">
            {/* 3rd Card Depth */}
            {thirdCard && (
              <div
                className="pointer-events-none absolute inset-0 rounded-3xl border border-white/5 bg-[#171A24] opacity-40"
                style={{ transform: 'scale(0.88) translateY(30px)' }}
              />
            )}

            {/* 2nd Card Depth */}
            {nextCard && (
              <div
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl border border-white/10 bg-[#171A24] shadow-cardDark"
                style={{
                  transform: `scale(${nextScale}) translateY(${nextTranslateY}px)`,
                  opacity: 0.65 + dragRatio * 0.35,
                  transition: isDragging ? 'none' : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {nextCard.kind === 'photo' ? (
                  <img
                    src={nextCard.objectUrl}
                    alt={nextCard.name}
                    className="h-full w-full object-contain bg-black/50"
                  />
                ) : (
                  <video
                    src={nextCard.objectUrl}
                    muted
                    playsInline
                    className="h-full w-full object-contain bg-black/50"
                  />
                )}
              </div>
            )}

            {/* Active Draggable Top Card */}
            <div
              key={currentCard.id}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              className={`absolute inset-0 touch-none overflow-hidden rounded-3xl bg-[#171A24] shadow-cardDark ${
                undoFlash ? 'animate-pop-in' : ''
              } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
              style={{
                transform: `translate3d(${effectiveX}px, ${effectiveY}px, 0) rotate(${rotation}deg)`,
                transition: isDragging
                  ? 'none'
                  : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease',
                boxShadow:
                  deleteOpacity > 0.1
                    ? `0 0 0 2px rgba(239, 68, 68, ${deleteOpacity}), 0 24px 60px -12px rgba(239, 68, 68, 0.35)`
                    : keepOpacity > 0.1
                    ? `0 0 0 2px rgba(34, 197, 94, ${keepOpacity}), 0 24px 60px -12px rgba(34, 197, 94, 0.35)`
                    : '0 0 0 1px rgba(255, 255, 255, 0.12), 0 24px 60px -12px rgba(0, 0, 0, 0.75)',
              }}
            >
              {/* Full-size Original Media */}
              <div className="relative flex h-full w-full items-center justify-center bg-[#06070B]">
                {currentCard.kind === 'video' ? (
                  <video
                    src={currentCard.objectUrl}
                    controls
                    playsInline
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <img
                    src={currentCard.objectUrl}
                    alt={currentCard.name}
                    draggable={false}
                    className="h-full w-full object-contain pointer-events-none"
                  />
                )}

                {/* EXCLUIR Stamp (Left Swipe) */}
                <div
                  className="pointer-events-none absolute right-6 top-8 rotate-12 rounded-2xl border-4 border-[#EF4444] bg-[#EF4444]/20 px-5 py-2 backdrop-blur-md"
                  style={{ opacity: deleteOpacity }}
                >
                  <span className="text-2xl font-black tracking-widest text-[#EF4444]">
                    EXCLUIR
                  </span>
                </div>

                {/* MANTER Stamp (Right Swipe) */}
                <div
                  className="pointer-events-none absolute left-6 top-8 -rotate-12 rounded-2xl border-4 border-[#22C55E] bg-[#22C55E]/20 px-5 py-2 backdrop-blur-md"
                  style={{ opacity: keepOpacity }}
                >
                  <span className="text-2xl font-black tracking-widest text-[#22C55E]">
                    MANTER
                  </span>
                </div>

                {/* Top Smart Tags */}
                {currentCard.tags.length > 0 && (
                  <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap gap-1.5">
                    {currentCard.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-white/15 bg-[#0B0D14]/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-md"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Bottom Glass Metadata Bar */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B0D14]/95 via-[#0B0D14]/70 to-transparent px-5 pb-4 pt-12">
                  <p className="truncate text-sm font-bold text-white">{currentCard.name}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-white/75">
                    <span className="inline-flex items-center gap-1.5">
                      <HardDrive className="h-3.5 w-3.5 text-[#8B5CF6]" />
                      {formatBytes(currentCard.sizeBytes)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#6366F1]" />
                      {formatDateTime(currentCard.createdAt)}
                    </span>
                    <span>
                      {currentCard.width}×{currentCard.height}
                      {currentCard.durationSeconds
                        ? ` • ${formatDuration(currentCard.durationSeconds)}`
                        : ''}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Circular Action Buttons */}
      {currentCard && (
        <footer className="relative z-20 mx-auto flex w-full max-w-md flex-col items-center gap-3 px-4 pb-6 pt-2">
          <div className="flex items-center justify-center gap-6">
            {/* Desfazer */}
            <button
              type="button"
              onClick={triggerUndo}
              disabled={!canUndo}
              title="Desfazer (Z)"
              aria-label="Desfazer última ação"
              className="flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-[#171A24]/90 text-white shadow-lg backdrop-blur-xl transition hover:scale-105 hover:border-[#8B5CF6] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <RotateCcw className="h-5 w-5 text-[#8B5CF6]" />
            </button>

            {/* Excluir */}
            <button
              type="button"
              onClick={() => triggerDecision('delete')}
              title="Excluir (Seta Esquerda)"
              aria-label="Marcar para excluir"
              className="flex h-16 w-16 items-center justify-center rounded-full border border-[#EF4444]/40 bg-[#EF4444]/15 text-[#EF4444] shadow-glowRed backdrop-blur-xl transition hover:scale-110 hover:bg-[#EF4444] hover:text-white active:scale-95"
            >
              <Trash2 className="h-7 w-7" />
            </button>

            {/* Manter */}
            <button
              type="button"
              onClick={() => triggerDecision('keep')}
              title="Manter (Seta Direita)"
              aria-label="Manter foto"
              className="flex h-16 w-16 items-center justify-center rounded-full border border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E] shadow-glowGreen backdrop-blur-xl transition hover:scale-110 hover:bg-[#22C55E] hover:text-white active:scale-95"
            >
              {currentCard.kind === 'photo' ? (
                <Heart className="h-7 w-7" />
              ) : (
                <Check className="h-7 w-7" />
              )}
            </button>
          </div>

          <div className="hidden items-center gap-2 text-[11px] font-medium text-white/45 md:flex">
            <Keyboard className="h-3.5 w-3.5" />
            <span>Atalhos: ← Excluir • → Manter • Z Desfazer</span>
          </div>
        </footer>
      )}
    </div>
  );
}
