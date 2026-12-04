import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Linking,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { SwipeCard } from './src/components/SwipeCard';
import {
  deleteAuthorizedAssets,
  getGalleryPermissionStatus,
  loadDeviceMedia,
  requestGalleryPermissions,
  upgradeLimitedPermissions,
} from './src/services/mediaLibrary';
import { listSessions, saveSession } from './src/services/sqlite';
import { syncMobileSessionToSupabase } from './src/services/supabase';
import type { MobileFilter, MobileMediaAsset, MobileSessionRecord } from './src/types/media';

type Screen = 'dashboard' | 'swipe' | 'review';

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('dashboard');
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [canAskAgain, setCanAskAgain] = useState<boolean>(true);
  const [accessPrivileges, setAccessPrivileges] = useState<'all' | 'limited' | 'none'>('none');
  const [assets, setAssets] = useState<MobileMediaAsset[]>([]);
  const [filter, setFilter] = useState<MobileFilter>('all');
  const [keptIds, setKeptIds] = useState<Set<string>>(new Set());
  const [deleteIds, setDeleteIds] = useState<Set<string>>(new Set());
  const [undoStack, setUndoStack] = useState<Array<{ id: string; decision: 'keep' | 'delete' }>>([]);
  const [sessions, setSessions] = useState<MobileSessionRecord[]>([]);

  const checkExistingPermission = async () => {
    const perm = await getGalleryPermissionStatus();
    setHasPermission(perm.granted);
    setCanAskAgain(perm.canAskAgain);
    setAccessPrivileges(perm.accessPrivileges);
    if (perm.granted) {
      const items = await loadDeviceMedia(600);
      setAssets(items);
    }
    const history = await listSessions();
    setSessions(history);
  };

  const askForGalleryPermission = async () => {
    const perm = await requestGalleryPermissions();
    setHasPermission(perm.granted);
    setCanAskAgain(perm.canAskAgain);
    setAccessPrivileges(perm.accessPrivileges);
    if (perm.granted) {
      const items = await loadDeviceMedia(600);
      setAssets(items);
    }
  };

  const handleUpgradeLimited = async () => {
    const perm = await upgradeLimitedPermissions();
    setHasPermission(perm.granted);
    setAccessPrivileges(perm.accessPrivileges);
    if (perm.granted) {
      const items = await loadDeviceMedia(600);
      setAssets(items);
    }
  };

  useEffect(() => {
    void checkExistingPermission();
  }, []);

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      if (filter === 'old') return a.isOld;
      if (filter === 'screenshots') return a.isScreenshot;
      if (filter === 'duplicates') return a.isDuplicate;
      if (filter === 'similar') return a.isSimilar;
      if (filter === 'videos') return a.mediaType === 'video';
      if (filter === 'large') return a.isLarge;
      return true;
    });
  }, [assets, filter]);

  const queue = useMemo(
    () => filteredAssets.filter((a) => !keptIds.has(a.id) && !deleteIds.has(a.id)),
    [filteredAssets, keptIds, deleteIds]
  );

  const markedItems = useMemo(
    () => assets.filter((a) => deleteIds.has(a.id)),
    [assets, deleteIds]
  );

  const handleSwipe = (id: string, dir: 'left' | 'right') => {
    const decision = dir === 'left' ? 'delete' : 'keep';
    if (decision === 'keep') {
      setKeptIds((p) => new Set(p).add(id));
    } else {
      setDeleteIds((p) => new Set(p).add(id));
    }
    setUndoStack((p) => [...p, { id, decision }]);
  };

  const handleUndo = () => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      if (last.decision === 'keep') {
        setKeptIds((p) => {
          const n = new Set(p);
          n.delete(last.id);
          return n;
        });
      } else {
        setDeleteIds((p) => {
          const n = new Set(p);
          n.delete(last.id);
          return n;
        });
      }
      return prev.slice(0, -1);
    });
  };

  const handleConfirmDelete = () => {
    const totalBytes = markedItems.reduce((s, a) => s + a.sizeBytes, 0);
    Alert.alert(
      'Confirmar exclusão',
      `Deseja mover ${markedItems.length} arquivos (${formatBytes(totalBytes)}) para a lixeira do dispositivo?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            const ids = markedItems.map((m) => m.id);
            const ok = await deleteAuthorizedAssets(ids);
            if (ok) {
              setAssets((prev) => prev.filter((a) => !deleteIds.has(a.id)));
              setDeleteIds(new Set());
              const sessionRecord: MobileSessionRecord = {
                id: `mob-${Date.now()}`,
                endedAt: new Date().toISOString(),
                filterLabel: filter,
                reviewedCount: undoStack.length,
                keptCount: keptIds.size,
                deletedCount: ids.length,
                freedBytes: totalBytes,
              };
              await saveSession(sessionRecord);
              void syncMobileSessionToSupabase(sessionRecord);
              setSessions(await listSessions());
              setScreen('dashboard');
            }
          },
        },
      ]
    );
  };

  const totalUsed = assets.reduce((s, a) => s + a.sizeBytes, 0);
  const photoCount = assets.filter((a) => a.mediaType === 'photo').length;
  const videoCount = assets.filter((a) => a.mediaType === 'video').length;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#0B0D14' }}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.root}>
        {screen === 'dashboard' && (
          <ScrollView contentContainerStyle={styles.scroll}>
            <Text style={styles.brand}>SWIPE GALLERY</Text>
            <Text style={styles.subtitle}>Organize sua galeria deslizando</Text>

            {hasPermission === true && accessPrivileges === 'limited' && (
              <View style={styles.permCard}>
                <Text style={styles.permText}>
                  Você liberou acesso limitado apenas a algumas fotos. Para organizar toda a galeria, libere acesso total.
                </Text>
                <TouchableOpacity
                  style={[styles.cta, { marginTop: 12 }]}
                  onPress={handleUpgradeLimited}
                >
                  <Text style={styles.ctaText}>Liberar acesso total à galeria</Text>
                </TouchableOpacity>
              </View>
            )}

            {hasPermission === false && (
              <View style={styles.permCard}>
                <Text style={styles.permText}>
                  O SWIPE GALLERY precisa de permissão para ler suas fotos e vídeos localmente. Nada sai do seu dispositivo.
                </Text>
                <TouchableOpacity
                  style={[styles.cta, { marginTop: 12 }]}
                  onPress={
                    canAskAgain ? askForGalleryPermission : () => Linking.openSettings()
                  }
                >
                  <Text style={styles.ctaText}>
                    {canAskAgain
                      ? 'Permitir acesso à galeria'
                      : 'Abrir Configurações do Celular'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.statsGrid}>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Fotos</Text>
                <Text style={styles.statValue}>{photoCount}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Vídeos</Text>
                <Text style={styles.statValue}>{videoCount}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statLabel}>Espaço</Text>
                <Text style={styles.statValue}>{formatBytes(totalUsed)}</Text>
              </View>
            </View>

            <View style={styles.filterRow}>
              {(
                [
                  ['all', 'Todas'],
                  ['old', 'Antigas'],
                  ['screenshots', 'Prints'],
                  ['duplicates', 'Duplicadas'],
                  ['similar', 'Semelhantes'],
                  ['videos', 'Vídeos'],
                  ['large', 'Grandes'],
                ] as const
              ).map(([id, label]) => (
                <TouchableOpacity
                  key={id}
                  onPress={() => setFilter(id)}
                  style={[styles.pill, filter === id && styles.pillActive]}
                >
                  <Text style={styles.pillText}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={styles.cta}
              onPress={() => setScreen('swipe')}
              disabled={queue.length === 0}
            >
              <Text style={styles.ctaText}>COMEÇAR ORGANIZAÇÃO ({queue.length})</Text>
            </TouchableOpacity>

            {filteredAssets.length > 0 && (
              <TouchableOpacity
                style={styles.selectAllBtn}
                onPress={() => {
                  setDeleteIds((prev) => {
                    const next = new Set(prev);
                    for (const item of filteredAssets) next.add(item.id);
                    return next;
                  });
                  setScreen('review');
                }}
              >
                <Text style={styles.selectAllText}>
                  Selecionar todas deste filtro ({filteredAssets.length})
                </Text>
              </TouchableOpacity>
            )}

            {markedItems.length > 0 && (
              <TouchableOpacity
                style={styles.reviewBtn}
                onPress={() => setScreen('review')}
              >
                <Text style={styles.reviewBtnText}>
                  Revisar exclusões ({markedItems.length})
                </Text>
              </TouchableOpacity>
            )}

            <Text style={styles.sectionTitle}>Últimas sessões (SQLite)</Text>
            {sessions.map((s) => (
              <View key={s.id} style={styles.sessionRow}>
                <Text style={styles.sessionTitle}>{s.filterLabel}</Text>
                <Text style={styles.sessionSub}>
                  {s.keptCount} mantidas • {s.deletedCount} excluídas
                </Text>
              </View>
            ))}
          </ScrollView>
        )}

        {screen === 'swipe' && (
          <View style={styles.swipeContainer}>
            <View style={styles.topBar}>
              <TouchableOpacity onPress={() => setScreen('dashboard')}>
                <Text style={styles.navBtn}>Voltar</Text>
              </TouchableOpacity>
              <Text style={styles.navCenter}>{queue.length} restantes</Text>
              <TouchableOpacity onPress={() => setScreen('review')}>
                <Text style={[styles.navBtn, { color: '#EF4444' }]}>
                  Excluir ({markedItems.length})
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.deck}>
              {queue.slice(0, 2).reverse().map((asset, idx, arr) => (
                <SwipeCard
                  key={asset.id}
                  asset={asset}
                  isTop={idx === arr.length - 1}
                  onSwipeComplete={(dir) => handleSwipe(asset.id, dir)}
                />
              ))}
            </View>

            <View style={styles.bottomActions}>
              <TouchableOpacity style={styles.actionCircle} onPress={handleUndo}>
                <Text style={{ color: '#8B5CF6', fontWeight: '800' }}>↺</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionCircle, { borderColor: '#EF4444' }]}
                onPress={() => queue[0] && handleSwipe(queue[0].id, 'left')}
              >
                <Text style={{ color: '#EF4444', fontWeight: '800' }}>✕</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionCircle, { borderColor: '#22C55E' }]}
                onPress={() => queue[0] && handleSwipe(queue[0].id, 'right')}
              >
                <Text style={{ color: '#22C55E', fontWeight: '800' }}>✓</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {screen === 'review' && (
          <View style={styles.swipeContainer}>
            <View style={styles.topBar}>
              <TouchableOpacity onPress={() => setScreen('dashboard')}>
                <Text style={styles.navBtn}>Voltar</Text>
              </TouchableOpacity>
              <Text style={styles.navCenter}>Revisar exclusões</Text>
              <TouchableOpacity onPress={() => setDeleteIds(new Set())}>
                <Text style={styles.navBtn}>Cancelar</Text>
              </TouchableOpacity>
            </View>

            <FlatList
              data={markedItems}
              numColumns={3}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.gridThumb}
                  onPress={() =>
                    setDeleteIds((prev) => {
                      const n = new Set(prev);
                      n.delete(item.id);
                      return n;
                    })
                  }
                >
                  <Image source={{ uri: item.uri }} style={{ width: '100%', height: '100%' }} />
                </TouchableOpacity>
              )}
            />

            <TouchableOpacity
              style={[styles.cta, { backgroundColor: '#EF4444', margin: 16 }]}
              onPress={handleConfirmDelete}
              disabled={markedItems.length === 0}
            >
              <Text style={styles.ctaText}>
                Confirmar exclusão ({markedItems.length})
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0D14' },
  scroll: { padding: 20, gap: 16 },
  brand: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: 2 },
  subtitle: { color: 'rgba(255,255,255,0.65)', fontSize: 13 },
  permCard: { backgroundColor: '#171A24', padding: 16, borderRadius: 18, borderWidth: 1, borderColor: '#8B5CF6' },
  permText: { color: '#FFFFFF', fontWeight: '700' },
  statsGrid: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, backgroundColor: '#171A24', padding: 14, borderRadius: 18 },
  statLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },
  statValue: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginTop: 4 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { backgroundColor: '#171A24', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  pillActive: { backgroundColor: '#8B5CF6' },
  pillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  cta: { backgroundColor: '#6366F1', paddingVertical: 16, borderRadius: 18, alignItems: 'center' },
  ctaText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  selectAllBtn: { backgroundColor: '#171A24', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', paddingVertical: 13, borderRadius: 18, alignItems: 'center' },
  selectAllText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  reviewBtn: { backgroundColor: 'rgba(239,68,68,0.16)', paddingVertical: 14, borderRadius: 18, alignItems: 'center' },
  reviewBtnText: { color: '#EF4444', fontWeight: '800' },
  sectionTitle: { color: '#FFFFFF', fontWeight: '800', marginTop: 8 },
  sessionRow: { backgroundColor: '#171A24', padding: 12, borderRadius: 14 },
  sessionTitle: { color: '#FFFFFF', fontWeight: '700' },
  sessionSub: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 2 },
  swipeContainer: { flex: 1, paddingHorizontal: 16 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14 },
  navBtn: { color: '#FFFFFF', fontWeight: '700' },
  navCenter: { color: 'rgba(255,255,255,0.8)', fontWeight: '700' },
  deck: { flex: 1, marginVertical: 12 },
  bottomActions: { flexDirection: 'row', justifyContent: 'center', gap: 24, paddingVertical: 18 },
  actionCircle: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#171A24', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  gridThumb: { flex: 1 / 3, aspectRatio: 1, margin: 3, borderRadius: 12, overflow: 'hidden' },
});
