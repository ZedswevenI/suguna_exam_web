import { applyExamOrder } from '../../core/utils/exam-order';
import { ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { StorageService } from '../../core/services/storage.service';
import { NetworkService } from '../../core/services/network.service';
import { ExamParserService } from '../../core/services/exam-parser.service';
import { SyncService } from '../../core/services/sync.service';
import { sanitizeApiMessage, toUserErrorMessage } from '../../core/utils/error-message.util';
import { LatexHtmlComponent } from '../../shared/components/latex-html/latex-html.component';
import { CalculatorModalComponent } from './calculator-modal.component';
import {
  ExamProgressBackup,
  Question,
  QuestionCategory,
  QuestionStatus,
  SavedQuestionState,
  SubjectRef,
  WebExamAttempt,
} from '../../core/models/exam.models';

@Component({
  selector: 'app-test-player',
  standalone: true,
  imports: [CommonModule, FormsModule, LatexHtmlComponent, CalculatorModalComponent],
  template: `
    <div class="tp-shell" [class.exam-no-select]="examLockActive" *ngIf="!isLoading; else loadingTpl">
      <!-- Top Bar -->
      <header class="tp-header">
        <div class="tp-head-left">
          <span class="tp-title">{{ examTitle }}</span>
          <span class="tp-code mono-code" *ngIf="examCode">{{ examCode }}</span>
          <span
            class="tp-status"
            [class.tp-status--online]="network.online$ | async"
            [class.tp-status--offline]="!(network.online$ | async)"
          >
            <span class="tp-status-dot"></span>
            <span role="status">{{ saveStatus }}</span>
          </span>
        </div>

        <div class="tp-head-right">
          <!-- Font size -->
          <div class="tp-seg" role="group" aria-label="Text size">
            <button type="button" [class.active]="textSize === 0" (click)="textSize = 0">A-</button>
            <button type="button" [class.active]="textSize === 1" (click)="textSize = 1">A</button>
            <button type="button" [class.active]="textSize === 2" (click)="textSize = 2">A+</button>
          </div>

          <!-- Instructions -->
          <button
            type="button"
            class="tp-util-btn"
            (click)="showInstructionsModal = true"
            title="View Exam Instructions"
          >
            <i class="fa-solid fa-circle-info"></i>
            <span class="d-none d-sm-inline">Instructions</span>
          </button>

          <!-- Calculator -->
          <button
            *ngIf="calculatorType !== 'none'"
            type="button"
            class="tp-util-btn"
            [class.active]="showCalculator"
            (click)="showCalculator = !showCalculator"
            title="Open Calculator"
          >
            <i class="fa-solid fa-calculator"></i>
            <span class="d-none d-sm-inline">Calc</span>
          </button>

          <!-- Mobile Palette Toggle -->
          <button
            type="button"
            class="tp-util-btn d-lg-none"
            (click)="showMobilePalette = !showMobilePalette"
            title="Question Palette"
          >
            <i class="fa-solid fa-grip"></i>
          </button>

          <!-- Timer -->
          <div
            class="tp-timer tabular-nums"
            [ngClass]="{
              'tp-timer--danger blink-timer': remainingSeconds <= 60,
              'tp-timer--warn': remainingSeconds > 60 && remainingSeconds <= 300
            }"
          >
            <i class="fa-regular fa-clock"></i>
            <span>{{ formattedTime }}</span>
          </div>

          <button type="button" class="tp-submit-top" (click)="openSubmitModal()">
            <i class="fa-solid fa-check-double d-none d-sm-inline"></i>
            <span>Submit Test</span>
          </button>
        </div>
      </header>

      <div *ngIf="draftWarning" class="alert alert-warning m-2" role="status">{{ draftWarning }}</div>
      <div *ngIf="progressSaveError" class="alert alert-danger m-2" role="alert">
        {{ progressSaveError }}
      </div>
      <div *ngIf="actionFeedback" class="alert mx-2 my-1 py-2 small" [ngClass]="actionFeedback.type === 'error' ? 'alert-danger' : 'alert-success'" role="status">
        {{ actionFeedback.text }}
      </div>

      <!-- Persistent Malpractice Alert Strip (visible to invigilators even after returning to fullscreen) -->
      <div *ngIf="isExamMode && leaveAttempts > 0"
           class="px-3 py-2 text-white fw-bold small d-flex align-items-center justify-content-center gap-2 malpractice-strip">
        <i class="fa-solid fa-triangle-exclamation"></i>
        <span>MALPRACTICE ALERT: SCREEN LEFT {{ leaveAttempts }} TIME(S)</span>
      </div>

      <!-- Subject & Category Filter Bar -->
      <div class="tp-subbar">
        <div class="tp-sub-tabs" *ngIf="availableSubjects.length > 1">
          <button
            type="button"
            class="tp-sub-tab"
            [class.active]="selectedSubjectFilter === 'All'"
            (click)="setSubjectFilter('All')"
          >
            All
          </button>
          <button
            *ngFor="let sub of availableSubjects"
            type="button"
            class="tp-sub-tab"
            [class.active]="selectedSubjectFilter === sub.name"
            (click)="setSubjectFilter(sub.name)"
          >
            {{ sub.name }}
          </button>
        </div>

        <span class="tp-sub-sep d-none d-sm-block" *ngIf="availableSubjects.length > 1"></span>

        <div class="tp-cat-tabs">
          <button
            *ngFor="let cat of visibleCategories; trackBy: trackByCategory"
            type="button"
            class="tp-cat-chip"
            [class.active]="currentCategory?.id === cat.id"
            (click)="selectCategory(cat)"
          >
            <span>{{ cat.name }}</span>
            <span class="tp-cat-count tabular-nums">{{ cat.questions.length }}</span>
          </button>
        </div>
      </div>

      <!-- Main Body -->
      <div class="tp-body">
        <!-- Question Area -->
        <main class="tp-main" *ngIf="currentQuestion as q">
          <div class="tp-card">
            <div class="tp-card-head">
              <div class="tp-qmeta">
                <span class="tp-qnum mono-code">Q{{ q.number }}</span>
                <span class="tp-qtype">{{ currentCategory?.name }}</span>
                <span class="tp-mark tp-mark--pos tabular-nums">+{{ q.positiveMarks }}</span>
                <span class="tp-mark tp-mark--neg tabular-nums">-{{ q.negativeMarks }}</span>
              </div>

              <div class="tp-qactions">
                <button
                  type="button"
                  class="tp-icon-btn"
                  [class.tp-icon-btn--bookmarked]="isBookmarked(q)"
                  (click)="toggleBookmark(q)"
                  title="Bookmark question"
                >
                  <i class="fa-bookmark" [class.fa-solid]="isBookmarked(q)" [class.fa-regular]="!isBookmarked(q)"></i>
                </button>
                <button
                  type="button"
                  class="tp-icon-btn tp-icon-btn--report"
                  (click)="openReportModal(q)"
                  title="Report issue"
                >
                  <i class="fa-regular fa-flag"></i>
                </button>
              </div>
            </div>

            <div class="tp-card-body">
              <!-- Passage / Comprehension -->
              <div *ngIf="q.passageHtml" class="tp-passage">
                <div class="tp-passage-kicker">
                  <i class="fa-regular fa-newspaper"></i>
                  <span>PASSAGE</span>
                </div>
                <app-latex-html [html]="q.passageHtml" [fontSize]="fontSize - 1" [isExam]="isExamMode"></app-latex-html>
              </div>

              <!-- Question Stem -->
              <div class="tp-stem">
                <app-latex-html [html]="q.questionHtml || q.text" [fontSize]="fontSize" [isExam]="isExamMode"></app-latex-html>
              </div>

              <!-- Options: Single Select / True-False / Single Dropdown -->
              <div *ngIf="q.type === 'mcqSingle' || q.type === 'trueFalse' || q.type === 'singleDropdown'" class="tp-options">
                <div
                  *ngFor="let opt of q.options; let oi = index"
                  class="option-card"
                  [class.selected]="q.selectedAnswer === optionKey(q, oi)"
                  role="button"
                  (click)="selectSingleOption(q, optionKey(q, oi))"
                >
                  <div class="option-badge mono-code">{{ optionDisplayLabel(q, oi) }}</div>
                  <div class="flex-grow-1 min-w-0">
                    <app-latex-html [html]="opt" [fontSize]="fontSize - 1" [isExam]="isExamMode"></app-latex-html>
                  </div>
                </div>
              </div>

              <!-- Options: Multiple Select / Multi Dropdown -->
              <div *ngIf="q.type === 'mcqMultiple' || q.type === 'multiDropdown'" class="tp-options">
                <div
                  *ngFor="let opt of q.options; let oi = index"
                  class="option-card"
                  [class.selected]="isMultiSelected(q, optionKey(q, oi))"
                  role="button"
                  (click)="toggleMultiOption(q, optionKey(q, oi))"
                >
                  <div class="option-badge mono-code">{{ optionDisplayLabel(q, oi) }}</div>
                  <div class="flex-grow-1 min-w-0">
                    <app-latex-html [html]="opt" [fontSize]="fontSize - 1" [isExam]="isExamMode"></app-latex-html>
                  </div>
                </div>
              </div>

              <!-- Integer / Numerical -->
              <div *ngIf="q.type === 'integer' || q.type === 'numerical'" class="tp-num-box">
                <label class="tp-num-label">
                  Enter {{ q.type === 'integer' ? 'Integer' : 'Numerical' }} Answer
                </label>
                <input
                  type="text"
                  [attr.inputmode]="q.type === 'integer' ? 'numeric' : 'decimal'"
                  autocomplete="off"
                  class="tp-num-input tabular-nums"
                  [value]="numericalInputText"
                  (keydown)="onNumericalKeyDown($event, q)"
                  (input)="onNumericalInput($event, q)"
                  (paste)="onNumericalPaste($event, q)"
                  placeholder="Type your answer..."
                />
              </div>

              <!-- Match the Following -->
              <div *ngIf="q.type === 'matchTheFollowing' && q.matchPairs?.length" class="table-responsive mt-3">
                <table class="table table-bordered align-middle tp-match-table">
                  <thead>
                    <tr>
                      <th>Column I</th>
                      <th *ngFor="let r of q.matchPairs![0].rightOptions; let ri = index">
                        {{ r }}
                        <div class="small fw-normal text-muted" *ngIf="q.matchPairs![0].rightTexts[ri]">
                          <app-latex-html [html]="q.matchPairs![0].rightTexts[ri]" [fontSize]="12" [isExam]="isExamMode"></app-latex-html>
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let pair of q.matchPairs">
                      <td>
                        <strong>{{ pair.left }}.</strong>
                        <app-latex-html [html]="pair.leftText" [fontSize]="13" [isExam]="isExamMode"></app-latex-html>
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
                <label class="tp-num-label">Your Answer</label>
                <textarea
                  class="tp-textarea"
                  rows="4"
                  [ngModel]="q.textAnswer || ''"
                  (ngModelChange)="onTextChange(q, $event)"
                  placeholder="Type your answer here..."
                ></textarea>
              </div>
            </div>

            <!-- Action Footer -->
            <div class="tp-card-foot">
              <div class="tp-foot-group">
                <button type="button" class="tp-btn tp-btn--ghost" (click)="previousQuestion()" [disabled]="!hasPrevious">
                  <i class="fa-solid fa-chevron-left"></i>
                  <span>Previous</span>
                </button>
                <button type="button" class="tp-btn tp-btn--danger-ghost" (click)="clearResponse()">
                  Clear Response
                </button>
              </div>
              <div class="tp-foot-group">
                <button type="button" class="tp-btn tp-btn--amber" (click)="markForReviewAndNext()">
                  Mark for Review
                </button>
                <button type="button" class="tp-btn tp-btn--purple" (click)="saveAndMarkForReview()">
                  Save &amp; Mark
                </button>
                <button
                  *ngIf="!isLastQuestion"
                  type="button"
                  class="tp-btn tp-btn--primary"
                  (click)="saveAndNext()"
                >
                  <span>Save &amp; Next</span>
                  <i class="fa-solid fa-chevron-right"></i>
                </button>
                <button
                  *ngIf="isLastQuestion"
                  type="button"
                  class="tp-btn tp-btn--success"
                  (click)="saveAndSubmit()"
                >
                  <i class="fa-solid fa-check"></i>
                  <span>Submit</span>
                </button>
              </div>
            </div>
          </div>
        </main>

        <!-- Question Palette Sidebar (Desktop) -->
        <aside class="tp-palette d-none d-lg-flex">
          <div class="tp-pal-head">
            <h6 class="tp-pal-title">Question Palette</h6>
            <span class="tp-pal-prog tabular-nums">{{ countByStatus('answered') + countByStatus('answeredAndMarked') }} / {{ allQuestions.length }}</span>
          </div>
          <div class="tp-prog-track">
            <div
              class="tp-prog-fill"
              [style.width.%]="allQuestions.length ? ((countByStatus('answered') + countByStatus('answeredAndMarked')) / allQuestions.length) * 100 : 0"
            ></div>
          </div>

          <div class="tp-legend">
            <div class="tp-legend-item">
              <span class="tp-dot tp-dot--answered"></span>
              <span class="tp-legend-label">Answered</span>
              <strong class="tabular-nums">{{ countByStatus('answered') }}</strong>
            </div>
            <div class="tp-legend-item">
              <span class="tp-dot tp-dot--not-answered"></span>
              <span class="tp-legend-label">Not Answered</span>
              <strong class="tabular-nums">{{ countByStatus('notAnswered') }}</strong>
            </div>
            <div class="tp-legend-item">
              <span class="tp-dot tp-dot--marked"></span>
              <span class="tp-legend-label">Marked</span>
              <strong class="tabular-nums">{{ countByStatus('markedForReview') }}</strong>
            </div>
            <div class="tp-legend-item">
              <span class="tp-dot tp-dot--ans-marked"></span>
              <span class="tp-legend-label">Ans + Marked</span>
              <strong class="tabular-nums">{{ countByStatus('answeredAndMarked') }}</strong>
            </div>
            <div class="tp-legend-item tp-legend-item--full">
              <span class="tp-dot tp-dot--not-visited"></span>
              <span class="tp-legend-label">Not Visited</span>
              <strong class="tabular-nums">{{ countByStatus('notVisited') }}</strong>
            </div>
          </div>

          <div class="tp-pal-sec">{{ currentCategory?.name }}</div>
          <div class="tp-pal-grid">
            <button
              *ngFor="let pq of paletteQuestions; trackBy: trackByQuestion"
              type="button"
              class="tp-pal-btn tabular-nums"
              [ngClass]="paletteBtnClass(pq)"
              (click)="jumpToQuestion(pq)"
            >
              {{ pq.number }}
            </button>
          </div>
        </aside>

        <!-- Mobile Palette Drawer -->
        <div *ngIf="showMobilePalette" class="tp-drawer-backdrop d-lg-none" (click)="showMobilePalette = false">
          <aside class="tp-drawer" (click)="$event.stopPropagation()">
            <div class="tp-pal-head">
              <h6 class="tp-pal-title">Question Palette</h6>
              <button type="button" class="btn-close" (click)="showMobilePalette = false"></button>
            </div>
            <div class="tp-legend">
              <div class="tp-legend-item">
                <span class="tp-dot tp-dot--answered"></span>
                <span class="tp-legend-label">Answered</span>
                <strong class="tabular-nums">{{ countByStatus('answered') }}</strong>
              </div>
              <div class="tp-legend-item">
                <span class="tp-dot tp-dot--not-answered"></span>
                <span class="tp-legend-label">Not Answered</span>
                <strong class="tabular-nums">{{ countByStatus('notAnswered') }}</strong>
              </div>
              <div class="tp-legend-item">
                <span class="tp-dot tp-dot--marked"></span>
                <span class="tp-legend-label">Marked</span>
                <strong class="tabular-nums">{{ countByStatus('markedForReview') }}</strong>
              </div>
              <div class="tp-legend-item">
                <span class="tp-dot tp-dot--ans-marked"></span>
                <span class="tp-legend-label">Ans + Marked</span>
                <strong class="tabular-nums">{{ countByStatus('answeredAndMarked') }}</strong>
              </div>
              <div class="tp-legend-item tp-legend-item--full">
                <span class="tp-dot tp-dot--not-visited"></span>
                <span class="tp-legend-label">Not Visited</span>
                <strong class="tabular-nums">{{ countByStatus('notVisited') }}</strong>
              </div>
            </div>
            <div class="tp-pal-grid">
              <button
                *ngFor="let pq of paletteQuestions; trackBy: trackByQuestion"
                type="button"
                class="tp-pal-btn tabular-nums"
                [ngClass]="paletteBtnClass(pq)"
                (click)="jumpToQuestion(pq); showMobilePalette = false"
              >
                {{ pq.number }}
              </button>
            </div>
          </aside>
        </div>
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

      <!-- Submit Confirmation Modal -->
      <div *ngIf="showSubmitModal" class="modal fade show d-block tp-modal-backdrop" tabindex="-1" style="z-index: 1070;">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 bg-white overflow-hidden tp-modal-card">
            <div class="modal-header border-0 py-3 px-4 text-white tp-modal-head--navy">
              <div>
                <div class="tp-modal-kicker">FINISH EXAMINATION</div>
                <h5 class="modal-title fw-bold mb-0 font-display">Confirm Test Submission</h5>
              </div>
              <button type="button" class="btn-close btn-close-white" (click)="closeSubmitModal()" [disabled]="isSubmitting" aria-label="Close"></button>
            </div>
            <div class="modal-body p-4">
              <div class="tp-sum-grid mb-4">
                <div class="tp-sum-tile tp-sum-tile--ok">
                  <div class="tp-sum-num tabular-nums">{{ countByStatus('answered') + countByStatus('answeredAndMarked') }}</div>
                  <div class="tp-sum-label">Answered</div>
                </div>
                <div class="tp-sum-tile tp-sum-tile--bad">
                  <div class="tp-sum-num tabular-nums">{{ countByStatus('notAnswered') }}</div>
                  <div class="tp-sum-label">Not Ans</div>
                </div>
                <div class="tp-sum-tile tp-sum-tile--warn">
                  <div class="tp-sum-num tabular-nums">{{ countByStatus('markedForReview') }}</div>
                  <div class="tp-sum-label">Marked</div>
                </div>
                <div class="tp-sum-tile tp-sum-tile--skip">
                  <div class="tp-sum-num tabular-nums">{{ countByStatus('notVisited') }}</div>
                  <div class="tp-sum-label">Not Visited</div>
                </div>
              </div>

              <label class="form-label small fw-semibold text-secondary mb-2">Type <code class="tp-submit-code">SUBMIT</code> to confirm</label>
              <input
                type="text"
                class="tp-modal-input"
                [(ngModel)]="submitConfirmText"
                placeholder="SUBMIT"
                autocomplete="off"
                [disabled]="isSubmitting"
              />
              <div *ngIf="submitError" class="alert alert-danger py-2 small mt-3 mb-0 rounded-3">
                {{ submitError }}
              </div>
            </div>
            <div class="modal-footer border-0 px-4 pb-4 pt-1 gap-2">
              <button type="button" class="tp-btn tp-btn--ghost" (click)="closeSubmitModal()" [disabled]="isSubmitting">
                Cancel
              </button>
              <button
                type="button"
                class="tp-btn tp-btn--success"
                [disabled]="submitConfirmText.trim().toUpperCase() !== 'SUBMIT' || isSubmitting"
                (click)="confirmSubmit()"
              >
                <span *ngIf="isSubmitting" class="spinner-border spinner-border-sm"></span>
                <i *ngIf="!isSubmitting" class="fa-solid fa-check"></i>
                <span>{{ isSubmitting ? 'Submitting...' : 'Confirm Submit' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 1st Malpractice Violation Warning Modal (separate from Submit) -->
      <div *ngIf="isExamMode && lockViolationMessage && !isPaused && !isSubmitting"
           class="modal fade show d-block tp-modal-backdrop" tabindex="-1" style="z-index: 1085;">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content border-0 bg-white overflow-hidden tp-modal-card text-center">
            <div class="py-3 px-4 text-white fw-bold d-flex align-items-center justify-content-center gap-2 tp-modal-head--danger">
              <i class="fa-solid fa-shield-halved fs-5"></i>
              <span>MALPRACTICE WARNING — SCREEN LOCK</span>
            </div>
            <div class="p-4 p-md-5 bg-white">
              <div class="tp-warn-icon mx-auto mb-3">
                <i class="fa-solid fa-triangle-exclamation fs-3"></i>
              </div>
              <h4 class="fw-bold font-display mb-2" style="color: #0b1736;">Screen Lock Violation Detected</h4>
              <p class="small mb-3 mx-auto" style="color: #475569; line-height: 1.6; max-width: 380px;">
                {{ lockViolationMessage }} Leaving the exam screen again will pause your exam until an invigilator resumes it.
              </p>
              <div *ngIf="leaveAttempts > 0" class="mb-4">
                <span class="tp-warn-pill">
                  <i class="fa-solid fa-triangle-exclamation"></i>
                  <span>Malpractice Warnings: {{ leaveAttempts }}</span>
                </span>
              </div>
              <button type="button" class="tp-btn tp-btn--danger w-100 justify-content-center" style="height: 44px;" (click)="returnToExam()">
                <i class="fa-solid fa-expand"></i>
                <span>Return to Exam (Fullscreen)</span>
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
                Answering is locked. The timer continues while paused. Contact the invigilator now.
                <strong class="d-block">Time remaining {{ formattedTime }}</strong>
                <span class="d-block">{{ progressSaveError || draftWarning }}</span>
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
      <div *ngIf="isExamMode && needsFullscreenLock && !lockViolationMessage && !isPaused && !showSubmitModal && !isSubmitting"
           class="modal fade show d-block tp-modal-backdrop" tabindex="-1" style="z-index: 1080;">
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
                  <option value="WRONG_QUESTION">Wrong Question</option>
                  <option value="WRONG_ANSWER">Wrong Answer</option>
                  <option value="IMAGE_MISSING">Image Missing / Unclear</option>
                  <option value="TYPO">Typo / Formatting Error</option>
                  <option value="OUT_OF_SYLLABUS">Out of Syllabus</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label class="form-label small fw-semibold">Comment</label>
                <textarea class="form-control" rows="3" [(ngModel)]="reportComment" [disabled]="isReporting" placeholder="Describe the issue..."></textarea>
              </div>
              <div *ngIf="reportError" class="alert alert-danger py-2 small mt-3 mb-0" role="alert">
                {{ reportError }}
              </div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-light" [disabled]="isReporting" (click)="closeReportModal()">Cancel</button>
              <button class="btn btn-danger" [disabled]="isReporting" (click)="submitReport()">
                <span *ngIf="isReporting" class="spinner-border spinner-border-sm me-1"></span>
                {{ isReporting ? 'Submitting...' : 'Submit Report' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <ng-template #loadingTpl>
      <div class="vh-100 d-flex flex-column align-items-center justify-content-center" style="background: #f4f6f9;">
        <ng-container *ngIf="loadError; else preparing">
          <p class="alert alert-warning mx-3" role="alert">{{ loadError }}</p>
          <button type="button" class="btn btn-primary" (click)="backToExamList()">Back to exams</button>
        </ng-container>
        <ng-template #preparing>
          <div class="spinner-border" style="color: #121734;"></div>
          <div class="mt-3 fw-semibold" style="color: #334155; font-size: 14px;">Preparing exam environment...</div>
        </ng-template>
      </div>
    </ng-template>
  `,
  styles: [`
    :host { display: block; }
    .tp-shell { display: flex; flex-direction: column; height: 100vh; background: #f3f6fb; overflow: hidden; }

    /* Top Header */
    .tp-header {
      background: linear-gradient(90deg, #0b1736 0%, #152a62 60%, #1e3a8a 100%);
      color: #fff;
      padding: 10px 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      flex-shrink: 0;
    }
    .tp-head-left { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-width: 0; }
    .tp-title { font-family: var(--font-display); font-size: 15.5px; font-weight: 700; letter-spacing: -0.015em; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 340px; }
    .tp-code { font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 9999px; background: rgba(255,255,255,0.12); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.16); }
    .tp-status { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 600; padding: 4px 11px; border-radius: 9999px; }
    .tp-status-dot { width: 7px; height: 7px; border-radius: 50%; }
    .tp-status--online { background: rgba(16, 185, 129, 0.2); color: #a7f3d0; }
    .tp-status--online .tp-status-dot { background: #34d399; }
    .tp-status--offline { background: rgba(245, 158, 11, 0.22); color: #fde68a; }
    .tp-status--offline .tp-status-dot { background: #f59e0b; }

    .tp-head-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .tp-seg { display: inline-flex; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.18); border-radius: 9999px; padding: 2px; }
    .tp-seg button { background: transparent; border: 0; color: #cbd5e1; font-size: 11.5px; font-weight: 600; height: 28px; padding: 0 10px; border-radius: 9999px; cursor: pointer; }
    .tp-seg button:hover { color: #fff; background: rgba(255,255,255,0.1); }
    .tp-seg button.active { background: #fff; color: #0b1736; }

    .tp-util-btn {
      height: 34px; padding: 0 13px; border-radius: 9999px;
      border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08);
      color: #f1f5f9; font-size: 12px; font-weight: 600;
      display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
    }
    .tp-util-btn:hover, .tp-util-btn.active { background: rgba(255,255,255,0.18); border-color: rgba(255,255,255,0.35); color: #fff; }

    .tp-timer {
      height: 34px; padding: 0 14px; border-radius: 9999px;
      background: rgba(229, 185, 78, 0.18); color: #f6d57a; border: 1px solid rgba(229, 185, 78, 0.4);
      font-family: var(--font-mono);
      font-size: 13px; font-weight: 700; display: inline-flex; align-items: center; gap: 7px;
    }
    .tp-timer--warn { background: #f59e0b; color: #0b1736; border-color: #d97706; }
    .tp-timer--danger { background: #dc2626; color: #fff; border-color: #b91c1c; }

    .tp-submit-top {
      height: 34px; padding: 0 16px; border-radius: 9999px; border: 0;
      background: #10b981; color: #fff; font-size: 12.5px; font-weight: 700;
      display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
      box-shadow: 0 4px 12px rgba(16, 185, 129, 0.35);
    }
    .tp-submit-top:hover { background: #059669; }

    /* Sub Bar */
    .tp-subbar {
      background: #fff;
      border-bottom: 1px solid #e2e8f0;
      padding: 9px 20px;
      display: flex;
      align-items: center;
      gap: 10px;
      overflow-x: auto;
      flex-shrink: 0;
    }
    .tp-sub-tabs, .tp-cat-tabs { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .tp-sub-tabs { background: #eef3fa; padding: 3px; border-radius: 9999px; }
    .tp-sub-tab {
      height: 30px; padding: 0 13px; border-radius: 9999px;
      border: 0; background: transparent;
      color: #475569; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;
    }
    .tp-sub-tab:hover { color: #0b1736; }
    .tp-sub-tab.active { background: #0b1736; color: #fff; }
    .tp-sub-sep { width: 1px; height: 22px; background: #e2e8f0; flex-shrink: 0; }

    .tp-cat-chip {
      height: 30px; padding: 0 12px; border-radius: 9999px;
      border: 1px solid #e2e8f0; background: #fff;
      color: #475569; font-size: 12px; font-weight: 600;
      display: inline-flex; align-items: center; gap: 6px; cursor: pointer; white-space: nowrap;
    }
    .tp-cat-chip:hover { border-color: #cbd5e1; background: #f8fafc; color: #0b1736; }
    .tp-cat-chip.active { background: #eef3fa; border-color: #0b1736; color: #0b1736; }
    .tp-cat-count { font-size: 10.5px; font-weight: 700; opacity: 0.72; }

    /* Body Layout */
    .tp-body { flex: 1; display: flex; overflow: hidden; min-height: 0; }
    .tp-main { flex: 1; overflow-y: auto; padding: 22px 24px 28px; min-width: 0; }

    .tp-card {
      max-width: 960px; margin: 0 auto;
      background: #fff; border: 1px solid rgba(226, 232, 240, 0.9); border-radius: 20px;
      box-shadow: 0 12px 34px -16px rgba(11, 23, 54, 0.1);
      min-width: 0;
    }
    .tp-card-head {
      padding: 13px 22px; background: #fafbfd; border-bottom: 1px solid #eef2f6;
      border-radius: 20px 20px 0 0;
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;
    }
    .tp-qmeta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .tp-qnum { font-size: 12.5px; font-weight: 700; padding: 4px 11px; border-radius: 9999px; background: #0b1736; color: #fff; }
    .tp-qtype { font-size: 11.5px; font-weight: 600; padding: 4px 10px; border-radius: 9999px; background: #eef3fa; color: #334155; }
    .tp-mark { font-size: 11.5px; font-weight: 700; padding: 3px 9px; border-radius: 9999px; }
    .tp-mark--pos { background: #ecfdf5; color: #047857; }
    .tp-mark--neg { background: #fef2f2; color: #b91c1c; }

    .tp-qactions { display: flex; align-items: center; gap: 7px; }
    .tp-icon-btn {
      width: 34px; height: 34px; border-radius: 9999px; border: 1px solid #e2e8f0;
      background: #fff; color: #64748b; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    .tp-icon-btn:hover { background: #f8fafc; color: #0b1736; border-color: #cbd5e1; }
    .tp-icon-btn--bookmarked { background: #fefce8; border-color: #facc15; color: #ca8a04; }
    .tp-icon-btn--report:hover { background: #fef2f2; border-color: #fca5a5; color: #dc2626; }

    .tp-card-body { padding: 24px 26px; min-width: 0; }
    .tp-passage { padding: 15px 18px; margin-bottom: 20px; border-radius: 14px; background: #f8fafc; border-left: 3px solid #0b1736; min-width: 0; overflow-wrap: anywhere; }
    .tp-passage-kicker { display: inline-flex; align-items: center; gap: 6px; font-size: 10.5px; font-weight: 700; letter-spacing: 0.1em; color: #475569; margin-bottom: 6px; }
    .tp-stem { margin-bottom: 22px; color: #0b1736; line-height: 1.65; min-width: 0; overflow-wrap: anywhere; }

    .tp-options { display: flex; flex-direction: column; gap: 11px; min-width: 0; }
    .option-card {
      cursor: pointer; transition: all 0.12s ease;
      background: #fff; border: 1.5px solid #e2e8f0; border-radius: 14px;
      padding: 13px 16px; display: flex; align-items: center; gap: 13px;
      min-width: 0; max-width: 100%; overflow-wrap: anywhere;
    }
    .option-card:hover { background: #f8fafc; border-color: #cbd5e1; }
    .option-card.selected { background: #eef3fa; border-color: #0b1736; box-shadow: 0 0 0 1px #0b1736; }
    .option-badge {
      width: 30px; height: 30px; border-radius: 9999px;
      background: #f1f5f9; color: #1e293b; font-weight: 700; font-size: 12.5px;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      border: 1px solid #e2e8f0;
    }
    .option-card.selected .option-badge { background: #0b1736; color: #fff; border-color: #0b1736; }

    .tp-num-box { max-width: 340px; margin-top: 8px; }
    .tp-num-label { display: block; font-size: 13px; font-weight: 600; color: #334155; margin-bottom: 6px; }
    .tp-num-input {
      width: 100%; height: 48px; padding: 0 18px; border-radius: 9999px;
      border: 1.5px solid transparent; font-size: 16px; font-weight: 600; color: #0b1736;
      background: #eef3fa; outline: none;
    }
    .tp-num-input:focus { background: #fff; border-color: rgba(59, 130, 246, 0.4); box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.1); }
    .tp-textarea {
      width: 100%; padding: 14px 16px; border-radius: 14px;
      border: 1.5px solid #cbd5e1; font-size: 14px; color: #0b1736; outline: none;
    }
    .tp-textarea:focus { border-color: #0b1736; box-shadow: 0 0 0 3px rgba(11, 23, 54, 0.1); }
    .tp-match-table thead th { background: #eef3fa; font-size: 12.5px; color: #0b1736; }

    /* Action Footer */
    .tp-card-foot {
      padding: 14px 22px; background: #fafbfd; border-top: 1px solid #eef2f6;
      border-radius: 0 0 20px 20px;
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;
    }
    .tp-foot-group { display: flex; flex-wrap: wrap; gap: 8px; }
    .tp-btn {
      height: 38px; padding: 0 16px; border-radius: 9999px; font-size: 12.5px; font-weight: 600;
      display: inline-flex; align-items: center; gap: 7px; cursor: pointer;
      border: 1px solid transparent; transition: all 0.12s ease;
    }
    .tp-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .tp-btn--ghost { background: #fff; border-color: #cbd5e1; color: #0b1736; }
    .tp-btn--ghost:hover:not(:disabled) { background: #f1f5f9; border-color: #94a3b8; }
    .tp-btn--danger-ghost { background: #fff; border-color: #fecaca; color: #b91c1c; }
    .tp-btn--danger-ghost:hover { background: #fef2f2; border-color: #f87171; }
    .tp-btn--danger { background: linear-gradient(90deg, #b91c1c 0%, #dc2626 100%); color: #fff; }
    .tp-btn--danger:hover { filter: brightness(1.06); }
    .tp-btn--amber { background: #fef3c7; border-color: #fcd34d; color: #92400e; }
    .tp-btn--amber:hover { background: #fde68a; }
    .tp-btn--purple { background: #ede9fe; border-color: #c4b5fd; color: #5b21b6; }
    .tp-btn--purple:hover { background: #ddd6fe; }
    .tp-btn--primary { background: linear-gradient(90deg, #0b1736 0%, #152a62 55%, #1e3a8a 100%); color: #fff; padding: 0 20px; }
    .tp-btn--primary:hover { filter: brightness(1.08); }
    .tp-btn--success { background: #10b981; color: #fff; padding: 0 22px; }
    .tp-btn--success:hover { background: #059669; }

    /* Right Palette */
    .tp-palette {
      width: 300px; min-width: 300px; background: #fff; border-left: 1px solid #e2e8f0;
      padding: 20px 18px; flex-direction: column; overflow-y: auto; flex-shrink: 0;
    }
    .tp-pal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .tp-pal-title { font-family: var(--font-display); font-size: 14px; font-weight: 700; color: #0b1736; margin: 0; }
    .tp-pal-prog { font-size: 11.5px; font-weight: 700; color: #0b1736; background: #eef3fa; padding: 3px 10px; border-radius: 9999px; }
    .tp-prog-track { height: 7px; border-radius: 9999px; background: #e2e8f0; overflow: hidden; margin-bottom: 14px; }
    .tp-prog-fill { height: 100%; background: #10b981; border-radius: 9999px; transition: width 0.2s ease; }

    .tp-legend { display: grid; grid-template-columns: 1fr 1fr; gap: 7px 10px; margin-bottom: 16px; padding: 12px; border-radius: 14px; background: #f8fafc; border: 1px solid #e2e8f0; }
    .tp-legend-item { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #475569; }
    .tp-legend-item--full { grid-column: 1 / -1; }
    .tp-legend-label { flex: 1; white-space: nowrap; }
    .tp-dot { width: 9px; height: 9px; border-radius: 3px; flex-shrink: 0; }
    .tp-dot--answered { background: #10b981; }
    .tp-dot--not-answered { background: #ef4444; }
    .tp-dot--marked { background: #f59e0b; }
    .tp-dot--ans-marked { background: #7c3aed; }
    .tp-dot--not-visited { background: #cbd5e1; }

    .tp-pal-sec { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; margin-bottom: 10px; }
    .tp-pal-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
    .tp-pal-btn {
      height: 38px; border-radius: 10px; font-size: 13px; font-weight: 700;
      border: 1.5px solid #e2e8f0; background: #f8fafc; color: #334155;
      cursor: pointer; transition: transform 0.08s ease;
    }
    .tp-pal-btn:hover { transform: translateY(-1px); }
    .tp-pal--answered { background: #10b981; border-color: #059669; color: #fff; }
    .tp-pal--not-answered { background: #ef4444; border-color: #dc2626; color: #fff; }
    .tp-pal--marked { background: #f59e0b; border-color: #d97706; color: #0b1736; }
    .tp-pal--ans-marked { background: #7c3aed; border-color: #6d28d9; color: #fff; }
    .tp-pal--active { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #0b1736; }

    /* Mobile Drawer */
    .tp-drawer-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.5); z-index: 1050; display: flex; justify-content: flex-end; }
    .tp-drawer { width: min(320px, 88vw); height: 100%; background: #fff; padding: 18px 16px; overflow-y: auto; box-shadow: -8px 0 30px rgba(0,0,0,0.2); }

    .blink-timer { animation: pulse 1s infinite; }
    @keyframes pulse { 50% { opacity: 0.72; } }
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

    @media (max-width: 767.98px) {
      .tp-header { padding: 8px 12px; }
      .tp-title { max-width: 180px; font-size: 14px; }
      .tp-main { padding: 12px 10px 24px; }
      .tp-card-body { padding: 16px 14px; }
      .tp-card-foot { padding: 12px 14px; }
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
  loadError = '';
  private readonly changeDetector = inject(ChangeDetectorRef);
  progressSaveError = '';
  actionFeedback: { type: 'success' | 'error'; text: string } | null = null;
  private actionFeedbackTimer: any = null;
  private saveChain: Promise<void> = Promise.resolve();
  private clockExpired = false;
  private ownerScope: string | null = null;
  private attempt: WebExamAttempt | null = null;
  private serverOffsetMs = 0;
  private serverClock: { now: number; measuredAt: number } | null = null;
  private heartbeatInFlight = false;
  private pausePendingSync = false;
  private pausedAtMs = 0;
  private releasePlayerLock?: () => void;
  rawData: any = null;
  examTitle = '';
  examCode = '';

  categories: QuestionCategory[] = [];
  private _allQuestions: Question[] = [];
  availableSubjects: SubjectRef[] = [];
  selectedSubjectFilter = 'All';
  currentCategoryIndex = 0;
  currentQuestionIndex = 0;

  textSize = 1;
  calculatorType: 'none' | 'basic' | 'scientific' = 'none';
  showCalculator = false;
  showMobilePalette = false;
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
  numericalInputText = '';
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
  private heartbeatHandle: any = null;
  private lockStartedAtMs = Date.now();
  private submitPromptPending = false;
  private readonly startupGraceMs = 4000;

  reportTargetQuestion: Question | null = null;
  reportIssueType = 'WRONG_QUESTION';
  reportComment = '';
  reportError = '';
  isReporting = false;
  private bookmarkInFlight = new Set<string>();

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    this.saveProgressNow();
    if (!this.isLoading && !this.isSubmitting && !this.isCompleted) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (this.isLoading || this.isCompleted || this.isSubmitting) return;
    if (this.isExamMode && document.hidden) {
      this.triggerLockViolation('You switched away from the exam tab.');
    } else if (this.attempt) {
      this.updateExamClock();
    }
  }

  @HostListener('window:blur')
  onWindowBlur(): void {
    if (this.isLoading || this.isCompleted || this.isSubmitting) return;
    if (this.isExamMode && !this.isSafeExamBrowser) {
      this.triggerLockViolation('You moved focus outside the exam window.');
    }
  }

  @HostListener('document:fullscreenchange')
  @HostListener('document:webkitfullscreenchange')
  onFullscreenChange(): void {
    if (!this.isExamMode || this.isSafeExamBrowser || this.isLoading || this.isCompleted || this.isSubmitting) return;
    const inFs = this.isInFullscreen();
    const previouslyLocked = this.needsFullscreenLock;
    this.needsFullscreenLock = !inFs;
    if (inFs) {
      this.lockStartedAtMs = Date.now();
      this.lockKeyboardEscape();
    } else {
      this.unlockKeyboard();
      if (!previouslyLocked) this.triggerLockViolation('Fullscreen mode was exited during the exam.', true);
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
    try {
      await this.loadPlayer();
    } catch (err: any) {
      this.loadError = toUserErrorMessage(err, 'Unable to open this exam right now. Please return to the exam list or contact the invigilator.');
      this.exitFullscreen();
    }
  }

  backToExamList(): void {
    this.router.navigate([this.isExamMode ? '/exams' : '/home'], { replaceUrl: true });
  }

  private async loadPlayer(): Promise<void> {
    this.testKey = this.route.snapshot.paramMap.get('testKey') || '';
    this.isExamMode = this.testKey.startsWith('exam_');
    this.ownerScope = this.storage.scope;
    const examId = this.testKey.slice(5);

    const stored = await this.storage.read(this.testKey, this.ownerScope);
    if (!stored) {
      this.loadError = 'This paper is not available in your browser. Open it from the exam list.';
      return;
    }

    if (this.isExamMode && await this.sync.getSubmission(examId, this.ownerScope)) {
      this.backToExamList();
      return;
    }

    if (this.isExamMode && this.ownerScope && navigator.locks) {
      const acquired = await new Promise<boolean>((resolve, reject) => {
        void navigator.locks.request(this.ownerScope + this.testKey, { ifAvailable: true }, async (lock) => {
          if (!lock) {
            resolve(false);
            return;
          }
          await new Promise<void>((release) => {
            this.releasePlayerLock = release;
            resolve(true);
          });
        }).catch(reject);
      });
      if (!acquired) {
        this.loadError = 'This exam is open in another tab. Return to that tab to continue.';
        return;
      }
    }

    if (!this.isExamMode && await this.sync.getAssignmentSubmission(this.testKey.replace(/^test_/, ''), this.ownerScope)) {
      this.router.navigate(['/test-analysis', this.testKey], { replaceUrl: true });
      return;
    }

    if (stored.completed) {
      if (this.isExamMode) {
        this.backToExamList();
      } else {
        this.router.navigate(['/test-analysis', this.testKey], { replaceUrl: true });
      }
      return;
    }

    this.rawData = stored;
    if (this.isExamMode) {
      if (!stored.instructionsAccepted || !stored.paperAccess || !this.ownerScope) {
        this.router.navigate(['/instructions', this.testKey], { replaceUrl: true });
        return;
      }
      this.examTitle = stored.examName || 'Exam';
      this.examCode = stored.examCode || '';
      const instr = stored.instructions || stored.data?.instructions;
      this.instructionsTitle = instr?.title || 'Exam Instructions';
      this.instructionsHtml = instr?.contentHtml || '';
      this.categories = this.parser.parseExamResponse(stored);
      this.parseCalculatorType(stored.calculatorType);
      if (!this.categories.some((category) => category.questions.length)) {
        this.loadError = 'The saved exam has no questions. Contact the invigilator.';
        return;
      }
      if (stored.attempt) {
        this.attempt = stored.attempt;
        this.serverOffsetMs = Number(stored.serverOffsetMs) || 0;
      } else {
        if (!this.network.isOnline) {
          this.loadError = 'Please connect to the internet before starting this exam.';
          this.exitFullscreen();
          return;
        }
        const response = await this.api.startExamAttempt(examId, stored.paperAccess);
        if (response?.status !== true || !this.applyServerClock(response.data)) {
          this.loadError = sanitizeApiMessage(response?.message, 'Unable to start your exam right now. Please try again or contact the invigilator.');
          this.exitFullscreen();
          return;
        }
        await this.storage.updateExam(examId, {
          attempt: this.attempt, serverOffsetMs: this.serverOffsetMs,
        }, this.ownerScope);
      }
      if (this.attempt?.shuffleVersion === 1) {
        applyExamOrder(this.categories, stored.questions || [], 'v1:' + this.attempt.attemptId);
      }
      this.totalDurationSeconds = Math.max(0, Math.ceil((this.attempt!.deadline - this.attempt!.startedAt) / 1000));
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

    this._allQuestions = this.categories.flatMap((c) => c.questions);
    this.remainingSeconds = this.totalDurationSeconds;
    this.extractSubjects();
    await this.restoreProgressIfAny();
    if (this.loadError || this.destroyed) return;
    if (this.attempt) this.startedAtMs = this.attempt.startedAt;
    this.markCurrentVisited();
    this.syncNumericalInput();
    this.questionStartMs = Date.now();
    this.isLoading = false;
    if (this.isExamMode) {
      void this.loadExistingExamBookmarks();
      this.startHeartbeat();
      if (this.updateExamClock()) return;
      this.engageExamLock();
    }
    this.startTimer();
    if (this.attempt) this.saveProgressNow();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.draftTimer);
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
    this.stopHeartbeat();
    if (this.actionFeedbackTimer) clearTimeout(this.actionFeedbackTimer);
    if (!this.isCompleted) {
      this.saveProgressNow();
    }
    this.releasePlayerLock?.();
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
      this.needsFullscreenLock = !this.isInFullscreen();
      if (this.needsFullscreenLock) return;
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

  private triggerLockViolation(reason: string, exitedFullscreen = false): void {
    if (
      this.isLoading ||
      this.isCompleted ||
      this.isSubmitting ||
      this.isPaused ||
      this.submitPromptPending ||
      (this.needsFullscreenLock && !exitedFullscreen) ||
      !!this.lockViolationMessage
    ) return;
    if (Date.now() - this.lockStartedAtMs < this.startupGraceMs) return;

    this.submitPromptPending = true;
    setTimeout(() => {
      this.submitPromptPending = false;
      if (this.destroyed || this.isLoading || this.isCompleted || this.isSubmitting || this.isPaused) return;
      if (this.lockViolationMessage) return;
      if (reason.startsWith('You moved focus') && document.hasFocus() && !document.hidden && this.isInFullscreen()) return;
      this.leaveAttempts++;
      if (this.leaveAttempts >= 2) {
        void this.pauseExamForMalpractice(
          `Malpractice: left exam screen ${this.leaveAttempts} times.`
        );
        return;
      }
      this.showSubmitModal = false;
      this.lockViolationMessage = reason;
      this.saveProgressNow();
      void this.sendHeartbeatNow();
    }, 350);
  }

  private async pauseExamForMalpractice(reason: string): Promise<void> {
    this.recordTimeForCurrent();
    this.isPaused = true;
    this.pauseReason = reason;
    this.pausePendingSync = true;
    this.pausedAtMs = Date.now();
    this.showSubmitModal = false;
    this.lockViolationMessage = '';
    this.recordTimeForCurrent();
    this.saveProgressNow();

    await this.syncPauseToServer();
  }

  private async syncPauseToServer(): Promise<void> {
    const user = this.session.userData;
    if (!user || !this.network.isOnline || !this.pausePendingSync || !this.attempt) return;
    try {
      await this.api.pauseLiveExam({
        tenantId: user.tenantId || '',
        examId: this.testKey.replace(/^exam_/, ''),
        attemptId: this.attempt.attemptId,
        admissionNo: user.admissionNo || '',
        studentId: user.studentId || '',
        studentName: user.name || '',
        batchCode: user.batchCode || '',
        reason: this.pauseReason || 'Malpractice: left exam screen twice',
        malpracticeCount: this.leaveAttempts,
        remainingSeconds: this.remainingSeconds,
        answeredCount: this.countByStatus('answered') + this.countByStatus('answeredAndMarked'),
        totalQuestions: this.allQuestions.length,
        pausedAt: this.pausedAtMs || Date.now(),
      });
      this.pausePendingSync = false;
      this.saveProgressNow();
    } catch { }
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
    if (!this.isExamMode || !this.attempt || this.isCompleted || this.heartbeatInFlight || !this.network.isOnline) return;
    const user = this.session.userData;
    if (!user) return;
    this.heartbeatInFlight = true;
    try {
      if (this.isPaused && this.pausePendingSync) {
        await this.syncPauseToServer();
      }
      const res = await this.api.sendLiveHeartbeat({
        tenantId: user.tenantId || '',
        examId: this.testKey.replace(/^exam_/, ''),
        attemptId: this.attempt.attemptId,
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
      if (this.isCompleted || this.destroyed) return;
      if (res?.timing) this.applyServerClock(res.timing);
      const remoteStatus = res?.data?.status;
      this.leaveAttempts = Math.max(this.leaveAttempts, Number(res?.data?.malpracticeCount) || 0);
      if (remoteStatus === 'paused' && !this.isPaused) {
        this.recordTimeForCurrent();
        this.isPaused = true;
        this.pausePendingSync = false;
        this.pauseReason = res?.data?.pauseReason || 'Paused by invigilator from Academic Portal.';
        this.showSubmitModal = false;
        this.saveProgressNow();
      } else if (remoteStatus === 'writing' && this.isPaused && !this.pausePendingSync) {
        this.isPaused = false;
        this.pauseReason = '';
        this.questionStartMs = Date.now();
        this.lockStartedAtMs = Date.now();
        this.saveProgressNow();
        this.needsFullscreenLock = !this.isInFullscreen();
      } else if (remoteStatus === 'force_submit') {
        this.isPaused = false;
        this.pausePendingSync = false;
        if (!this.isSubmitting && !this.isCompleted) {
          await this.executeSubmit();
          if (this.isCompleted) {
            this.stopHeartbeat();
          }
        }
      }
    } catch { }
    finally { this.heartbeatInFlight = false; }
  }

  closeSubmitModal(): void {
    if (this.isSubmitting) return;
    this.showSubmitModal = false;
    this.submitError = '';
  }

  async returnToExam(): Promise<void> {
    this.showSubmitModal = false;
    this.lockViolationMessage = '';
    if (this.isExamMode && !this.isInFullscreen()) {
      await this.enterFullscreen();
    }
  }

  private get progressKey(): string {
    return this.isExamMode
      ? `exam_progress_${this.attempt?.attemptId}`
      : `test_progress_${this.testKey.replace(/^test_/, '')}`;
  }

  draftWarning = '';
  private draftVersion = 0;
  private confirmedDraft = '';
  private latestDraft = '';
  private draftBusy = false;
  private draftTimer?: ReturnType<typeof setTimeout>;
  private draftConflict = false;
  private destroyed = false;

  get saveStatus(): string {
    if (!this.network.isOnline) return this.progressSaveError ? 'Offline · Save failed' : 'Offline · Saving locally';
    if (!this.attempt) return 'Online';
    if (this.draftConflict) return 'Check answers';
    if (this.draftWarning) return 'Backup pending';
    return this.latestDraft && this.latestDraft === this.confirmedDraft && !this.draftBusy
      ? 'Answers backed up' : 'Backing up…';
  }

  @HostListener('window:online')
  onReconnect(): void {
    if (this.isLoading || this.isCompleted || this.isSubmitting || !this.attempt) return;
    void this.sendHeartbeatNow();
    void this.flushDraft();
  }

  private serializeDraft(states: Record<string, SavedQuestionState>): string {
    // Exclude continuously changing timers. Preserve explicit clears and review flags.
    return JSON.stringify(Object.values(states).map(({ timeSpentSeconds, questionNumber, ...item }) => item));
  }

  private async flushDraft(): Promise<void> {
    if (this.destroyed || this.isCompleted || this.isSubmitting || !this.attempt || this.clockExpired || this.draftBusy ||
        this.draftConflict || !this.latestDraft || this.latestDraft === this.confirmedDraft) return;
    if (!this.network.isOnline) {
      this.draftWarning = 'Offline. Keep this browser open until your answers sync.';
      return;
    }
    const snapshot = this.latestDraft;
    this.draftBusy = true;
    try {
      const receipt = await this.api.examDraft(this.testKey.slice(5), this.attempt.attemptId,
        { version: this.draftVersion, snapshot });
      if (receipt.version !== this.draftVersion + 1) throw new Error('Invalid checkpoint receipt');
      this.draftVersion = receipt.version;
      this.confirmedDraft = snapshot;
      this.draftWarning = '';
      if (!this.destroyed && !this.isSubmitting) this.saveProgressNow();
    } catch (err: any) {
      if (err?.error?.code === 'DRAFT_CONFLICT') {
        // A lost acknowledgement can also cause a conflict. Verify before retrying.
        try {
          const current = await this.api.examDraft(this.testKey.slice(5), this.attempt.attemptId);
          if (current.snapshot === snapshot || current.snapshot === this.confirmedDraft) {
            this.draftVersion = current.version;
            this.confirmedDraft = current.snapshot || '';
            this.draftWarning = '';
            if (!this.destroyed) this.saveProgressNow();
            return;
          }
          this.draftConflict = true;
        } catch { /* retry on next periodic save */ }
      }
      this.draftWarning = this.draftConflict
        ? 'Different answers exist on another device. Keep this tab open and contact the invigilator before submitting.'
        : 'Server backup pending. Keep this browser open and stay on this device.';
    } finally {
      this.draftBusy = false;
    }
  }

  private async restoreProgressIfAny(): Promise<void> {
    const backup = await this.storage.read<ExamProgressBackup>(this.progressKey, this.ownerScope);
    let states = backup?.questionsById;
    if (this.attempt) {
      if (this.attempt.shuffleVersion && backup && !states) {
        this.loadError = 'This older backup needs review before reordering. Contact the invigilator.';
        return;
      }
      this.draftVersion = backup?.draftVersion || 0;
      if (this.network.isOnline) {
        try {
          const remote = await this.api.examDraft(this.testKey.slice(5), this.attempt.attemptId);
          if (remote.timing) this.applyServerClock(remote.timing);
          this.confirmedDraft = remote.snapshot || '';
          if (remote.snapshot && (!states || remote.version > this.draftVersion)) {
            if (backup?.dirtyDraft && states && this.serializeDraft(states) !== remote.snapshot) {
              this.draftConflict = true;
              this.draftWarning = 'Local and server answers differ. Keep this tab open and contact the invigilator.';
            } else {
              const rows: SavedQuestionState[] = JSON.parse(remote.snapshot);
              const restored = Object.fromEntries(rows.map(row => [row.questionId, row]));
              if (rows.length !== this.allQuestions.length ||
                  this.allQuestions.some(q => !Object.hasOwn(restored, q.questionId))) {
                this.loadError = 'Your saved paper has changed. Please contact the invigilator.';
                return;
              }
              states = restored;
            }
          }
          if (!this.draftConflict) this.draftVersion = remote.version;
        } catch (err: any) {
          if (!backup || [401,403,404,409].includes(err?.status)) throw err;
          this.draftWarning = 'Server backup unavailable. Keep this browser open.';
        }
      } else if (!backup) {
        this.loadError = 'Reconnect to recover your saved answers before opening this paper.';
        return;
      }
    }
    if (!backup && !states) return;

    if (backup) {
      this.startedAtMs = backup.startedAtMs || Date.now();
      this.remainingSeconds =
        backup.remainingSeconds != null ? backup.remainingSeconds : this.totalDurationSeconds;
      this.selectedSubjectFilter = backup.selectedSubjectFilter || 'All';
      const category = this.categories[backup.currentCategoryIndex];
      this.currentCategoryIndex = category ? backup.currentCategoryIndex : 0;
      this.currentQuestionIndex = category?.questions[backup.currentQuestionIndex] ? backup.currentQuestionIndex : 0;
      this.leaveAttempts = backup.leaveAttempts || 0;
      this.isPaused = !!backup.isPaused;
      this.pauseReason = backup.pauseReason || '';
      this.pausePendingSync = !!backup.pausePendingSync;
      this.pausedAtMs = Number(backup.pausedAtMs) || 0;

      if (!this.attempt && backup.lastSavedAtMs && backup.remainingSeconds != null && !this.isPaused) {
        const elapsedSec = Math.max(0, Math.floor((Date.now() - backup.lastSavedAtMs) / 1000));
        this.remainingSeconds = Math.max(0, backup.remainingSeconds - elapsedSec);
      }
    }
    for (const q of this.allQuestions) {
      const saved = states && (this.isExamMode || q.questionId)
        ? states[q.questionId] : backup?.questionsState?.[q.number];
      if (saved?.questionId && saved.questionId !== q.questionId) continue;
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
    if (this.isCompleted || this.isSubmitting || this.isLoading || this.loadError || !this.categories.length) return;
    const questionsState: Record<number, SavedQuestionState> = {};
    const questionsById: Record<string, SavedQuestionState> = {};
    for (const q of this.allQuestions) {
      const entry: SavedQuestionState = {
        questionNumber: q.number,
        questionId: q.questionId,
        status: q.status,
        selectedAnswer: q.selectedAnswer ?? null,
        selectedAnswers: q.selectedAnswers ? [...q.selectedAnswers] : [],
        matchAnswers: q.matchAnswers ? structuredClone(q.matchAnswers) : {},
        numericalAnswer: q.numericalAnswer ?? null,
        textAnswer: q.textAnswer || '',
        timeSpentSeconds: this.questionTimeSpent[q.number] || 0,
      };
      questionsState[q.number] = entry;
      if (q.questionId) questionsById[q.questionId] = entry;
    }

    if (this.attempt) {
      this.latestDraft = this.serializeDraft(questionsById);
      if (!this.draftConflict && !this.draftBusy && this.latestDraft === this.confirmedDraft) {
        this.draftWarning = '';
      }
      if (!this.draftTimer && !this.draftConflict && this.latestDraft !== this.confirmedDraft && !this.destroyed) {
        this.draftTimer = setTimeout(() => {
          this.draftTimer = undefined;
          void this.flushDraft();
        }, 1200);
      }
    }
    const backup: ExamProgressBackup = {
      draftVersion: this.draftVersion,
      dirtyDraft: this.latestDraft !== this.confirmedDraft,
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
      pausePendingSync: this.pausePendingSync,
      pausedAtMs: this.pausedAtMs,
      questionsState,
      questionsById,
    };
    const scope = this.ownerScope;
    if (!scope || (this.isExamMode && !this.attempt)) return;
    const key = this.progressKey;
    this.saveChain = this.saveChain
      .then(() => this.storage.save(key, backup, scope))
      .then(() => {
        this.progressSaveError = '';
      })
      .catch((err: any) => {
        const isQuota = err?.name === 'QuotaExceededError';
        this.progressSaveError = isQuota
          ? 'Browser storage is full. Keep this tab open and ask the invigilator to help immediately.'
          : 'Your latest answers could not be saved in this browser. Keep this tab open and notify the invigilator.';
      });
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
    return this._allQuestions;
  }

  trackByCategory(_index: number, cat: QuestionCategory): string {
    return cat.id;
  }

  trackByQuestion(_index: number, q: Question): string | number {
    return q.questionId || q.number;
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
      if (this.attempt && this.updateExamClock()) return;
      if (!this.attempt && this.isPaused) return;
      if (!this.attempt && this.remainingSeconds <= 0) {
        clearInterval(this.timerHandle);
        this.timerHandle = null;
        this.autoSubmitOnTimeout();
        return;
      }
      if (!this.attempt) this.remainingSeconds--;
      tickCount++;
      if (tickCount % 5 === 0) {
        this.recordTimeForCurrent();
        this.saveProgressNow();
      }
    }, 1000);
  }

  private applyServerClock(timing: WebExamAttempt): boolean {
    if (!timing?.attemptId || !Number.isFinite(timing.deadline) || !Number.isFinite(timing.startedAt)
        || !Number.isFinite(timing.serverTime) || (this.attempt && timing.attemptId !== this.attempt.attemptId)) return false;
    this.attempt = timing;
    this.serverOffsetMs = timing.serverTime - Date.now();
    this.serverClock = { now: timing.serverTime, measuredAt: performance.now() };
    return true;
  }

  private updateExamClock(): boolean {
    if (!this.attempt) return false;
    if (this.clockExpired) return true;
    const measured = this.serverClock
      ? this.serverClock.now + (performance.now() - this.serverClock.measuredAt)
      : 0;
    // An operating-system clock correction must not instantly submit a connected exam.
    const now = this.serverClock && this.network.isOnline
      ? measured : Math.max(measured, Date.now() + this.serverOffsetMs);
    this.remainingSeconds = Math.max(0, Math.ceil((this.attempt.deadline - now) / 1000));
    if (this.remainingSeconds > 0) return false;
    this.clockExpired = true;
    this.isPaused = false;
    if (this.timerHandle) clearInterval(this.timerHandle);
    this.timerHandle = null;
    void this.autoSubmitOnTimeout();
    return true;
  }

  private recordTimeForCurrent(): void {
    if (this.isPaused) {
      this.questionStartMs = Date.now();
      return;
    }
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
    this.numericalInputText = q?.numericalAnswer != null ? String(q.numericalAnswer) : '';
  }

  private get inputLocked(): boolean {
    return this.clockExpired || this.isSubmitting || this.isCompleted ||
      (this.isExamMode && (this.isPaused || this.needsFullscreenLock || !!this.lockViolationMessage));
  }

  optionKey(q: Question, idx: number): string {
    return q.optionKeys?.[idx] || String.fromCharCode(65 + idx);
  }

  optionDisplayLabel(q: Question, idx: number): string {
    if (q.visualLabels) return String.fromCharCode(65 + idx);
    const key = q.optionKeys?.[idx] || String.fromCharCode(65 + idx);
    return key.length <= 2 ? key : String.fromCharCode(65 + idx);
  }

  optionLabel(idx: number): string {
    return this.currentQuestion ? this.optionKey(this.currentQuestion, idx) : String.fromCharCode(65 + idx);
  }

  selectSingleOption(q: Question, label: string): void {
    if (this.inputLocked || q !== this.currentQuestion) return;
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
    if (this.inputLocked || q !== this.currentQuestion) return;
    q.selectedAnswers = q.selectedAnswers ? [...q.selectedAnswers] : [];
    const idx = q.selectedAnswers.indexOf(label);
    if (idx >= 0) q.selectedAnswers.splice(idx, 1);
    else q.selectedAnswers.push(label);
    const hasReview = q.status === 'markedForReview' || q.status === 'answeredAndMarked';
    q.status = q.selectedAnswers.length > 0
      ? (hasReview ? 'answeredAndMarked' : 'answered')
      : (hasReview ? 'markedForReview' : 'notAnswered');
    this.saveProgressNow();
  }

  private sanitizeNumericalText(raw: string, isInteger: boolean): string {
    let cleaned = String(raw || '').replace(isInteger ? /[^0-9-]/g : /[^0-9.-]/g, '');
    // Keep leading '-' only
    const hasLeadingMinus = cleaned.startsWith('-');
    cleaned = cleaned.replace(/-/g, '');
    if (hasLeadingMinus) cleaned = '-' + cleaned;
    if (!isInteger) {
      const dotIdx = cleaned.indexOf('.');
      if (dotIdx !== -1) {
        cleaned = cleaned.slice(0, dotIdx + 1) + cleaned.slice(dotIdx + 1).replace(/\./g, '');
      }
    }
    return cleaned;
  }

  onNumericalKeyDown(event: KeyboardEvent, q: Question): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const allowedNav = [
      'Backspace', 'Delete', 'Tab', 'Enter', 'Escape',
      'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End',
    ];
    if (allowedNav.includes(event.key)) return;
    if (/^[0-9]$/.test(event.key)) return;

    const inputEl = event.target as HTMLInputElement;
    const val = inputEl?.value || '';
    const selStart = inputEl?.selectionStart ?? val.length;
    const selEnd = inputEl?.selectionEnd ?? val.length;
    const selectedText = val.slice(selStart, selEnd);

    if (event.key === '-' && selStart === 0 && (!val.includes('-') || selectedText.includes('-'))) {
      return;
    }
    if (
      q.type === 'numerical' &&
      event.key === '.' &&
      (!val.includes('.') || selectedText.includes('.'))
    ) {
      return;
    }
    event.preventDefault();
  }

  onNumericalInput(event: Event, q: Question): void {
    const inputEl = event.target as HTMLInputElement;
    const sanitized = this.sanitizeNumericalText(inputEl.value, q.type === 'integer');
    if (inputEl.value !== sanitized) {
      inputEl.value = sanitized;
    }
    this.numericalInputText = sanitized;
    this.onNumericalChange(q, sanitized);
  }

  onNumericalPaste(event: ClipboardEvent, q: Question): void {
    event.preventDefault();
    const pasted = event.clipboardData?.getData('text') || '';
    const inputEl = event.target as HTMLInputElement;
    const start = inputEl.selectionStart ?? inputEl.value.length;
    const end = inputEl.selectionEnd ?? inputEl.value.length;
    const nextRaw = inputEl.value.slice(0, start) + pasted + inputEl.value.slice(end);
    const sanitized = this.sanitizeNumericalText(nextRaw, q.type === 'integer');
    inputEl.value = sanitized;
    this.numericalInputText = sanitized;
    this.onNumericalChange(q, sanitized);
  }

  onNumericalChange(q: Question, val: any): void {
    if (this.inputLocked) return;
    const hasReview = q.status === 'markedForReview' || q.status === 'answeredAndMarked';
    const str = val == null ? '' : String(val).trim();
    if (str === '' || str === '-' || str === '.' || str === '-.') {
      this.numericalInput = null;
      q.numericalAnswer = null;
      q.status = hasReview ? 'markedForReview' : 'notAnswered';
      this.saveProgressNow();
      return;
    }
    const num = Number(str);
    this.numericalInput = Number.isFinite(num) ? num : null;
    q.numericalAnswer = Number.isFinite(num) ? num : null;
    q.status = q.numericalAnswer != null
      ? (hasReview ? 'answeredAndMarked' : 'answered')
      : (hasReview ? 'markedForReview' : 'notAnswered');
    this.saveProgressNow();
  }

  isMatchSelected(q: Question, left: string, right: string): boolean {
    return (q.matchAnswers?.[left] || []).includes(right);
  }

  toggleMatch(q: Question, left: string, right: string): void {
    if (this.inputLocked) return;
    q.matchAnswers = q.matchAnswers || {};
    const list = [...(q.matchAnswers[left] || [])];
    const idx = list.indexOf(right);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(right);
    q.matchAnswers[left] = list;
    const anySelected = Object.values(q.matchAnswers).some((arr) => arr.length > 0);
    const hasReview = q.status === 'markedForReview' || q.status === 'answeredAndMarked';
    q.status = anySelected
      ? (hasReview ? 'answeredAndMarked' : 'answered')
      : (hasReview ? 'markedForReview' : 'notAnswered');
    this.saveProgressNow();
  }

  onTextChange(q: Question, text: string): void {
    if (this.inputLocked) return;
    q.textAnswer = text;
    const hasReview = q.status === 'markedForReview' || q.status === 'answeredAndMarked';
    q.status = text.trim().length > 0
      ? (hasReview ? 'answeredAndMarked' : 'answered')
      : (hasReview ? 'markedForReview' : 'notAnswered');
    this.saveProgressNow();
  }

  setSubjectFilter(name: string): void {
    if (this.inputLocked) return;
    this.selectedSubjectFilter = name;
    const first = this.visibleCategories[0];
    if (first) this.selectCategory(first);
  }

  selectCategory(cat: QuestionCategory): void {
    if (this.inputLocked) return;
    this.recordTimeForCurrent();
    const idx = this.categories.findIndex((c) => c.id === cat.id);
    if (idx >= 0) {
      this.currentCategoryIndex = idx;
      this.currentQuestionIndex = 0;
      this.finishNavigation();
    }
  }

  jumpToQuestion(q: Question): void {
    if (this.inputLocked) return;
    this.recordTimeForCurrent();
    const idx = this.currentCategory?.questions.findIndex((x) => x.number === q.number) ?? -1;
    if (idx >= 0) {
      this.currentQuestionIndex = idx;
      this.finishNavigation();
    }
  }

  private get activeNavCategories(): QuestionCategory[] {
    return this.selectedSubjectFilter === 'All' ? this.categories : this.visibleCategories;
  }

  get hasPrevious(): boolean {
    const list = this.activeNavCategories;
    const pos = list.findIndex((c) => c.id === this.currentCategory?.id);
    return this.currentQuestionIndex > 0 || pos > 0;
  }

  get isLastQuestion(): boolean {
    const cat = this.currentCategory;
    if (!cat) return false;
    const list = this.activeNavCategories;
    const pos = list.findIndex((c) => c.id === cat.id);
    return pos >= list.length - 1 && this.currentQuestionIndex >= cat.questions.length - 1;
  }

  private finishNavigation(): void {
    // Update stem and options together before a rapid second click can reach the old view.
    this.markCurrentVisited();
    this.syncNumericalInput();
    this.questionStartMs = Date.now();
    this.saveProgressNow();
    this.changeDetector.detectChanges();
  }

  previousQuestion(): void {
    if (this.inputLocked) return;
    this.recordTimeForCurrent();
    if (this.currentQuestionIndex > 0) {
      this.currentQuestionIndex--;
    } else {
      const list = this.activeNavCategories;
      const pos = list.findIndex((c) => c.id === this.currentCategory?.id);
      if (pos > 0) {
        const prevCat = list[pos - 1];
        this.currentCategoryIndex = this.categories.findIndex((c) => c.id === prevCat.id);
        this.currentQuestionIndex = prevCat.questions.length - 1;
      }
    }
    this.finishNavigation();
  }

  private goNext(): void {
    this.recordTimeForCurrent();
    const cat = this.currentCategory;
    if (!cat) return;
    if (this.currentQuestionIndex < cat.questions.length - 1) {
      this.currentQuestionIndex++;
    } else {
      const list = this.activeNavCategories;
      const pos = list.findIndex((c) => c.id === cat.id);
      if (pos >= 0 && pos < list.length - 1) {
        const nextCat = list[pos + 1];
        this.currentCategoryIndex = this.categories.findIndex((c) => c.id === nextCat.id);
        this.currentQuestionIndex = 0;
      }
    }
    this.finishNavigation();
  }

  clearResponse(): void {
    if (this.inputLocked) return;
    const q = this.currentQuestion;
    if (!q) return;
    q.selectedAnswer = null;
    q.selectedAnswers = [];
    q.matchAnswers = {};
    q.numericalAnswer = null;
    q.textAnswer = '';
    q.status = 'notAnswered';
    this.numericalInput = null;
    this.numericalInputText = '';
    this.saveProgressNow();
  }

  saveAndNext(): void {
    if (this.inputLocked) return;
    const q = this.currentQuestion;
    if (q) {
      q.status = this.isSkipped(q) ? 'notAnswered' : 'answered';
    }
    this.goNext();
  }

  saveAndSubmit(): void {
    if (this.inputLocked) return;
    const q = this.currentQuestion;
    if (q) {
      q.status = this.isSkipped(q) ? 'notAnswered' : 'answered';
    }
    this.recordTimeForCurrent();
    this.saveProgressNow();
    this.openSubmitModal();
  }

  saveAndMarkForReview(): void {
    if (this.inputLocked) return;
    const q = this.currentQuestion;
    if (q) {
      q.status = this.isSkipped(q) ? 'markedForReview' : 'answeredAndMarked';
    }
    this.goNext();
  }

  markForReviewAndNext(): void {
    if (this.inputLocked) return;
    const q = this.currentQuestion;
    if (q) {
      q.status = this.isSkipped(q) ? 'markedForReview' : 'answeredAndMarked';
    }
    this.goNext();
  }

  countByStatus(status: QuestionStatus): number {
    return this.allQuestions.filter((q) => q.status === status).length;
  }

  paletteBtnClass(q: Question): string {
    const active = q.number === this.currentQuestion?.number ? 'tp-pal--active ' : '';
    switch (q.status) {
      case 'answered': return active + 'tp-pal--answered';
      case 'notAnswered': return active + 'tp-pal--not-answered';
      case 'markedForReview': return active + 'tp-pal--marked';
      case 'answeredAndMarked': return active + 'tp-pal--ans-marked';
      default: return active;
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
      case 'numerical': return q.numericalAnswer != null ? String(q.numericalAnswer) : '';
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

  private showFeedback(type: 'success' | 'error', text: string): void {
    if (this.actionFeedbackTimer) clearTimeout(this.actionFeedbackTimer);
    this.actionFeedback = { type, text };
    this.actionFeedbackTimer = setTimeout(() => {
      this.actionFeedback = null;
    }, 3500);
  }

  private async loadExistingExamBookmarks(): Promise<void> {
    const user = this.session.userData;
    if (!user?.tenantId || !user?.studentId || !this.network.isOnline) return;
    try {
      const res = await this.api.listExamBookmarks({
        tenantId: user.tenantId,
        studentId: user.studentId,
        examId: this.testKey.replace(/^exam_/, ''),
        sourceType: 'mockexam',
        limit: 100,
      });
      if (res?.status && Array.isArray(res.data)) {
        for (const item of res.data) {
          if (item?.questionId) this.bookmarkedSet.add(String(item.questionId));
        }
      }
    } catch { }
  }

  isBookmarked(q: Question): boolean {
    return this.bookmarkedSet.has(q.questionId);
  }

  async toggleBookmark(q: Question): Promise<void> {
    const user = this.session.userData;
    if (!user || !q.questionId || this.bookmarkInFlight.has(q.questionId)) return;
    if (!this.network.isOnline) {
      this.showFeedback('error', 'Reconnect to the internet to update bookmarks.');
      return;
    }
    this.bookmarkInFlight.add(q.questionId);
    const wasBookmarked = this.bookmarkedSet.has(q.questionId);
    try {
      if (wasBookmarked) {
        const res = this.isExamMode
          ? await this.api.deleteExamBookmark({
              tenantId: user.tenantId,
              studentId: user.studentId,
              questionId: q.questionId,
              sourceType: 'mockexam',
            })
          : await this.api.removeBookmark({
              entiId: user.tenantId,
              studentId: user.studentId,
              questionId: q.questionId,
            });
        if (res?.status === true) {
          this.bookmarkedSet.delete(q.questionId);
          this.showFeedback('success', 'Bookmark removed.');
        } else {
          this.showFeedback('error', sanitizeApiMessage(res?.message, 'Could not remove bookmark. Please try again.'));
        }
      } else {
        const rawSubId = String(q.subject?.id || '').trim();
        const validObjectId = /^[0-9a-fA-F]{24}$/.test(rawSubId) ? rawSubId : null;
        const res = this.isExamMode
          ? await this.api.createExamBookmark({
              tenantId: user.tenantId,
              examId: this.testKey.replace(/^exam_/, ''),
              studentId: user.studentId,
              admissionNo: user.admissionNo,
              questionId: q.questionId,
              sourceType: 'mockexam',
              sectionId: q.sectionId || null,
              subjectId: validObjectId,
            })
          : await this.api.bookmarkQuestion({
              entiId: user.tenantId,
              studentId: user.studentId,
              questionId: q.questionId,
            });
        if (res?.status === true) {
          this.bookmarkedSet.add(q.questionId);
          this.showFeedback('success', 'Question bookmarked.');
        } else {
          this.showFeedback('error', sanitizeApiMessage(res?.message, 'Could not save bookmark. Please try again.'));
        }
      }
    } catch (err: any) {
      this.showFeedback('error', toUserErrorMessage(err, 'Could not update bookmark. Please try again.'));
    } finally {
      this.bookmarkInFlight.delete(q.questionId);
    }
  }

  openReportModal(q: Question): void {
    this.reportTargetQuestion = q;
    this.reportIssueType = 'WRONG_QUESTION';
    this.reportComment = '';
    this.reportError = '';
  }

  closeReportModal(): void {
    if (this.isReporting) return;
    this.reportTargetQuestion = null;
    this.reportError = '';
  }

  async submitReport(): Promise<void> {
    const q = this.reportTargetQuestion;
    const user = this.session.userData;
    if (!q || !user || this.isReporting) return;
    if (!this.network.isOnline) {
      this.reportError = 'You are offline. Reconnect before submitting this report.';
      return;
    }
    const description = (this.reportComment || '').trim() || `Reported issue: ${this.reportIssueType}`;
    this.isReporting = true;
    this.reportError = '';
    try {
      const res = this.isExamMode
        ? await this.api.reportExamQuestion({
            tenantId: user.tenantId,
            examId: this.testKey.replace(/^exam_/, ''),
            studentId: user.studentId,
            studentName: user.name || user.admissionNo || 'Student',
            admissionNo: user.admissionNo,
            questionId: q.questionId,
            sectionId: q.sectionId || null,
            sourceType: 'mockexam',
            issueType: this.reportIssueType,
            description,
            reportedAt: Date.now(),
          })
        : await this.api.reportQuestion({
            entiId: user.tenantId,
            studentId: user.studentId,
            studentName: user.name || user.admissionNo || 'Student',
            questionId: q.questionId,
            sourceType: 'assignment',
            issueType: this.reportIssueType,
            description,
            reportedAt: Date.now(),
          });
      if (res?.status === true) {
        this.reportTargetQuestion = null;
        this.reportComment = '';
        this.showFeedback('success', 'Report submitted. Thank you.');
      } else {
        this.reportError = sanitizeApiMessage(res?.message, 'Could not submit your report. Please try again.');
      }
    } catch (err: any) {
      this.reportError = toUserErrorMessage(err, 'Could not submit your report. Please try again.');
    } finally {
      this.isReporting = false;
    }
  }

  openSubmitModal(): void {
    this.submitConfirmText = '';
    this.submitError = '';
    this.showSubmitModal = true;
  }

  private async autoSubmitOnTimeout(): Promise<void> {
    await this.executeSubmit();
  }

  async confirmSubmit(): Promise<void> {
    await this.executeSubmit();
  }

  private async executeSubmit(): Promise<void> {
    if (this.isSubmitting || this.isCompleted) return;
    this.isSubmitting = true;
    this.recordTimeForCurrent();

    if (this.isExamMode) {
      this.submitError = '';
      try {
        if (!this.ownerScope || !this.attempt) throw new Error('Missing exam attempt');
        await this.saveChain;
        await this.sync.queueExam(this.buildExamPayload(this.attempt.attemptId), this.examTitle, this.ownerScope);
        this.isCompleted = true;
        this.stopHeartbeat();
        if (this.timerHandle) clearInterval(this.timerHandle);
        this.exitFullscreen();
        void this.sync.refreshPendingCount().catch(() => {});
        void this.sync.syncPendingExamSubmissions().catch(() => {});
        this.backToExamList();
      } catch {
        this.submitError = 'Unable to save the submission on this device. Keep this tab open and notify the invigilator.';
        this.showSubmitModal = true;
      } finally {
        this.isSubmitting = false;
      }
    } else {
      // Durable assignment submission (queue first, confirm only on verified server receipt)
      this.submitError = '';
      try {
        const user = this.session.userData;
        const testId = this.testKey.replace(/^test_/, '');
        const subjectId = String(
          this.rawData?.subjectId ||
          this.rawData?.testJson?.data?.subjectId ||
          this.session.selectedSubject?.subjectId ||
          ''
        ).trim();
        const classNo = Number(
          this.rawData?.classNo ||
          this.rawData?.testJson?.data?.classNo ||
          user?.classNo ||
          0
        );
        if (!this.ownerScope) {
          this.submitError = 'Your session has ended. Please sign in again and retry.';
          this.showSubmitModal = true;
          return;
        }
        if (!subjectId || !classNo) {
          this.submitError = 'Some assignment details are missing. Please reopen this assignment from your subject list.';
          this.showSubmitModal = true;
          return;
        }
        const answers = this.allQuestions.map((q) => {
          const answerRaw = this.formatAnswerForSubmit(q);
          return {
            questionId: q.questionId,
            answerRaw,
            isSkipped: answerRaw.trim().length === 0,
          };
        });
        const payload = {
          testId,
          subjectId,
          classNo,
          startedAt: this.startedAtMs,
          numberOfReattempts: Number(this.rawData?.numberOfReattempts || 1),
          answers,
        };
        await this.sync.queueAssignment(payload, this.examTitle, this.ownerScope);
        await this.storage.save(this.testKey, {
          ...this.rawData,
          subjectId,
          classNo,
          completed: false,
          pendingSync: true,
          result: { answers },
          timestamp: new Date().toISOString(),
        }, this.ownerScope);
        this.isCompleted = true;
        if (this.timerHandle) clearInterval(this.timerHandle);
        void this.sync.refreshPendingCount().catch(() => {});
        void this.sync.syncPendingExamSubmissions().catch(() => {});
        this.router.navigate(['/test-analysis', this.testKey], { replaceUrl: true });
      } catch (err: any) {
        this.submitError = toUserErrorMessage(err, 'Unable to save your assignment on this device. Please keep this tab open and try again.');
        this.showSubmitModal = true;
      } finally {
        this.isSubmitting = false;
      }
    }
  }

  private buildExamPayload(attemptId: string) {
    const examId = this.testKey.replace(/^exam_/, '');

    const answers = this.allQuestions.map((q) => {
      const timeMs = (this.questionTimeSpent[q.number] || 0) * 1000;
      return {
        questionId: q.questionId,
        sectionId: q.sectionId || q.subject?.id || '',
        answerRaw: this.formatAnswerForSubmit(q),
        isSkipped: this.isSkipped(q),
        timeTaken: timeMs,
      };
    });

    return {
      examId,
      attemptId,
      answers,
    };
  }
}
