import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { StorageService } from '../../core/services/storage.service';
import { NetworkService } from '../../core/services/network.service';
import { ExamParserService } from '../../core/services/exam-parser.service';
import { toUserErrorMessage, sanitizeApiMessage } from '../../core/utils/error-message.util';
import { SyncService } from '../../core/services/sync.service';
import { CachedExamEntry, ExamModel } from '../../core/models/exam.models';
import { environment } from '../../../environments/environment';
import { distinctUntilChanged, skip } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

type ExamFilterTab = 'all' | 'open' | 'attempted' | 'published';

@Component({
  selector: 'app-exams',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
      <div class="page-head mb-4">
        <h2 class="page-title">Mock Exams</h2>
        <p class="page-sub">Attempt live examinations, resume active sessions, or review published results.</p>
      </div>

      <!-- Offline / Cached list banner -->
      <div *ngIf="isShowingCachedList" class="notice-banner notice-banner--amber mb-3">
        <i class="fa-solid fa-wifi-slash"></i>
        <span>Showing your last synced exam list. Downloaded exams remain available offline.</span>
      </div>

      <div *ngFor="let pending of pendingSubmissions" class="notice-banner notice-banner--amber mb-3" role="status">
        <span>{{ pending.name }} · {{ pending.error || 'Answers saved on this browser. Waiting for server confirmation.' }}</span>
        <button type="button" class="btn btn-sm btn-outline-dark ms-auto" (click)="retryExamSubmissions()">Retry upload</button>
      </div>

      <!-- Active exam resume banner -->
      <div *ngIf="activeExam" class="resume-banner mb-4">
        <div class="resume-info">
          <span class="resume-kicker">
            <span class="pulse-dot"></span>
            EXAM IN PROGRESS
          </span>
          <div class="resume-title">{{ activeExam.examName }}</div>
          <div class="resume-sub">
            <span class="mono-code">{{ activeExam.examCode }}</span>
            <span>Answers and timer are saved locally.</span>
          </div>
        </div>
        <button class="resume-cta" (click)="resumeExam(activeExam.examId)">
          <span>Resume Exam</span>
          <i class="fa-solid fa-arrow-right"></i>
        </button>
      </div>

      <!-- Toolbar: Filter Tabs, Search & Refresh -->
      <div class="toolbar mb-3">
        <div class="tabs-bar" role="tablist" aria-label="Filter exams">
          <button
            type="button"
            class="tab-btn"
            [class.active]="activeTab === 'all'"
            (click)="activeTab = 'all'"
          >
            All <span class="tab-count tabular-nums">{{ exams.length }}</span>
          </button>
          <button
            type="button"
            class="tab-btn"
            [class.active]="activeTab === 'open'"
            (click)="activeTab = 'open'"
          >
            Open <span class="tab-count tabular-nums">{{ openCount }}</span>
          </button>
          <button
            type="button"
            class="tab-btn"
            [class.active]="activeTab === 'attempted'"
            (click)="activeTab = 'attempted'"
          >
            Awaiting Result <span class="tab-count tabular-nums">{{ attemptedCount }}</span>
          </button>
          <button
            type="button"
            class="tab-btn"
            [class.active]="activeTab === 'published'"
            (click)="activeTab = 'published'"
          >
            Results <span class="tab-count tabular-nums">{{ publishedCount }}</span>
          </button>
        </div>

        <div class="toolbar-actions">
          <div class="search-wrap" *ngIf="exams.length > 0">
            <i class="fa-solid fa-magnifying-glass search-icon"></i>
            <input
              type="text"
              class="search-input"
              [(ngModel)]="searchQuery"
              placeholder="Search exam or code..."
              aria-label="Search exams"
            />
            <button
              *ngIf="searchQuery"
              type="button"
              class="search-clear"
              (click)="searchQuery = ''"
              aria-label="Clear search"
            >
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <button class="refresh-btn" (click)="fetchExams()" [disabled]="isLoading">
            <i class="fa-solid fa-arrows-rotate" [class.fa-spin]="isLoading"></i>
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <!-- Error -->
      <div *ngIf="errorMessage" class="notice-banner notice-banner--red mb-3">
        <i class="fa-solid fa-circle-exclamation"></i>
        <span>{{ errorMessage }}</span>
      </div>

      <!-- Loading skeletons -->
      <div *ngIf="isLoading && exams.length === 0" class="exams-grid">
        <div class="skeleton-card" *ngFor="let i of [1, 2, 3, 4, 5, 6]">
          <div class="skel-line skel-short"></div>
          <div class="skel-line skel-title"></div>
          <div class="skel-line skel-mid"></div>
          <div class="skel-line skel-box"></div>
          <div class="skel-line skel-btn"></div>
        </div>
      </div>

      <!-- Empty state -->
      <div *ngIf="!isLoading && exams.length === 0 && !errorMessage" class="empty-state">
        <div class="empty-icon">
          <i class="fa-regular fa-folder-open"></i>
        </div>
        <h3>No exams assigned yet</h3>
        <p>When your center publishes a mock test for your batch, it will appear here.</p>
        <button class="refresh-btn" (click)="fetchExams()">
          <i class="fa-solid fa-arrows-rotate"></i>
          <span>Check again</span>
        </button>
      </div>

      <!-- No filter match -->
      <div *ngIf="!isLoading && exams.length > 0 && filteredExams.length === 0" class="empty-state empty-state--compact">
        <h3>No matching exams</h3>
        <p>Try switching filter tabs or clearing your search query.</p>
        <button class="refresh-btn" (click)="activeTab = 'all'; searchQuery = ''">
          <span>Show all exams</span>
        </button>
      </div>

      <!-- Exam Cards Grid -->
      <div class="exams-grid" *ngIf="filteredExams.length > 0">
        <article
          class="ex-card"
          [ngClass]="'ex-card--' + getStatusKey(exam)"
          *ngFor="let exam of filteredExams; trackBy: trackByExamId"
        >
          <div class="ex-accent" aria-hidden="true"></div>

          <div class="ex-body">
            <!-- Code & Status -->
            <div class="ex-head">
              <span class="ex-code mono-code">{{ exam.examCode }}</span>
              <span class="status-badge" [ngClass]="'status-badge--' + getStatusKey(exam)">
                <span class="status-badge-dot"></span>
                {{ getDisplayStatus(exam) }}
              </span>
            </div>

            <!-- Title & Non-Duplicate Description -->
            <h2 class="ex-title">{{ exam.examName }}</h2>
            <p class="ex-desc" *ngIf="showDescription(exam)">{{ exam.description }}</p>

            <!-- Metrics row -->
            <div class="ex-metrics tabular-nums">
              <div class="metric-item">
                <i class="fa-regular fa-clock"></i>
                <span><strong>{{ effectiveDuration(exam) }}</strong> min</span>
              </div>
              <span class="metric-sep" aria-hidden="true"></span>
              <div class="metric-item">
                <i class="fa-solid fa-list-ol"></i>
                <span><strong>{{ exam.totalQuestions }}</strong> Qs</span>
              </div>
              <span class="metric-sep" aria-hidden="true"></span>
              <div class="metric-item">
                <i class="fa-regular fa-star"></i>
                <span><strong>{{ exam.totalMarks }}</strong> Marks</span>
              </div>
            </div>

            <div class="cached-tag" *ngIf="downloadedIds.has(exam.examId)">
              <i class="fa-solid fa-circle-check"></i>
              <span>Downloaded for offline access</span>
            </div>

            <!-- Schedule box -->
            <div class="ex-schedule tabular-nums">
              <div class="sched-col">
                <span class="sched-label">Opens</span>
                <span class="sched-val">{{ exam.startTime | date:'dd MMM, hh:mm a' }}</span>
              </div>
              <div class="sched-divider" aria-hidden="true"></div>
              <div class="sched-col">
                <span class="sched-label">Closes</span>
                <span class="sched-val">{{ exam.endTime | date:'dd MMM, hh:mm a' }}</span>
              </div>
            </div>

            <!-- Actions -->
            <div class="ex-actions">
              <button
                *ngIf="downloadedIds.has(exam.examId) && !isCompletedCached(exam.examId) && !exam.isAttempted && !pendingExamIds.has(exam.examId)"
                class="act-btn act-btn--emerald"
                (click)="resumeExam(exam.examId)"
              >
                <i class="fa-solid fa-play"></i>
                <span>Continue Exam</span>
              </button>

              <button
                *ngIf="!downloadedIds.has(exam.examId) && exam.canAttempt && !exam.isAttempted && !pendingExamIds.has(exam.examId)"
                class="act-btn act-btn--primary"
                [disabled]="downloadingExamId === exam.examId"
                (click)="openPasswordModal(exam)"
              >
                <span *ngIf="downloadingExamId === exam.examId" class="spinner-border spinner-border-sm"></span>
                <i *ngIf="downloadingExamId !== exam.examId" class="fa-solid fa-download"></i>
                <span>{{ downloadingExamId === exam.examId ? 'Downloading...' : 'Start Exam' }}</span>
              </button>

              <button
                *ngIf="(exam.isAttempted || isCompletedCached(exam.examId)) && !exam.isResultVisible"
                class="act-btn act-btn--secondary"
                (click)="openResponses(exam)"
              >
                <i class="fa-regular fa-eye"></i>
                <span>View Responses</span>
              </button>

              <button
                *ngIf="exam.isResultVisible"
                class="act-btn act-btn--primary"
                (click)="openResult(exam)"
              >
                <i class="fa-solid fa-chart-column"></i>
                <span>View Result</span>
              </button>

              <button
                *ngIf="!exam.isAttempted && exam.isResultVisible && isWindowClosed(exam)"
                class="act-btn act-btn--secondary"
                (click)="openAbsentQuestions(exam)"
              >
                <i class="fa-regular fa-file-lines"></i>
                <span>Question Paper</span>
              </button>
            </div>
          </div>
        </article>
      </div>

      <!-- Password Modal -->
      <div
        *ngIf="passwordModalExam"
        class="pw-backdrop"
        (click)="onBackdropClick($event)"
      >
        <div class="pw-modal" role="dialog" aria-modal="true" aria-labelledby="pwModalTitle">
          <div class="pw-head">
            <div>
              <div class="pw-kicker mono-code">{{ passwordModalExam.examCode }}</div>
              <h3 id="pwModalTitle" class="pw-title">Enter Exam Password</h3>
            </div>
            <button
              type="button"
              class="pw-close"
              (click)="closePasswordModal()"
              aria-label="Close modal"
            >
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <form (ngSubmit)="confirmDownload()" novalidate>
            <div class="pw-body">
              <div class="pw-exam-summary">
                <div class="pw-exam-name">{{ passwordModalExam.examName }}</div>
                <div class="pw-exam-meta tabular-nums">
                  <span>{{ effectiveDuration(passwordModalExam) }} min</span>
                  <span>&middot;</span>
                  <span>{{ passwordModalExam.totalQuestions }} Qs</span>
                  <span>&middot;</span>
                  <span>{{ passwordModalExam.totalMarks }} Marks</span>
                </div>
              </div>

              <label for="examPasswordInput" class="pw-label">Access Password</label>
              <div class="pw-input-wrap" [class.pw-input-wrap--error]="!!downloadError">
                <i class="fa-solid fa-lock pw-lock-icon"></i>
                <input
                  id="examPasswordInput"
                  [type]="showPassword ? 'text' : 'password'"
                  class="pw-input"
                  [(ngModel)]="examPassword"
                  name="examPassword"
                  placeholder="Enter password from invigilator"
                  autocomplete="off"
                  autofocus
                  [disabled]="!!downloadingExamId"
                />
                <button
                  type="button"
                  class="pw-eye"
                  (click)="showPassword = !showPassword"
                  [attr.aria-label]="showPassword ? 'Hide password' : 'Show password'"
                >
                  <i class="fa-regular" [ngClass]="showPassword ? 'fa-eye-slash' : 'fa-eye'"></i>
                </button>
              </div>

              <div *ngIf="downloadError" class="notice-banner notice-banner--red mt-3">
                <i class="fa-solid fa-circle-exclamation"></i>
                <span>{{ downloadError }}</span>
              </div>
            </div>

            <div class="pw-foot">
              <button
                type="button"
                class="act-btn act-btn--secondary"
                (click)="closePasswordModal()"
                [disabled]="!!downloadingExamId"
              >
                Cancel
              </button>
              <button
                type="submit"
                class="act-btn act-btn--primary"
                [disabled]="!!downloadingExamId"
              >
                <span *ngIf="downloadingExamId" class="spinner-border spinner-border-sm"></span>
                <span>{{ downloadingExamId ? 'Downloading...' : 'Download & Start' }}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
  `,
  styles: [`
    .page-head {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .page-title {
      font-family: var(--font-display);
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #0b1736;
      margin: 0;
      line-height: 1.2;
    }

    .page-sub {
      font-size: 13px;
      color: #64748b;
      margin: 0;
    }

    /* ── Banners ──────────────────────────────────────────────────────────── */
    .notice-banner {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 11px 14px;
      border-radius: 9px;
      font-size: 13px;
      line-height: 1.45;
      border: 1px solid transparent;
    }

    .notice-banner i {
      margin-top: 2px;
      flex-shrink: 0;
    }

    .notice-banner--amber {
      background-color: #fffbeb;
      border-color: #fde68a;
      color: #92400e;
    }

    .notice-banner--red {
      background-color: #fef2f2;
      border-color: #fecaca;
      color: #991b1b;
    }

    .resume-banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      background: linear-gradient(90deg, #0b1736 0%, #152a62 55%, #1e3a8a 100%);
      color: #ffffff;
      border-radius: 18px;
      padding: 20px 24px;
      box-shadow: 0 16px 36px -16px rgba(11, 23, 54, 0.42);
    }

    .resume-kicker {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #e5b94e;
      margin-bottom: 4px;
    }

    .pulse-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background-color: #34d399;
      display: inline-block;
    }

    .resume-title {
      font-family: var(--font-display);
      font-size: 18px;
      font-weight: 700;
      color: #ffffff;
    }

    .resume-sub {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 12.5px;
      color: #cbd5e1;
      margin-top: 4px;
    }

    .resume-cta {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background-color: #e5b94e;
      color: #0b1736;
      border: 0;
      border-radius: 9999px;
      height: 40px;
      padding: 0 20px;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      transition: background-color 0.15s ease;
    }

    .resume-cta:hover {
      background-color: #d8aa3e;
    }

    /* ── Toolbar ──────────────────────────────────────────────────────────── */
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: rgba(255, 255, 255, 0.86);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(255, 255, 255, 0.95);
      box-shadow: 0 10px 32px -14px rgba(11, 23, 54, 0.08);
      border-radius: 18px;
      padding: 12px 14px;
    }

    .tabs-bar {
      display: inline-flex;
      flex-wrap: wrap;
      background-color: #eef3fa;
      padding: 4px;
      border-radius: 14px;
      gap: 3px;
    }

    .tab-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 0;
      background: transparent;
      color: #475569;
      font-size: 12.5px;
      font-weight: 600;
      height: 34px;
      padding: 0 13px;
      border-radius: 10px;
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
    }

    .tab-btn:hover {
      color: #0b1736;
    }

    .tab-btn.active {
      background-color: #0b1736;
      color: #ffffff;
      box-shadow: 0 2px 6px rgba(11, 23, 54, 0.18);
    }

    .tab-count {
      font-size: 10.5px;
      font-weight: 700;
      padding: 1px 7px;
      border-radius: 9999px;
      background-color: #ffffff;
      color: #475569;
    }

    .tab-btn.active .tab-count {
      background-color: rgba(255, 255, 255, 0.15);
      color: #e5b94e;
    }

    .toolbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .search-wrap {
      position: relative;
      display: flex;
      align-items: center;
      background-color: #ffffff;
      border: 1px solid rgba(226, 232, 240, 0.9);
      border-radius: 9999px;
      height: 36px;
      padding: 0 14px;
      min-width: 220px;
    }

    .search-wrap:focus-within {
      border-color: rgba(59, 130, 246, 0.4);
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
    }

    .search-icon {
      color: #94a3b8;
      font-size: 12px;
      margin-right: 8px;
    }

    .search-input {
      border: 0;
      outline: none;
      background: transparent;
      font-size: 12.5px;
      color: #0b1736;
      width: 100%;
    }

    .search-clear {
      border: 0;
      background: transparent;
      color: #94a3b8;
      padding: 2px 4px;
      cursor: pointer;
      font-size: 12px;
    }

    .refresh-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 36px;
      padding: 0 15px;
      border-radius: 9999px;
      border: 1px solid rgba(226, 232, 240, 0.95);
      background-color: rgba(255, 255, 255, 0.95);
      color: #0b1736;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .refresh-btn:hover:not(:disabled) {
      border-color: #cbd5e1;
      background-color: #ffffff;
    }

    .refresh-btn:disabled {
      opacity: 0.65;
      cursor: not-allowed;
    }

    /* ── Exams Grid & Cards ───────────────────────────────────────────────── */
    .exams-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 18px;
      margin-top: 6px;
    }

    .ex-card {
      position: relative;
      display: flex;
      flex-direction: column;
      background: rgba(255, 255, 255, 0.9);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(255, 255, 255, 0.98);
      border-radius: 20px;
      box-shadow: 0 10px 32px -14px rgba(11, 23, 54, 0.09);
      overflow: hidden;
      transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
    }

    .ex-card:hover {
      border-color: #dbe4f0;
      box-shadow: 0 18px 40px -16px rgba(11, 23, 54, 0.16);
      transform: translateY(-2px);
    }

    .ex-accent {
      height: 3px;
      width: 100%;
      background-color: #cbd5e1;
    }

    .ex-card--live .ex-accent { background-color: #dc2626; }
    .ex-card--open .ex-accent { background-color: #1e1d72; }
    .ex-card--attempted .ex-accent { background-color: #d97706; }
    .ex-card--published .ex-accent { background-color: #059669; }

    .ex-body {
      padding: 18px 20px 18px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }

    .ex-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 12px;
    }

    .ex-code {
      font-size: 11.5px;
      font-weight: 700;
      color: #475569;
      background-color: #f1f5f9;
      border: 1px solid #e2e8f0;
      padding: 2px 8px;
      border-radius: 5px;
      letter-spacing: 0.02em;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
      text-transform: capitalize;
      white-space: nowrap;
    }

    .status-badge-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }

    .status-badge--published {
      background-color: #ecfdf5;
      color: #047857;
      border: 1px solid #a7f3d0;
    }
    .status-badge--published .status-badge-dot { background-color: #059669; }

    .status-badge--live {
      background-color: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
    }
    .status-badge--live .status-badge-dot { background-color: #dc2626; }

    .status-badge--open {
      background-color: #eef2ff;
      color: #1e1d72;
      border: 1px solid #c7d2fe;
    }
    .status-badge--open .status-badge-dot { background-color: #1e1d72; }

    .status-badge--attempted {
      background-color: #fffbeb;
      color: #b45309;
      border: 1px solid #fde68a;
    }
    .status-badge--attempted .status-badge-dot { background-color: #d97706; }

    .status-badge--closed {
      background-color: #f1f5f9;
      color: #475569;
      border: 1px solid #e2e8f0;
    }
    .status-badge--closed .status-badge-dot { background-color: #64748b; }

    .ex-title {
      font-size: 15.5px;
      font-weight: 700;
      letter-spacing: -0.015em;
      color: #0f172a;
      line-height: 1.38;
      margin: 0 0 6px;
    }

    .ex-desc {
      font-size: 12.5px;
      color: #64748b;
      line-height: 1.45;
      margin: 0 0 12px;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .ex-metrics {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 12.5px;
      color: #475569;
      margin-top: auto;
      padding-top: 12px;
      margin-bottom: 12px;
    }

    .metric-item {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }

    .metric-item i {
      font-size: 12px;
      color: #64748b;
    }

    .metric-item strong {
      color: #0f172a;
      font-weight: 700;
    }

    .metric-sep {
      width: 3px;
      height: 3px;
      border-radius: 50%;
      background-color: #cbd5e1;
    }

    .cached-tag {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      font-weight: 600;
      color: #047857;
      margin-bottom: 12px;
    }

    .ex-schedule {
      display: grid;
      grid-template-columns: 1fr 1px 1fr;
      align-items: center;
      gap: 12px;
      background-color: #f8fafc;
      border: 1px solid #e9eef5;
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 14px;
    }

    .sched-col {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
    }

    .sched-divider {
      width: 1px;
      height: 26px;
      background-color: #e2e8f0;
    }

    .sched-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
    }

    .sched-val {
      font-size: 12px;
      font-weight: 600;
      color: #334155;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Action buttons */
    .ex-actions {
      display: flex;
      gap: 8px;
      margin-top: 2px;
    }

    .act-btn {
      flex: 1;
      min-width: 0;
      height: 38px;
      border-radius: 9999px;
      border: 1px solid transparent;
      font-size: 12.5px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      cursor: pointer;
      padding: 0 14px;
      white-space: nowrap;
      transition: filter 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }

    .act-btn:disabled {
      opacity: 0.65;
      cursor: not-allowed;
    }

    .act-btn--primary {
      background: linear-gradient(90deg, #0b1736 0%, #152a62 55%, #1e3a8a 100%);
      border-color: transparent;
      color: #ffffff;
      box-shadow: 0 8px 20px -8px rgba(11, 23, 54, 0.38);
    }

    .act-btn--primary:hover:not(:disabled) {
      filter: brightness(1.08);
    }

    .act-btn--emerald {
      background-color: #059669;
      border-color: #059669;
      color: #ffffff;
      box-shadow: 0 8px 20px -8px rgba(5, 150, 105, 0.38);
    }

    .act-btn--emerald:hover:not(:disabled) {
      background-color: #047857;
      border-color: #047857;
    }

    .act-btn--secondary {
      background-color: rgba(255, 255, 255, 0.94);
      border-color: #e2e8f0;
      color: #0b1736;
    }

    .act-btn--secondary:hover:not(:disabled) {
      background-color: #ffffff;
      border-color: #cbd5e1;
    }

    /* ── Empty & Skeleton States ──────────────────────────────────────────── */
    .empty-state {
      background-color: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 56px 24px;
      text-align: center;
    }

    .empty-state--compact {
      padding: 40px 24px;
    }

    .empty-icon {
      width: 52px;
      height: 52px;
      border-radius: 12px;
      background-color: #f1f5f9;
      color: #64748b;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      margin-bottom: 14px;
    }

    .empty-state h3 {
      font-size: 16px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 6px;
    }

    .empty-state p {
      font-size: 13.5px;
      color: #64748b;
      margin: 0 0 18px;
    }

    .skeleton-card {
      background-color: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .skel-line {
      border-radius: 6px;
      background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
      background-size: 200% 100%;
      animation: skelPulse 1.4s ease-in-out infinite;
    }

    .skel-short { width: 32%; height: 20px; }
    .skel-title { width: 82%; height: 18px; }
    .skel-mid { width: 65%; height: 14px; }
    .skel-box { width: 100%; height: 48px; }
    .skel-btn { width: 100%; height: 38px; }

    @keyframes skelPulse {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }

    /* ── Password Modal ───────────────────────────────────────────────────── */
    .pw-backdrop {
      position: fixed;
      inset: 0;
      background-color: rgba(11, 23, 54, 0.52);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 1060;
    }

    .pw-modal {
      width: 100%;
      max-width: 440px;
      background: rgba(255, 255, 255, 0.97);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
      border-radius: 24px;
      overflow: hidden;
      border: 1px solid #ffffff;
      box-shadow: 0 28px 80px -20px rgba(11, 23, 54, 0.28);
    }

    .pw-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      padding: 20px 22px 14px;
      border-bottom: 1px solid #eef2f6;
    }

    .pw-kicker {
      font-size: 11px;
      font-weight: 700;
      color: #64748b;
      margin-bottom: 2px;
    }

    .pw-title {
      font-size: 18px;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
    }

    .pw-close {
      border: 0;
      background: #f1f5f9;
      color: #475569;
      width: 30px;
      height: 30px;
      border-radius: 7px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .pw-close:hover {
      background: #e2e8f0;
      color: #0f172a;
    }

    .pw-body {
      padding: 18px 22px;
    }

    .pw-exam-summary {
      background-color: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 14px;
      margin-bottom: 16px;
    }

    .pw-exam-name {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
    }

    .pw-exam-meta {
      display: flex;
      gap: 6px;
      font-size: 12px;
      color: #64748b;
      margin-top: 3px;
    }

    .pw-label {
      display: block;
      font-size: 12.5px;
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 6px;
    }

    .pw-input-wrap {
      display: flex;
      align-items: center;
      height: 46px;
      border: 1.5px solid transparent;
      border-radius: 9999px;
      padding: 0 16px;
      background-color: #eef3fa;
      transition: background-color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .pw-input-wrap:focus-within {
      background-color: #ffffff;
      border-color: rgba(59, 130, 246, 0.35);
      box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.1);
    }

    .pw-input-wrap--error {
      border-color: #dc2626;
    }

    .pw-lock-icon {
      color: #64748b;
      font-size: 14px;
      margin-right: 10px;
    }

    .pw-input {
      flex: 1;
      border: 0;
      outline: none;
      background: transparent;
      font-size: 14.5px;
      color: #0f172a;
    }

    .pw-eye {
      border: 0;
      background: transparent;
      color: #64748b;
      cursor: pointer;
      padding: 4px;
    }

    .pw-foot {
      display: flex;
      gap: 10px;
      padding: 14px 22px 20px;
      border-top: 1px solid #eef2f6;
      background-color: #f8fafc;
    }

    /* ── Responsive ───────────────────────────────────────────────────────── */
    @media (max-width: 1199.98px) {
      .exams-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 767.98px) {
      .exams-grid {
        grid-template-columns: 1fr;
      }

      .toolbar-actions,
      .search-wrap {
        width: 100%;
      }
    }
  `],
})
export class ExamsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly storage = inject(StorageService);
  private readonly network = inject(NetworkService);
  private readonly parser = inject(ExamParserService);
  private readonly sync = inject(SyncService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private refreshVersion = 0;

  exams: ExamModel[] = [];
  isLoading = false;
  isShowingCachedList = false;
  errorMessage = '';

  activeTab: ExamFilterTab = 'all';
  searchQuery = '';

  downloadedIds = new Set<string>();
  completedIds = new Set<string>();
  pendingExamIds = new Set<string>();
  pendingSubmissions: Array<{ name: string; error?: string }> = [];
  activeExam: CachedExamEntry | null = null;

  passwordModalExam: ExamModel | null = null;
  examPassword = '';
  showPassword = false;
  downloadingExamId = '';
  downloadError = '';

  async ngOnInit(): Promise<void> {
    this.sync.syncRevision$.pipe(distinctUntilChanged(), skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const hadPending = this.pendingExamIds.size > 0;
        void this.refreshLocalState().then(() => {
          if (hadPending && this.pendingExamIds.size === 0 && this.network.isOnline) {
            void this.fetchExams();
          }
        }).catch(() => { });
      });
    await Promise.all([this.refreshLocalState(), this.fetchExams()]);
    void this.retryExamSubmissions(false);
  }

  async retryExamSubmissions(retryRejected = true): Promise<void> {
    try {
      await this.sync.syncPendingExamSubmissions(retryRejected);
      await this.refreshLocalState();
    } catch {
      this.errorMessage = 'Unable to read your saved submissions. Please keep this browser open and contact the invigilator.';
    }
  }

  get openCount(): number {
    return this.exams.filter((e) => e.canAttempt && !e.isAttempted).length;
  }

  get attemptedCount(): number {
    return this.exams.filter((e) => !!e.isAttempted && !e.isResultVisible).length;
  }

  get publishedCount(): number {
    return this.exams.filter((e) => !!e.isResultVisible).length;
  }

  get filteredExams(): ExamModel[] {
    const q = this.searchQuery.trim().toLowerCase();
    const list = this.exams.filter((e) => {
      if (this.activeTab === 'open' && !(e.canAttempt && !e.isAttempted)) return false;
      if (this.activeTab === 'attempted' && !(e.isAttempted && !e.isResultVisible)) return false;
      if (this.activeTab === 'published' && !e.isResultVisible) return false;
      if (!q) return true;
      return (
        String(e.examName || '').toLowerCase().includes(q) ||
        String(e.examCode || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const pa = this.getSortPriority(a);
      const pb = this.getSortPriority(b);
      if (pa !== pb) return pa - pb;
      const ta = Number(a.startTime || 0);
      const tb = Number(b.startTime || 0);
      // Upcoming / open exams: soonest first; past / completed / results: newest first
      return pa <= 3 ? ta - tb : tb - ta;
    });
  }

  private getSortPriority(exam: ExamModel): number {
    if (this.downloadedIds.has(exam.examId) && !this.isCompletedCached(exam.examId)) return 0;
    if (exam.isLive && exam.canAttempt && !exam.isAttempted) return 1;
    if (exam.canAttempt && !exam.isAttempted) return 2;
    if (!exam.isAttempted && exam.startTime && exam.startTime > Date.now()) return 3;
    if (exam.isAttempted && !exam.isResultVisible) return 4;
    return 5;
  }

  trackByExamId(_index: number, exam: ExamModel): string {
    return exam.examId;
  }

  showDescription(exam: ExamModel): boolean {
    const desc = String(exam.description || '').trim();
    if (!desc) return false;
    return desc.toLowerCase() !== String(exam.examName || '').trim().toLowerCase();
  }

  getStatusKey(exam: ExamModel): 'published' | 'live' | 'open' | 'attempted' | 'closed' {
    if (exam.isResultVisible) return 'published';
    if (exam.isLive && exam.canAttempt) return 'live';
    if (exam.canAttempt) return 'open';
    if (exam.isAttempted) return 'attempted';
    return 'closed';
  }

  effectiveDuration(exam: any): number {
    const dur = Number(exam?.duration || 0);
    const startMs = Number(exam?.startTime || 0);
    const endMs = Number(exam?.endTime || 0);
    if (startMs > 0 && endMs > startMs) {
      const windowMins = Math.max(1, Math.round((endMs - startMs) / 60000));
      if (dur <= 0 || windowMins < dur) return windowMins;
    }
    return dur;
  }

  private async refreshLocalState(): Promise<void> {
    const version = ++this.refreshVersion;
    const keys = await this.storage.getAllKeys();
    const downloadedIds = new Set<string>();
    const completedIds = new Set<string>();
    const pendingExamIds = new Set<string>();
    const pendingSubmissions: typeof this.pendingSubmissions = [];
    for (const k of keys) {
      if (k.startsWith('exam_submission_')) {
        const examId = k.slice('exam_submission_'.length);
        const pending = await this.sync.getSubmission(examId);
        if (pending) {
          pendingExamIds.add(examId);
          pendingSubmissions.push({ name: pending.examName, error: pending.error });
        }
        continue;
      }
      if (k.startsWith('exam_') && !k.startsWith('exam_progress_') && !k.startsWith('exam_list_cache_')) {
        const entry = await this.storage.read<any>(k);
        if (!entry) continue;
        const id = k.replace(/^exam_/, '');
        downloadedIds.add(id);
        if (entry.completed) completedIds.add(id);
      }
    }
    if (version !== this.refreshVersion) return;
    this.downloadedIds = downloadedIds;
    this.completedIds = completedIds;
    this.pendingExamIds = pendingExamIds;
    this.pendingSubmissions = pendingSubmissions;
    const activeId = this.storage.getActiveExamId();
    if (activeId) {
      const active = await this.storage.read<any>(`exam_${activeId}`);
      if (version !== this.refreshVersion) return;
      const serverExam = this.exams.find((e) => e.examId === activeId);
      this.activeExam = active?.attempt && !active.completed && !this.pendingExamIds.has(activeId)
        && !serverExam?.isAttempted ? active : null;
      if (!active || active.completed || serverExam?.isAttempted) {
        this.storage.setActiveExamId(null);
      }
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
        await this.loadFromCache(sanitizeApiMessage(res?.message, 'Unable to load exams right now. Please try again.'));
      }
    } catch {
      await this.loadFromCache('Unable to connect right now and no saved exams were found on this device.');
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

  isWindowClosed(exam: ExamModel): boolean {
    return !!exam.endTime && Date.now() > exam.endTime;
  }

  openPasswordModal(exam: ExamModel): void {
    this.passwordModalExam = exam;
    this.examPassword = '';
    this.showPassword = false;
    this.downloadError = '';
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closePasswordModal();
    }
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
        this.downloadError = sanitizeApiMessage(res?.message, 'Incorrect password or unable to open this exam. Please try again.');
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
        paperAccess: data.paperAccess,
        instructions: instrRes.instructions,
        questions: imgRes.questions,
        sections,
        completed: false,
        timestamp: new Date().toISOString(),
      };

      const scope = this.storage.scope;
      if (!scope || !examData.paperAccess) {
        this.downloadError = 'Unable to open this exam paper right now. Please try again or ask the invigilator for help.';
        return;
      }
      await this.storage.saveOnce(`exam_${exam.examId}`, examData, scope);
      this.storage.setActiveExamId(exam.examId);
      await this.refreshLocalState();

      this.passwordModalExam = null;
      this.navigateToExam(exam.examId);
    } catch (err: any) {
      this.downloadError = toUserErrorMessage(err, 'Unable to download this exam right now. Please check your internet connection and try again.');
    } finally {
      this.downloadingExamId = '';
    }
  }

  async resumeExam(examId: string): Promise<void> {
    const cached = await this.storage.read<CachedExamEntry>(`exam_${examId}`);
    this.storage.setActiveExamId(examId);
    if (cached?.instructionsAccepted && !cached.completed) {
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

  openResult(exam: ExamModel): void {
    this.router.navigate(['/exam-result', exam.examId], {
      state: { examId: exam.examId, examCode: exam.examCode, examName: exam.examName },
    });
  }

  openResponses(exam: ExamModel): void {
    this.router.navigate(['/exam-responses', exam.examId], {
      state: { examId: exam.examId, examCode: exam.examCode, examName: exam.examName },
    });
  }

  openAbsentQuestions(exam: ExamModel): void {
    this.router.navigate(['/absent-exam-questions', exam.examId], {
      state: { examId: exam.examId, examCode: exam.examCode, examName: exam.examName },
    });
  }
}
