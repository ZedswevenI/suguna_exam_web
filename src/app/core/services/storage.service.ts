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
      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error);
      };
    });
    return this.dbPromise;
  }

  // ── Fast synchronous localStorage helpers (session / active flags) ────────

  saveUser(data: StudentLoginResponse): void {
    sessionStorage.setItem('web_exam_user', JSON.stringify(data));
    try {
      localStorage.removeItem('user');
    } catch {
      // Legacy cleanup must not invalidate a successfully saved tab session.
    }
  }

  getUser(): StudentLoginResponse | null {
    try {
      const raw = sessionStorage.getItem('web_exam_user');
      if (!raw) return null;
      return JSON.parse(raw) as StudentLoginResponse;
    } catch {
      return null;
    }
  }

  clearUser(): void {
    sessionStorage.removeItem('web_exam_user');
  }

  get isLoggedIn(): boolean {
    return !!this.getUser()?.data;
  }

  get scope(): string | null {
    const user = this.getUser()?.data;
    if (!user?.tenantId || !user.admissionNo) return null;
    return `student/${encodeURIComponent(user.tenantId)}/${encodeURIComponent(user.admissionNo)}/`;
  }

  setActiveExamId(examId: string | null): void {
    const scope = this.scope;
    if (!scope) return;
    if (examId) {
      localStorage.setItem(`${scope}active_exam_id`, examId);
    } else {
      localStorage.removeItem(`${scope}active_exam_id`);
    }
  }

  getActiveExamId(): string | null {
    const scope = this.scope;
    return scope ? localStorage.getItem(`${scope}active_exam_id`) : null;
  }

  // ── IndexedDB async KV store (large papers, base64 images, progress) ─────

  async save(key: string, value: any, scope = this.scope): Promise<void> {
    if (!scope) throw new Error('Sign in to save your work.');
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, scope + key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  async read<T = any>(key: string, scope = this.scope): Promise<T | null> {
    if (!scope) return null;
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(scope + key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async remove(key: string, scope = this.scope): Promise<void> {
    if (!scope) return;
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(scope + key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getAllKeys(scope = this.scope): Promise<string[]> {
    if (!scope) return [];
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys(IDBKeyRange.bound(scope, scope + '\uffff'));
      req.onsuccess = () => resolve((req.result as string[]).map((key) => key.slice(scope.length)));
      req.onerror = () => reject(req.error);
    });
  }

  async getAllEntries(): Promise<Array<{ key: string; value: any }>> {
    const scope = this.scope;
    const keys = await this.getAllKeys(scope);
    return Promise.all(
      keys.map(async (key) => ({
        key,
        value: await this.read(key, scope),
      }))
    );
  }

  async saveOnce<T>(key: string, value: T, scope: string): Promise<T> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.get(scope + key);
      let saved: T;
      request.onsuccess = () => {
        saved = request.result ?? value;
        if (request.result == null) store.add(value, scope + key);
      };
      tx.oncomplete = () => resolve(saved);
      tx.onabort = () => reject(tx.error);
    });
  }

  async updateExam(examId: string, changes: Record<string, unknown>, scope: string): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const key = scope + 'exam_' + examId;
      const request = store.get(key);
      request.onsuccess = () => {
        if (request.result) store.put({ ...request.result, ...changes }, key);
        else tx.abort();
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('The saved exam is no longer available.'));
    });
  }

  async confirmSubmission(examId: string, receipt: { attemptId: string; resultId: string }, scope: string): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const paperKey = scope + 'exam_' + examId;
      const request = store.get(paperKey);
      request.onsuccess = () => {
        if (request.result) store.put({ ...request.result, completed: true, receipt }, paperKey);
        store.delete(scope + 'exam_progress_' + receipt.attemptId);
        store.delete(scope + 'exam_submission_' + examId);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    if (this.scope === scope && this.getActiveExamId() === examId) this.setActiveExamId(null);
  }

  async confirmAssignmentSubmission(
    testId: string,
    receipt: { assignmentResultId: string; testId: string; numberOfReattempts: number; obtainedMarks?: number; totalMarks?: number; correctCount?: number; wrongCount?: number; skippedCount?: number; cgpa?: number; completedAt?: number },
    answers: unknown[],
    scope: string
  ): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const paperKey = scope + 'test_' + testId;
      const request = store.get(paperKey);
      request.onsuccess = () => {
        if (request.result) {
          store.put({
            ...request.result,
            completed: true,
            pendingSync: false,
            receipt,
            result: { answers, receipt },
            syncedAt: new Date().toISOString(),
          }, paperKey);
        }
        store.delete(scope + 'test_progress_' + testId);
        store.delete(scope + 'assignment_submission_' + testId);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  }

  isProtectedKey(key: string): boolean {
    const activeExam = this.getActiveExamId();
    return key.startsWith('exam_submission_')
      || key.startsWith('assignment_submission_')
      || key.startsWith('exam_progress_')
      || key.startsWith('test_progress_')
      || (!!activeExam && key === `exam_${activeExam}`);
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
      } else if (key.startsWith('exam_submission_')) {
        type = 'exam';
        title = value?.examName || 'Saved exam submission';
      } else if (key.startsWith('assignment_submission_')) {
        type = 'assignment';
        title = value?.testName || 'Saved assignment submission';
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
    const scope = this.scope;
    if (!scope) return;
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const request = tx.objectStore(STORE_NAME).openCursor(IDBKeyRange.bound(scope, scope + '\uffff'));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const key = String(cursor.key).slice(scope.length);
        if (!this.isProtectedKey(key)) cursor.delete();
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
