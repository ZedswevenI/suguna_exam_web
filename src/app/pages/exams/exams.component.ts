import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AppShellComponent } from '../../shared/components/app-shell/app-shell.component';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { StorageService } from '../../core/services/storage.service';
import { NetworkService } from '../../core/services/network.service';
import { ExamParserService } from '../../core/services/exam-parser.service';
import { SyncService } from '../../core/services/sync.service';
import { CachedExamEntry, ExamModel } from '../../core/models/exam.models';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-exams',
  standalone: true,
  imports: [CommonModule, FormsModule, AppShellComponent],
  template: `
    <app-shell title="Mock Exams">
      <!-- Offline / Cached list banner -->
      <div *ngIf="isShowingCachedList" class="alert alert-warning d-flex align-items-center gap-2 mb-3">
        <i class="fa-solid fa-wifi-slash"></i>
        <span>Showing your last synced exam list. Downloaded exams can still be taken offline.</span>
      </div>

      <!-- Resume active exam banner -->
      <div *ngIf="activeExam" class="alert alert-primary d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4 shadow-sm">
        <div>
          <div class="fw-bold">
            <i class="fa-solid fa-clock-rotate-left me-2"></i>
            Exam In Progress: {{ activeExam.examName }} ({{ activeExam.examCode }})
          </div>
          <div class="small text-muted">
            Your answers and timer are backed up locally. You can resume right where you left off.
          </div>
        </div>
        <button class="btn btn-primary fw-semibold" (click)="resumeExam(activeExam.examId)">
          <i class="fa-solid fa-play me-1"></i> Resume Exam
        </button>
      </div>

      <!-- Header bar -->
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div>
          <h5 class="fw-bold mb-0">Available Exams</h5>
          <small class="text-muted">Download an exam before starting so it remains available even if internet drops.</small>
        </div>
        <button class="btn btn-outline-primary btn-sm" (click)="fetchExams()" [disabled]="isLoading">
          <i class="fa-solid fa-arrows-rotate me-1" [class.fa-spin]="isLoading"></i> Refresh
        </button>
      </div>

      <!-- Error -->
      <div *ngIf="errorMessage" class="alert alert-danger">{{ errorMessage }}</div>

      <!-- Loading -->
      <div *ngIf="isLoading && exams.length === 0" class="text-center py-5">
        <div class="spinner-border text-primary"></div>
        <div class="mt-2 text-muted">Loading exams...</div>
      </div>

      <!-- Empty -->
      <div *ngIf="!isLoading && exams.length === 0 && !errorMessage" class="card border-0 shadow-sm p-5 text-center">
        <i class="fa-regular fa-folder-open fa-3x text-muted mb-3"></i>
        <h6 class="fw-semibold">No exams available</h6>
        <p class="text-muted small mb-0">Check back later or tap Refresh.</p>
      </div>

      <!-- Exam cards -->
      <div class="row g-3">
        <div class="col-12 col-md-6 col-xl-4" *ngFor="let exam of exams">
          <div class="card h-100 border-0 shadow-sm rounded-3">
            <div class="card-body d-flex flex-column">
              <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                <span class="badge bg-light text-dark border">{{ exam.examCode }}</span>
                <span class="badge" [ngClass]="statusBadgeClass(exam)">
                  {{ getDisplayStatus(exam) }}
                </span>
              </div>

              <h6 class="fw-bold mb-1">{{ exam.examName }}</h6>
              <p class="text-muted small mb-3" *ngIf="exam.description">{{ exam.description }}</p>

              <div class="row g-2 small text-muted mb-3 mt-auto">
                <div class="col-6">
                  <i class="fa-regular fa-clock me-1"></i> {{ exam.duration }} mins
                </div>
                <div class="col-6">
                  <i class="fa-solid fa-list-ol me-1"></i> {{ exam.totalQuestions }} Qs
                </div>
                <div class="col-6">
                  <i class="fa-solid fa-star me-1"></i> {{ exam.totalMarks }} Marks
                </div>
                <div class="col-6" *ngIf="downloadedIds.has(exam.examId)">
                  <span class="text-success fw-semibold">
                    <i class="fa-solid fa-circle-check me-1"></i> Cached
                  </span>
                </div>
              </div>

              <div class="small text-muted mb-3 border-top pt-2">
                <div>Start: {{ exam.startTime | date:'dd MMM yyyy, hh:mm a' }}</div>
                <div>End: {{ exam.endTime | date:'dd MMM yyyy, hh:mm a' }}</div>
              </div>

              <!-- Actions -->
              <div class="d-flex gap-2">
                <button
                  *ngIf="downloadedIds.has(exam.examId) && !isCompletedCached(exam.examId)"
                  class="btn btn-success btn-sm flex-grow-1 fw-semibold"
                  (click)="resumeExam(exam.examId)"
                >
                  <i class="fa-solid fa-play me-1"></i> Continue Exam
                </button>

                <button
                  *ngIf="!downloadedIds.has(exam.examId) && exam.canAttempt && !exam.isAttempted"
                  class="btn btn-primary btn-sm flex-grow-1 fw-semibold"
                  style="background: #4f46e5; border-color: #4f46e5;"
                  [disabled]="downloadingExamId === exam.examId"
                  (click)="openPasswordModal(exam)"
                >
                  <span *ngIf="downloadingExamId === exam.examId" class="spinner-border spinner-border-sm me-1"></span>
                  <i *ngIf="downloadingExamId !== exam.examId" class="fa-solid fa-download me-1"></i>
                  {{ downloadingExamId === exam.examId ? 'Downloading...' : 'Start / Download' }}
                </button>

                <button
                  *ngIf="exam.isAttempted && !exam.isResultVisible"
                  class="btn btn-outline-primary btn-sm flex-grow-1"
                  (click)="openAnalysis(exam)"
                >
                  <i class="fa-solid fa-chart-pie me-1"></i> View Analysis
                </button>

                <button
                  *ngIf="exam.isResultVisible"
                  class="btn btn-primary btn-sm flex-grow-1"
                  (click)="openResult(exam)"
                >
                  <i class="fa-solid fa-square-poll-vertical me-1"></i> View Result
                </button>

                <button
                  *ngIf="!exam.isAttempted && !exam.canAttempt && isWindowClosed(exam)"
                  class="btn btn-outline-secondary btn-sm flex-grow-1"
                  (click)="openAbsentQuestions(exam)"
                >
                  <i class="fa-regular fa-file-lines me-1"></i> Question Paper
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Password Modal -->
      <div *ngIf="passwordModalExam" class="modal fade show d-block" tabindex="-1" style="background: rgba(0,0,0,0.5);">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow rounded-4">
            <div class="modal-header border-0">
              <h5 class="modal-title fw-bold">Enter Exam Password</h5>
              <button type="button" class="btn-close" (click)="closePasswordModal()"></button>
            </div>
            <form (ngSubmit)="confirmDownload()">
              <div class="modal-body">
                <p class="small text-muted mb-3">
                  Exam: <strong>{{ passwordModalExam.examName }}</strong> ({{ passwordModalExam.examCode }})
                </p>
                <input
                  type="password"
                  class="form-control form-control-lg"
                  [(ngModel)]="examPassword"
                  name="examPassword"
                  placeholder="Enter exam password"
                  autofocus
                />
                <div *ngIf="downloadError" class="alert alert-danger py-2 small mt-3 mb-0">
                  {{ downloadError }}
                </div>
              </div>
              <div class="modal-footer border-0">
                <button type="button" class="btn btn-light" (click)="closePasswordModal()">Cancel</button>
                <button type="submit" class="btn btn-primary" [disabled]="!!downloadingExamId">
                  <span *ngIf="downloadingExamId" class="spinner-border spinner-border-sm me-1"></span>
                  Download & Start
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </app-shell>
  `,
})
export class ExamsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly storage = inject(StorageService);
  private readonly network = inject(NetworkService);
  private readonly parser = inject(ExamParserService);
  private readonly sync = inject(SyncService);
  private readonly router = inject(Router);

  exams: ExamModel[] = [];
  isLoading = false;
  isShowingCachedList = false;
  errorMessage = '';

  downloadedIds = new Set<string>();
  completedIds = new Set<string>();
  activeExam: CachedExamEntry | null = null;

  passwordModalExam: ExamModel | null = null;
  examPassword = '';
  downloadingExamId = '';
  downloadError = '';

  async ngOnInit(): Promise<void> {
    await this.sync.syncPendingExamSubmissions();
    await this.refreshLocalState();
    await this.fetchExams();
  }

  private async refreshLocalState(): Promise<void> {
    const keys = await this.storage.getAllKeys();
    this.downloadedIds.clear();
    this.completedIds.clear();
    for (const k of keys) {
      if (k.startsWith('exam_') && !k.startsWith('exam_progress_') && !k.startsWith('exam_list_cache_')) {
        const entry = await this.storage.read<CachedExamEntry>(k);
        if (entry) {
          const id = k.replace(/^exam_/, '');
          this.downloadedIds.add(id);
          if (entry.completed) this.completedIds.add(id);
        }
      }
    }
    const activeId = this.storage.getActiveExamId();
    if (activeId) {
      const active = await this.storage.read<CachedExamEntry>(`exam_${activeId}`);
      this.activeExam = active && !active.completed ? active : null;
    } else {
      this.activeExam = null;
    }
  }

  isCompletedCached(examId: string): boolean {
    return this.completedIds.has(examId);
  }

  private get examListCacheKey(): string {
    return `exam_list_cache_${this.session.userData?.admissionNo || 'unknown'}`;
  }

  async fetchExams(): Promise<void> {
    const user = this.session.userData;
    if (!user) return;
    this.isLoading = true;
    this.errorMessage = '';
    this.isShowingCachedList = false;

    try {
      const res = await this.api.getExamList(
        user.tenantId || '',
        user.batchCode || '',
        user.admissionNo || ''
      );
      if (res?.status === true && Array.isArray(res.data)) {
        this.exams = res.data;
        await this.storage.save(this.examListCacheKey, res.data);
      } else {
        await this.loadFromCache(res?.message || 'Failed to load exams');
      }
    } catch {
      await this.loadFromCache('Unable to reach server and no cached exams found.');
    } finally {
      this.isLoading = false;
    }
  }

  private async loadFromCache(fallbackErr: string): Promise<void> {
    const cached = await this.storage.read<ExamModel[]>(this.examListCacheKey);
    if (Array.isArray(cached) && cached.length > 0) {
      this.exams = cached;
      this.isShowingCachedList = true;
    } else {
      this.errorMessage = fallbackErr;
    }
  }

  getDisplayStatus(exam: ExamModel): string {
    if (exam.isResultVisible) return 'Result Published';
    if (exam.isLive && exam.canAttempt) return 'Live';
    if (exam.status === 'published' && exam.canAttempt) return 'Open';
    if (exam.isAttempted) return 'Attempted';
    return (exam.status || '').replace(/_/g, ' ');
  }

  statusBadgeClass(exam: ExamModel): string {
    if (exam.isResultVisible) return 'bg-info-subtle text-info';
    if (exam.isLive && exam.canAttempt) return 'bg-danger text-white';
    if (exam.canAttempt) return 'bg-success-subtle text-success';
    if (exam.isAttempted) return 'bg-primary-subtle text-primary';
    return 'bg-secondary-subtle text-secondary';
  }

  isWindowClosed(exam: ExamModel): boolean {
    return !!exam.endTime && Date.now() > exam.endTime;
  }

  openPasswordModal(exam: ExamModel): void {
    this.passwordModalExam = exam;
    this.examPassword = '';
    this.downloadError = '';
  }

  closePasswordModal(): void {
    if (this.downloadingExamId) return;
    this.passwordModalExam = null;
    this.downloadError = '';
  }

  async confirmDownload(): Promise<void> {
    const exam = this.passwordModalExam;
    if (!exam) return;
    if (!this.examPassword.trim()) {
      this.downloadError = 'Please enter the exam password.';
      return;
    }
    if (!this.network.isOnline) {
      this.downloadError = 'Internet connection is required to download the exam.';
      return;
    }

    const user = this.session.userData;
    if (!user) return;

    this.downloadingExamId = exam.examId;
    this.downloadError = '';

    try {
      const res = await this.api.getExamQuestions(
        user.tenantId || '',
        exam.examId,
        exam.examCode,
        this.examPassword.trim()
      );
      if (res?.status !== true || !res.data) {
        this.downloadError = res?.message || 'Invalid password or failed to download exam.';
        return;
      }

      const data = res.data;
      const sections: any[] = Array.isArray(data.sections) ? [...data.sections] : [];
      sections.sort((a, b) => Number(a?.sortOrder ?? 0) - Number(b?.sortOrder ?? 0));

      const allQuestions: any[] = [];
      for (const sec of sections) {
        for (const q of sec.questions || []) {
          allQuestions.push({
            ...q,
            sectionId: sec.sectionId,
            sectionName: sec.sectionName,
            sectionCode: sec.sectionCode,
            sectionSortOrder: sec.sortOrder,
          });
        }
      }

      const imgRes = await this.parser.processQuestionsImages(allQuestions, true);
      const instrRes = await this.parser.processInstructionImages(data.instructions, true);
      const failedCount = imgRes.failedUrls.length + instrRes.failedUrls.length;
      if (failedCount > 0 && environment.production) {
        this.downloadError = `${failedCount} image(s) failed to download. Check your internet and try again so the exam works offline.`;
        return;
      }

      const examData: CachedExamEntry = {
        examId: data.examId,
        examCode: data.examCode,
        examName: data.examName,
        duration: data.duration,
        totalMarks: data.totalMarks,
        totalQuestions: data.totalQuestions,
        startTime: data.startTime,
        endTime: data.endTime,
        calculatorType: data.calculatorType,
        instructions: instrRes.instructions,
        questions: imgRes.questions,
        sections,
        completed: false,
        timestamp: new Date().toISOString(),
      };

      await this.storage.save(`exam_${exam.examId}`, examData);
      this.storage.setActiveExamId(exam.examId);
      await this.refreshLocalState();

      this.passwordModalExam = null;
      this.navigateToExam(exam.examId);
    } catch (err: any) {
      this.downloadError = err?.error?.message || err?.message || 'Failed to download exam.';
    } finally {
      this.downloadingExamId = '';
    }
  }

  async resumeExam(examId: string): Promise<void> {
    const cached = await this.storage.read<CachedExamEntry>(`exam_${examId}`);
    if (cached && this.network.isOnline) {
      const rawJson = JSON.stringify(cached.questions || []);
      if (rawJson.includes('src=\\"http') || rawJson.includes("src='http") || rawJson.includes('src="http')) {
        const imgRes = await this.parser.processQuestionsImages(cached.questions || [], true);
        if (imgRes.failedUrls.length === 0) {
          cached.questions = imgRes.questions;
          await this.storage.save(`exam_${examId}`, cached);
        }
      }
    }
    this.storage.setActiveExamId(examId);
    const progress = await this.storage.read(`exam_progress_${examId}`);
    if (progress) {
      // Student already accepted instructions & started; resume directly in test player
      this.session.currentTestId = `exam_${examId}`;
      this.session.isNewTest = false;
      this.session.isRetest = false;
      this.router.navigate(['/test-player', `exam_${examId}`]);
    } else {
      this.navigateToExam(examId);
    }
  }

  private navigateToExam(examId: string): void {
    this.session.currentTestId = `exam_${examId}`;
    this.session.isNewTest = true;
    this.session.isRetest = false;
    this.router.navigate(['/instructions', `exam_${examId}`]);
  }

  openAnalysis(exam: ExamModel): void {
    this.router.navigate(['/exam-analysis', exam.examId], {
      state: { examId: exam.examId, examCode: exam.examCode, examName: exam.examName },
    });
  }

  openResult(exam: ExamModel): void {
    this.router.navigate(['/exam-result', exam.examId], {
      state: { examId: exam.examId, examCode: exam.examCode, examName: exam.examName },
    });
  }

  openAbsentQuestions(exam: ExamModel): void {
    this.router.navigate(['/absent-exam-questions', exam.examId], {
      state: { examId: exam.examId, examCode: exam.examCode, examName: exam.examName },
    });
  }
}
