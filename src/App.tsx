import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { AdminPinModal } from './components/AdminPinModal';
import { AdminScreen } from './components/AdminScreen';
import { AuthScreen } from './components/AuthScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { GalleryPermissionModal } from './components/GalleryPermissionModal';
import { ReviewDeletesScreen } from './components/ReviewDeletesScreen';
import { SwipeStage } from './components/SwipeStage';
import { useSwipeGallery } from './hooks/useSwipeGallery';
import { fetchCurrentUserProfile, signOutUser } from './services/authService';
import { isSupabaseConfigured, supabase } from './services/supabaseClient';
import type { AdminOverview, UserProfile } from './types/swipe';

export function App() {
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [adminPinOpen, setAdminPinOpen] = useState(false);
  const [verifiedAdminPin, setVerifiedAdminPin] = useState<string | null>(null);
  const [adminInitialOverview, setAdminInitialOverview] = useState<AdminOverview | null>(null);

  const refreshProfile = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      return;
    }
    const profile = await fetchCurrentUserProfile();
    setUserProfile(profile);
    setAuthLoading(false);
  }, []);

  useEffect(() => {
    void refreshProfile();
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setUserProfile(null);
        setAuthLoading(false);
      } else {
        void refreshProfile();
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [refreshProfile]);

  const {
    screen,
    setScreen,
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
    canUndo,
    showGestureHint,
    dismissHint,
    history,
    toast,
    dismissToast,
    metrics,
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
  } = useSwipeGallery();

  const handleSignOut = async () => {
    await signOutUser();
    setUserProfile(null);
    setScreen('dashboard');
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0B0D14] text-white">
        <Loader2 className="h-8 w-8 animate-spin text-[#8B5CF6]" />
        <p className="text-xs font-semibold text-white/65">Verificando sua conta...</p>
      </div>
    );
  }

  if (isSupabaseConfigured && !userProfile) {
    return (
      <>
        {screen === 'admin' && verifiedAdminPin ? (
          <AdminScreen
            adminPin={verifiedAdminPin}
            currentUserId={undefined}
            initialOverview={adminInitialOverview}
            onPinUpdated={(updatedPin) => setVerifiedAdminPin(updatedPin)}
            onExitAdmin={() => {
              setVerifiedAdminPin(null);
              setAdminInitialOverview(null);
              setScreen('dashboard');
            }}
          />
        ) : (
          <AuthScreen
            onAuthenticated={() => void refreshProfile()}
            onOpenAdmin={() => setAdminPinOpen(true)}
          />
        )}

        <AdminPinModal
          open={adminPinOpen}
          onClose={() => setAdminPinOpen(false)}
          onVerified={(pin, overview) => {
            setVerifiedAdminPin(pin);
            setAdminInitialOverview(overview);
            setAdminPinOpen(false);
            setScreen('admin');
          }}
        />
      </>
    );
  }

  return (
    <>
      {toast && (
        <div className="fixed left-1/2 top-4 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 animate-fade-in">
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold text-white shadow-cardDark backdrop-blur-xl ${
              toast.tone === 'success'
                ? 'border-[#22C55E]/40 bg-[#171A24]/95'
                : toast.tone === 'error'
                ? 'border-[#EF4444]/40 bg-[#171A24]/95'
                : 'border-[#8B5CF6]/40 bg-[#171A24]/95'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.tone === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22C55E]" />
              ) : (
                <Info className="h-4 w-4 shrink-0 text-[#8B5CF6]" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={dismissToast}
              className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white"
              aria-label="Fechar"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {screen === 'dashboard' && (
        <DashboardScreen
          metrics={metrics}
          filteredCount={filteredPool.length}
          isAnalyzing={isAnalyzing}
          analyzePercent={analyzePercent}
          folderInfo={folderInfo}
          permissionStatus={permissionStatus}
          userProfile={userProfile}
          filter={filter}
          sortBy={sortBy}
          sortOrder={sortOrder}
          history={history}
          onFilterChange={setFilter}
          onSortByChange={setSortBy}
          onSortOrderToggle={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
          onOpenPermissions={() => setPermissionModalOpen(true)}
          onOpenAdmin={() => {
            if (verifiedAdminPin) {
              setScreen('admin');
            } else {
              setAdminPinOpen(true);
            }
          }}
          onSignOut={() => void handleSignOut()}
          onConnectFolder={connectFolder}
          onImportFiles={importFiles}
          onStartOrganization={startOrganization}
          onSelectAllFiltered={selectAllFilteredForDeletion}
          onSelectReclaimable={selectReclaimableForDeletion}
          onOpenReview={() => setScreen('review')}
        />
      )}

      {screen === 'swipe' && (
        <SwipeStage
          queue={swipeQueue}
          totalInSession={filteredPool.length}
          keptCount={metrics.keptCount}
          markedDeleteCount={metrics.markedCount}
          markedDeleteBytes={metrics.markedBytes}
          canUndo={canUndo}
          showGestureHint={showGestureHint}
          onDismissHint={dismissHint}
          onSwipe={recordSwipeDecision}
          onUndo={undoLastSwipe}
          onBack={() => finishSwipeToDashboard('dashboard')}
          onOpenReview={() => finishSwipeToDashboard('review')}
        />
      )}

      {screen === 'review' && (
        <ReviewDeletesScreen
          markedItems={metrics.markedItems}
          hasFolderWriteAccess={Boolean(folderInfo?.hasWriteAccess)}
          onToggleItem={toggleMarkedDelete}
          onCancelSelection={() => {
            clearMarkedDeletes();
            setScreen('dashboard');
          }}
          onConfirmDelete={confirmDeleteItems}
          onBack={() => setScreen('dashboard')}
        />
      )}

      {screen === 'admin' && verifiedAdminPin && (
        <AdminScreen
          adminPin={verifiedAdminPin}
          currentUserId={userProfile?.userId}
          initialOverview={adminInitialOverview}
          onPinUpdated={(updatedPin) => setVerifiedAdminPin(updatedPin)}
          onExitAdmin={() => {
            setVerifiedAdminPin(null);
            setAdminInitialOverview(null);
            setScreen('dashboard');
          }}
        />
      )}

      <AdminPinModal
        open={adminPinOpen}
        onClose={() => setAdminPinOpen(false)}
        onVerified={(pin, overview) => {
          setVerifiedAdminPin(pin);
          setAdminInitialOverview(overview);
          setAdminPinOpen(false);
          setScreen('admin');
        }}
      />

      <GalleryPermissionModal
        open={permissionModalOpen}
        status={permissionStatus}
        onAllowFolder={connectFolder}
        onImportFiles={(files) => importFiles(files, false)}
        onDeny={denyPermission}
        onClose={() => setPermissionModalOpen(false)}
        onRevoke={revokePermission}
      />
    </>
  );
}

export default App;
