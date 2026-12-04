import { CheckCircle2, Info, X } from 'lucide-react';
import { DashboardScreen } from './components/DashboardScreen';
import { GalleryPermissionModal } from './components/GalleryPermissionModal';
import { ReviewDeletesScreen } from './components/ReviewDeletesScreen';
import { SwipeStage } from './components/SwipeStage';
import { useSwipeGallery } from './hooks/useSwipeGallery';

export function App() {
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
          filter={filter}
          sortBy={sortBy}
          sortOrder={sortOrder}
          history={history}
          onFilterChange={setFilter}
          onSortByChange={setSortBy}
          onSortOrderToggle={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
          onOpenPermissions={() => setPermissionModalOpen(true)}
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
