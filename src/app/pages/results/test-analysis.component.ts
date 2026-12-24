import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, skip } from 'rxjs';
import { AppShellComponent } from '../../shared/components/app-shell/app-shell.component';
import { StorageService } from '../../core/services/storage.service';
import { SyncService } from '../../core/services/sync.service';
import { sanitizeApiMessage } from '../../core/utils/error-message.util';

@Component({
  selector: 'app-test-analysis',
  standalone: true,
  imports: [CommonModule, AppShellComponent],
  template: `
    <app-shell title="Assignment Summary">
      <div class="card border-0 shadow-sm rounded-4 p-4 mb-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div>
            <h5 class="fw-bold mb-1">{{ testName }}</h5>
            <div *ngIf="pendingError" class="text-danger small fw-semibold">
              Attention required: {{ pendingError }}
            </div>
            <div *ngIf="isPending && !pendingError" class="text-warning-emphasis small fw-semibold">
              Pending upload — answers are saved on this browser and will sync automatically.
            </div>
            <div *ngIf="!isPending && receipt" class="text-success small fw-semibold">
              Submitted &amp; confirmed (Marks: {{ receipt.obtainedMarks ?? 0 }} / {{ receipt.totalMarks ?? 0 }})
            </div>
            <div *ngIf="!isPending && !receipt" class="text-muted small">
              Your submission confirmation has not arrived yet.
            </div>
          </div>
          <div class="d-flex gap-2">
            <button *ngIf="isPending" class="btn btn-warning btn-sm fw-semibold" [disabled]="isRetrying" (click)="retrySync()">
              <i class="fa-solid fa-arrows-rotate me-1" [class.fa-spin]="isRetrying"></i>
              {{ isRetrying ? 'Uploading...' : 'Retry Upload' }}
            </button>
            <button *ngIf="!isPending" class="btn btn-outline-primary btn-sm" (click)="retake()">
              <i class="fa-solid fa-rotate-right me-1"></i> Retake
            </button>
            <button class="btn btn-primary btn-sm" (click)="router.navigate(['/home'])">
              Back to Subjects
            </button>
          </div>
        </div>
      </div>

      <div *ngIf="!isPending && receipt" class="row g-3 mb-4">
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm p-3 text-center">
            <div class="fs-4 fw-bold text-primary">{{ receipt.obtainedMarks ?? 0 }} / {{ receipt.totalMarks ?? 0 }}</div>
            <small class="text-muted">Score</small>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm p-3 text-center">
            <div class="fs-4 fw-bold text-success">{{ receipt.correctCount ?? 0 }}</div>
            <small class="text-muted">Correct</small>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm p-3 text-center">
            <div class="fs-4 fw-bold text-danger">{{ receipt.wrongCount ?? 0 }}</div>
            <small class="text-muted">Wrong</small>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm p-3 text-center">
            <div class="fs-4 fw-bold text-secondary">{{ receipt.skippedCount ?? 0 }}</div>
            <small class="text-muted">Skipped</small>
          </div>
        </div>
      </div>

      <div class="card border-0 shadow-sm rounded-3">
        <div class="card-header bg-white fw-bold">Submitted Answers ({{ answers.length }})</div>
        <div class="table-responsive">
          <table class="table mb-0">
            <thead class="table-light">
              <tr>
                <th>#</th>
                <th>Question ID</th>
                <th>Your Answer</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let a of answers; let i = index">
                <td>{{ i + 1 }}</td>
                <td class="text-muted small">{{ a.questionId }}</td>
                <td class="fw-semibold">{{ a.isSkipped || !a.answerRaw ? 'Skipped' : a.answerRaw }}</td>
              </tr>
              <tr *ngIf="answers.length === 0">
                <td colspan="3" class="text-center text-muted py-4">No answers found on this browser.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </app-shell>
  `,
})
export class TestAnalysisComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);
  private readonly storage = inject(StorageService);
  private readonly sync = inject(SyncService);
  private readonly destroyRef = inject(DestroyRef);

  testKey = '';
  testName = 'Assignment';
  answers: any[] = [];
  rawData: any = null;
  receipt: any = null;
  isPending = false;
  pendingError = '';
  isRetrying = false;

  async ngOnInit(): Promise<void> {
    this.testKey = this.route.snapshot.paramMap.get('testKey') || '';
    this.sync.syncRevision$.pipe(distinctUntilChanged(), skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => void this.refresh());
    await this.refresh();
  }

  private async refresh(): Promise<void> {
    const testId = this.testKey.replace(/^test_/, '');
    const [data, pending] = await Promise.all([
      this.storage.read(this.testKey),
      this.sync.getAssignmentSubmission(testId),
    ]);
    this.rawData = data;
    this.isPending = !!pending;
    this.pendingError = pending?.error
      ? sanitizeApiMessage(pending.error, 'We could not send your assignment yet. Please check your connection and tap Retry Upload.')
      : '';
    this.receipt = !pending ? (data?.receipt || data?.result?.receipt || null) : null;
    this.testName = pending?.testName || data?.testName || data?.testJson?.data?.testName || 'Assignment';
    this.answers = pending?.payload?.answers || data?.result?.answers || [];
  }

  async retrySync(): Promise<void> {
    this.isRetrying = true;
    try {
      await this.sync.syncPendingExamSubmissions(true);
      await this.refresh();
    } finally {
      this.isRetrying = false;
    }
  }

  async retake(): Promise<void> {
    if (!this.rawData || this.isPending) return;
    const prevAttempt = Number(this.receipt?.numberOfReattempts || this.rawData.numberOfReattempts || 1);
    await this.storage.save(this.testKey, {
      ...this.rawData,
      completed: false,
      pendingSync: false,
      receipt: undefined,
      numberOfReattempts: prevAttempt + 1,
    });
    this.router.navigate(['/test-player', this.testKey]);
  }
}
