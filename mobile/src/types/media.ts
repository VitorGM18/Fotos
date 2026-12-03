export type MobileFilter =
  | 'all'
  | 'old'
  | 'screenshots'
  | 'duplicates'
  | 'similar'
  | 'videos'
  | 'large';

export type MobileSortBy = 'date' | 'size' | 'type';

export interface MobileMediaAsset {
  id: string;
  uri: string;
  filename: string;
  mediaType: 'photo' | 'video';
  width: number;
  height: number;
  duration: number;
  creationTime: number;
  sizeBytes: number;
  isScreenshot: boolean;
  isOld: boolean;
  isLarge: boolean;
  isDuplicate: boolean;
  isSimilar: boolean;
}

export interface MobileSessionRecord {
  id: string;
  endedAt: string;
  filterLabel: string;
  reviewedCount: number;
  keptCount: number;
  deletedCount: number;
  freedBytes: number;
}
