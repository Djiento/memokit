export type OfflineMemoRow = {
  id: string;
  [key: string]: unknown;
};

export type OfflineQueueOperation = {
  id: string;
  ownerId: string;
  deviceId: string;
  operation: "CREATE" | "UPDATE" | "DELETE" | "FAVORITE";
  entityId: string;
  memoId: string;
  payload: Record<string, unknown>;
  baseRevision: number;
  createdAt: string;
  lastAttemptAt: string | null;
  attempts: number;
  status: "PENDING" | "PROCESSING" | "FAILED" | "CONFLICT";
  error: string | null;
};

export type OfflineSyncConflict = {
  id: string;
  ownerId: string;
  memoId: string;
  operationId: string;
  operation: "CREATE" | "UPDATE" | "DELETE";
  localPayload: Record<string, unknown>;
  remote: OfflineMemoRow;
  status: "OPEN";
  createdAt: string;
  resolutionOperationId?: string;
};

export type OfflineStoreApi = {
  activeAccountId(): string | null;
  applyRemoteChanges(ownerId: string, changes: Array<{ memo: OfflineMemoRow }>): Promise<void>;
  applySyncResult(ownerId: string, result: Record<string, unknown>): Promise<void>;
  cacheMemos(ownerId: string, rows: unknown[]): Promise<void>;
  cacheOptions(ownerId: string, options: unknown): Promise<void>;
  cacheResources(ownerId: string, rows: unknown[]): Promise<void>;
  claimQueue(ownerId: string, limit: number): Promise<OfflineQueueOperation[]>;
  clearAll(): Promise<void>;
  completeConflict(ownerId: string, conflictId: string, remote: OfflineMemoRow | null): Promise<void>;
  deleteMemo(ownerId: string, memoId: string): Promise<void>;
  filterMemos(memos: OfflineMemoRow[], filters: Record<string, unknown>): OfflineMemoRow[];
  getConflicts(ownerId: string): Promise<OfflineSyncConflict[]>;
  getDeviceId(): string;
  getDeviceName(): string;
  getMemo(ownerId: string, memoId: string): Promise<OfflineMemoRow | null>;
  getMemos(ownerId: string): Promise<OfflineMemoRow[]>;
  getOptions(ownerId: string, kind?: string): Promise<OfflineMemoRow[]>;
  getPreferences(ownerId: string): Promise<unknown>;
  getQueue(ownerId: string): Promise<OfflineQueueOperation[]>;
  getResources(ownerId: string): Promise<OfflineMemoRow[]>;
  getSyncState(ownerId: string): Promise<Record<string, unknown> | null>;
  getStorageEstimate(): Promise<StorageEstimate | null>;
  memoPayloadFor(ownerId: string, memoId: string): Promise<Record<string, unknown> | null>;
  normalizeQueue(ownerId: string): Promise<void>;
  recoverInterrupted(ownerId: string): Promise<void>;
  releaseQueue(ownerId: string, operationIds: string[], message: string): Promise<void>;
  reconcileAccount(ownerId: string | null): Promise<string | null>;
  recordView(ownerId: string, memoId: string): Promise<void>;
  retryFailedOperation(ownerId: string, operationId: string): Promise<string>;
  saveMemo(ownerId: string, memo: OfflineMemoRow, operation: "CREATE" | "UPDATE"): Promise<void>;
  saveDeviceName(name: string): void;
  savePreferences(ownerId: string, preferences: unknown): Promise<void>;
  setSyncState(ownerId: string, state: Record<string, unknown>): Promise<void>;
  setConflictResolutionId(ownerId: string, conflictId: string, operationId: string): Promise<void>;
  setFavorite(ownerId: string, memoId: string, isFavorite: boolean): Promise<void>;
  updateConflictRemote(ownerId: string, conflictId: string, remote: OfflineMemoRow): Promise<void>;
};

declare global {
  interface Window {
    MemoKitOfflineStore?: OfflineStoreApi;
  }
}

export {};
