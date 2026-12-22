import { Component, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { StorageService } from '../../core/services/storage.service';
import { NetworkService } from '../../core/services/network.service';
import { ExamParserService } from '../../core/services/exam-parser.service';
import { SyncService } from '../../core/services/sync.service';
import { LatexHtmlComponent } from '../../shared/components/latex-html/latex-html.component';
import { CalculatorModalComponent } from './calculator-modal.component';
import {
  ExamProgressBackup,
  Question,
  QuestionCategory,
  QuestionStatus,
  SavedQuestionState,
  SubjectRef,
} from '../../core/models/exam.models';

@Component({
  selector: 'app-test-player',
  standalone: true,
  imports: [CommonModule, FormsModule, LatexHtmlComponent, CalculatorModalComponent],
  template: `
    <div class="d-flex flex-column vh-100 bg-light" [class.exam-no-select]="examLockActive" *ngIf="!isLoading; else loadingTpl">
      <!-- Top Bar -->
      <header class="bg-white border-bottom px-3 py-2 d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div class="d-flex align-items-center gap-2">
          <span class="fw-bold text-primary">{{ examTitle }}</span>
          <span class="badge bg-light text-dark border" *ngIf="examCode">{{ examCode }}</span>
          <span
            class="badge rounded-pill"
            [class.bg-success-subtle]="network.online$ | async"
            [class.text-success]="network.online$ | async"
            [class.bg-warning-subtle]="!(network.online$ | async)"
            [class.text-warning]="!(network.online$ | async)"
          >
            {{ (network.online$ | async) ? 'Online • Auto-saved' : 'Offline • Saving Locally' }}
          </span>
        </div>

        <div class="d-flex align-items-center gap-2">
          <!-- Font size -->
          <div class="btn-group btn-group-sm" role="group">
            <button class="btn btn-outline-secondary" [class.active]="textSize === 0" (click)="textSize = 0">A-</button>
            <button class="btn btn-outline-secondary" [class.active]="textSize === 1" (click)="textSize = 1">A</button>
            <button class="btn btn-outline-secondary" [class.active]="textSize === 2" (click)="textSize = 2">A+</button>
          </div>

          <!-- Instructions -->
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm"
            (click)="showInstructionsModal = true"
            title="View Exam Instructions"
          >
            <i class="fa-solid fa-circle-info me-1"></i> Instructions
          </button>

          <!-- Calculator -->
          <button
            *ngIf="calculatorType !== 'none'"
            class="btn btn-outline-primary btn-sm"
            (click)="showCalculator = !showCalculator"
          >
            <i class="fa-solid fa-calculator me-1"></i> Calc
          </button>

          <!-- Timer -->
          <div
            class="px-3 py-1 rounded-3 fw-bold font-monospace"
            [ngClass]="{
              'bg-danger text-white blink-timer': remainingSeconds <= 60,
              'bg-warning text-dark': remainingSeconds > 60 && remainingSeconds <= 300,
              'bg-primary-subtle text-primary': remainingSeconds > 300
            }"
          >
            <i class="fa-regular fa-clock me-1"></i>{{ formattedTime }}
          </div>

          <button class="btn btn-success btn-sm fw-semibold px-3" (click)="openSubmitModal()">
            Submit Test
          </button>
        </div>
      </header>

      <!-- Persistent Malpractice Alert Strip (visible to invigilators even after returning to fullscreen) -->
      <div *ngIf="isExamMode && leaveAttempts > 0"
           class="px-3 py-2 text-white fw-bold small d-flex align-items-center justify-content-center gap-2 malpractice-strip">
        <i class="fa-solid fa-triangle-exclamation"></i>
        <span>MALPRACTICE ALERT: SCREEN LEFT {{ leaveAttempts }} TIME(S)</span>
      </div>

      <!-- Subject & Category Filter Bar -->
      <div class="bg-white border-bottom px-3 py-2 d-flex flex-wrap align-items-center gap-2">
        <div class="d-flex align-items-center gap-1 flex-wrap" *ngIf="availableSubjects.length > 1">
          <button
            class="btn btn-sm"
            [ngClass]="selectedSubjectFilter === 'All' ? 'btn-primary' : 'btn-outline-secondary'"
            (click)="setSubjectFilter('All')"
          >
            All
          </button>
          <button
            *ngFor="let sub of availableSubjects"
            class="btn btn-sm"
            [ngClass]="selectedSubjectFilter === sub.name ? 'btn-primary' : 'btn-outline-secondary'"
            (click)="setSubjectFilter(sub.name)"
          >
            {{ sub.name }}
          </button>
          <span class="vr mx-1"></span>
        </div>

        <div class="d-flex align-items-center gap-1 flex-wrap">
          <button
            *ngFor="let cat of visibleCategories; let ci = index"
            class="btn btn-sm"
            [ngClass]="currentCategory?.id === cat.id ? 'btn-dark' : 'btn-outline-dark'"
            (click)="selectCategory(cat)"
          >
            {{ cat.name }} ({{ cat.questions.length }})
          </button>
        </div>
      </div>

      <!-- Main Body -->
      <div class="flex-grow-1 d-flex overflow-hidden">
        <!-- Question Area -->
        <div class="flex-grow-1 overflow-auto p-3 p-md-4" *ngIf="currentQuestion as q">
          <div class="card border-0 shadow-sm rounded-4">
            <div class="card-header bg-white border-bottom py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <div class="d-flex align-items-center gap-2">
                <span class="fw-bold fs-6">Question {{ q.number }}</span>
                <span class="badge bg-light text-dark border">{{ currentCategory?.name }}</span>
                <span class="badge bg-success-subtle text-success">+{{ q.positiveMarks }}</span>
                <span class="badge bg-danger-subtle text-danger">-{{ q.negativeMarks }}</span>
              </div>

              <div class="d-flex align-items-center gap-2">
                <button class="btn btn-sm btn-outline-secondary" (click)="toggleBookmark(q)" title="Bookmark question">
                  <i class="fa-bookmark" [class.fa-solid]="isBookmarked(q)" [class.fa-regular]="!isBookmarked(q)" [class.text-warning]="isBookmarked(q)"></i>
                </button>
                <button class="btn btn-sm btn-outline-danger" (click)="openReportModal(q)" title="Report issue">
                  <i class="fa-regular fa-flag"></i>
                </button>
              </div>
            </div>

            <div class="card-body p-3 p-md-4">
              <!-- Passage / Comprehension -->
              <div *ngIf="q.passageHtml" class="p-3 mb-4 rounded-3 bg-light border-start border-4 border-primary">
                <div class="small fw-bold text-primary mb-1">PASSAGE</div>
                <app-latex-html [html]="q.passageHtml" [fontSize]="fontSize"></app-latex-html>
              </div>

              <!-- Question Stem -->
              <div class="mb-4">
                <app-latex-html [html]="q.questionHtml || q.text" [fontSize]="fontSize"></app-latex-html>
              </div>

              <!-- Options: Single Select / True-False / Single Dropdown -->
              <div *ngIf="q.type === 'mcqSingle' || q.type === 'trueFalse' || q.type === 'singleDropdown'" class="d-flex flex-column gap-2">
                <div
                  *ngFor="let opt of q.options; let oi = index"
                  class="option-card p-3 rounded-3 border d-flex align-items-start gap-3"
                  [class.selected]="q.selectedAnswer === optionLabel(oi)"
                  role="button"
                  (click)="selectSingleOption(q, optionLabel(oi))"
                >
                  <div class="option-badge">{{ optionLabel(oi) }}</div>
                  <div class="flex-grow-1">
                    <app-latex-html [html]="opt" [fontSize]="fontSize - 1"></app-latex-html>
                  </div>
                </div>
              </div>

              <!-- Options: Multiple Select / Multi Dropdown -->
              <div *ngIf="q.type === 'mcqMultiple' || q.type === 'multiDropdown'" class="d-flex flex-column gap-2">
                <div
                  *ngFor="let opt of q.options; let oi = index"
                  class="option-card p-3 rounded-3 border d-flex align-items-start gap-3"
                  [class.selected]="isMultiSelected(q, optionLabel(oi))"
                  role="button"
                  (click)="toggleMultiOption(q, optionLabel(oi))"
                >
                  <div class="option-badge">{{ optionLabel(oi) }}</div>
                  <div class="flex-grow-1">
                    <app-latex-html [html]="opt" [fontSize]="fontSize - 1"></app-latex-html>
                  </div>
                </div>
              </div>

              <!-- Integer / Numerical -->
              <div *ngIf="q.type === 'integer' || q.type === 'numerical'" class="mt-3" style="max-width: 320px;">
                <label class="form-label fw-semibold">
                  Enter {{ q.type === 'integer' ? 'Integer' : 'Numerical' }} Answer
                </label>
                <input
                  type="number"
                  class="form-control form-control-lg"
                  [attr.step]="q.type === 'integer' ? '1' : '0.01'"
                  [(ngModel)]="numericalInput"
                  (ngModelChange)="onNumericalChange(q, $event)"
                  placeholder="Type your answer..."
                />
                <small class="text-muted" *ngIf="q.minRange != null && q.maxRange != null">
                  Range: {{ q.minRange }} to {{ q.maxRange }}
                </small>
              </div>

              <!-- Match the Following -->
              <div *ngIf="q.type === 'matchTheFollowing' && q.matchPairs?.length" class="table-responsive mt-3">
                <table class="table table-bordered align-middle">
                  <thead class="table-light">
                    <tr>
                      <th>Column I</th>
                      <th *ngFor="let r of q.matchPairs![0].rightOptions; let ri = index">
                        {{ r }}
                        <div class="small fw-normal text-muted" *ngIf="q.matchPairs![0].rightTexts[ri]">
                          <app-latex-html [html]="q.matchPairs![0].rightTexts[ri]" [fontSize]="12"></app-latex-html>
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let pair of q.matchPairs">
                      <td>
                        <strong>{{ pair.left }}.</strong>
                        <app-latex-html [html]="pair.leftText" [fontSize]="13"></app-latex-html>
                      </td>
                      <td *ngFor="let r of pair.rightOptions" class="text-center">
                        <input
                          type="checkbox"
                          class="form-check-input"
                          [checked]="isMatchSelected(q, pair.left, r)"
                          (change)="toggleMatch(q, pair.left, r)"
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <!-- Short Answer / Subjective -->
              <div *ngIf="q.type === 'textType' || q.type === 'subjective'" class="mt-3">
                <label class="form-label fw-semibold">Your Answer</label>
                <textarea
                  class="form-control"
                  rows="4"
                  [ngModel]="q.textAnswer || ''"
                  (ngModelChange)="onTextChange(q, $event)"
                  placeholder="Type your answer here..."
                ></textarea>
              </div>
            </div>

            <!-- Action Footer -->
            <div class="card-footer bg-white border-top py-3 px-3 d-flex flex-wrap justify-content-between gap-2">
              <div class="d-flex gap-2">
                <button class="btn btn-outline-secondary btn-sm" (click)="previousQuestion()" [disabled]="!hasPrevious">
                  <i class="fa-solid fa-chevron-left me-1"></i> Previous
                </button>
                <button class="btn btn-outline-danger btn-sm" (click)="clearResponse()">
                  Clear Response
                </button>
              </div>
              <div class="d-flex flex-wrap gap-2">
                <button class="btn btn-warning btn-sm text-dark fw-semibold" (click)="markForReviewAndNext()">
                  Mark for Review &amp; Next
                </button>
                <button class="btn btn-info btn-sm text-white fw-semibold" (click)="saveAndMarkForReview()">
                  Save &amp; Mark
                </button>
                <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="saveAndNext()">
                  Save &amp; Next <i class="fa-solid fa-chevron-right ms-1"></i>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Question Palette Sidebar -->
        <aside class="palette-panel bg-white border-start p-3 overflow-auto d-none d-lg-block">
          <h6 class="fw-bold mb-2">Question Palette</h6>
          <div class="row g-1 small mb-3">
            <div class="col-6"><span class="legend-dot bg-success"></span> Answered ({{ countByStatus('answered') }})</div>
            <div class="col-6"><span class="legend-dot bg-danger"></span> Not Answered ({{ countByStatus('notAnswered') }})</div>
            <div class="col-6"><span class="legend-dot bg-warning"></span> Marked ({{ countByStatus('markedForReview') }})</div>
            <div class="col-6"><span class="legend-dot" style="background:#7c3aed;"></span> Ans+Marked ({{ countByStatus('answeredAndMarked') }})</div>
            <div class="col-12"><span class="legend-dot bg-secondary"></span> Not Visited ({{ countByStatus('notVisited') }})</div>
          </div>

          <div class="d-flex flex-wrap gap-2">
            <button
              *ngFor="let pq of paletteQuestions"
              class="btn btn-sm palette-btn"
              [ngClass]="paletteBtnClass(pq)"
              (click)="jumpToQuestion(pq)"
            >
              {{ pq.number }}
            </button>
          </div>
        </aside>
      </div>

      <!-- Calculator -->
      <app-calculator-modal
        *ngIf="showCalculator"
        [mode]="calculatorType === 'scientific' ? 'scientific' : 'basic'"
        (close)="showCalculator = false"
      ></app-calculator-modal>

      <!-- Exam Instructions Modal -->
      <div *ngIf="showInstructionsModal" class="modal fade show d-block" tabindex="-1"
           style="background-color: rgba(15, 23, 42, 0.6); z-index: 1055;"
           (click)="showInstructionsModal = false">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 bg-white overflow-hidden" style="border-radius: 16px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.3);">
            <div class="modal-header border-0 py-3 px-4 text-white" style="background-color: #121734;">
              <div>
                <div style="font-size: 10px; font-weight: 700; letter-spacing: 0.14em; color: #f5c400;">EXAM GUIDELINES</div>
                <h5 class="modal-title fw-bold mb-0">{{ instructionsTitle || 'Exam Instructions' }}</h5>
              </div>
              <button type="button" class="btn-close btn-close-white" aria-label="Close" (click)="showInstructionsModal = false"></button>
            </div>
            <div class="modal-body p-4" style="color: #1e293b; line-height: 1.65;">
              <div class="d-flex flex-wrap gap-3 p-3 rounded-3 mb-3 border" style="background-color: #f8fafc;">
                <div>
                  <div class="text-uppercase fw-bold" style="font-size: 10.5px; letter-spacing: 0.06em; color: #64748b;">Assessment</div>
                  <div class="fw-semibold small">{{ examTitle }}</div>
                </div>
                <div *ngIf="examCode">
                  <div class="text-uppercase fw-bold" style="font-size: 10.5px; letter-spacing: 0.06em; color: #64748b;">Code</div>
                  <div class="fw-semibold small font-monospace">{{ examCode }}</div>
                </div>
                <div>
                  <div class="text-uppercase fw-bold" style="font-size: 10.5px; letter-spacing: 0.06em; color: #64748b;">Duration</div>
                  <div class="fw-semibold small">{{ totalDurationSeconds / 60 }} min</div>
                </div>
              </div>

              <div *ngIf="instructionsHtml; else defaultExamInstr">
                <app-latex-html [html]="instructionsHtml" [fontSize]="14.5"></app-latex-html>
              </div>
              <ng-template #defaultExamInstr>
                <ul class="mb-0 ps-3 d-flex flex-column gap-2 small">
                  <li>Read each question carefully before selecting your answer.</li>
                  <li>Your answers and remaining time are automatically saved locally every 5 seconds.</li>
                  <li>If your internet disconnects during the exam, continue answering normally. Your responses remain backed up until connection is restored.</li>
                  <li>Do not exit fullscreen, switch tabs/windows, or press restricted system keys during the exam.</li>
                  <li>Click <strong>Submit Test</strong> only when you are ready to finish.</li>
                </ul>
              </ng-template>
            </div>
            <div class="modal-footer border-top bg-light py-2 px-4">
              <button type="button" class="btn btn-primary btn-sm fw-semibold px-4" (click)="showInstructionsModal = false">
                Close &amp; Resume Exam
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Submit Confirmation / 1st Violation Modal -->
      <div *ngIf="showSubmitModal" class="modal fade show d-block" tabindex="-1"
           style="background-color: rgba(15, 23, 42, 0.65);">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 bg-white overflow-hidden" style="border-radius: 16px; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);">
            <div class="modal-header border-0 py-3 px-4"
                 [style.background-color]="lockViolationMessage ? '#b91c1c' : '#ffffff'"
                 [class.text-white]="!!lockViolationMessage">
              <h5 class="modal-title fw-bold d-flex align-items-center gap-2 mb-0">
                <i *ngIf="lockViolationMessage" class="fa-solid fa-shield-halved fs-4 text-white"></i>
                <span>{{ lockViolationMessage ? 'MALPRACTICE WARNING — SCREEN LOCK' : 'Confirm Test Submission' }}</span>
              </h5>
              <button type="button" class="btn-close" [class.btn-close-white]="!!lockViolationMessage" (click)="returnToExam()" [disabled]="isSubmitting"></button>
            </div>
            <div class="modal-body p-4">
              <div *ngIf="lockViolationMessage"
                   class="p-3 rounded-3 mb-3"
                   style="background-color: #fef2f2; border: 1px solid #fecaca;">
                <div class="fw-bold fs-5 d-flex align-items-center gap-2 mb-2" style="color: #991b1b;">
                  <i class="fa-solid fa-triangle-exclamation"></i>
                  <span>Screen Lock Violation Detected</span>
                </div>
                <p class="small mb-3" style="color: #1f2937; line-height: 1.5;">
                  {{ lockViolationMessage }} Leaving the exam screen again will pause your exam until an invigilator resumes it.
                </p>
                <div *ngIf="leaveAttempts > 0" class="px-3 py-1 rounded-pill d-inline-flex align-items-center gap-2 fw-bold small"
                     style="background-color: #b91c1c; color: #ffffff;">
                  <i class="fa-solid fa-triangle-exclamation"></i>
                  <span>Malpractice Warnings: {{ leaveAttempts }}</span>
                </div>
              </div>

              <div class="row g-2 text-center mb-3">
                <div class="col-3"><div class="p-2 rounded bg-success-subtle text-success fw-bold">{{ countByStatus('answered') + countByStatus('answeredAndMarked') }}</div><small>Answered</small></div>
                <div class="col-3"><div class="p-2 rounded bg-danger-subtle text-danger fw-bold">{{ countByStatus('notAnswered') }}</div><small>Not Ans</small></div>
                <div class="col-3"><div class="p-2 rounded bg-warning-subtle text-warning fw-bold">{{ countByStatus('markedForReview') }}</div><small>Marked</small></div>
                <div class="col-3"><div class="p-2 rounded bg-light fw-bold">{{ countByStatus('notVisited') }}</div><small>Not Visited</small></div>
              </div>

              <label class="form-label small fw-semibold">Type <code>SUBMIT</code> to confirm</label>
              <input
                type="text"
                class="form-control"
                [(ngModel)]="submitConfirmText"
                placeholder="SUBMIT"
                [disabled]="isSubmitting"
              />
              <div *ngIf="submitError" class="alert alert-danger py-2 small mt-3 mb-0">
                {{ submitError }}
              </div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-outline-primary" (click)="returnToExam()" [disabled]="isSubmitting">
                <i class="fa-solid fa-expand me-1"></i> Return to Exam
              </button>
              <button
                class="btn btn-success fw-semibold"
                [disabled]="submitConfirmText.trim().toUpperCase() !== 'SUBMIT' || isSubmitting"
                (click)="confirmSubmit()"
              >
                <span *ngIf="isSubmitting" class="spinner-border spinner-border-sm me-1"></span>
                {{ isSubmitting ? 'Submitting...' : 'Confirm Submit' }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Exam Paused Overlay (2nd malpractice violation or paused by staff in Academic Portal) -->
      <div *ngIf="isExamMode && isPaused && !isSubmitting"
           class="modal fade show d-block" tabindex="-1"
           style="background-color: rgba(15, 23, 42, 0.65); z-index: 1090;">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 bg-white text-center overflow-hidden"
               style="border-radius: 16px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);">
            <div class="py-3 px-4 text-white fw-bold d-flex align-items-center justify-content-center gap-2"
                 style="background-color: #b91c1c;">
              <i class="fa-solid fa-shield-halved fs-4 text-white"></i>
              <span class="fs-5 tracking-wide">EXAM PAUSED — MALPRACTICE LOCK</span>
            </div>
            <div class="p-4 p-md-5 bg-white">
              <div class="mx-auto mb-3 d-flex align-items-center justify-content-center rounded-circle"
                   style="width: 72px; height: 72px; background-color: #fef2f2; color: #b91c1c; border: 2px solid #fecaca;">
                <i class="fa-solid fa-triangle-exclamation fs-2"></i>
              </div>
              <h3 class="fw-bold mb-2" style="color: #111827;">Your Exam Has Been Paused</h3>
              <p class="fw-semibold mb-2" style="color: #991b1b; font-size: 15px;">
                {{ pauseReason || 'You left the exam screen multiple times.' }}
              </p>
              <p class="small mb-4" style="color: #374151; line-height: 1.55;">
                Your timer is stopped and all your answers are safely saved. Please notify an invigilator — only staff can resume your exam from the Academic Portal.
              </p>
              <div class="mb-4">
                <span class="px-4 py-2 rounded-pill d-inline-flex align-items-center gap-2 fw-bold"
                      style="background-color: #fef2f2; color: #991b1b; border: 1.5px solid #f87171; font-size: 14px;">
                  <i class="fa-solid fa-triangle-exclamation"></i>
                  <span>Malpractice Warnings: {{ leaveAttempts }}</span>
                </span>
              </div>
              <button class="btn btn-lg w-100 fw-bold text-white"
                      style="background-color: #b91c1c; border-color: #b91c1c; border-radius: 10px;"
                      (click)="sendHeartbeatNow()">
                <i class="fa-solid fa-arrows-rotate me-2"></i> Check Resume Status
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Fullscreen Lock Prompt (shown if browser is not in fullscreen during an exam) -->
      <div *ngIf="isExamMode && needsFullscreenLock && !isPaused && !showSubmitModal && !isSubmitting"
           class="modal fade show d-block" tabindex="-1"
           style="background-color: rgba(15, 23, 42, 0.65); z-index: 1080;">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 bg-white text-center overflow-hidden"
               style="border-radius: 16px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);">
            <div class="py-3 px-4 text-white fw-bold d-flex align-items-center justify-content-center gap-2"
                 style="background-color: #b91c1c;">
              <i class="fa-solid fa-shield-halved fs-4 text-white"></i>
              <span class="fs-5">SCREEN LOCK REQUIRED</span>
            </div>
            <div class="p-4 p-md-5 bg-white">
              <div class="mx-auto mb-3 d-flex align-items-center justify-content-center rounded-circle"
                   style="width: 72px; height: 72px; background-color: #fef2f2; color: #b91c1c; border: 2px solid #fecaca;">
                <i class="fa-solid fa-lock fs-2"></i>
              </div>
              <h4 class="fw-bold mb-2" style="color: #111827;">Return to Fullscreen Mode</h4>
              <p class="small mb-4" style="color: #374151; line-height: 1.55;">
                You must stay in fullscreen mode during the examination. Leaving the exam screen again will pause your exam until an invigilator unlocks it.
              </p>
              <button class="btn btn-lg w-100 fw-bold text-white"
                      style="background-color: #b91c1c; border-color: #b91c1c; border-radius: 10px;"
                      (click)="enterFullscreen()">
                <i class="fa-solid fa-expand me-2"></i> Return to Exam (Fullscreen)
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Report Modal -->
      <div *ngIf="reportTargetQuestion" class="modal fade show d-block" tabindex="-1" style="background: rgba(0,0,0,0.5);">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 shadow rounded-4">
            <div class="modal-header border-0">
              <h5 class="modal-title fw-bold">Report Question #{{ reportTargetQuestion.number }}</h5>
              <button type="button" class="btn-close" (click)="reportTargetQuestion = null"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label class="form-label small fw-semibold">Issue Type</label>
                <select class="form-select" [(ngModel)]="reportIssueType">
                  <option value="wrong_question">Wrong Question</option>
                  <option value="wrong_options">Wrong Options</option>
                  <option value="wrong_answer">Wrong Answer</option>
                  <option value="image_missing">Image Missing / Unclear</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label class="form-label small fw-semibold">Comment</label>
                <textarea class="form-control" rows="3" [(ngModel)]="reportComment" placeholder="Describe the issue..."></textarea>
              </div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-light" (click)="reportTargetQuestion = null">Cancel</button>
              <button class="btn btn-danger" (click)="submitReport()">Submit Report</button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <ng-template #loadingTpl>
      <div class="vh-100 d-flex flex-column align-items-center justify-content-center">
        <div class="spinner-border text-primary"></div>
        <div class="mt-2 text-muted">Loading test paper...</div>
      </div>
    </ng-template>
  `,
  styles: [`
    .palette-panel { width: 290px; min-width: 290px; }
    .palette-btn { width: 38px; height: 38px; font-weight: 600; padding: 0; }
    .legend-dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; }
    .option-card { cursor: pointer; transition: all 0.12s ease; background: #fff; }
    .option-card:hover { background: #f8fafc; border-color: #94a3b8 !important; }
    .option-card.selected { background: #eef2ff; border-color: #4f46e5 !important; }
    .option-badge {
      width: 28px; height: 28px; border-radius: 50%;
      background: #f1f5f9; font-weight: 700; font-size: 13px;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .option-card.selected .option-badge { background: #4f46e5; color: #fff; }
    .blink-timer { animation: pulse 1s infinite; }
    @keyframes pulse { 50% { opacity: 0.7; } }
    .malpractice-strip {
      background-color: #b91c1c;
      border-bottom: 2px solid #7f1d1d;
    }
    .exam-no-select,
    .exam-no-select * {
      -webkit-user-select: none;
      -moz-user-select: none;
      user-select: none;
    }
    .exam-no-select input,
    .exam-no-select textarea {
      -webkit-user-select: text;
      -moz-user-select: text;
      user-select: text;
    }
  `],
})
export class TestPlayerComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly storage = inject(StorageService);
  readonly network = inject(NetworkService);
  private readonly parser = inject(ExamParserService);
  private readonly sync = inject(SyncService);

  testKey = '';
  isExamMode = false;
  isLoading = true;
  rawData: any = null;
  examTitle = '';
  examCode = '';

  categories: QuestionCategory[] = [];
  availableSubjects: SubjectRef[] = [];
  selectedSubjectFilter = 'All';
  currentCategoryIndex = 0;
  currentQuestionIndex = 0;

  textSize = 1;
  calculatorType: 'none' | 'basic' | 'scientific' = 'none';
  showCalculator = false;
  showInstructionsModal = false;
  instructionsTitle = 'Exam Instructions';
  instructionsHtml = '';

  totalDurationSeconds = 1800;
  remainingSeconds = 1800;
  startedAtMs = Date.now();
  private timerHandle: any = null;
  private questionStartMs = Date.now();
  questionTimeSpent: Record<number, number> = {};
  correctAnswersMap: Record<string, any> = {};

  numericalInput: number | null = null;
  bookmarkedSet = new Set<string>();

  showSubmitModal = false;
  submitConfirmText = '';
  submitError = '';
  isSubmitting = false;
  private isCompleted = false;

  get examLockActive(): boolean {
    return this.isExamMode && !this.isCompleted;
  }

  // Screen lock & anti-leave state
  readonly isSafeExamBrowser = /\bSEB\//i.test(navigator.userAgent || '');
  needsFullscreenLock = false;
  isPaused = false;
  pauseReason = '';
  lockViolationMessage = '';
  leaveAttempts = 0;
  lockCountdownSeconds = 0;
  private lockCountdownHandle: any = null;
  private heartbeatHandle: any = null;
  private lockStartedAtMs = Date.now();
  private submitPromptPending = false;
  private readonly startupGraceMs = 4000;

  reportTargetQuestion: Question | null = null;
  reportIssueType = 'wrong_question';
  reportComment = '';

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    this.saveProgressNow();
    if (!this.isSubmitting && !this.isCompleted) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (this.isExamMode && document.hidden) {
      this.triggerLockViolation('You switched away from the exam tab.');
    }
  }

  @HostListener('window:blur')
  onWindowBlur(): void {
    if (this.isExamMode && !this.isSafeExamBrowser) {
      this.triggerLockViolation('You moved focus outside the exam window.');
    }
  }

  @HostListener('document:fullscreenchange')
  @HostListener('document:webkitfullscreenchange')
  onFullscreenChange(): void {
    if (!this.isExamMode || this.isSafeExamBrowser || this.isCompleted || this.isSubmitting) return;
    const inFs = this.isInFullscreen();
    this.needsFullscreenLock = !inFs;
    if (inFs) {
      this.stopLockCountdown();
      this.lockKeyboardEscape();
    } else {
      this.unlockKeyboard();
      this.triggerLockViolation('Fullscreen mode was exited during the exam.');
    }
  }

  @HostListener('window:popstate')
  onPopState(): void {
    if (!this.isExamMode || this.isCompleted || this.isSubmitting) return;
    history.pushState(null, '', location.href);
    this.triggerLockViolation('Back navigation is locked during the exam.');
  }

  @HostListener('document:contextmenu', ['$event'])
  onContextMenu(event: MouseEvent): void {
    if (this.isExamMode && !this.isCompleted) {
      event.preventDefault();
    }
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    const tag = (target as HTMLElement | null)?.tagName?.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA';
  }

  @HostListener('document:copy', ['$event'])
  @HostListener('document:cut', ['$event'])
  @HostListener('document:dragstart', ['$event'])
  onBlockedClipboardOrDrag(event: Event): void {
    if (!this.isExamMode || this.isCompleted) return;
    if (event.type !== 'dragstart' && this.isEditableTarget(event.target)) return;
    event.preventDefault();
  }

  @HostListener('document:selectstart', ['$event'])
  onSelectStart(event: Event): void {
    if (!this.isExamMode || this.isCompleted) return;
    if (this.isEditableTarget(event.target)) return;
    event.preventDefault();
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (!this.isExamMode || this.isCompleted) return;
    const key = (event.key || '').toLowerCase();
    const code = (event.code || '').toLowerCase();
    const ctrlOrMeta = event.ctrlKey || event.metaKey;

    if (
      key === 'meta' ||
      key === 'os' ||
      event.metaKey ||
      code === 'metaleft' ||
      code === 'metaright'
    ) {
      event.preventDefault();
      this.triggerLockViolation('Windows / System key press is not allowed during the exam.');
      return;
    }

    if (key === 'printscreen' || code === 'printscreen') {
      event.preventDefault();
      this.triggerLockViolation('Screen capture (PrintScreen) is not allowed during the exam.');
      return;
    }

    const isEditable = this.isEditableTarget(event.target);
    if (
      key === 'f5' ||
      key === 'f12' ||
      (ctrlOrMeta && key === 'r') ||
      (event.altKey && (key === 'arrowleft' || key === 'arrowright')) ||
      (ctrlOrMeta && event.shiftKey && (key === 'i' || key === 'j' || key === 'c')) ||
        (ctrlOrMeta && (key === 'u' || key === 'p' || key === 's')) ||
      (!isEditable && ctrlOrMeta && (key === 'a' || key === 'c' || key === 'x' || key === 'v'))
    ) {
      event.preventDefault();
    }
  }

  @HostListener('document:keyup', ['$event'])
  onKeyUp(event: KeyboardEvent): void {
    if (!this.isExamMode || this.isCompleted) return;
    const key = (event.key || '').toLowerCase();
    const code = (event.code || '').toLowerCase();
    if (key === 'printscreen' || code === 'printscreen') {
      event.preventDefault();
      this.triggerLockViolation('Screen capture (PrintScreen) is not allowed during the exam.');
    }
  }

  async ngOnInit(): Promise<void> {
    this.testKey = this.route.snapshot.paramMap.get('testKey') || '';
    this.isExamMode = this.testKey.startsWith('exam_');

    const stored = await this.storage.read(this.testKey);
    if (!stored) {
      this.router.navigate([this.isExamMode ? '/exams' : '/home'], { replaceUrl: true });
      return;
    }

    if (stored.completed) {
      if (this.isExamMode) {
        const examId = this.testKey.replace(/^exam_/, '');
        this.router.navigate(['/exam-analysis', examId], {
          replaceUrl: true,
          state: { examId, examCode: stored.examCode || '', examName: stored.examName || 'Exam' },
        });
      } else {
        this.router.navigate(['/test-analysis', this.testKey], { replaceUrl: true });
      }
      return;
    }

    this.rawData = stored;
    if (this.isExamMode) {
      this.examTitle = stored.examName || 'Exam';
      this.examCode = stored.examCode || '';
      this.totalDurationSeconds = Number(stored.duration || 30) * 60;
      const instr = stored.instructions || stored.data?.instructions;
      this.instructionsTitle = instr?.title || 'Exam Instructions';
      this.instructionsHtml = instr?.contentHtml || '';
      this.categories = this.parser.parseExamResponse(stored);
      this.parseCalculatorType(stored.calculatorType);
    } else {
      const testJson = stored.testJson || stored;
      this.examTitle = testJson?.data?.testName || 'Assignment';
      this.totalDurationSeconds = Number(testJson?.data?.duration || 30) * 60;
      const instr = testJson?.instructions || testJson?.data?.instructions;
      this.instructionsTitle = instr?.title || 'Exam Instructions';
      this.instructionsHtml = instr?.contentHtml || '';
      const parsed = this.parser.parseAssignmentResponse(testJson);
      this.categories = parsed.categories;
      this.correctAnswersMap = parsed.correctAnswersMap;
      this.parseCalculatorType(testJson?.data?.calculatorType);
    }

    this.remainingSeconds = this.totalDurationSeconds;
    this.extractSubjects();
    await this.restoreProgressIfAny();
    this.markCurrentVisited();
    this.syncNumericalInput();
    this.questionStartMs = Date.now();
    this.isLoading = false;
    if (this.isExamMode) {
      this.engageExamLock();
      this.startHeartbeat();
    }
    this.startTimer();
  }

  ngOnDestroy(): void {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
    this.stopHeartbeat();
    this.stopLockCountdown();
    if (!this.isCompleted) {
      this.saveProgressNow();
    }
    this.exitFullscreen();
  }

  private isInFullscreen(): boolean {
    if (this.isSafeExamBrowser) return true;
    const doc = document as any;
    return !!(doc.fullscreenElement || doc.webkitFullscreenElement);
  }

  private engageExamLock(): void {
    this.lockStartedAtMs = Date.now();
    history.pushState(null, '', location.href);
    this.needsFullscreenLock = !this.isInFullscreen();
    if (!this.needsFullscreenLock && !this.isSafeExamBrowser) {
      this.lockKeyboardEscape();
    }
  }

  async enterFullscreen(): Promise<void> {
    if (this.isSafeExamBrowser) {
      this.needsFullscreenLock = false;
      this.lockStartedAtMs = Date.now();
      return;
    }
    try {
      const el = document.documentElement as any;
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
      this.needsFullscreenLock = false;
      this.lockStartedAtMs = Date.now();
      await this.lockKeyboardEscape();
    } catch {
      // Browser refused fullscreen
    }
  }

  private async lockKeyboardEscape(): Promise<void> {
    try {
      const kb = (navigator as any)?.keyboard;
      if (kb?.lock) {
        await kb.lock(['Escape']);
      }
    } catch {
      // Keyboard Lock API requires HTTPS + fullscreen in Chromium; ignore if unsupported
    }
  }

  private unlockKeyboard(): void {
    try {
      const kb = (navigator as any)?.keyboard;
      kb?.unlock?.();
    } catch { }
  }

  private exitFullscreen(): void {
    this.unlockKeyboard();
    try {
      const doc = document as any;
      if (doc.fullscreenElement && doc.exitFullscreen) {
        doc.exitFullscreen().catch(() => { });
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen();
      }
    } catch { }
  }

  private stopLockCountdown(): void {
    if (this.lockCountdownHandle) {
      clearInterval(this.lockCountdownHandle);
      this.lockCountdownHandle = null;
    }
    this.lockCountdownSeconds = 0;
  }

  private startLockCountdown(): void {
    this.stopLockCountdown();
    this.lockCountdownSeconds = 10;
    this.lockCountdownHandle = setInterval(() => {
      if (this.isCompleted || this.isSubmitting) {
        this.stopLockCountdown();
        return;
      }
      this.lockCountdownSeconds--;
      if (this.lockCountdownSeconds <= 0) {
        this.stopLockCountdown();
        this.autoSubmitDueToLock();
      }
    }, 1000);
  }

  private async autoSubmitDueToLock(): Promise<void> {
    if (this.isCompleted || this.isSubmitting) return;
    this.stopLockCountdown();
    this.showSubmitModal = false;
    await this.executeSubmit(true);
  }

  private triggerLockViolation(reason: string): void {
    if (this.isCompleted || this.isSubmitting || this.isPaused || this.submitPromptPending) return;
    if (Date.now() - this.lockStartedAtMs < this.startupGraceMs) return;

    this.submitPromptPending = true;
    setTimeout(() => {
      this.submitPromptPending = false;
      if (this.isCompleted || this.isSubmitting || this.isPaused) return;
      this.leaveAttempts++;
      if (this.leaveAttempts >= 2) {
        this.pauseExamForMalpractice(
          `Malpractice: left exam screen ${this.leaveAttempts} times.`
        );
        return;
      }
      this.lockViolationMessage = reason;
      this.submitConfirmText = '';
      this.submitError = '';
      this.showSubmitModal = true;
      this.saveProgressNow();
      this.sendHeartbeatNow();
    }, 300);
  }

  private async pauseExamForMalpractice(reason: string): Promise<void> {
    this.isPaused = true;
    this.pauseReason = reason;
    this.showSubmitModal = false;
    this.lockViolationMessage = '';
    this.recordTimeForCurrent();
    this.saveProgressNow();

    const user = this.session.userData;
    if (user && this.network.isOnline) {
      try {
        await this.api.pauseLiveExam({
          tenantId: user.tenantId || '',
          examId: this.testKey.replace(/^exam_/, ''),
          admissionNo: user.admissionNo || '',
          studentId: user.studentId || '',
          studentName: user.name || '',
          batchCode: user.batchCode || '',
          reason,
          malpracticeCount: this.leaveAttempts,
          remainingSeconds: this.remainingSeconds,
          answeredCount: this.countByStatus('answered') + this.countByStatus('answeredAndMarked'),
          totalQuestions: this.allQuestions.length,
        });
      } catch { }
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.sendHeartbeatNow();
    this.heartbeatHandle = setInterval(() => {
      this.sendHeartbeatNow();
    }, 4000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatHandle) {
      clearInterval(this.heartbeatHandle);
      this.heartbeatHandle = null;
    }
  }

  async sendHeartbeatNow(): Promise<void> {
    if (!this.isExamMode || this.isCompleted || !this.network.isOnline) return;
    const user = this.session.userData;
    if (!user) return;
    try {
      const res = await this.api.sendLiveHeartbeat({
        tenantId: user.tenantId || '',
        examId: this.testKey.replace(/^exam_/, ''),
        admissionNo: user.admissionNo || '',
        studentId: user.studentId || '',
        studentName: user.name || '',
        batchCode: user.batchCode || '',
        deviceType: 'web',
        malpracticeCount: this.leaveAttempts,
        remainingSeconds: this.remainingSeconds,
        answeredCount: this.countByStatus('answered') + this.countByStatus('answeredAndMarked'),
        totalQuestions: this.allQuestions.length,
        startedAt: this.startedAtMs,
      });
      const remoteStatus = res?.data?.status;
      if (remoteStatus === 'paused' && !this.isPaused) {
        this.isPaused = true;
        this.pauseReason = res?.data?.pauseReason || 'Paused by invigilator from Academic Portal.';
        this.showSubmitModal = false;
        this.saveProgressNow();
      } else if (remoteStatus === 'writing' && this.isPaused) {
        this.isPaused = false;
        this.pauseReason = '';
        this.questionStartMs = Date.now();
        this.lockStartedAtMs = Date.now();
        this.saveProgressNow();
        this.needsFullscreenLock = !this.isInFullscreen();
      } else if (remoteStatus === 'force_submit') {
        this.isPaused = false;
        this.stopHeartbeat();
        await this.executeSubmit(true);
      }
    } catch { }
  }

  async returnToExam(): Promise<void> {
    this.stopLockCountdown();
    this.showSubmitModal = false;
    this.lockViolationMessage = '';
    if (this.isExamMode && !this.isInFullscreen()) {
      await this.enterFullscreen();
    }
  }

  private get progressKey(): string {
    return this.isExamMode
      ? `exam_progress_${this.testKey.replace(/^exam_/, '')}`
      : `test_progress_${this.testKey.replace(/^test_/, '')}`;
  }

  private async restoreProgressIfAny(): Promise<void> {
    const backup = await this.storage.read<ExamProgressBackup>(this.progressKey);
    if (!backup) return;

    this.startedAtMs = backup.startedAtMs || Date.now();
    this.remainingSeconds =
      backup.remainingSeconds != null ? backup.remainingSeconds : this.totalDurationSeconds;
    this.selectedSubjectFilter = backup.selectedSubjectFilter || 'All';
    this.currentCategoryIndex = backup.currentCategoryIndex || 0;
    this.currentQuestionIndex = backup.currentQuestionIndex || 0;
    this.leaveAttempts = backup.leaveAttempts || 0;
    this.isPaused = !!backup.isPaused;
    this.pauseReason = backup.pauseReason || '';

    for (const q of this.allQuestions) {
      const saved = backup.questionsState?.[q.number];
      if (!saved) continue;
      q.status = saved.status || 'notVisited';
      q.selectedAnswer = saved.selectedAnswer ?? null;
      q.selectedAnswers = saved.selectedAnswers ? [...saved.selectedAnswers] : [];
      q.matchAnswers = saved.matchAnswers ? structuredClone(saved.matchAnswers) : {};
      q.numericalAnswer = saved.numericalAnswer ?? null;
      q.textAnswer = saved.textAnswer ?? '';
      if (saved.timeSpentSeconds) {
        this.questionTimeSpent[q.number] = saved.timeSpentSeconds;
      }
    }
  }

  private saveProgressNow(): void {
    if (this.isCompleted || !this.categories.length) return;
    const questionsState: Record<number, SavedQuestionState> = {};
    for (const q of this.allQuestions) {
      questionsState[q.number] = {
        questionNumber: q.number,
        questionId: q.questionId,
        status: q.status,
        selectedAnswer: q.selectedAnswer ?? null,
        selectedAnswers: q.selectedAnswers || [],
        matchAnswers: q.matchAnswers || {},
        numericalAnswer: q.numericalAnswer ?? null,
        textAnswer: q.textAnswer || '',
        timeSpentSeconds: this.questionTimeSpent[q.number] || 0,
      };
    }

    const backup: ExamProgressBackup = {
      testKey: this.testKey,
      isExamMode: this.isExamMode,
      startedAtMs: this.startedAtMs,
      lastSavedAtMs: Date.now(),
      remainingSeconds: this.remainingSeconds,
      currentCategoryIndex: this.currentCategoryIndex,
      currentQuestionIndex: this.currentQuestionIndex,
      selectedSubjectFilter: this.selectedSubjectFilter,
      leaveAttempts: this.leaveAttempts,
      isPaused: this.isPaused,
      pauseReason: this.pauseReason,
      questionsState,
    };
    this.storage.save(this.progressKey, backup);
  }

  private parseCalculatorType(raw: any): void {
    const t = String(raw || '').toLowerCase();
    if (t === 'scientific') this.calculatorType = 'scientific';
    else if (t === 'normal' || t === 'basic') this.calculatorType = 'basic';
    else this.calculatorType = 'none';
  }

  private extractSubjects(): void {
    const seen = new Set<string>();
    const list: SubjectRef[] = [];
    for (const cat of this.categories) {
      if (cat.subject && !seen.has(cat.subject.name)) {
        seen.add(cat.subject.name);
        list.push(cat.subject);
      }
    }
    this.availableSubjects = list;
  }

  get fontSize(): number {
    return this.textSize === 0 ? 14 : this.textSize === 2 ? 18 : 16;
  }

  get allQuestions(): Question[] {
    return this.categories.flatMap((c) => c.questions);
  }

  get visibleCategories(): QuestionCategory[] {
    if (this.selectedSubjectFilter === 'All') return this.categories;
    return this.categories.filter((c) => c.subject?.name === this.selectedSubjectFilter);
  }

  get currentCategory(): QuestionCategory | undefined {
    return this.categories[this.currentCategoryIndex];
  }

  get currentQuestion(): Question | undefined {
    return this.currentCategory?.questions[this.currentQuestionIndex];
  }

  get paletteQuestions(): Question[] {
    return this.currentCategory?.questions || [];
  }

  get formattedTime(): string {
    const mins = Math.floor(Math.max(0, this.remainingSeconds) / 60);
    const secs = Math.max(0, this.remainingSeconds) % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  private startTimer(): void {
    let tickCount = 0;
    this.timerHandle = setInterval(() => {
      if (this.isPaused) return;
      if (this.remainingSeconds <= 0) {
        clearInterval(this.timerHandle);
        this.timerHandle = null;
        this.autoSubmitOnTimeout();
        return;
      }
      this.remainingSeconds--;
      tickCount++;
      if (tickCount % 5 === 0) {
        this.recordTimeForCurrent();
        this.saveProgressNow();
      }
    }, 1000);
  }

  private recordTimeForCurrent(): void {
    const q = this.currentQuestion;
    if (!q) return;
    const elapsed = Math.floor((Date.now() - this.questionStartMs) / 1000);
    if (elapsed > 0) {
      this.questionTimeSpent[q.number] = (this.questionTimeSpent[q.number] || 0) + elapsed;
      this.questionStartMs = Date.now();
    }
  }

  private markCurrentVisited(): void {
    const q = this.currentQuestion;
    if (q && q.status === 'notVisited') {
      q.status = 'notAnswered';
    }
  }

  private syncNumericalInput(): void {
    const q = this.currentQuestion;
    this.numericalInput = q?.numericalAnswer ?? null;
  }

  optionLabel(idx: number): string {
    return String.fromCharCode(65 + idx);
  }

  selectSingleOption(q: Question, label: string): void {
    q.selectedAnswer = label;
    q.status = q.status === 'markedForReview' || q.status === 'answeredAndMarked'
      ? 'answeredAndMarked'
      : 'answered';
    this.saveProgressNow();
  }

  isMultiSelected(q: Question, label: string): boolean {
    return (q.selectedAnswers || []).includes(label);
  }

  toggleMultiOption(q: Question, label: string): void {
    q.selectedAnswers = q.selectedAnswers ? [...q.selectedAnswers] : [];
    const idx = q.selectedAnswers.indexOf(label);
    if (idx >= 0) q.selectedAnswers.splice(idx, 1);
    else q.selectedAnswers.push(label);
    q.status = q.selectedAnswers.length > 0 ? 'answered' : 'notAnswered';
    this.saveProgressNow();
  }

  onNumericalChange(q: Question, val: any): void {
    const num = val === '' || val == null ? null : Number(val);
    q.numericalAnswer = Number.isFinite(num as number) ? (num as number) : null;
    q.status = q.numericalAnswer != null ? 'answered' : 'notAnswered';
    this.saveProgressNow();
  }

  isMatchSelected(q: Question, left: string, right: string): boolean {
    return (q.matchAnswers?.[left] || []).includes(right);
  }

  toggleMatch(q: Question, left: string, right: string): void {
    q.matchAnswers = q.matchAnswers || {};
    const list = [...(q.matchAnswers[left] || [])];
    const idx = list.indexOf(right);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(right);
    q.matchAnswers[left] = list;
    const anySelected = Object.values(q.matchAnswers).some((arr) => arr.length > 0);
    q.status = anySelected ? 'answered' : 'notAnswered';
    this.saveProgressNow();
  }

  onTextChange(q: Question, text: string): void {
    q.textAnswer = text;
    q.status = text.trim().length > 0 ? 'answered' : 'notAnswered';
    this.saveProgressNow();
  }

  setSubjectFilter(name: string): void {
    this.selectedSubjectFilter = name;
    const first = this.visibleCategories[0];
    if (first) this.selectCategory(first);
  }

  selectCategory(cat: QuestionCategory): void {
    this.recordTimeForCurrent();
    const idx = this.categories.findIndex((c) => c.id === cat.id);
    if (idx >= 0) {
      this.currentCategoryIndex = idx;
      this.currentQuestionIndex = 0;
      this.markCurrentVisited();
      this.syncNumericalInput();
      this.questionStartMs = Date.now();
      this.saveProgressNow();
    }
  }

  jumpToQuestion(q: Question): void {
    this.recordTimeForCurrent();
    const idx = this.currentCategory?.questions.findIndex((x) => x.number === q.number) ?? -1;
    if (idx >= 0) {
      this.currentQuestionIndex = idx;
      this.markCurrentVisited();
      this.syncNumericalInput();
      this.questionStartMs = Date.now();
      this.saveProgressNow();
    }
  }

  get hasPrevious(): boolean {
    return this.currentQuestionIndex > 0 || this.currentCategoryIndex > 0;
  }

  previousQuestion(): void {
    this.recordTimeForCurrent();
    if (this.currentQuestionIndex > 0) {
      this.currentQuestionIndex--;
    } else if (this.currentCategoryIndex > 0) {
      this.currentCategoryIndex--;
      this.currentQuestionIndex = this.categories[this.currentCategoryIndex].questions.length - 1;
    }
    this.markCurrentVisited();
    this.syncNumericalInput();
    this.questionStartMs = Date.now();
    this.saveProgressNow();
  }

  private goNext(): void {
    this.recordTimeForCurrent();
    const cat = this.currentCategory;
    if (!cat) return;
    if (this.currentQuestionIndex < cat.questions.length - 1) {
      this.currentQuestionIndex++;
    } else if (this.currentCategoryIndex < this.categories.length - 1) {
      this.currentCategoryIndex++;
      this.currentQuestionIndex = 0;
    }
    this.markCurrentVisited();
    this.syncNumericalInput();
    this.questionStartMs = Date.now();
    this.saveProgressNow();
  }

  clearResponse(): void {
    const q = this.currentQuestion;
    if (!q) return;
    q.selectedAnswer = null;
    q.selectedAnswers = [];
    q.matchAnswers = {};
    q.numericalAnswer = null;
    q.textAnswer = '';
    q.status = 'notAnswered';
    this.numericalInput = null;
    this.saveProgressNow();
  }

  saveAndNext(): void {
    const q = this.currentQuestion;
    if (q) {
      q.status = this.isSkipped(q) ? 'notAnswered' : 'answered';
    }
    this.goNext();
  }

  saveAndMarkForReview(): void {
    const q = this.currentQuestion;
    if (q) {
      q.status = this.isSkipped(q) ? 'markedForReview' : 'answeredAndMarked';
    }
    this.goNext();
  }

  markForReviewAndNext(): void {
    this.clearResponse();
    const q = this.currentQuestion;
    if (q) q.status = 'markedForReview';
    this.goNext();
  }

  countByStatus(status: QuestionStatus): number {
    return this.allQuestions.filter((q) => q.status === status).length;
  }

  paletteBtnClass(q: Question): string {
    const active = q.number === this.currentQuestion?.number ? 'border border-dark border-2 ' : '';
    switch (q.status) {
      case 'answered': return active + 'btn-success text-white';
      case 'notAnswered': return active + 'btn-danger text-white';
      case 'markedForReview': return active + 'btn-warning text-dark';
      case 'answeredAndMarked': return active + 'btn-primary text-white';
      default: return active + 'btn-light border';
    }
  }

  private formatAnswerForSubmit(q: Question): string {
    switch (q.type) {
      case 'trueFalse': return (q.selectedAnswer || '').toLowerCase();
      case 'mcqSingle':
      case 'singleDropdown': return q.selectedAnswer || '';
      case 'mcqMultiple':
      case 'multiDropdown': return (q.selectedAnswers || []).join(';');
      case 'integer': return q.numericalAnswer != null ? String(Math.round(q.numericalAnswer)) : '';
      case 'numerical': return q.numericalAnswer != null ? String(Number(q.numericalAnswer.toFixed(2))) : '';
      case 'textType':
      case 'subjective': return q.textAnswer || '';
      case 'matchTheFollowing': {
        if (!q.matchAnswers) return '';
        return Object.entries(q.matchAnswers)
          .filter(([, vals]) => vals.length > 0)
          .map(([k, vals]) => `${k}:${vals.join(',')}`)
          .join(';');
      }
    }
  }

  private isSkipped(q: Question): boolean {
    return this.formatAnswerForSubmit(q).trim().length === 0;
  }

  isBookmarked(q: Question): boolean {
    return this.bookmarkedSet.has(q.questionId);
  }

  async toggleBookmark(q: Question): Promise<void> {
    const user = this.session.userData;
    if (!user) return;
    if (this.bookmarkedSet.has(q.questionId)) {
      this.bookmarkedSet.delete(q.questionId);
      if (this.network.isOnline) {
        try {
          if (this.isExamMode) {
            await this.api.deleteExamBookmark({ tenantId: user.tenantId, studentId: user.studentId, questionId: q.questionId });
          } else {
            await this.api.removeBookmark({ entiId: user.tenantId, studentId: user.studentId, questionId: q.questionId });
          }
        } catch { }
      }
    } else {
      this.bookmarkedSet.add(q.questionId);
      if (this.network.isOnline) {
        try {
          if (this.isExamMode) {
            await this.api.createExamBookmark({
              tenantId: user.tenantId,
              examId: this.testKey.replace(/^exam_/, ''),
              studentId: user.studentId,
              admissionNo: user.admissionNo,
              questionId: q.questionId,
            });
          } else {
            await this.api.bookmarkQuestion({
              entiId: user.tenantId,
              studentId: user.studentId,
              questionId: q.questionId,
            });
          }
        } catch { }
      }
    }
  }

  openReportModal(q: Question): void {
    this.reportTargetQuestion = q;
    this.reportComment = '';
  }

  async submitReport(): Promise<void> {
    const q = this.reportTargetQuestion;
    const user = this.session.userData;
    if (!q || !user) return;
    try {
      if (this.isExamMode) {
        await this.api.reportExamQuestion({
          tenantId: user.tenantId,
          examId: this.testKey.replace(/^exam_/, ''),
          studentId: user.studentId,
          admissionNo: user.admissionNo,
          questionId: q.questionId,
          issueType: this.reportIssueType,
          comment: this.reportComment,
        });
      } else {
        await this.api.reportQuestion({
          entiId: user.tenantId,
          studentId: user.studentId,
          questionId: q.questionId,
          issueType: this.reportIssueType,
          comment: this.reportComment,
        });
      }
    } catch { }
    this.reportTargetQuestion = null;
  }

  openSubmitModal(): void {
    this.submitConfirmText = '';
    this.submitError = '';
    this.showSubmitModal = true;
  }

  private async autoSubmitOnTimeout(): Promise<void> {
    await this.executeSubmit(true);
  }

  async confirmSubmit(): Promise<void> {
    await this.executeSubmit(false);
  }

  private async executeSubmit(isTimeout: boolean): Promise<void> {
    if (this.isSubmitting) return;
    this.recordTimeForCurrent();

    if (this.isExamMode) {
      const payload = this.buildExamPayload();
      // Always persist pendingSync FIRST so even if browser closes or network drops, nothing is lost
      await this.storage.save(this.testKey, {
        ...this.rawData,
        examPayload: payload,
        completed: true,
        pendingSync: true,
        timestamp: new Date().toISOString(),
      });

      const reachable = await this.network.canReachServer();
      if (!reachable) {
        if (isTimeout) {
          await this.sync.refreshPendingCount();
          this.isCompleted = true;
          this.exitFullscreen();
          this.router.navigate(['/exams'], { replaceUrl: true });
          return;
        }
        this.submitError =
          'No internet connection. Your answers are safely backed up locally. Reconnect and click Confirm Submit again.';
        return;
      }

      this.isSubmitting = true;
      this.submitError = '';
      try {
        const res = await this.api.submitExamResult(payload);
        if (res?.status === true) {
          await this.storage.save(this.testKey, {
            ...this.rawData,
            completed: true,
            pendingSync: false,
            syncedAt: new Date().toISOString(),
            timestamp: new Date().toISOString(),
          });
          await this.storage.remove(this.progressKey);
          this.storage.setActiveExamId(null);
          await this.sync.refreshPendingCount();
          this.isCompleted = true;
          this.exitFullscreen();
          if (this.timerHandle) clearInterval(this.timerHandle);
          const examId = this.testKey.replace(/^exam_/, '');
          this.router.navigate(['/exam-analysis', examId], {
            replaceUrl: true,
            state: { examId, examCode: this.examCode, examName: this.examTitle },
          });
        } else {
          this.submitError = res?.message || 'Submission failed. Please try again.';
        }
      } catch (err: any) {
        if (err?.status === 409) {
          await this.storage.save(this.testKey, {
            ...this.rawData,
            completed: true,
            pendingSync: false,
            timestamp: new Date().toISOString(),
          });
          await this.storage.remove(this.progressKey);
          this.storage.setActiveExamId(null);
          this.isCompleted = true;
          this.exitFullscreen();
          const examId = this.testKey.replace(/^exam_/, '');
          this.router.navigate(['/exam-analysis', examId], { replaceUrl: true });
          return;
        }
        this.submitError =
          err?.error?.message || 'Unable to reach server. Your answers are backed up locally; please retry.';
      } finally {
        this.isSubmitting = false;
      }
    } else {
      // Assignment submission
      this.isSubmitting = true;
      const user = this.session.userData;
      const testId = this.testKey.replace(/^test_/, '');
      const answers = this.allQuestions.map((q) => ({
        questionId: q.questionId,
        answerRaw: this.formatAnswerForSubmit(q),
      }));
      const serverBody = {
        testId,
        subjectId: this.session.selectedSubject?.subjectId || '',
        classNo: user?.classNo || 0,
        admissionNo: user?.admissionNo || '',
        entiId: user?.tenantId || '',
        batchId: user?.batchId || '',
        startedAt: this.startedAtMs,
        numberOfReattempts: this.rawData?.numberOfReattempts || 1,
        answers,
        completedAt: Date.now(),
      };
      try {
        if (this.network.isOnline) {
          await this.api.submitAssignmentResult(serverBody);
        }
      } catch { }
      await this.storage.save(this.testKey, {
        ...this.rawData,
        completed: true,
        result: { answers },
        timestamp: new Date().toISOString(),
      });
      await this.storage.remove(this.progressKey);
      this.isCompleted = true;
      this.isSubmitting = false;
      if (this.timerHandle) clearInterval(this.timerHandle);
      this.router.navigate(['/test-analysis', this.testKey], { replaceUrl: true });
    }
  }

  private buildExamPayload(): any {
    const user = this.session.userData;
    const examId = this.testKey.replace(/^exam_/, '');
    const sectionTimings: Record<string, number> = {};

    const answers = this.allQuestions.map((q) => {
      const timeMs = (this.questionTimeSpent[q.number] || 0) * 1000;
      if (q.sectionId) {
        sectionTimings[q.sectionId] = (sectionTimings[q.sectionId] || 0) + timeMs;
      }
      return {
        questionId: q.questionId,
        sectionId: q.sectionId || q.subject?.id || '',
        answerRaw: this.formatAnswerForSubmit(q),
        isSkipped: this.isSkipped(q),
        timeTaken: timeMs,
      };
    });

    return {
      entiId: user?.tenantId || '',
      examId,
      admissionNo: user?.admissionNo || '',
      studentId: user?.studentId || '',
      batchId: user?.batchCode || '',
      centerId: user?.centerId || '',
      classNo: user?.classNo || 0,
      startedAt: this.startedAtMs,
      completedAt: Date.now(),
      sectionTimings,
      answers,
    };
  }
}
