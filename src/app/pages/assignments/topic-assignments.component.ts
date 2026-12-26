import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ShellStateService } from '../../shared/components/app-shell/shell-state.service';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { StorageService } from '../../core/services/storage.service';
import { NetworkService } from '../../core/services/network.service';
import { ExamParserService } from '../../core/services/exam-parser.service';
import { SyncService } from '../../core/services/sync.service';
import { sanitizeApiMessage, toUserErrorMessage } from '../../core/utils/error-message.util';

@Component({
  selector: 'app-topic-assignments',
  standalone: true,
  imports: [CommonModule],
  template: `
      <div class="d-flex align-items-center justify-content-between mb-3">
        <button class="btn btn-outline-secondary btn-sm" (click)="goBack()">
          <i class="fa-solid fa-arrow-left me-1"></i> Back to Subjects
        </button>
        <span class="badge bg-primary-subtle text-primary">Class {{ classNo }}</span>
      </div>

      <div *ngIf="isLoading" class="text-center py-5">
        <div class="spinner-border text-primary"></div>
        <div class="mt-2 text-muted">Loading topics &amp; assignments...</div>
      </div>

      <div *ngIf="errorMessage" class="alert alert-danger">{{ errorMessage }}</div>

      <div *ngIf="!isLoading && topics.length === 0 && !errorMessage" class="card border-0 shadow-sm p-5 text-center">
        <p class="text-muted mb-0">No topics found for this subject.</p>
      </div>

      <div class="accordion" *ngIf="!isLoading && topics.length > 0">
        <div class="card border-0 shadow-sm rounded-3 mb-3" *ngFor="let topic of topics; let ti = index">
          <div
            class="card-header bg-white border-0 py-3 px-4 d-flex justify-content-between align-items-center"
            role="button"
            (click)="toggleTopic(ti)"
          >
            <div>
              <h6 class="fw-bold mb-0">{{ topic.topicName || topic.name }}</h6>
              <small class="text-muted">{{ (topic.subtopics || []).length }} subtopics</small>
            </div>
            <i class="fa-solid" [class.fa-chevron-up]="expandedTopic === ti" [class.fa-chevron-down]="expandedTopic !== ti"></i>
          </div>

          <div class="card-body border-top pt-3" *ngIf="expandedTopic === ti">
            <div *ngFor="let sub of topic.subtopics || []" class="mb-3 pb-3 border-bottom last-no-border">
              <div class="fw-semibold mb-2">{{ sub.subtopicName || sub.name }}</div>

              <div class="d-flex flex-wrap gap-2">
                <ng-container *ngFor="let item of extractTests(sub)">
                  <button
                    class="btn btn-sm"
                    [ngClass]="testButtonClass(item.testId)"
                    [disabled]="downloadingTestId === item.testId"
                    (click)="openTest(item, sub)"
                  >
                    <span *ngIf="downloadingTestId === item.testId" class="spinner-border spinner-border-sm me-1"></span>
                    <i *ngIf="downloadingTestId !== item.testId" class="fa-solid me-1"
                       [class.fa-circle-check]="completedMap.has(item.testId)"
                       [class.fa-cloud-arrow-up]="pendingMap.has(item.testId)"
                       [class.fa-play]="!completedMap.has(item.testId) && !pendingMap.has(item.testId) && cachedMap.has(item.testId)"
                       [class.fa-download]="!pendingMap.has(item.testId) && !cachedMap.has(item.testId)"></i>
                    {{ item.label }}
                    <span *ngIf="pendingMap.has(item.testId)" class="badge bg-warning text-dark ms-1">Pending</span>
                  </button>
                </ng-container>
              </div>
            </div>
          </div>
        </div>
      </div>
  `,
  styles: [`
    .last-no-border:last-child { border-bottom: 0 !important; padding-bottom: 0 !important; margin-bottom: 0 !important; }
  `],
})
export class TopicAssignmentsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly storage = inject(StorageService);
  private readonly network = inject(NetworkService);
  private readonly parser = inject(ExamParserService);
  private readonly sync = inject(SyncService);
  private readonly shell = inject(ShellStateService);

  subjectName = '';
  classNo = 0;
  topics: any[] = [];
  expandedTopic = 0;
  isLoading = false;
  errorMessage = '';
  downloadingTestId = '';

  cachedMap = new Set<string>();
  completedMap = new Set<string>();
  pendingMap = new Set<string>();

  async ngOnInit(): Promise<void> {
    this.subjectName =
      this.route.snapshot.queryParamMap.get('subjectName') ||
      this.session.selectedSubject?.subjectName ||
      '';
    if (this.subjectName) this.shell.setTitle(this.subjectName);
    this.classNo =
      Number(this.route.snapshot.queryParamMap.get('classNo')) ||
      this.session.userData?.classNo ||
      0;

    await this.refreshLocalCacheFlags();
    await this.loadTopics();
  }

  private async refreshLocalCacheFlags(): Promise<void> {
    const keys = await this.storage.getAllKeys();
    this.cachedMap.clear();
    this.completedMap.clear();
    this.pendingMap.clear();
    for (const k of keys) {
      if (k.startsWith('assignment_submission_')) {
        this.pendingMap.add(k.slice('assignment_submission_'.length));
        continue;
      }
      if (k.startsWith('test_') && !k.startsWith('test_progress_')) {
        const val = await this.storage.read(k);
        const testId = k.replace(/^test_/, '');
        this.cachedMap.add(testId);
        if (val?.completed) this.completedMap.add(testId);
      }
    }
  }

  async loadTopics(): Promise<void> {
    const user = this.session.userData;
    if (!user || !this.subjectName) return;
    this.isLoading = true;
    this.errorMessage = '';
    const cacheKey = `topics_${this.subjectName}_${this.classNo}`;

    try {
      if (this.network.isOnline) {
        const res = await this.api.getAssignmentTopics(
          this.subjectName,
          this.classNo,
          user.admissionNo || '',
          user.tenantId || ''
        );
        if (res?.status === true) {
          const raw = res?.data?.subtopicsByTopics;
          if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            this.topics = Object.entries(raw).map(([topicName, subtopics]) => ({
              topicName,
              subtopics: Array.isArray(subtopics) ? subtopics : [],
            }));
          } else {
            this.topics = Array.isArray(res?.data?.topics)
              ? res.data.topics
              : Array.isArray(res?.data)
                ? res.data
                : [];
          }
          await this.storage.save(cacheKey, this.topics);
        } else {
          this.errorMessage = sanitizeApiMessage(res?.message, 'Unable to load topics right now. Please try again.');
        }
      } else {
        const cached = await this.storage.read<any[]>(cacheKey);
        if (cached) this.topics = cached;
        else this.errorMessage = 'You are offline and no saved topics are available yet. Please connect to the internet and try again.';
      }
    } catch (err: any) {
      const cached = await this.storage.read<any[]>(cacheKey);
      if (cached) this.topics = cached;
      else this.errorMessage = toUserErrorMessage(err, 'Unable to load topics right now. Please try again.');
    } finally {
      this.isLoading = false;
    }
  }

  toggleTopic(idx: number): void {
    this.expandedTopic = this.expandedTopic === idx ? -1 : idx;
  }

  extractTests(sub: any): Array<{ testId: string; label: string; category: string }> {
    const out: Array<{ testId: string; label: string; category: string }> = [];
    const categories = ['test', 'classWork', 'homeWork', 'assignment', 'tests', 'assignments'];
    for (const cat of categories) {
      const arr = sub?.[cat];
      if (Array.isArray(arr)) {
        arr.forEach((t: any, idx: number) => {
          const testId = String(t?.testId || t?._id || t?.id || '');
          if (testId) {
            out.push({
              testId,
              label: t?.testName || t?.title || `${cat} #${idx + 1}`,
              category: cat,
            });
          }
        });
      }
    }
    return out;
  }

  testButtonClass(testId: string): string {
    if (this.pendingMap.has(testId)) return 'btn-outline-warning';
    if (this.completedMap.has(testId)) return 'btn-outline-success';
    if (this.cachedMap.has(testId)) return 'btn-primary';
    return 'btn-outline-primary';
  }

  async openTest(item: { testId: string; label: string; category: string }, sub: any): Promise<void> {
    const user = this.session.userData;
    if (!user) return;
    const testKey = `test_${item.testId}`;
    this.session.selectedSubtopic = sub;
    this.session.selectedCategory = item.category;
    this.session.currentTestId = testKey;

    if (await this.sync.getAssignmentSubmission(item.testId)) {
      this.router.navigate(['/test-analysis', testKey]);
      return;
    }

    const existing = await this.storage.read(testKey);
    if (existing) {
      if (existing.completed) {
        this.router.navigate(['/test-analysis', testKey]);
      } else {
        this.router.navigate(['/test-player', testKey]);
      }
      return;
    }

    if (!this.network.isOnline) {
      this.errorMessage = 'Internet connection required to download this assignment.';
      return;
    }

    this.downloadingTestId = item.testId;
    try {
      const subjectIdOrName = this.session.selectedSubject?.subjectId || this.subjectName;
      const res = await this.api.downloadWebAssignment(
        subjectIdOrName,
        this.classNo,
        item.testId
      );
      if (res?.status !== true || !res?.data) {
        this.errorMessage = sanitizeApiMessage(res?.message, 'Unable to download this assignment right now. Please try again.');
        return;
      }

      const rawQs = Array.isArray(res.data?.questions) ? res.data.questions : [];
      const imgRes = await this.parser.processQuestionsImages(rawQs, false);
      res.data.questions = imgRes.questions;

      await this.storage.save(testKey, {
        testJson: res,
        subjectId: res.data.subjectId || this.session.selectedSubject?.subjectId || '',
        assignmentId: res.data.assignmentId || '',
        classNo: Number(res.data.classNo || this.classNo),
        testName: res.data.testName || item.label,
        completed: false,
        numberOfReattempts: Number(res.data.nextAttemptNo || 1),
        timestamp: new Date().toISOString(),
      });
      await this.refreshLocalCacheFlags();
      this.router.navigate(['/instructions', testKey]);
    } catch (err: any) {
      this.errorMessage = toUserErrorMessage(err, 'Unable to download this assignment right now. Please check your connection and try again.');
    } finally {
      this.downloadingTestId = '';
    }
  }

  goBack(): void {
    this.router.navigate(['/home']);
  }
}
