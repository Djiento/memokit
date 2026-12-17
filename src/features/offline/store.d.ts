export type OfflineMemoRow = {
  id: string;
  [key: string]: unknown;
};

export type OfflineStoreApi = {
  activeAccountId(): string | null;
  cacheMemos(ownerId: string, rows: unknown[]): Promise<void>;
  cacheOptions(ownerId: string, options: unknown): Promise<void>;
  cacheResources(ownerId: string, rows: unknown[]): Promise<void>;
  clearAll(): Promise<void>;
  deleteMemo(ownerId: string, memoId: string): Promise<void>;
  filterMemos(memos: OfflineMemoRow[], filters: Record<string, unknown>): OfflineMemoRow[];
  getMemo(ownerId: string, memoId: string): Promise<OfflineMemoRow | null>;
  getMemos(ownerId: string): Promise<OfflineMemoRow[]>;
  getOptions(ownerId: string, kind?: string): Promise<OfflineMemoRow[]>;
  getPreferences(ownerId: string): Promise<unknown>;
  getQueue(ownerId: string): Promise<Array<{ status: string }>>;
  getResources(ownerId: string): Promise<OfflineMemoRow[]>;
  getStorageEstimate(): Promise<StorageEstimate | null>;
  reconcileAccount(ownerId: string | null): Promise<string | null>;
  recordView(ownerId: string, memoId: string): Promise<void>;
  saveMemo(ownerId: string, memo: OfflineMemoRow, operation: "CREATE" | "UPDATE", associationsChanged?: boolean): Promise<void>;
  savePreferences(ownerId: string, preferences: unknown): Promise<void>;
  setFavorite(ownerId: string, memoId: string, isFavorite: boolean): Promise<void>;
};

declare global {
  interface Window {
    MemoKitOfflineStore?: OfflineStoreApi;
  }
}

export {};
