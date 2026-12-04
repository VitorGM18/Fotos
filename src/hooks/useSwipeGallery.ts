import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnalyzedMedia,
  AppScreen,
  GalleryPermissionStatus,
  LocalMediaFile,
  OrganizationFilter,
  SessionHistoryItem,
  SortBy,
  SortOrder,
  SwipeActionRecord,
  SwipeDecision,
} from '../types/swipe';
import { formatBytes } from '../utils/format';
import { loadFromDirectoryPicker, loadFromFileList } from '../utils/fileLoader';
import { analyzeLocalMedia } from '../utils/localAnalyzer';
import {
  loadSessionHistory,
  loadUserPreferences,
  removeMediaDecision,
  saveSessionRecord,
  saveUserPreferences,
  syncMediaDecision,
} from '../services/persistence';

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const FILTER_LABELS: Record<OrganizationFilter, string> = {
  all: 'Todas as fotos e mídias',
  old: 'Fotos antigas',
  screenshots: 'Capturas de tela',
  duplicates: 'Fotos duplicadas',
  similar: 'Fotos semelhantes',
  videos: 'Vídeos',
  large: 'Arquivos grandes',
};

export interface ToastNotice {
  id: string;
  tone: 'success' | 'info' | 'error';
  message: string;
}

export function useSwipeGallery() {
  const [screen, setScreen] = useState<AppScreen>('dashboard');
  const [rawMedia, setRawMedia] = useState<LocalMediaFile[]>([]);
  const [analyzedMedia, setAnalyzedMedia] = useState<AnalyzedMedia[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzePercent, setAnalyzePercent] = useState(0);
  const [folderInfo, setFolderInfo] = useState<{
    name: string;
    hasWriteAccess: boolean;
  } | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<GalleryPermissionStatus>('prompt');
  const [permissionModalOpen, setPermissionModalOpen] = useState<boolean>(true);

  // Organization filter & sort
  const [filter, setFilter] = useState<OrganizationFilter>('all');
  const [sortBy, setSortBy] = useState<SortBy>('date');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  // Swipe session state
  const [sessionId, setSessionId] = useState<string>(() => newUuid());
  const [sessionStartedAt, setSessionStartedAt] = useState<string>(() => new Date().toISOString());
  const [keptIds, setKeptIds] = useState<Set<string>>(new Set());
  const [markedDeleteIds, setMarkedDeleteIds] = useState<Set<string>>(new Set());
  const [actionStack, setActionStack] = useState<SwipeActionRecord[]>([]);
  const [showGestureHint, setShowGestureHint] = useState<boolean>(true);
  const prefsLoadedRef = useRef(false);

  // Session history persisted via backend + localStorage fallback
  const [history, setHistory] = useState<SessionHistoryItem[]>([]);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const toastTimer = useRef<number | null>(null);

  const notify = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    const id = String(Date.now());
    setToast({ id, tone, message });
    toastTimer.current = window.setTimeout(() => {
      setToast((c) => (c?.id === id ? null : c));
    }, 4000);
  }, []);

  // Load persisted preferences & session history (Supabase or local fallback)
  useEffect(() => {
    (async () => {
      const [prefs, sessions] = await Promise.all([
        loadUserPreferences(),
        loadSessionHistory(),
      ]);
      setShowGestureHint(!prefs.gestureHintSeen);
      setFilter(prefs.defaultFilter);
      setSortBy(prefs.defaultSortBy);
      setSortOrder(prefs.defaultSortOrder);
      prefsLoadedRef.current = true;
      setHistory(sessions);
    })();
  }, []);

  // Persist user preferences whenever filter/sort/hint changes
  useEffect(() => {
    if (!prefsLoadedRef.current) return;
    void saveUserPreferences({
      gestureHintSeen: !showGestureHint,
      defaultFilter: filter,
      defaultSortBy: sortBy,
      defaultSortOrder: sortOrder,
    });
  }, [filter, sortBy, sortOrder, showGestureHint]);

  const persistSession = useCallback(
    async (entry: SessionHistoryItem, status: 'in_progress' | 'completed' = 'completed') => {
      setHistory((prev) => [entry, ...prev.filter((s) => s.id !== entry.id)].slice(0, 20));
      await saveSessionRecord(entry, {
        filterKey: filter,
        sortBy,
        sortOrder,
        status,
      });
    },
    [filter, sortBy, sortOrder]
  );

  // Clean up object URLs on unmount
  const rawMediaRef = useRef(rawMedia);
  rawMediaRef.current = rawMedia;
  useEffect(() => {
    return () => {
      for (const m of rawMediaRef.current) URL.revokeObjectURL(m.objectUrl);
    };
  }, []);

  const runLocalAnalysis = useCallback(async (items: LocalMediaFile[]) => {
    setIsAnalyzing(true);
    setAnalyzePercent(5);
    try {
      const analyzed = await analyzeLocalMedia(items, (pct) => setAnalyzePercent(pct));
      setAnalyzedMedia(analyzed);
    } finally {
      setIsAnalyzing(false);
    }
  }, []);

  const ingestMedia = useCallback(
    async (
      incoming: LocalMediaFile[],
      replaceExisting: boolean,
      folderMeta: { name: string; hasWriteAccess: boolean } | null
    ) => {
      if (incoming.length === 0) {
        notify('Nenhuma foto ou vídeo compatível encontrado.', 'info');
        return;
      }
      let nextList: LocalMediaFile[];
      if (replaceExisting) {
        for (const old of rawMediaRef.current) URL.revokeObjectURL(old.objectUrl);
        nextList = incoming;
        setKeptIds(new Set());
        setMarkedDeleteIds(new Set());
        setActionStack([]);
        setFolderInfo(folderMeta);
      } else {
        nextList = [...incoming, ...rawMediaRef.current];
      }
      setRawMedia(nextList);
      await runLocalAnalysis(nextList);
      notify(`${incoming.length} ${incoming.length === 1 ? 'mídia carregada' : 'mídias carregadas'} localmente.`, 'success');
    },
    [notify, runLocalAnalysis]
  );

  const connectFolder = useCallback(async () => {
    try {
      const result = await loadFromDirectoryPicker();
      setPermissionStatus(result.hasWriteAccess ? 'granted-readwrite' : 'granted-readonly');
      setPermissionModalOpen(false);
      await ingestMedia(result.items, true, {
        name: result.folderName,
        hasWriteAccess: result.hasWriteAccess,
      });
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') {
        notify('Seleção de pasta cancelada pelo usuário.', 'info');
        return;
      }
      if ((err as DOMException)?.name === 'NotAllowedError') {
        setPermissionStatus('denied');
        notify('Permissão de acesso à pasta negada pelo usuário.', 'error');
        return;
      }
      notify('Não foi possível abrir a pasta selecionada.', 'error');
    }
  }, [ingestMedia, notify]);

  const importFiles = useCallback(
    async (fileList: FileList | File[], replace = false) => {
      const items = await loadFromFileList(fileList);
      if (items.length > 0) {
        setPermissionStatus(
          !replace && folderInfo?.hasWriteAccess ? 'granted-readwrite' : 'granted-readonly'
        );
        setPermissionModalOpen(false);
      }
      await ingestMedia(items, replace, replace ? null : folderInfo);
    },
    [folderInfo, ingestMedia]
  );

  const denyPermission = useCallback(() => {
    if (rawMediaRef.current.length === 0) {
      setPermissionStatus('denied');
      notify('Acesso à galeria não concedido. Você pode autorizar a qualquer momento.', 'info');
    }
    setPermissionModalOpen(false);
  }, [notify]);

  const revokePermission = useCallback(() => {
    for (const old of rawMediaRef.current) URL.revokeObjectURL(old.objectUrl);
    setRawMedia([]);
    setAnalyzedMedia([]);
    setFolderInfo(null);
    setKeptIds(new Set());
    setMarkedDeleteIds(new Set());
    setActionStack([]);
    setPermissionStatus('prompt');
    setPermissionModalOpen(false);
    notify('Permissão da sessão revogada e mídias desconectadas.', 'info');
  }, [notify]);

  // Filtered & sorted queue for the organization session
  const filteredPool = useMemo(() => {
    const filtered = analyzedMedia.filter((item) => {
      switch (filter) {
        case 'old':
          return item.isOld;
        case 'screenshots':
          return item.isScreenshot;
        case 'duplicates':
          return item.isDuplicate;
        case 'similar':
          return item.isSimilar;
        case 'videos':
          return item.kind === 'video';
        case 'large':
          return item.isLarge;
        case 'all':
        default:
          return true;
      }
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'date') {
        cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else if (sortBy === 'size') {
        cmp = a.sizeBytes - b.sizeBytes;
      } else if (sortBy === 'type') {
        cmp = a.format.localeCompare(b.format);
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [analyzedMedia, filter, sortBy, sortOrder]);

  // Remaining items not yet decided in current session
  const swipeQueue = useMemo(
    () =>
      filteredPool.filter(
        (item) => !keptIds.has(item.id) && !markedDeleteIds.has(item.id)
      ),
    [filteredPool, keptIds, markedDeleteIds]
  );

  const startOrganization = useCallback(() => {
    if (analyzedMedia.length === 0) {
      setPermissionModalOpen(true);
      return;
    }
    if (filteredPool.length === 0) {
      notify('Nenhuma mídia corresponde ao filtro selecionado.', 'info');
      return;
    }
    // If everything in current filter was already reviewed, reset kept/session for this filter
    if (swipeQueue.length === 0) {
      setKeptIds(new Set());
      setActionStack([]);
    }
    const nextSessionId = newUuid();
    const nowIso = new Date().toISOString();
    setSessionId(nextSessionId);
    setSessionStartedAt(nowIso);
    void persistSession(
      {
        id: nextSessionId,
        startedAt: nowIso,
        endedAt: nowIso,
        filterLabel: FILTER_LABELS[filter],
        reviewedCount: 0,
        keptCount: 0,
        markedDeleteCount: 0,
        deletedCount: 0,
        freedBytes: 0,
      },
      'in_progress'
    );
    setScreen('swipe');
  }, [analyzedMedia.length, filter, filteredPool.length, notify, persistSession, swipeQueue.length]);

  const dismissHint = useCallback(() => {
    setShowGestureHint(false);
    try {
      localStorage.setItem('swipe_gallery_hint_seen', '1');
    } catch {
      // Ignore
    }
  }, []);

  const recordSwipeDecision = useCallback(
    (itemId: string, decision: SwipeDecision) => {
      if (showGestureHint) dismissHint();

      if (decision === 'keep') {
        setKeptIds((prev) => new Set(prev).add(itemId));
        setMarkedDeleteIds((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      } else {
        setMarkedDeleteIds((prev) => new Set(prev).add(itemId));
        setKeptIds((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      }

      setActionStack((prev) => [
        ...prev,
        { itemId, decision, timestamp: Date.now() },
      ]);

      const mediaItem = analyzedMedia.find((m) => m.id === itemId);
      if (mediaItem) {
        void syncMediaDecision(
          sessionId,
          mediaItem,
          decision === 'keep' ? 'keep' : 'marked_delete'
        );
      }
    },
    [analyzedMedia, dismissHint, sessionId, showGestureHint]
  );

  const undoLastSwipe = useCallback(() => {
    setActionStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      if (last.decision === 'keep') {
        setKeptIds((k) => {
          const next = new Set(k);
          next.delete(last.itemId);
          return next;
        });
      } else {
        setMarkedDeleteIds((d) => {
          const next = new Set(d);
          next.delete(last.itemId);
          return next;
        });
      }
      const mediaItem = analyzedMedia.find((m) => m.id === last.itemId);
      if (mediaItem) {
        void removeMediaDecision(sessionId, mediaItem);
      }
      return prev.slice(0, -1);
    });
  }, [analyzedMedia, sessionId]);

  const finishSwipeToDashboard = useCallback(
    (target: AppScreen = 'dashboard') => {
      if (actionStack.length > 0) {
        const entry: SessionHistoryItem = {
          id: sessionId,
          startedAt: sessionStartedAt,
          endedAt: new Date().toISOString(),
          filterLabel: FILTER_LABELS[filter],
          reviewedCount: actionStack.length,
          keptCount: keptIds.size,
          markedDeleteCount: markedDeleteIds.size,
          deletedCount: 0,
          freedBytes: 0,
        };
        void persistSession(entry);
      }
      setScreen(target);
    },
    [actionStack.length, filter, keptIds.size, markedDeleteIds.size, persistSession, sessionId, sessionStartedAt]
  );

  const toggleMarkedDelete = useCallback((id: string) => {
    setMarkedDeleteIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearMarkedDeletes = useCallback(() => {
    setMarkedDeleteIds(new Set());
  }, []);

  const markBatchForDeletion = useCallback(
    (itemsToMark: AnalyzedMedia[]) => {
      if (itemsToMark.length === 0) {
        notify('Nenhum item encontrado para selecionar.', 'info');
        return;
      }
      const ids = itemsToMark.map((i) => i.id);
      setMarkedDeleteIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.add(id);
        return next;
      });
      setKeptIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
      for (const item of itemsToMark) {
        void syncMediaDecision(sessionId, item, 'marked_delete');
      }
      setScreen('review');
    },
    [notify, sessionId]
  );

  const selectAllFilteredForDeletion = useCallback(() => {
    markBatchForDeletion(filteredPool);
  }, [filteredPool, markBatchForDeletion]);

  const selectReclaimableForDeletion = useCallback(() => {
    const reclaimable = analyzedMedia.filter((m) => m.isPotentiallyReclaimable);
    markBatchForDeletion(reclaimable);
  }, [analyzedMedia, markBatchForDeletion]);

  const confirmDeleteItems = useCallback(
    async (idsToConfirm: string[]) => {
      if (idsToConfirm.length === 0) return;
      const idSet = new Set(idsToConfirm);
      const targets = analyzedMedia.filter((m) => idSet.has(m.id));
      let deletedFromDiskCount = 0;
      let freedBytes = 0;

      for (const item of targets) {
        freedBytes += item.sizeBytes;
        if (item.parentDirHandle && item.entryName) {
          try {
            await item.parentDirHandle.removeEntry(item.entryName);
            deletedFromDiskCount++;
          } catch {
            // Permission or locked file; still remove from active session
          }
        }
        void syncMediaDecision(sessionId, item, 'deleted');
        URL.revokeObjectURL(item.objectUrl);
      }

      const remainingRaw = rawMediaRef.current.filter((m) => !idSet.has(m.id));
      setRawMedia(remainingRaw);
      setMarkedDeleteIds((prev) => {
        const next = new Set(prev);
        for (const id of idsToConfirm) next.delete(id);
        return next;
      });
      setActionStack((prev) => prev.filter((a) => !idSet.has(a.itemId)));

      await runLocalAnalysis(remainingRaw);

      await persistSession({
        id: sessionId,
        startedAt: sessionStartedAt,
        endedAt: new Date().toISOString(),
        filterLabel: FILTER_LABELS[filter],
        reviewedCount: Math.max(actionStack.length, targets.length),
        keptCount: keptIds.size,
        markedDeleteCount: 0,
        deletedCount: targets.length,
        freedBytes,
      });

      if (deletedFromDiskCount > 0) {
        notify(
          `${deletedFromDiskCount} arquivos excluídos da pasta local (${formatBytes(freedBytes)} liberados).`,
          'success'
        );
      } else {
        notify(
          `${targets.length} arquivos removidos da sessão (${formatBytes(freedBytes)} contabilizados).`,
          'success'
        );
      }
      setScreen('dashboard');
    },
    [
      actionStack.length,
      analyzedMedia,
      filter,
      keptIds.size,
      notify,
      persistSession,
      runLocalAnalysis,
      sessionId,
      sessionStartedAt,
    ]
  );

  // Dashboard metrics (100% real from loaded media)
  const metrics = useMemo(() => {
    const photoCount = analyzedMedia.filter((m) => m.kind === 'photo').length;
    const videoCount = analyzedMedia.filter((m) => m.kind === 'video').length;
    const totalUsedBytes = analyzedMedia.reduce((s, m) => s + m.sizeBytes, 0);
    const potentiallyReclaimableBytes = analyzedMedia
      .filter((m) => m.isPotentiallyReclaimable || markedDeleteIds.has(m.id))
      .reduce((s, m) => s + m.sizeBytes, 0);

    const markedItems = analyzedMedia.filter((m) => markedDeleteIds.has(m.id));
    const markedBytes = markedItems.reduce((s, m) => s + m.sizeBytes, 0);

    const filterCounts: Record<OrganizationFilter, number> = {
      all: analyzedMedia.length,
      old: analyzedMedia.filter((m) => m.isOld).length,
      screenshots: analyzedMedia.filter((m) => m.isScreenshot).length,
      duplicates: analyzedMedia.filter((m) => m.isDuplicate).length,
      similar: analyzedMedia.filter((m) => m.isSimilar).length,
      videos: videoCount,
      large: analyzedMedia.filter((m) => m.isLarge).length,
    };

    const reclaimableCount = analyzedMedia.filter((m) => m.isPotentiallyReclaimable).length;

    return {
      photoCount,
      videoCount,
      totalUsedBytes,
      potentiallyReclaimableBytes,
      reclaimableCount,
      keptCount: keptIds.size,
      markedItems,
      markedCount: markedItems.length,
      markedBytes,
      filterCounts,
    };
  }, [analyzedMedia, keptIds.size, markedDeleteIds]);

  return {
    screen,
    setScreen,
    analyzedMedia,
    filteredPool,
    swipeQueue,
    isAnalyzing,
    analyzePercent,
    folderInfo,
    permissionStatus,
    permissionModalOpen,
    setPermissionModalOpen,
    denyPermission,
    revokePermission,
    filter,
    setFilter,
    sortBy,
    setSortBy,
    sortOrder,
    setSortOrder,
    keptIds,
    markedDeleteIds,
    actionStack,
    canUndo: actionStack.length > 0,
    showGestureHint,
    dismissHint,
    history,
    toast,
    dismissToast: () => setToast(null),
    metrics,
    filterLabels: FILTER_LABELS,
    connectFolder,
    importFiles,
    startOrganization,
    recordSwipeDecision,
    undoLastSwipe,
    finishSwipeToDashboard,
    toggleMarkedDelete,
    clearMarkedDeletes,
    selectAllFilteredForDeletion,
    selectReclaimableForDeletion,
    confirmDeleteItems,
  };
}
