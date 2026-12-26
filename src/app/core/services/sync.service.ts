import { DestroyRef, Injectable, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { ApiService } from './api.service';
import { NetworkService } from './network.service';
import { StorageService } from './storage.service';
import { toUserErrorMessage } from '../utils/error-message.util';

export interface QueuedExam {
  payload: { examId: string; attemptId: string; answers: unknown[] };
  examName: string;
  pendingSync: true;
  timestamp: string;
  error?: string;
}

export interface QueuedAssignment {
  payload: {
    testId: string;
    subjectId: string;
    classNo: number;
    startedAt: number;
    numberOfReattempts: number;
    answers: Array<{ questionId: string; answerRaw: string; isSkipped: boolean }>;
  };
  testName: string;
  pendingSync: true;
  timestamp: string;
  error?: string;
}

const submissionKey = (examId: string) => `exam_submission_${examId}`;
const assignmentSubmissionKey = (testId: string) => `assignment_submission_${testId}`;

const BASE_RETRY_MS = 15_000;
const MAX_RETRY_MS = 60_000;

@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly api = inject(ApiService);
  private readonly storage = inject(StorageService);
  private readonly network = inject(NetworkService);
  private readonly pendingCountSubject = new BehaviorSubject(0);
  readonly pendingCount$ = this.pendingCountSubject.asObservable();
  private readonly syncRevisionSubject = new BehaviorSubject(0);
  readonly syncRevision$ = this.syncRevisionSubject.asObservable();

  private syncing: Promise<number> | null = null;
  private retryTimer: any = null;
  private retryDelayMs = BASE_RETRY_MS;
  private destroyed = false;

  constructor() {
    const sub = this.network.online$.subscribe((online) => {
      if (online) {
        this.retryDelayMs = BASE_RETRY_MS;
        void this.syncPendingExamSubmissions().catch(() => {});
      }
    });
    this.scheduleNext(BASE_RETRY_MS);
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      if (this.retryTimer) clearTimeout(this.retryTimer);
      sub.unsubscribe();
    });
  }

  private scheduleNext(delayMs: number): void {
    if (this.destroyed) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      void this.syncPendingExamSubmissions()
        .catch(() => {})
        .finally(() => {
          this.scheduleNext(this.retryDelayMs);
        });
    }, delayMs);
  }

  getSubmission(examId: string, scope = this.storage.scope): Promise<QueuedExam | null> {
    return this.storage.read(submissionKey(examId), scope);
  }

  getAssignmentSubmission(testId: string, scope = this.storage.scope): Promise<QueuedAssignment | null> {
    return this.storage.read(assignmentSubmissionKey(testId), scope);
  }

  async queueExam(payload: QueuedExam['payload'], examName: string, scope: string): Promise<void> {
    await this.storage.saveOnce(submissionKey(payload.examId), {
      payload, examName, pendingSync: true, timestamp: new Date().toISOString(),
    }, scope);
    this.retryDelayMs = BASE_RETRY_MS;
    this.bumpRevision();
  }

  async queueAssignment(payload: QueuedAssignment['payload'], testName: string, scope: string): Promise<void> {
    await this.storage.saveOnce(assignmentSubmissionKey(payload.testId), {
      payload, testName, pendingSync: true, timestamp: new Date().toISOString(),
    }, scope);
    this.retryDelayMs = BASE_RETRY_MS;
    this.bumpRevision();
  }

  private bumpRevision(): void {
    this.syncRevisionSubject.next(this.syncRevisionSubject.value + 1);
  }

  async refreshPendingCount(): Promise<number> {
    const scope = this.storage.scope;
    const keys = await this.storage.getAllKeys(scope);
    const count = keys.filter((key) => key.startsWith('exam_submission_') || key.startsWith('assignment_submission_')).length;
    if (this.storage.scope === scope) this.pendingCountSubject.next(count);
    return count;
  }

  syncPendingExamSubmissions(retryRejected = false): Promise<number> {
    if (this.syncing) return this.syncing;
    const scope = this.storage.scope;
    if (!scope || !this.network.isOnline) return Promise.resolve(0);
    if (retryRejected) this.retryDelayMs = BASE_RETRY_MS;
    this.syncing = this.sendPending(scope, retryRejected).finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }

  private async sendPending(scope: string, retryRejected: boolean): Promise<number> {
    let synced = 0;
    let sawTransientError = false;
    let changed = false;

    try {
      const keys = await this.storage.getAllKeys(scope);
      for (const key of keys) {
        if (scope !== this.storage.scope || !this.network.isOnline) break;

        if (key.startsWith('exam_submission_')) {
          const entry = await this.storage.read<QueuedExam>(key, scope);
          if (!entry || (entry.error && !retryRejected) || scope !== this.storage.scope) continue;
          try {
            const response = await this.api.submitExamResult(entry.payload);
            const receipt = response?.data;
            if (response?.status === true && receipt?.attemptId === entry.payload.attemptId && receipt?.resultId) {
              await this.storage.confirmSubmission(entry.payload.examId, receipt, scope);
              synced++;
              changed = true;
            } else {
              sawTransientError = true;
            }
          } catch (err: any) {
            if ([400, 403, 404, 409, 422].includes(err?.status)) {
              await this.storage.save(key, {
                ...entry,
                error: toUserErrorMessage(err, 'This submission could not be uploaded automatically. Please ask your invigilator for help.'),
              }, scope);
              changed = true;
            } else {
              sawTransientError = true;
            }
          }
        } else if (key.startsWith('assignment_submission_')) {
          const entry = await this.storage.read<QueuedAssignment>(key, scope);
          if (!entry || (entry.error && !retryRejected) || scope !== this.storage.scope) continue;
          try {
            const response = await this.api.submitWebAssignmentResult(entry.payload);
            const receipt = response?.data;
            if (response?.status === true && receipt?.assignmentResultId && receipt?.testId === entry.payload.testId &&
                receipt.numberOfReattempts === entry.payload.numberOfReattempts) {
              await this.storage.confirmAssignmentSubmission(entry.payload.testId, receipt, entry.payload.answers, scope);
              synced++;
              changed = true;
            } else {
              sawTransientError = true;
            }
          } catch (err: any) {
            if ([400, 403, 404, 409, 422].includes(err?.status)) {
              await this.storage.save(key, {
                ...entry,
                error: toUserErrorMessage(err, 'This assignment could not be uploaded automatically. Please try again later.'),
              }, scope);
              changed = true;
            } else {
              sawTransientError = true;
            }
          }
        }
      }
    } finally {
      this.retryDelayMs = sawTransientError
        ? Math.min(MAX_RETRY_MS, this.retryDelayMs * 2)
        : BASE_RETRY_MS;
      await this.refreshPendingCount();
      if (changed) this.bumpRevision();
    }
    return synced;
  }
}
