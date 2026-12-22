import { Injectable } from '@angular/core';
import { StudentLoginResponse } from '../models/exam.models';

const DB_NAME = 'zedsweven_exam_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv_store';

export interface StorageItemMeta {
  key: string;
  type: 'exam' | 'assignment' | 'progress' | 'cache' | 'other';
  title: string;
  sizeBytes: number;
  completed?: boolean;
  pendingSync?: boolean;
  timestamp?: string;
}

@Injectable({ providedIn: 'root' })
export class StorageService {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.dbPromise;
  }

  // ── Fast synchronous localStorage helpers (session / active flags) ────────

  saveUser(data: StudentLoginResponse): void {
    localStorage.setItem('user', JSON.stringify(data));
  }

  getUser(): StudentLoginResponse | null {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StudentLoginResponse;
    } catch {
      return null;
    }
  }

  clearUser(): void {
    localStorage.removeItem('user');
  }

  get isLoggedIn(): boolean {
    return !!this.getUser()?.data;
  }

  setActiveExamId(examId: string | null): void {
    if (examId) {
      localStorage.setItem('active_exam_id', examId);
    } else {
      localStorage.removeItem('active_exam_id');
    }
  }

  getActiveExamId(): string | null {
    return localStorage.getItem('active_exam_id');
  }

  // ── IndexedDB async KV store (large papers, base64 images, progress) ─────

  async save(key: string, value: any): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async read<T = any>(key: string): Promise<T | null> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async remove(key: string): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getAllKeys(): Promise<string[]> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) || []);
      req.onerror = () => reject(req.error);
    });
  }

  async getAllEntries(): Promise<Array<{ key: string; value: any }>> {
    const keys = await this.getAllKeys();
    const results: Array<{ key: string; value: any }> = [];
    for (const key of keys) {
      const value = await this.read(key);
      results.push({ key, value });
    }
    return results;
  }

  async getStorageSummary(): Promise<StorageItemMeta[]> {
    const entries = await this.getAllEntries();
    return entries.map(({ key, value }) => {
      let sizeBytes = 0;
      try {
        sizeBytes = new Blob([JSON.stringify(value)]).size;
      } catch {
        sizeBytes = 0;
      }
      let type: StorageItemMeta['type'] = 'other';
      let title = key;
      if (key.startsWith('exam_progress_') || key.startsWith('test_progress_')) {
        type = 'progress';
        title = `Backup Progress (${key.replace('exam_progress_', '').replace('test_progress_', '')})`;
      } else if (key.startsWith('exam_') && !key.startsWith('exam_list_cache_')) {
        type = 'exam';
        title = value?.examName || value?.examCode || key;
      } else if (key.startsWith('test_')) {
        type = 'assignment';
        title = value?.testJson?.data?.testName || value?.testName || key;
      } else if (key.includes('cache') || key === 'subjects' || key === 'topics') {
        type = 'cache';
      }
      return {
        key,
        type,
        title,
        sizeBytes,
        completed: value?.completed,
        pendingSync: value?.pendingSync,
        timestamp: value?.timestamp || (value?.lastSavedAtMs ? new Date(value.lastSavedAtMs).toISOString() : undefined),
      };
    });
  }

  async clearAllExceptUser(): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    localStorage.removeItem('active_exam_id');
  }
}
