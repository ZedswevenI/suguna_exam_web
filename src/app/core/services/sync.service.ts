import { Injectable, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { ApiService } from './api.service';
import { NetworkService } from './network.service';
import { StorageService } from './storage.service';
import { SessionService } from './session.service';

@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly api = inject(ApiService);
  private readonly storage = inject(StorageService);
  private readonly network = inject(NetworkService);
  private readonly session = inject(SessionService);

  private readonly pendingCountSubject = new BehaviorSubject<number>(0);
  readonly pendingCount$ = this.pendingCountSubject.asObservable();

  private syncing = false;

  constructor() {
    // Automatically retry pending exam submissions whenever internet comes back
    this.network.online$.subscribe((online) => {
      if (online) {
        this.syncPendingExamSubmissions();
      }
    });
  }

  async refreshPendingCount(): Promise<number> {
    const currentAdm = this.session.userData?.admissionNo || '';
    const keys = await this.storage.getAllKeys();
    let count = 0;
    for (const key of keys) {
      if (!key.startsWith('exam_') || key.startsWith('exam_progress_') || key.startsWith('exam_list_cache_')) {
        continue;
      }
      const entry = await this.storage.read(key);
      if (entry?.pendingSync === true && entry?.examPayload) {
        if (currentAdm && entry.examPayload.admissionNo && entry.examPayload.admissionNo !== currentAdm) {
          continue;
        }
        count++;
      }
    }
    this.pendingCountSubject.next(count);
    return count;
  }

  async syncPendingExamSubmissions(): Promise<number> {
    if (this.syncing || !this.network.isOnline) {
      return 0;
    }
    const currentAdm = this.session.userData?.admissionNo || '';
    if (!currentAdm) return 0;

    this.syncing = true;
    let synced = 0;

    try {
      const keys = await this.storage.getAllKeys();
      for (const key of keys) {
        if (!key.startsWith('exam_') || key.startsWith('exam_progress_') || key.startsWith('exam_list_cache_')) {
          continue;
        }
        const entry = await this.storage.read(key);
        if (!entry || entry.pendingSync !== true || !entry.examPayload) continue;
        // Never submit another student's pending exam with the active student's sessionToken
        if (entry.examPayload.admissionNo && entry.examPayload.admissionNo !== currentAdm) {
          continue;
        }

        try {
          const response = await this.api.submitExamResult(entry.examPayload);
          if (response?.status === true) {
            await this.storage.save(key, {
              ...entry,
              pendingSync: false,
              syncedAt: new Date().toISOString(),
            });
            const examId = key.replace(/^exam_/, '');
            await this.storage.remove(`exam_progress_${examId}`);
            if (this.storage.getActiveExamId() === examId) {
              this.storage.setActiveExamId(null);
            }
            synced++;
          }
        } catch (err: any) {
          // 409 means already submitted on server — mark synced cleanly
          if (err?.status === 409) {
            await this.storage.save(key, {
              ...entry,
              pendingSync: false,
              syncedAt: new Date().toISOString(),
            });
            const examId = key.replace(/^exam_/, '');
            await this.storage.remove(`exam_progress_${examId}`);
            if (this.storage.getActiveExamId() === examId) {
              this.storage.setActiveExamId(null);
            }
            synced++;
          }
        }
      }
    } finally {
      this.syncing = false;
      await this.refreshPendingCount();
    }

    return synced;
  }
}
