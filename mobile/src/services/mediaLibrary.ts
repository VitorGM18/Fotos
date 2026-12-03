import * as FileSystem from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import type { MobileMediaAsset } from '../types/media';

const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

export interface GalleryPermissionResult {
  granted: boolean;
  canAskAgain: boolean;
  accessPrivileges: 'all' | 'limited' | 'none';
}

export async function getGalleryPermissionStatus(): Promise<GalleryPermissionResult> {
  const res = await MediaLibrary.getPermissionsAsync(false);
  const accessPrivileges =
    res.accessPrivileges ?? (res.status === 'granted' ? 'all' : 'none');
  return {
    granted: res.status === 'granted',
    canAskAgain: res.canAskAgain,
    accessPrivileges,
  };
}

export async function requestGalleryPermissions(): Promise<GalleryPermissionResult> {
  const res = await MediaLibrary.requestPermissionsAsync(false);
  const accessPrivileges =
    res.accessPrivileges ?? (res.status === 'granted' ? 'all' : 'none');
  return {
    granted: res.status === 'granted',
    canAskAgain: res.canAskAgain,
    accessPrivileges,
  };
}

export async function upgradeLimitedPermissions(): Promise<GalleryPermissionResult> {
  try {
    await MediaLibrary.presentPermissionsPickerAsync();
  } catch {
    // Fallback handled by caller via getGalleryPermissionStatus
  }
  return getGalleryPermissionStatus();
}

export async function loadDeviceMedia(maxAssets = 600): Promise<MobileMediaAsset[]> {
  const allAssets: MediaLibrary.Asset[] = [];
  let after: string | undefined;
  let hasNextPage = true;

  while (hasNextPage && allAssets.length < maxAssets) {
    const page = await MediaLibrary.getAssetsAsync({
      first: Math.min(200, maxAssets - allAssets.length),
      after,
      mediaType: [MediaLibrary.MediaType.photo, MediaLibrary.MediaType.video],
      sortBy: [[MediaLibrary.SortBy.creationTime, false]],
    });
    allAssets.push(...page.assets);
    hasNextPage = page.hasNextPage;
    after = page.endCursor;
    if (page.assets.length === 0) break;
  }

  const now = Date.now();
  const seenKeyCounts = new Map<string, number>();

  const enriched = await Promise.all(
    allAssets.map(async (asset) => {
      let sizeBytes = 0;
      let localUri = asset.uri;
      try {
        const info = await MediaLibrary.getAssetInfoAsync(asset);
        localUri = info.localUri ?? asset.uri;
        if (localUri) {
          const fsInfo = await FileSystem.getInfoAsync(localUri);
          if (fsInfo.exists && 'size' in fsInfo && typeof fsInfo.size === 'number') {
            sizeBytes = fsInfo.size;
          }
        }
      } catch {
        // Keep 0 if OS withholds size
      }

      const aspect = asset.height / Math.max(1, asset.width);
      const isScreenshot =
        /screenshot|captura|screen/i.test(asset.filename) ||
        (asset.mediaType === 'photo' && aspect >= 1.85);
      const isOld = now - asset.creationTime > SIX_MONTHS_MS;
      const isLarge =
        (asset.mediaType === 'video' && sizeBytes >= 40 * 1024 * 1024) ||
        sizeBytes >= 12 * 1024 * 1024;

      // Exact size+dimension signature for fast local duplicate candidate grouping
      const dupKey = `${asset.width}x${asset.height}:${sizeBytes}`;
      if (sizeBytes > 0) {
        seenKeyCounts.set(dupKey, (seenKeyCounts.get(dupKey) ?? 0) + 1);
      }

      return {
        id: asset.id,
        uri: localUri,
        filename: asset.filename,
        mediaType: (asset.mediaType === 'video' ? 'video' : 'photo') as 'photo' | 'video',
        width: asset.width,
        height: asset.height,
        duration: asset.duration ?? 0,
        creationTime: asset.creationTime,
        sizeBytes,
        isScreenshot,
        isOld,
        isLarge,
        isDuplicate: false,
        isSimilar: false,
        _dupKey: dupKey,
      };
    })
  );

  // Flag duplicates & near-time burst shots locally
  return enriched.map((item, idx) => {
    const isDuplicate =
      item.sizeBytes > 0 && (seenKeyCounts.get(item._dupKey) ?? 0) > 1;
    const prev = enriched[idx - 1];
    const next = enriched[idx + 1];
    const isBurst =
      !isDuplicate &&
      item.mediaType === 'photo' &&
      ((prev && Math.abs(prev.creationTime - item.creationTime) < 4000) ||
        (next && Math.abs(next.creationTime - item.creationTime) < 4000));

    const { _dupKey: _ignored, ...clean } = item;
    return {
      ...clean,
      isDuplicate,
      isSimilar: Boolean(isBurst),
    };
  });
}

/**
 * Uses native MediaLibrary.deleteAssetsAsync so Android/iOS prompts the user
 * with the OS confirmation / trash flow before removing files.
 */
export async function deleteAuthorizedAssets(assetIds: string[]): Promise<boolean> {
  if (assetIds.length === 0) return false;
  return MediaLibrary.deleteAssetsAsync(assetIds);
}
