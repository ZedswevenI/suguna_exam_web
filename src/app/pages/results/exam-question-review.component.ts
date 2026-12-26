import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { ExamParserService } from '../../core/services/exam-parser.service';
import { LatexHtmlComponent } from '../../shared/components/latex-html/latex-html.component';
import { PageLoaderComponent } from '../../shared/components/page-loader/page-loader.component';

type ReviewFilter = 'all' | 'correct' | 'wrong' | 'partial' | 'skipped' | 'bookmarked';

@Component({
  selector: 'app-exam-question-review',
  standalone: true,
  imports: [CommonModule, LatexHtmlComponent, PageLoaderComponent],
  template: `
    <div class="rev-page">
      <!-- Sticky Top Header -->
      <header class="rev-header">
        <div class="rev-container">
          <div class="rev-header-inner">
            <div class="rev-head-left">
              <button type="button" class="back-btn" (click)="goBack()" aria-label="Back to result">
                <i class="fa-solid fa-arrow-left"></i>
              </button>
              <div class="rev-head-text">
                <div class="rev-kicker">SOLUTIONS REVIEW · ORIGINAL PAPER ORDER</div>
                <h1 class="rev-title">{{ examName }}</h1>
              </div>
            </div>

            <div class="rev-head-right">
              <!-- Font Size Control -->
              <div class="font-ctrl d-none d-md-inline-flex" role="group" aria-label="Text size">
                <button type="button" [class.active]="fontSize === 13" (click)="fontSize = 13">A-</button>
                <button type="button" [class.active]="fontSize === 15" (click)="fontSize = 15">A</button>
                <button type="button" [class.active]="fontSize === 17" (click)="fontSize = 17">A+</button>
              </div>
              <span class="code-chip mono-code d-none d-sm-inline-flex" *ngIf="examCode">{{ examCode }}</span>
            </div>
          </div>
        </div>
      </header>

      <!-- Slim Toolbar: Sections + Filters -->
      <div class="rev-toolbar">
        <div class="rev-container rev-toolbar-inner">
          <div class="sec-tabs" *ngIf="sections.length > 0">
            <button
              *ngFor="let sec of sections; let si = index"
              type="button"
              class="sec-tab"
              [class.active]="selectedSectionIndex === si"
              (click)="selectSection(si)"
            >
              <span>{{ sec.name }}</span>
              <span class="sec-tab-count tabular-nums">{{ sec.count }}</span>
            </button>
          </div>

          <div class="filter-row">
            <button
              *ngFor="let f of visibleFilters"
              type="button"
              class="filter-chip"
              [ngClass]="'filter-chip--' + f.key"
              [class.active]="statusFilter === f.key"
              (click)="setStatusFilter(f.key)"
            >
              <i *ngIf="f.key === 'bookmarked'" class="fa-solid fa-bookmark f-bm-icon"></i>
              <span class="f-dot" *ngIf="f.key !== 'all' && f.key !== 'bookmarked'"></span>
              <span>{{ f.label }}</span>
              <span class="chip-count tabular-nums">{{ countByFilter(f.key) }}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Mobile Horizontal Quick-Jump Palette -->
      <div class="mobile-palette d-lg-none" *ngIf="!isLoading && activeSectionAnswers.length > 0">
        <div class="rev-container mobile-palette-inner">
          <button
            *ngFor="let a of activeSectionAnswers"
            type="button"
            class="pal-btn mono-code"
            [ngClass]="'pal-btn--' + statusKey(a)"
            [class.is-active]="activeGlobalIndex === a._globalIndex"
            [class.is-bookmarked]="isBookmarked(a)"
            (click)="jumpToQuestion(a._globalIndex)"
          >
            {{ a._globalIndex + 1 }}
            <span class="pal-bm-dot" *ngIf="isBookmarked(a)" aria-hidden="true"></span>
          </button>
        </div>
      </div>

      <!-- Main 2-Column Study Workspace -->
      <main class="rev-container rev-main">
        <app-page-loader *ngIf="isLoading" message="Loading solutions..." subMessage="Rendering questions and worked explanations"></app-page-loader>

        <div *ngIf="!isLoading && allAnswers.length === 0" class="state-card">
          <div class="state-icon"><i class="fa-regular fa-file-lines"></i></div>
          <h2>No solutions available</h2>
          <p>Question review data is not available for this exam yet.</p>
          <button type="button" class="reset-btn" (click)="goBack()">Back to Result</button>
        </div>

        <div *ngIf="!isLoading && allAnswers.length > 0" class="workspace-grid">
          <!-- Left Reading Column -->
          <div class="questions-col">
            <div *ngIf="filteredAnswers.length === 0" class="state-card">
              <h2>No questions match this filter</h2>
              <p>Switch section tabs or reset your filter to view all questions.</p>
              <button type="button" class="reset-btn" (click)="setStatusFilter('all')">Show all questions</button>
            </div>

            <article
              *ngFor="let ans of filteredAnswers; trackBy: trackByAnswer"
              [id]="'review_q_' + ans._globalIndex"
              class="q-card"
              [ngClass]="'q-card--' + statusKey(ans)"
              [class.q-card--focused]="activeGlobalIndex === ans._globalIndex"
              (click)="activeGlobalIndex = ans._globalIndex"
            >
              <div class="q-accent"></div>

              <!-- Question Header -->
              <div class="q-head">
                <div class="q-head-left">
                  <span class="q-num mono-code">Q{{ ans._globalIndex + 1 }}</span>
                  <span class="status-pill" [ngClass]="'status-pill--' + statusKey(ans)">
                    <span class="status-dot"></span>
                    {{ statusLabel(ans) }}
                  </span>
                  <span class="q-type d-none d-sm-inline-flex" *ngIf="ans.questionType">
                    {{ formatQType(ans.questionType) }}
                  </span>
                </div>
                <div class="q-head-right tabular-nums">
                  <span
                    class="marks-pill"
                    [class.marks-pill--pos]="(ans.marksAwarded ?? 0) > 0"
                    [class.marks-pill--neg]="(ans.marksAwarded ?? 0) < 0"
                  >
                    {{ formatMarks(ans.marksAwarded) }} marks
                  </span>
                  <span class="meta-pill" *ngIf="ans.timeTaken">
                    <i class="fa-regular fa-clock"></i>
                    {{ formatTime(ans.timeTaken) }}
                  </span>
                  <button
                    *ngIf="getQuestionId(ans)"
                    type="button"
                    class="bm-btn"
                    [class.is-saved]="isBookmarked(ans)"
                    [disabled]="savingBookmarkIds.has(getQuestionId(ans))"
                    (click)="toggleBookmark(ans, $event)"
                    [title]="isBookmarked(ans) ? 'Remove bookmark' : 'Bookmark for revision'"
                    [attr.aria-label]="isBookmarked(ans) ? 'Remove bookmark' : 'Bookmark question'"
                  >
                    <i [ngClass]="isBookmarked(ans) ? 'fa-solid fa-bookmark' : 'fa-regular fa-bookmark'"></i>
                    <span class="d-none d-sm-inline">{{ isBookmarked(ans) ? 'Saved' : 'Bookmark' }}</span>
                  </button>
                </div>
              </div>

              <!-- Question Body -->
              <div class="q-body">
                <!-- Passage -->
                <div *ngIf="ans._passageHtml" class="passage-box">
                  <div class="box-kicker">
                    <i class="fa-regular fa-newspaper"></i>
                    <span>PASSAGE</span>
                  </div>
                  <div class="latex-reset">
                    <app-latex-html [html]="ans._passageHtml" [fontSize]="fontSize - 1"></app-latex-html>
                  </div>
                </div>

                <!-- Stem -->
                <div class="stem-box latex-reset">
                  <app-latex-html [html]="ans._stemHtml" [fontSize]="fontSize"></app-latex-html>
                </div>

                <!-- Options -->
                <div
                  *ngIf="ans.questionOptions?.length"
                  class="options-grid"
                  [class.options-grid--two]="ans._twoCols"
                >
                  <div
                    *ngFor="let opt of ans.questionOptions; let oi = index"
                    class="opt-row"
                    [ngClass]="optionClass(ans, opt, optionLabel(oi, opt))"
                  >
                    <span class="opt-key mono-code">{{ optionLabel(oi, opt) }}</span>
                    <div class="opt-content latex-reset">
                      <app-latex-html [html]="opt.textHtml || opt.text || ''" [fontSize]="fontSize - 1"></app-latex-html>
                    </div>
                    <span
                      *ngIf="isCorrectOption(ans, opt, optionLabel(oi, opt))"
                      class="opt-tag opt-tag--ok"
                      title="Correct answer"
                    >
                      <i class="fa-solid fa-check"></i>
                      <span class="d-none d-sm-inline">Correct</span>
                    </span>
                    <span
                      *ngIf="!isCorrectOption(ans, opt, optionLabel(oi, opt)) && isUserOption(ans, optionLabel(oi, opt))"
                      class="opt-tag opt-tag--bad"
                      title="Your selection"
                    >
                      <i class="fa-solid fa-xmark"></i>
                      <span class="d-none d-sm-inline">Yours</span>
                    </span>
                  </div>
                </div>

                <!-- Answer Comparison -->
                <div class="ans-compare">
                  <div class="ans-box" [ngClass]="'ans-box--' + statusKey(ans)">
                    <span class="ans-label">Your Answer</span>
                    <span class="ans-val mono-code">{{ formatUserAnswer(ans) }}</span>
                  </div>
                  <div class="ans-box ans-box--correct">
                    <span class="ans-label">Correct Answer</span>
                    <span class="ans-val mono-code">{{ extractCorrectAnswer(ans) || '-' }}</span>
                  </div>
                </div>

                <!-- Worked Solution -->
                <div *ngIf="ans._solutionHtml" class="sol-box">
                  <div class="sol-head">
                    <i class="fa-regular fa-lightbulb"></i>
                    <span>Worked Solution</span>
                  </div>
                  <div class="sol-content latex-reset">
                    <app-latex-html [html]="ans._solutionHtml" [fontSize]="fontSize - 1"></app-latex-html>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <!-- Sticky Right Question Navigator (Desktop) -->
          <aside class="nav-sidebar d-none d-lg-flex">
            <!-- Section Summary Card -->
            <div class="side-card">
              <div class="side-head">
                <span class="side-kicker">SECTION SUMMARY</span>
                <span class="side-score tabular-nums">
                  <strong>{{ activeSectionMarks.obtained }}</strong>
                  <span class="side-denom"> / {{ activeSectionMarks.total }}</span>
                </span>
              </div>
              <div class="side-sec-name">{{ sections[selectedSectionIndex].name }}</div>

              <div class="sum-track">
                <div class="sum-seg sum-seg--ok" [style.width.%]="sectionPct('correct')"></div>
                <div class="sum-seg sum-seg--bad" [style.width.%]="sectionPct('wrong')"></div>
                <div class="sum-seg sum-seg--part" [style.width.%]="sectionPct('partial')"></div>
              </div>

              <div class="sum-stats tabular-nums">
                <div class="sum-stat">
                  <span class="sum-dot sum-dot--ok"></span>
                  <span>Correct</span>
                  <strong>{{ countByFilter('correct') }}</strong>
                </div>
                <div class="sum-stat">
                  <span class="sum-dot sum-dot--bad"></span>
                  <span>Wrong</span>
                  <strong>{{ countByFilter('wrong') }}</strong>
                </div>
                <div class="sum-stat" *ngIf="countByFilter('partial') > 0">
                  <span class="sum-dot sum-dot--part"></span>
                  <span>Partial</span>
                  <strong>{{ countByFilter('partial') }}</strong>
                </div>
                <div class="sum-stat">
                  <span class="sum-dot sum-dot--skip"></span>
                  <span>Skipped</span>
                  <strong>{{ countByFilter('skipped') }}</strong>
                </div>
              </div>
            </div>

            <!-- Question Palette Card -->
            <div class="side-card">
              <div class="side-head">
                <span class="side-kicker">QUESTION PALETTE</span>
                <span class="side-count tabular-nums">{{ activeSectionAnswers.length }} Qs</span>
              </div>

              <div class="palette-grid">
                <button
                  *ngFor="let a of activeSectionAnswers"
                  type="button"
                  class="pal-btn mono-code"
                  [ngClass]="'pal-btn--' + statusKey(a)"
                  [class.is-active]="activeGlobalIndex === a._globalIndex"
                  [class.is-bookmarked]="isBookmarked(a)"
                  (click)="jumpToQuestion(a._globalIndex)"
                  [title]="'Question ' + (a._globalIndex + 1) + ' (' + statusLabel(a) + (isBookmarked(a) ? ', Bookmarked' : '') + ')'"
                >
                  {{ a._globalIndex + 1 }}
                  <span class="pal-bm-dot" *ngIf="isBookmarked(a)" aria-hidden="true"></span>
                </button>
              </div>

              <div class="side-hint">
                Click any number to jump straight to its solution.
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  `,
  styles: [`
    :host { display: block; }

    .rev-page {
      min-height: 100vh;
      background-color: #f4f6f9;
      display: flex;
      flex-direction: column;
    }

    .rev-container {
      width: 100%;
      max-width: 1320px;
      margin: 0 auto;
      padding: 0 24px;
    }

    /* ── Header ───────────────────────────────────────────────────────────── */
    .rev-header {
      position: sticky;
      top: 0;
      z-index: 1040;
      background-color: #121734;
      color: #ffffff;
      padding: 13px 0;
      border-bottom: 1px solid #202a52;
    }

    .rev-header-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .rev-head-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .back-btn {
      width: 36px;
      height: 36px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(255, 255, 255, 0.06);
      color: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: background-color 0.15s ease;
    }

    .back-btn:hover {
      background: rgba(255, 255, 255, 0.16);
    }

    .rev-head-text { min-width: 0; }

    .rev-kicker {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #f5c400;
    }

    .rev-title {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.015em;
      margin: 1px 0 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .rev-head-right {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }

    .font-ctrl {
      display: inline-flex;
      background-color: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 7px;
      padding: 2px;
      gap: 1px;
    }

    .font-ctrl button {
      border: 0;
      background: transparent;
      color: #c7d2f0;
      font-size: 11.5px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 5px;
      cursor: pointer;
    }

    .font-ctrl button.active {
      background: #ffffff;
      color: #121734;
    }

    .code-chip {
      font-size: 11.5px;
      font-weight: 600;
      background: rgba(255, 255, 255, 0.1);
      color: #f5c400;
      padding: 4px 10px;
      border-radius: 6px;
    }

    /* ── Toolbar ──────────────────────────────────────────────────────────── */
    .rev-toolbar {
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
      padding: 11px 0;
    }

    .rev-toolbar-inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px 16px;
    }

    .sec-tabs {
      display: inline-flex;
      flex-wrap: wrap;
      background-color: #eef2f6;
      padding: 3px;
      border-radius: 9px;
      gap: 2px;
    }

    .sec-tab {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 0;
      background: transparent;
      color: #475569;
      font-size: 12.5px;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 7px;
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
    }

    .sec-tab:hover { color: #0f172a; }

    .sec-tab.active {
      background-color: #121734;
      color: #ffffff;
    }

    .sec-tab-count {
      font-size: 10.5px;
      font-weight: 700;
      opacity: 0.72;
    }

    .filter-row {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
    }

    .filter-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #475569;
      font-size: 12px;
      font-weight: 600;
      padding: 5px 11px;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .filter-chip:hover { border-color: #94a3b8; color: #0f172a; }

    .filter-chip.active {
      background: #121734;
      border-color: #121734;
      color: #ffffff;
    }

    .f-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }
    .filter-chip--correct .f-dot { background: #059669; }
    .filter-chip--wrong .f-dot { background: #dc2626; }
    .filter-chip--partial .f-dot { background: #d97706; }
    .filter-chip--skipped .f-dot { background: #94a3b8; }
    .f-bm-icon { font-size: 10.5px; color: #d97706; }
    .filter-chip--bookmarked.active { background: #b45309; border-color: #b45309; }
    .filter-chip--bookmarked.active .f-bm-icon { color: #fde68a; }

    .chip-count {
      font-size: 11px;
      font-weight: 700;
      opacity: 0.78;
    }

    /* ── Mobile Horizontal Palette ────────────────────────────────────────── */
    .mobile-palette {
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      padding: 9px 0;
    }

    .mobile-palette-inner {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      padding-bottom: 2px;
    }

    /* ── Workspace Grid ───────────────────────────────────────────────────── */
    .rev-main {
      padding-top: 22px;
      padding-bottom: 48px;
    }

    .workspace-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 292px;
      gap: 20px;
      align-items: start;
    }

    .questions-col {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
    }

    /* ── Question Card ────────────────────────────────────────────────────── */
    .q-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
      scroll-margin-top: 84px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
      content-visibility: auto;
      contain-intrinsic-size: 320px;
    }

    .q-card--focused {
      border-color: #94a3b8;
      box-shadow: 0 6px 20px -10px rgba(15, 23, 42, 0.12);
    }

    .q-accent { height: 3px; width: 100%; background: #cbd5e1; }
    .q-card--correct .q-accent { background: #059669; }
    .q-card--wrong .q-accent { background: #dc2626; }
    .q-card--partial .q-accent { background: #d97706; }

    .q-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 20px;
      border-bottom: 1px solid #eef2f6;
      background: #fafbfc;
    }

    .q-head-left, .q-head-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .q-num {
      font-size: 12.5px;
      font-weight: 700;
      color: #0f172a;
      background: #e9edf3;
      padding: 3px 9px;
      border-radius: 6px;
    }

    .q-type {
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: 0.04em;
      color: #64748b;
      background: #f1f5f9;
      padding: 2px 7px;
      border-radius: 4px;
    }

    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
    }
    .status-dot { width: 6px; height: 6px; border-radius: 50%; }
    .status-pill--correct { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    .status-pill--correct .status-dot { background: #059669; }
    .status-pill--wrong { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
    .status-pill--wrong .status-dot { background: #dc2626; }
    .status-pill--partial { background: #fffbeb; color: #b45309; border: 1px solid #fde68a; }
    .status-pill--partial .status-dot { background: #d97706; }
    .status-pill--skipped { background: #f1f5f9; color: #475569; border: 1px solid #e2e8f0; }
    .status-pill--skipped .status-dot { background: #64748b; }

    .marks-pill {
      font-size: 12px;
      font-weight: 700;
      color: #475569;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      padding: 3px 9px;
      border-radius: 6px;
    }
    .marks-pill--pos { color: #047857; background: #ecfdf5; border-color: #a7f3d0; }
    .marks-pill--neg { color: #b91c1c; background: #fef2f2; border-color: #fecaca; }

    .meta-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 12px;
      font-weight: 500;
      color: #475569;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      padding: 3px 9px;
      border-radius: 6px;
    }

    .bm-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 12px;
      font-weight: 600;
      color: #475569;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      padding: 3px 10px;
      border-radius: 6px;
      cursor: pointer;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }

    .bm-btn:hover:not(:disabled) {
      background: #fffbeb;
      border-color: #f59e0b;
      color: #b45309;
    }

    .bm-btn.is-saved {
      background: #fffbeb;
      border-color: #f59e0b;
      color: #b45309;
    }

    .bm-btn.is-saved:hover:not(:disabled) {
      background: #fef3c7;
    }

    .bm-btn:disabled {
      opacity: 0.6;
      cursor: wait;
    }

    .q-body {
      padding: 20px 22px 22px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .passage-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 3px solid #121734;
      border-radius: 8px;
      padding: 13px 15px;
    }

    .box-kicker {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #121734;
      margin-bottom: 6px;
    }

    .stem-box {
      color: #0f172a;
      line-height: 1.65;
    }

    /* Fix KaTeX / HTML paragraph baseline alignment inside options and stems */
    :host ::ng-deep .latex-reset p {
      margin-bottom: 0;
    }
    :host ::ng-deep .latex-reset p + p {
      margin-top: 8px;
    }
    :host ::ng-deep .latex-reset .katex {
      font-size: 1.03em;
    }

    /* Options */
    .options-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 9px;
    }

    .options-grid--two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .opt-row {
      display: flex;
      align-items: center;
      gap: 11px;
      padding: 11px 14px;
      border-radius: 9px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      min-width: 0;
    }

    .opt-row--ok {
      background: #ecfdf5;
      border-color: #6ee7b7;
    }

    .opt-row--bad {
      background: #fef2f2;
      border-color: #fca5a5;
    }

    .opt-key {
      width: 26px;
      height: 26px;
      border-radius: 6px;
      background: #f1f5f9;
      color: #334155;
      font-size: 12px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .opt-row--ok .opt-key { background: #059669; color: #fff; }
    .opt-row--bad .opt-key { background: #dc2626; color: #fff; }

    .opt-content {
      flex: 1;
      min-width: 0;
      line-height: 1.45;
      color: #0f172a;
    }

    .opt-tag {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 999px;
      white-space: nowrap;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .opt-tag--ok { background: #059669; color: #fff; }
    .opt-tag--bad { background: #dc2626; color: #fff; }

    /* Answer comparison */
    .ans-compare {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    .ans-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 13px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .ans-box--correct { background: #ecfdf5; border-color: #a7f3d0; }
    .ans-box--wrong { background: #fef2f2; border-color: #fecaca; }
    .ans-box--partial { background: #fffbeb; border-color: #fde68a; }

    .ans-label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
    }
    .ans-box--correct .ans-label { color: #047857; }
    .ans-box--wrong .ans-label { color: #b91c1c; }
    .ans-box--partial .ans-label { color: #b45309; }

    .ans-val {
      font-size: 13.5px;
      font-weight: 700;
      color: #0f172a;
    }
    .ans-box--correct .ans-val { color: #065f46; }
    .ans-box--wrong .ans-val { color: #991b1b; }
    .ans-box--partial .ans-val { color: #92400e; }

    /* Solution block */
    .sol-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 3px solid #1e1d72;
      border-radius: 8px;
      padding: 14px 16px;
    }

    .sol-head {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #1e1d72;
      margin-bottom: 8px;
    }

    .sol-content {
      color: #1e293b;
      line-height: 1.6;
    }

    /* ── Sticky Right Sidebar Navigator ───────────────────────────────────── */
    .nav-sidebar {
      position: sticky;
      top: 82px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .side-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 16px;
    }

    .side-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }

    .side-kicker {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.12em;
      color: #64748b;
    }

    .side-score {
      font-size: 14px;
      color: #0f172a;
    }

    .side-denom {
      font-size: 12px;
      color: #94a3b8;
      font-weight: 500;
    }

    .side-count {
      font-size: 11.5px;
      font-weight: 600;
      color: #475569;
    }

    .side-sec-name {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 10px;
    }

    .sum-track {
      height: 8px;
      border-radius: 999px;
      background: #e2e8f0;
      overflow: hidden;
      display: flex;
      margin-bottom: 12px;
    }
    .sum-seg { height: 100%; }
    .sum-seg--ok { background: #059669; }
    .sum-seg--bad { background: #dc2626; }
    .sum-seg--part { background: #d97706; }

    .sum-stats {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }

    .sum-stat {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: #475569;
      background: #f8fafc;
      border: 1px solid #eef2f6;
      border-radius: 6px;
      padding: 5px 8px;
    }
    .sum-stat strong { margin-left: auto; color: #0f172a; }
    .sum-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
    .sum-dot--ok { background: #059669; }
    .sum-dot--bad { background: #dc2626; }
    .sum-dot--part { background: #d97706; }
    .sum-dot--skip { background: #94a3b8; }

    .palette-grid {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 7px;
      margin-top: 8px;
    }

    .pal-btn {
      position: relative;
      height: 36px;
      min-width: 36px;
      border-radius: 7px;
      border: 1px solid transparent;
      font-size: 12px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: transform 0.1s ease, box-shadow 0.15s ease;
    }

    .pal-bm-dot {
      position: absolute;
      top: 3px;
      right: 3px;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background-color: #d97706;
      box-shadow: 0 0 0 1px #ffffff;
    }

    .pal-btn:hover { transform: translateY(-1px); }

    .pal-btn--correct { background: #ecfdf5; border-color: #a7f3d0; color: #047857; }
    .pal-btn--wrong { background: #fef2f2; border-color: #fecaca; color: #b91c1c; }
    .pal-btn--partial { background: #fffbeb; border-color: #fde68a; color: #b45309; }
    .pal-btn--skipped { background: #f1f5f9; border-color: #e2e8f0; color: #475569; }

    .pal-btn.is-active {
      box-shadow: 0 0 0 2px #121734;
    }

    .side-hint {
      font-size: 11.5px;
      color: #64748b;
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid #eef2f6;
      text-align: center;
    }

    /* Empty / Loading states */
    .state-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 48px 20px;
      text-align: center;
    }
    .state-icon {
      width: 52px;
      height: 52px;
      border-radius: 12px;
      background: #f1f5f9;
      color: #64748b;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      margin-bottom: 12px;
    }
    .state-card h2 { font-size: 16px; font-weight: 700; color: #0f172a; margin: 0 0 6px; }
    .state-card p { font-size: 13.5px; color: #64748b; margin: 0 0 16px; }
    .reset-btn {
      border: 1px solid #121734;
      background: #121734;
      color: #fff;
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }

    /* ── Responsive ───────────────────────────────────────────────────────── */
    @media (max-width: 991.98px) {
      .workspace-grid {
        grid-template-columns: 1fr;
      }
      .rev-container {
        padding: 0 14px;
      }
    }

    @media (max-width: 767.98px) {
      .options-grid--two {
        grid-template-columns: 1fr;
      }
      .ans-compare {
        grid-template-columns: 1fr;
      }
      .q-head, .q-body {
        padding-left: 14px;
        padding-right: 14px;
      }
      .sec-tabs {
        width: 100%;
        overflow-x: auto;
        flex-wrap: nowrap;
      }
      .sec-tab {
        white-space: nowrap;
      }
    }
  `],
})
export class ExamQuestionReviewComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly parser = inject(ExamParserService);

  examId = '';
  examCode = '';
  examName = 'Exam Solutions';
  data: any = null;
  isLoading = false;

  selectedSectionIndex = 0;
  statusFilter: ReviewFilter = 'all';
  activeGlobalIndex: number | null = null;
  fontSize = 15;
  bookmarkedIds = new Set<string>();
  savingBookmarkIds = new Set<string>();

  // Cached view-model fields (prevents cloning/re-filtering on every CD cycle)
  allAnswers: any[] = [];
  sections: Array<{ key: string; name: string; count: number }> = [];
  activeSectionAnswers: any[] = [];
  activeSectionMarks: { obtained: string; total: string } = { obtained: '0', total: '0' };
  visibleFilters: Array<{ key: ReviewFilter; label: string }> = [];
  filteredAnswers: any[] = [];
  private filterCounts: Record<ReviewFilter, number> = {
    all: 0,
    correct: 0,
    wrong: 0,
    partial: 0,
    skipped: 0,
    bookmarked: 0,
  };
  private sectionPcts: Record<string, number> = {
    correct: 0,
    wrong: 0,
    partial: 0,
    skipped: 0,
  };

  private readonly allFilters: Array<{ key: ReviewFilter; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'correct', label: 'Correct' },
    { key: 'wrong', label: 'Wrong' },
    { key: 'partial', label: 'Partial' },
    { key: 'skipped', label: 'Skipped' },
    { key: 'bookmarked', label: 'Saved' },
  ];

  async ngOnInit(): Promise<void> {
    this.examId = this.route.snapshot.paramMap.get('examId') || '';
    const state = history.state || {};
    this.examCode = state.examCode || '';
    this.examName = state.examName || 'Exam Solutions';

    if (state.resultData) {
      this.data = state.resultData;
    } else {
      const user = this.session.userData;
      if (user && this.examId) {
        this.isLoading = true;
        try {
          const res = await this.api.getExamResultWithQuestions(
            user.tenantId || '',
            this.examId,
            user.admissionNo || ''
          );
          if (res?.status) this.data = res.data;
        } finally {
          this.isLoading = false;
        }
      }
    }

    this.rebuildDataCache();

    if (typeof state.scrollToIndex === 'number' && state.scrollToIndex >= 0) {
      const targetAns = this.allAnswers.find((a) => a._globalIndex === state.scrollToIndex);
      if (targetAns) {
        const secIdx = this.sections.findIndex((s) => s.key === targetAns._sectionKey);
        if (secIdx >= 0) this.selectedSectionIndex = secIdx;
        this.activeGlobalIndex = state.scrollToIndex;
      }
      this.rebuildViewCache();
      if (state.scrollToIndex > 0) {
        setTimeout(() => {
          document.getElementById(`review_q_${state.scrollToIndex}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
      }
    } else if (this.activeSectionAnswers.length > 0) {
      this.activeGlobalIndex = this.activeSectionAnswers[0]._globalIndex;
    }

    // Load bookmarks after initial render (images are resolved lazily per visible card by <app-latex-html>)
    this.loadBookmarks();
  }

  private rebuildDataCache(): void {
    const rawList: any[] = Array.isArray(this.data?.answers) ? this.data.answers : [];
    const lookup = this.sectionNameLookup;
    const seen = new Map<string, { name: string; count: number }>();

    this.allAnswers = rawList.map((a, idx) => {
      const secKey = this.resolveSectionKey(a);
      const existing = seen.get(secKey);
      if (existing) {
        existing.count++;
      } else {
        seen.set(secKey, { name: this.resolveSectionName(a, lookup), count: 1 });
      }
      return {
        ...a,
        _globalIndex: idx,
        _sectionKey: secKey,
        _passageHtml: this.extractPassage(a),
        _stemHtml: this.questionStemHtml(a),
        _solutionHtml: this.extractSolution(a),
        _twoCols: this.shouldUseTwoCols(a),
      };
    });

    this.sections = Array.from(seen.entries()).map(([key, v]) => ({ key, name: v.name, count: v.count }));
    if (this.selectedSectionIndex >= this.sections.length) {
      this.selectedSectionIndex = 0;
    }
    this.rebuildViewCache();
  }

  private rebuildViewCache(): void {
    const activeSec = this.sections[this.selectedSectionIndex];
    this.activeSectionAnswers = activeSec
      ? this.allAnswers.filter((a) => a._sectionKey === activeSec.key)
      : this.allAnswers;

    let obtained = 0;
    let total = 0;
    let correct = 0;
    let wrong = 0;
    let partial = 0;
    let skipped = 0;
    let bookmarked = 0;

    for (const a of this.activeSectionAnswers) {
      obtained += Number(a?.marksAwarded || 0);
      total += Number(a?.positiveMarks || 0);
      if (this.isBookmarked(a)) bookmarked++;
      if (a.isSkipped) skipped++;
      else if (a.isCorrect === true) correct++;
      else if (a.isCorrect === false) wrong++;
      else partial++;
    }

    this.activeSectionMarks = {
      obtained: obtained.toFixed(1).replace(/\.0$/, ''),
      total: total.toFixed(1).replace(/\.0$/, ''),
    };
    this.filterCounts = {
      all: this.activeSectionAnswers.length,
      correct,
      wrong,
      partial,
      skipped,
      bookmarked,
    };
    const denom = this.activeSectionAnswers.length;
    this.sectionPcts = {
      correct: denom > 0 ? (correct / denom) * 100 : 0,
      wrong: denom > 0 ? (wrong / denom) * 100 : 0,
      partial: denom > 0 ? (partial / denom) * 100 : 0,
      skipped: denom > 0 ? (skipped / denom) * 100 : 0,
    };

    this.visibleFilters = this.allFilters.filter((f) => {
      if (f.key === 'partial') return partial > 0;
      if (f.key === 'bookmarked') return bookmarked > 0 || this.statusFilter === 'bookmarked';
      return true;
    });

    this.filteredAnswers = this.activeSectionAnswers.filter((a) => {
      if (this.statusFilter === 'correct') return !a.isSkipped && a.isCorrect === true;
      if (this.statusFilter === 'wrong') return !a.isSkipped && a.isCorrect === false;
      if (this.statusFilter === 'partial') return !a.isSkipped && a.isCorrect === null;
      if (this.statusFilter === 'skipped') return !!a.isSkipped;
      if (this.statusFilter === 'bookmarked') return this.isBookmarked(a);
      return true;
    });
  }

  private get sectionNameLookup(): Map<string, string> {
    const map = new Map<string, string>();
    for (const s of this.data?.sectionResults || []) {
      const name = s?.subjectId?.subjectName || s?.sectionName || s?.subjectName || '';
      if (!name) continue;
      if (s?.sectionId) map.set(String(s.sectionId), String(name));
      if (s?.subjectId?._id) map.set(String(s.subjectId._id), String(name));
      if (typeof s?.subjectId === 'string') map.set(s.subjectId, String(name));
    }
    return map;
  }

  private resolveSectionKey(a: any): string {
    return String(
      a?.sectionId ||
        a?.subjectId?._id ||
        (typeof a?.subjectId === 'string' ? a.subjectId : '') ||
        'All'
    );
  }

  private resolveSectionName(a: any, lookup: Map<string, string>): string {
    const direct =
      a?.subjectId?.subjectName ||
      a?.subjectName ||
      a?.sectionName ||
      a?.question?.subjectId?.subjectName;
    if (direct) return String(direct);
    const key = this.resolveSectionKey(a);
    return lookup.get(key) || key;
  }

  getQuestionId(ans: any): string {
    return String(ans?.questionId || ans?.question?.questionId || '').trim();
  }

  isBookmarked(ans: any): boolean {
    const qid = this.getQuestionId(ans);
    return !!qid && this.bookmarkedIds.has(qid);
  }

  private async loadBookmarks(): Promise<void> {
    const user = this.session.userData;
    if (!user?.tenantId || !user?.studentId || !this.examId) return;
    try {
      const res = await this.api.listExamBookmarks({
        tenantId: user.tenantId,
        studentId: user.studentId,
        sourceType: 'mockexam',
        examId: this.examId,
        limit: 100,
      });
      if (res?.status && Array.isArray(res.data)) {
        this.bookmarkedIds = new Set(
          res.data.map((b: any) => String(b?.questionId || '').trim()).filter(Boolean)
        );
        this.rebuildViewCache();
      }
    } catch {
      // Silently ignore when offline
    }
  }

  async toggleBookmark(ans: any, event: Event): Promise<void> {
    event.stopPropagation();
    const user = this.session.userData;
    const questionId = this.getQuestionId(ans);
    if (!user?.tenantId || !user?.studentId || !questionId) return;
    if (this.savingBookmarkIds.has(questionId)) return;

    const wasSaved = this.bookmarkedIds.has(questionId);
    this.savingBookmarkIds.add(questionId);

    // Optimistic update
    if (wasSaved) {
      this.bookmarkedIds.delete(questionId);
    } else {
      this.bookmarkedIds.add(questionId);
    }
    this.rebuildViewCache();

    try {
      let res: any;
      if (wasSaved) {
        res = await this.api.deleteExamBookmark({
          tenantId: user.tenantId,
          studentId: user.studentId,
          questionId,
          sourceType: 'mockexam',
        });
      } else {
        const rawSubId = String(
          typeof ans?.subjectId === 'string' ? ans.subjectId : ans?.subjectId?._id || ''
        ).trim();
        const validObjectId = /^[0-9a-fA-F]{24}$/.test(rawSubId) ? rawSubId : null;
        res = await this.api.createExamBookmark({
          tenantId: user.tenantId,
          studentId: user.studentId,
          questionId,
          sourceType: 'mockexam',
          examId: this.examId,
          sectionId: ans?.sectionId || null,
          subjectId: validObjectId,
        });
      }
      if (res?.status !== true) {
        throw new Error(res?.message || 'Bookmark request failed');
      }
    } catch {
      // Revert if server call fails
      if (wasSaved) {
        this.bookmarkedIds.add(questionId);
      } else {
        this.bookmarkedIds.delete(questionId);
      }
      this.rebuildViewCache();
    } finally {
      this.savingBookmarkIds.delete(questionId);
    }
  }

  countByFilter(key: ReviewFilter): number {
    return this.filterCounts[key] ?? 0;
  }

  sectionPct(key: Exclude<ReviewFilter, 'all' | 'bookmarked'>): number {
    return this.sectionPcts[key] ?? 0;
  }

  setStatusFilter(filter: ReviewFilter): void {
    this.statusFilter = filter;
    this.rebuildViewCache();
  }

  selectSection(index: number): void {
    this.selectedSectionIndex = index;
    this.statusFilter = 'all';
    this.rebuildViewCache();
    const first = this.activeSectionAnswers[0];
    this.activeGlobalIndex = first ? first._globalIndex : null;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  jumpToQuestion(globalIndex: number): void {
    this.activeGlobalIndex = globalIndex;
    const ensureVisible = this.filteredAnswers.some((a) => a._globalIndex === globalIndex);
    if (!ensureVisible) {
      this.statusFilter = 'all';
      this.rebuildViewCache();
    }
    setTimeout(() => {
      document.getElementById(`review_q_${globalIndex}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  }

  shouldUseTwoCols(ans: any): boolean {
    const opts: any[] = Array.isArray(ans?.questionOptions) ? ans.questionOptions : [];
    if (opts.length !== 4) return false;
    return opts.every((o) => {
      const raw = String(o?.textHtml || o?.text || '');
      if (/<img|<table|<br/i.test(raw)) return false;
      const plain = raw.replace(/<[^>]+>/g, '').replace(/\$+/g, '').trim();
      return plain.length <= 36;
    });
  }

  optionLabel(idx: number, opt?: { key?: string }): string {
    return String(opt?.key ?? '').trim().toUpperCase() || String.fromCharCode(65 + idx);
  }

  private cleanAnswerText(value: any): string {
    if (value == null) return '';
    if (Array.isArray(value)) {
      return value
        .map((v) => this.cleanAnswerText(v))
        .filter(Boolean)
        .join(', ');
    }
    return String(value)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  formatUserAnswer(ans: any): string {
    if (ans?.isSkipped) return 'Not Answered';
    const cleaned = this.cleanAnswerText(ans?.answerRaw);
    return cleaned || 'Not Answered';
  }

  extractCorrectAnswer(ans: any): string {
    // 1. Prefer clean option labels (A/B/C/D) when options mark isCorrect
    const opts: any[] = Array.isArray(ans?.questionOptions)
      ? ans.questionOptions
      : Array.isArray(ans?.question?.questionOptions)
      ? ans.question.questionOptions
      : [];
    const correctLabels = opts
      .map((o, i) => {
        if (o?.isCorrect !== true) return null;
        const key = String(o?.key || '').trim().toUpperCase();
        return key || this.optionLabel(i);
      })
      .filter(Boolean);
    if (correctLabels.length) return correctLabels.join(', ');

    // 2. Check direct fields (handle empty arrays/strings, arrays, and strip HTML/<br>)
    for (const candidate of [
      ans?.correctAnswer,
      ans?.correctAnswerRaw,
      ans?.question?.correctAnswer,
      ans?.question?.correctAnswerRaw,
    ]) {
      const cleaned = this.cleanAnswerText(candidate);
      if (cleaned) return cleaned;
    }

    return '';
  }

  isCorrectOption(ans: any, opt: any, label: string): boolean {
    if (opt?.isCorrect === true) return true;
    const correctList = this.extractCorrectAnswer(ans)
      .split(/[;,]/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    return correctList.includes(label.toUpperCase());
  }

  isUserOption(ans: any, label: string): boolean {
    const userList = this.cleanAnswerText(ans?.answerRaw)
      .split(/[;,]/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    return userList.includes(label.toUpperCase());
  }

  optionClass(ans: any, opt: any, label: string): string {
    if (this.isCorrectOption(ans, opt, label)) return 'opt-row--ok';
    if (this.isUserOption(ans, label)) return 'opt-row--bad';
    return '';
  }

  statusKey(ans: any): 'correct' | 'wrong' | 'partial' | 'skipped' {
    if (ans?.isSkipped) return 'skipped';
    if (ans?.isCorrect === true) return 'correct';
    if (ans?.isCorrect === null) return 'partial';
    return 'wrong';
  }

  statusLabel(ans: any): string {
    if (ans?.isSkipped) return 'Skipped';
    if (ans?.isCorrect === true) return 'Correct';
    if (ans?.isCorrect === null) return 'Partial';
    return 'Wrong';
  }

  formatMarks(val: number | undefined | null): string {
    const n = Number(val ?? 0);
    return n > 0 ? `+${n}` : String(n);
  }

  formatQType(t: string): string {
    return (t || '').replace(/_/g, ' ').toUpperCase();
  }

  questionStemHtml(ans: any): string {
    return this.parser.withAttachedImages(ans, ans?.questionHtml || ans?.questionText || '');
  }

  trackByAnswer(index: number, ans: any): string | number {
    return ans?.questionId || ans?.questionNumber || index;
  }

  extractPassage(ans: any): string {
    return ans?.passageHtml || ans?.passageData?.passageHtml || ans?.passage?.passageHtml || ans?.question?.passageHtml || '';
  }

  extractSolution(ans: any): string {
    return ans?.solutionHtml || ans?.solutionText || ans?.solution || ans?.question?.solutionHtml || '';
  }

  formatTime(ms: number): string {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}m ${s % 60}s`;
  }

  goBack(): void {
    this.router.navigate(['/exam-result', this.examId], {
      state: { examCode: this.examCode, examName: this.examName },
    });
  }
}
