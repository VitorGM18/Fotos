export type MediaKind = 'photo' | 'video';

export type OrganizationFilter =
  | 'all'
  | 'old'
  | 'screenshots'
  | 'duplicates'
  | 'similar'
  | 'videos'
  | 'large';

export type SortBy = 'date' | 'size' | 'type';
export type SortOrder = 'desc' | 'asc';

export type SwipeDecision = 'keep' | 'delete';

export interface LocalMediaFile {
  id: string;
  name: string;
  relativePath: string;
  kind: MediaKind;
  mimeType: string;
  format: string;
  sizeBytes: number;
  width: number;
  height: number;
  durationSeconds?: number;
  createdAt: string;
  objectUrl: string;
  file: File;
  // Optional File System Access handles for genuine local folder deletion
  parentDirHandle?: FileSystemDirectoryHandle;
  entryName?: string;
}

export interface AnalyzedMedia extends LocalMediaFile {
  dHash: string;
  sharpnessScore: number;
  isDuplicate: boolean;
  duplicateGroupId: string | null;
  isSimilar: boolean;
  similarGroupId: string | null;
  isScreenshot: boolean;
  isOld: boolean;
  isLarge: boolean;
  isPotentiallyReclaimable: boolean;
  tags: string[];
}

export interface SwipeActionRecord {
  itemId: string;
  decision: SwipeDecision;
  timestamp: number;
}

export interface SessionHistoryItem {
  id: string;
  startedAt: string;
  endedAt: string;
  filterLabel: string;
  reviewedCount: number;
  keptCount: number;
  markedDeleteCount: number;
  deletedCount: number;
  freedBytes: number;
}

export type AppScreen = 'dashboard' | 'swipe' | 'review' | 'admin';

export type UserRole = 'user' | 'admin';

export interface UserProfile {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  lastSeenAt: string;
  createdAt: string;
}

export interface AdminUserSummary extends UserProfile {
  sessionsCount: number;
  totalFreedBytes: number;
}

export interface AdminOverview {
  totalUsers: number;
  adminCount: number;
  activeLast24h: number;
  activeLast7d: number;
  totalSessions: number;
  totalFreedBytes: number;
  users: AdminUserSummary[];
}

export type GalleryPermissionStatus =
  | 'prompt'
  | 'granted-readwrite'
  | 'granted-readonly'
  | 'denied';

