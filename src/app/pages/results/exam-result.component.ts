import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { PageLoaderComponent } from '../../shared/components/page-loader/page-loader.component';
import { sanitizeApiMessage, toUserErrorMessage } from '../../core/utils/error-message.util';

interface SubjectPerf {
  subjectName: string;
  totalScore: number;
  totalMarks: number;
  correct: number;
  wrong: number;
  positiveMarks: number;
  negativeMarks: number;
}

interface SectionStat {
  sectionId: string;
  sectionName: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  partialCount: number;
  skippedCount: number;
  answeredCount: number;
  obtainedMarks: number;
  totalMarks: number;
  timeTaken: number;
  accuracy: string;
}

type QuestionFilter = 'all' | 'correct' | 'wrong' | 'partial' | 'skipped';

@Component({
  selector: 'app-exam-result',
  standalone: true,
  imports: [CommonModule, PageLoaderComponent],
  template: `
    <div class="res-page">
      <!-- Loading -->
      <app-page-loader
        *ngIf="isLoading"
        [fullscreen]="true"
        message="Loading exam result..."
        subMessage="Calculating scores and section analytics"
      ></app-page-loader>

      <!-- Error -->
      <div *ngIf="!isLoading && errorMessage" class="res-state">
        <div class="res-state-icon res-state-icon--err">
          <i class="fa-regular fa-circle-xmark"></i>
        </div>
        <h2>Unable to load result</h2>
        <p>{{ errorMessage }}</p>
        <div class="res-state-actions">
          <button class="ui-btn ui-btn--primary" (click)="router.navigate(['/exams'])">
            <i class="fa-solid fa-arrow-left"></i> Back to Exams
          </button>
          <button class="ui-btn ui-btn--secondary" (click)="loadResult()">
            <i class="fa-solid fa-rotate-right"></i> Retry
          </button>
        </div>
      </div>

      <!-- Result Dashboard -->
      <ng-container *ngIf="!isLoading && !errorMessage && data">
        <!-- Hero Header -->
        <header class="res-hero">
          <div class="res-container">
            <div class="hero-top">
              <div class="hero-crumb">
                <button type="button" class="crumb-back" (click)="router.navigate(['/exams'])">
                  <i class="fa-solid fa-arrow-left"></i>
                  <span>Exams</span>
                </button>
                <span class="crumb-sep">/</span>
                <span class="crumb-exam">{{ examName }}</span>
                <span class="code-chip mono-code" *ngIf="examCode">{{ examCode }}</span>
              </div>

              <div class="hero-actions">
                <button class="ui-btn ui-btn--gold" (click)="openSolutions(0)">
                  <i class="fa-solid fa-book-open"></i>
                  <span>View Solutions</span>
                </button>
                <button class="ui-btn ui-btn--ghost" (click)="router.navigate(['/exams'])">
                  <i class="fa-solid fa-house"></i>
                  <span>Home</span>
                </button>
              </div>
            </div>

            <div class="hero-main">
              <h1 class="hero-title">Result Dashboard</h1>
              <div class="hero-meta tabular-nums">
                <span class="meta-item">
                  <span class="meta-label">Enrolment</span>
                  <strong class="mono-code">{{ data.admissionNo || session.userData?.admissionNo }}</strong>
                </span>
                <span class="meta-item" *ngIf="data.rank != null">
                  <span class="meta-label">Rank</span>
                  <strong>{{ data.rank }}<span class="meta-muted" *ngIf="data.totalStudents"> / {{ data.totalStudents }}</span></strong>
                </span>
                <span class="meta-item" *ngIf="data.percentile != null">
                  <span class="meta-label">Percentile</span>
                  <strong title="Percentage of scored students who earned your marks or less">{{ data.percentile | number:'1.2-2' }}</strong>
                </span>
                <span class="meta-item">
                  <span class="meta-label">Time Taken</span>
                  <strong>{{ formatDuration(data.timeTaken) }}</strong>
                </span>
              </div>
            </div>
          </div>
        </header>

        <main class="res-container res-main">
          <!-- KPI Strip -->
          <section class="kpi-grid">
            <div class="kpi-card">
              <div class="kpi-label">Total Score</div>
              <div class="kpi-value tabular-nums">
                <span class="kpi-num-primary">{{ obtainedMarks }}</span>
                <span class="kpi-denom">/ {{ totalMarks }}</span>
              </div>
              <div class="kpi-bar">
                <div class="kpi-bar-fill kpi-bar-fill--navy" [style.width.%]="clampPct(scorePercentNum)"></div>
              </div>
              <div class="kpi-foot tabular-nums">{{ scorePercent }}% overall score</div>
            </div>

            <div class="kpi-card">
              <div class="kpi-label">Accuracy</div>
              <div class="kpi-value tabular-nums">
                <span class="kpi-num-emerald">{{ accuracyPercent }}%</span>
              </div>
              <div class="kpi-bar">
                <div class="kpi-bar-fill kpi-bar-fill--emerald" [style.width.%]="clampPct(accuracyPercentNum)"></div>
              </div>
              <div class="kpi-foot tabular-nums">{{ stats.correct }} of {{ stats.answered }} attempted correct</div>
            </div>

            <div class="kpi-card">
              <div class="kpi-label">Correct / Wrong</div>
              <div class="kpi-value tabular-nums">
                <span class="kpi-num-emerald">{{ stats.correct }}</span>
                <span class="kpi-slash">/</span>
                <span class="kpi-num-rose">{{ stats.wrong }}</span>
              </div>
              <div class="kpi-bar kpi-bar--split">
                <div class="kpi-bar-fill kpi-bar-fill--emerald" [style.width.%]="pctOfTotal(stats.correct)"></div>
                <div class="kpi-bar-fill kpi-bar-fill--rose" [style.width.%]="pctOfTotal(stats.wrong)"></div>
              </div>
              <div class="kpi-foot tabular-nums">
                {{ stats.partial > 0 ? ('Partial: ' + stats.partial + ' · ') : '' }}{{ stats.answered }} answered total
              </div>
            </div>

            <div class="kpi-card">
              <div class="kpi-label">Unattempted</div>
              <div class="kpi-value tabular-nums">
                <span class="kpi-num-slate">{{ stats.skipped }}</span>
              </div>
              <div class="kpi-bar">
                <div class="kpi-bar-fill kpi-bar-fill--slate" [style.width.%]="pctOfTotal(stats.skipped)"></div>
              </div>
              <div class="kpi-foot tabular-nums">of {{ stats.total }} total questions</div>
            </div>
          </section>

          <!-- Row 1: Subject Report + Marks Donut -->
          <section class="panel-row">
            <div class="panel-card panel-card--wide">
              <div class="panel-head">
                <div>
                  <h2 class="panel-title">Subject Performance</h2>
                  <p class="panel-sub">Marks awarded and accuracy by subject</p>
                </div>
              </div>
              <div class="table-wrap">
                <table class="data-table tabular-nums">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Score</th>
                      <th class="text-center">Correct</th>
                      <th class="text-end">Positive</th>
                      <th class="text-center">Wrong</th>
                      <th class="text-end">Negative</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let sub of subjectPerf">
                      <td>
                        <div class="sub-cell">
                          <span class="sub-name">{{ sub.subjectName }}</span>
                          <div class="mini-bar">
                            <div class="mini-bar-fill" [style.width.%]="clampPct(sub.totalMarks ? (sub.totalScore / sub.totalMarks) * 100 : 0)"></div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span class="score-strong">{{ sub.totalScore.toFixed(1) }}</span>
                        <span class="score-denom"> / {{ sub.totalMarks.toFixed(1) }}</span>
                      </td>
                      <td class="text-center fw-semibold">{{ sub.correct }}</td>
                      <td class="text-end num-pos">+{{ sub.positiveMarks.toFixed(1) }}</td>
                      <td class="text-center fw-semibold">{{ sub.wrong }}</td>
                      <td class="text-end num-neg">-{{ sub.negativeMarks.toFixed(1) }}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr>
                      <td><strong>TOTAL</strong></td>
                      <td>
                        <strong class="score-total">{{ obtainedMarks.toFixed(1) }}</strong>
                        <span class="score-denom"> / {{ totalMarks.toFixed(1) }}</span>
                      </td>
                      <td class="text-center"><strong>{{ stats.correct }}</strong></td>
                      <td class="text-end num-pos"><strong>+{{ positiveMarksTotal }}</strong></td>
                      <td class="text-center"><strong>{{ stats.wrong }}</strong></td>
                      <td class="text-end num-neg"><strong>-{{ negativeMarksTotal }}</strong></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div class="panel-card panel-card--side">
              <div class="panel-head">
                <div>
                  <h2 class="panel-title">Marks Breakdown</h2>
                  <p class="panel-sub">Net score distribution</p>
                </div>
              </div>
              <div class="donut-box">
                <svg class="donut-svg" viewBox="0 0 42 42" role="img" aria-label="Marks breakdown donut chart">
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#eef2f6" stroke-width="4.2"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#059669" stroke-width="4.2"
                          [attr.stroke-dasharray]="marksPosDash" stroke-dashoffset="25"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#dc2626" stroke-width="4.2"
                          [attr.stroke-dasharray]="marksNegDash" [attr.stroke-dashoffset]="marksNegOffset"></circle>
                  <text x="21" y="20.4" text-anchor="middle" font-size="6.2" font-weight="700" fill="#0f172a">{{ obtainedMarks }}</text>
                  <text x="21" y="25.2" text-anchor="middle" font-size="2.6" font-weight="600" fill="#64748b">NET MARKS</text>
                </svg>

                <div class="legend-grid tabular-nums">
                  <div class="legend-item">
                    <span class="legend-dot legend-dot--emerald"></span>
                    <span class="legend-label">Positive</span>
                    <strong class="num-pos">+{{ positiveMarksTotal }}</strong>
                  </div>
                  <div class="legend-item">
                    <span class="legend-dot legend-dot--rose"></span>
                    <span class="legend-label">Negative</span>
                    <strong class="num-neg">-{{ negativeMarksTotal }}</strong>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- Row 2: Section-wise Performance + Questions Donut -->
          <section class="panel-row">
            <div class="panel-card panel-card--wide">
              <div class="panel-head">
                <div>
                  <h2 class="panel-title">Section-wise Performance</h2>
                  <p class="panel-sub">Question time excludes gaps between questions and submission delays.</p>
                </div>
              </div>
              <div class="table-wrap">
                <table class="data-table tabular-nums">
                  <thead>
                    <tr>
                      <th>Section</th>
                      <th>Score</th>
                      <th class="text-center">Correct</th>
                      <th class="text-center">Wrong</th>
                      <th class="text-center" *ngIf="hasAnyPartial">Partial</th>
                      <th class="text-center">Skipped</th>
                      <th class="text-center">Question time</th>
                      <th class="text-end">Accuracy</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let sec of sectionResults">
                      <td><span class="sub-name">{{ sec.sectionName }}</span></td>
                      <td>
                        <span class="score-strong">{{ sec.obtainedMarks }}</span>
                        <span class="score-denom"> / {{ sec.totalMarks }}</span>
                      </td>
                      <td class="text-center num-pos">{{ sec.correctCount }}</td>
                      <td class="text-center num-neg">{{ sec.wrongCount }}</td>
                      <td class="text-center num-amber" *ngIf="hasAnyPartial">{{ sec.partialCount }}</td>
                      <td class="text-center num-slate">{{ sec.skippedCount }}</td>
                      <td class="text-center">{{ formatDuration(sec.timeTaken) }}</td>
                      <td class="text-end">
                        <span class="acc-pill">{{ sec.accuracy }}%</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div class="panel-card panel-card--side">
              <div class="panel-head">
                <div>
                  <h2 class="panel-title">Questions Breakdown</h2>
                  <p class="panel-sub">Response status summary</p>
                </div>
              </div>
              <div class="donut-box">
                <svg class="donut-svg" viewBox="0 0 42 42" role="img" aria-label="Questions breakdown donut chart">
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#cbd5e1" stroke-width="4.2"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#059669" stroke-width="4.2"
                          [attr.stroke-dasharray]="donutCorrectDash" stroke-dashoffset="25"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#dc2626" stroke-width="4.2"
                          [attr.stroke-dasharray]="donutWrongDash" [attr.stroke-dashoffset]="donutWrongOffset"></circle>
                  <text x="21" y="20.4" text-anchor="middle" font-size="6.2" font-weight="700" fill="#0f172a">{{ stats.total }}</text>
                  <text x="21" y="25.2" text-anchor="middle" font-size="2.6" font-weight="600" fill="#64748b">QUESTIONS</text>
                </svg>

                <div class="legend-grid tabular-nums">
                  <div class="legend-item">
                    <span class="legend-dot legend-dot--emerald"></span>
                    <span class="legend-label">Correct</span>
                    <strong>{{ stats.correct }}</strong>
                  </div>
                  <div class="legend-item">
                    <span class="legend-dot legend-dot--rose"></span>
                    <span class="legend-label">Wrong</span>
                    <strong>{{ stats.wrong }}</strong>
                  </div>
                  <div class="legend-item">
                    <span class="legend-dot legend-dot--slate"></span>
                    <span class="legend-label">Skipped</span>
                    <strong>{{ stats.skipped }}</strong>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <!-- Question-wise Analysis -->
          <section class="panel-card">
            <div class="panel-head panel-head--wrap">
              <div>
                <h2 class="panel-title">Question-wise Analysis</h2>
                <p class="panel-sub">Click any question to review its full worked solution</p>
              </div>
              <button class="ui-btn ui-btn--primary" (click)="openSolutions(0)">
                <span>View All Solutions</span>
                <i class="fa-solid fa-arrow-right"></i>
              </button>
            </div>

            <!-- Filter Bar -->
            <div class="filter-bar">
              <button
                *ngFor="let f of qFilters"
                type="button"
                class="filter-chip"
                [class.active]="questionFilter === f.key"
                (click)="questionFilter = f.key"
              >
                <span>{{ f.label }}</span>
                <span class="chip-count tabular-nums">{{ countForFilter(f.key) }}</span>
              </button>
            </div>

            <div class="table-wrap">
              <table class="data-table tabular-nums">
                <thead>
                  <tr>
                    <th style="width: 68px;">Q#</th>
                    <th>Section</th>
                    <th>Type</th>
                    <th>Result</th>
                    <th>You Marked</th>
                    <th class="text-end">Time</th>
                    <th class="text-end">Marks</th>
                    <th class="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let row of filteredAnswerRows">
                    <td><span class="q-badge mono-code">{{ row.index + 1 }}</span></td>
                    <td><span class="sub-name">{{ getSectionName(row.ans.sectionId) }}</span></td>
                    <td><span class="type-tag">{{ formatQType(row.ans.questionType) }}</span></td>
                    <td>
                      <span class="status-pill" [ngClass]="'status-pill--' + getStatusKey(row.ans)">
                        <span class="status-dot"></span>
                        {{ statusLabel(row.ans) }}
                      </span>
                    </td>
                    <td class="mono-code fw-semibold">{{ row.ans.isSkipped ? '-' : (row.ans.answerRaw || '-') }}</td>
                    <td class="text-end num-slate">{{ formatTimeSec(row.ans.timeTaken) }}</td>
                    <td class="text-end">
                      <span
                        class="marks-val"
                        [class.num-pos]="(row.ans.marksAwarded ?? 0) > 0"
                        [class.num-neg]="(row.ans.marksAwarded ?? 0) < 0"
                        [class.num-slate]="(row.ans.marksAwarded ?? 0) === 0"
                      >
                        {{ (row.ans.marksAwarded ?? 0) > 0 ? '+' + row.ans.marksAwarded : (row.ans.marksAwarded ?? 0) }}
                      </span>
                    </td>
                    <td class="text-end">
                      <button class="row-btn" (click)="openSolutions(row.index)">
                        <i class="fa-regular fa-eye"></i>
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                  <tr *ngIf="filteredAnswerRows.length === 0">
                    <td colspan="8" class="text-center py-4 num-slate">
                      No questions match the selected filter.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </main>
      </ng-container>
    </div>
  `,
  styles: [`
    :host {
      display: block;
    }

    .res-page {
      min-height: 100vh;
      background-color: transparent;
      display: flex;
      flex-direction: column;
    }

    .res-container {
      width: 100%;
      max-width: 1320px;
      margin: 0 auto;
      padding: 0 24px;
    }

    /* ── Loading / Error ──────────────────────────────────────────────────── */
    .res-state {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 48px 20px;
      text-align: center;
    }

    .res-state-text {
      margin-top: 12px;
      font-size: 14px;
      color: #64748b;
    }

    .res-state-icon {
      width: 56px;
      height: 56px;
      border-radius: 14px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      margin-bottom: 14px;
    }

    .res-state-icon--err {
      background-color: #fef2f2;
      color: #dc2626;
    }

    .res-state h2 {
      font-size: 18px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 6px;
    }

    .res-state p {
      font-size: 13.5px;
      color: #64748b;
      margin: 0 0 18px;
    }

    .res-state-actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      justify-content: center;
    }

    /* ── Hero Header ──────────────────────────────────────────────────────── */
    .res-hero {
      background: linear-gradient(90deg, #0b1736 0%, #152a62 60%, #1e3a8a 100%);
      color: #ffffff;
      padding: 22px 0 28px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }

    .hero-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 18px;
    }

    .hero-crumb {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: #a9b5dc;
    }

    .crumb-back {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 0;
      background: rgba(255, 255, 255, 0.08);
      color: #e2e8f0;
      font-size: 12.5px;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 6px;
      cursor: pointer;
    }

    .crumb-back:hover {
      background: rgba(255, 255, 255, 0.16);
      color: #ffffff;
    }

    .crumb-sep {
      opacity: 0.45;
    }

    .crumb-exam {
      color: #dbe2f6;
      font-weight: 500;
    }

    .code-chip {
      font-size: 11px;
      font-weight: 600;
      background-color: rgba(255, 255, 255, 0.1);
      color: #f5c400;
      padding: 2px 7px;
      border-radius: 4px;
    }

    .hero-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .hero-title {
      font-size: clamp(1.5rem, 2.4vw, 2rem);
      font-weight: 700;
      letter-spacing: -0.025em;
      margin: 0 0 12px;
      color: #ffffff;
    }

    .hero-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 20px 28px;
    }

    .meta-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 14px;
      color: #ffffff;
    }

    .meta-label {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #8f9bc4;
    }

    .meta-muted {
      font-weight: 500;
      color: #a9b5dc;
    }

    /* ── Buttons ──────────────────────────────────────────────────────────── */
    .ui-btn {
      height: 38px;
      padding: 0 18px;
      border-radius: 9999px;
      border: 1px solid transparent;
      font-size: 12.5px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      cursor: pointer;
      white-space: nowrap;
      transition: filter 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }

    .ui-btn--gold {
      background-color: #e5b94e;
      color: #0b1736;
      font-weight: 700;
    }
    .ui-btn--gold:hover { background-color: #d8aa3e; }

    .ui-btn--ghost {
      background-color: rgba(255, 255, 255, 0.08);
      border-color: rgba(255, 255, 255, 0.22);
      color: #f1f5f9;
    }
    .ui-btn--ghost:hover {
      background-color: rgba(255, 255, 255, 0.16);
      color: #ffffff;
    }

    .ui-btn--primary {
      background: linear-gradient(90deg, #0b1736 0%, #152a62 55%, #1e3a8a 100%);
      border-color: transparent;
      color: #ffffff;
      box-shadow: 0 8px 20px -8px rgba(11, 23, 54, 0.35);
    }
    .ui-btn--primary:hover { filter: brightness(1.08); }

    .ui-btn--secondary {
      background-color: #ffffff;
      border-color: #e2e8f0;
      color: #0b1736;
    }
    .ui-btn--secondary:hover { background-color: #f8fafc; border-color: #cbd5e1; }

    /* ── Main Layout ──────────────────────────────────────────────────────── */
    .res-main {
      padding-top: 24px;
      padding-bottom: 44px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    /* KPI Strip */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
    }

    .kpi-card {
      background: rgba(255, 255, 255, 0.9);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border: 1px solid rgba(255, 255, 255, 0.98);
      box-shadow: 0 10px 32px -14px rgba(11, 23, 54, 0.08);
      border-radius: 20px;
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .kpi-label {
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
    }

    .kpi-value {
      font-size: 28px;
      font-weight: 700;
      letter-spacing: -0.025em;
      line-height: 1.1;
    }

    .kpi-num-primary { color: #121734; }
    .kpi-num-emerald { color: #059669; }
    .kpi-num-rose { color: #dc2626; }
    .kpi-num-slate { color: #475569; }
    .kpi-slash { color: #cbd5e1; margin: 0 5px; font-weight: 500; }
    .kpi-denom { font-size: 15px; font-weight: 600; color: #94a3b8; margin-left: 2px; }

    .kpi-bar {
      height: 6px;
      border-radius: 999px;
      background-color: #eef2f6;
      overflow: hidden;
      display: flex;
    }

    .kpi-bar-fill {
      height: 100%;
    }
    .kpi-bar-fill--navy { background-color: #121734; }
    .kpi-bar-fill--emerald { background-color: #059669; }
    .kpi-bar-fill--rose { background-color: #dc2626; }
    .kpi-bar-fill--slate { background-color: #94a3b8; }

    .kpi-foot {
      font-size: 12px;
      color: #64748b;
    }

    /* Panel Cards */
    .panel-row {
      display: grid;
      grid-template-columns: minmax(0, 1.85fr) minmax(0, 1fr);
      gap: 16px;
      align-items: stretch;
    }

    .panel-card {
      background-color: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 18px 20px 14px;
      border-bottom: 1px solid #eef2f6;
    }

    .panel-head--wrap {
      flex-wrap: wrap;
    }

    .panel-title {
      font-size: 15.5px;
      font-weight: 700;
      letter-spacing: -0.015em;
      color: #0f172a;
      margin: 0;
    }

    .panel-sub {
      font-size: 12.5px;
      color: #64748b;
      margin: 2px 0 0;
    }

    /* Tables */
    .table-wrap {
      width: 100%;
      overflow-x: auto;
    }

    .data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13.5px;
      color: #1e293b;
    }

    .data-table thead th {
      background-color: #f8fafc;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
      padding: 11px 16px;
      border-bottom: 1px solid #e2e8f0;
      white-space: nowrap;
    }

    .data-table tbody td {
      padding: 13px 16px;
      border-bottom: 1px solid #f1f5f9;
      vertical-align: middle;
      white-space: nowrap;
    }

    .data-table tbody tr:last-child td {
      border-bottom: 0;
    }

    .data-table tbody tr:hover {
      background-color: #f8fafc;
    }

    .data-table tfoot td {
      background-color: #f8fafc;
      border-top: 1.5px solid #e2e8f0;
      padding: 13px 16px;
      font-size: 13.5px;
      white-space: nowrap;
    }

    .sub-cell {
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 120px;
    }

    .sub-name {
      font-weight: 600;
      color: #0f172a;
    }

    .mini-bar {
      height: 4px;
      width: 100%;
      max-width: 120px;
      border-radius: 999px;
      background-color: #e2e8f0;
      overflow: hidden;
    }

    .mini-bar-fill {
      height: 100%;
      background-color: #121734;
    }

    .score-strong,
    .score-total {
      font-weight: 700;
      color: #0f172a;
    }

    .score-denom {
      font-size: 12px;
      color: #64748b;
    }

    .num-pos { color: #059669; font-weight: 600; }
    .num-neg { color: #dc2626; font-weight: 600; }
    .num-amber { color: #d97706; font-weight: 600; }
    .num-slate { color: #64748b; }

    .acc-pill {
      display: inline-block;
      font-size: 12px;
      font-weight: 700;
      background-color: #f1f5f9;
      color: #1e293b;
      padding: 3px 9px;
      border-radius: 999px;
    }

    /* Donuts */
    .donut-box {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 18px 20px 22px;
      gap: 18px;
    }

    .donut-svg {
      width: 152px;
      height: 152px;
    }

    .legend-grid {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px 18px;
      width: 100%;
    }

    .legend-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
    }

    .legend-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
    }
    .legend-dot--emerald { background-color: #059669; }
    .legend-dot--rose { background-color: #dc2626; }
    .legend-dot--slate { background-color: #94a3b8; }

    .legend-label {
      color: #64748b;
    }

    /* Filter chips */
    .filter-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 12px 20px;
      border-bottom: 1px solid #eef2f6;
      background-color: #fafbfc;
    }

    .filter-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid #e2e8f0;
      background-color: #ffffff;
      color: #475569;
      font-size: 12.5px;
      font-weight: 600;
      padding: 5px 11px;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .filter-chip:hover {
      border-color: #94a3b8;
      color: #0f172a;
    }

    .filter-chip.active {
      background-color: #121734;
      border-color: #121734;
      color: #ffffff;
    }

    .chip-count {
      font-size: 11px;
      font-weight: 700;
      opacity: 0.78;
    }

    .q-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 30px;
      height: 24px;
      padding: 0 7px;
      border-radius: 5px;
      background-color: #f1f5f9;
      color: #1e293b;
      font-size: 12px;
      font-weight: 700;
    }

    .type-tag {
      font-size: 11px;
      font-weight: 600;
      color: #475569;
      background-color: #f8fafc;
      border: 1px solid #e2e8f0;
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

    .status-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }

    .status-pill--correct { background-color: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    .status-pill--correct .status-dot { background-color: #059669; }
    .status-pill--wrong { background-color: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
    .status-pill--wrong .status-dot { background-color: #dc2626; }
    .status-pill--partial { background-color: #fffbeb; color: #b45309; border: 1px solid #fde68a; }
    .status-pill--partial .status-dot { background-color: #d97706; }
    .status-pill--skipped { background-color: #f1f5f9; color: #475569; border: 1px solid #e2e8f0; }
    .status-pill--skipped .status-dot { background-color: #64748b; }

    .marks-val {
      font-weight: 700;
    }

    .row-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 30px;
      padding: 0 11px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background-color: #ffffff;
      color: #1e293b;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .row-btn:hover {
      background-color: #121734;
      border-color: #121734;
      color: #ffffff;
    }

    /* ── Responsive ───────────────────────────────────────────────────────── */
    @media (max-width: 1099.98px) {
      .panel-row {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 767.98px) {
      .res-container {
        padding: 0 14px;
      }

      .res-hero {
        padding: 16px 0 20px;
      }

      .kpi-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }

      .kpi-card {
        padding: 14px;
      }

      .kpi-value {
        font-size: 22px;
      }

      .hero-meta {
        gap: 14px 20px;
      }
    }
  `],
})
export class ExamResultComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);
  private readonly api = inject(ApiService);
  readonly session = inject(SessionService);

  examId = '';
  examCode = '';
  examName = 'Exam Result';
  data: any = null;
  sectionResults: SectionStat[] = [];
  subjectPerf: SubjectPerf[] = [];
  sectionNameMap = new Map<string, string>();
  isLoading = false;
  errorMessage = '';

  questionFilter: QuestionFilter = 'all';
  readonly qFilters: Array<{ key: QuestionFilter; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'correct', label: 'Correct' },
    { key: 'wrong', label: 'Wrong' },
    { key: 'partial', label: 'Partial' },
    { key: 'skipped', label: 'Skipped' },
  ];

  ngOnInit(): void {
    this.examId = this.route.snapshot.paramMap.get('examId') || '';
    const state = history.state || {};
    this.examCode = state.examCode || '';
    this.examName = state.examName || 'Exam Result';
    this.loadResult();
  }

  async loadResult(): Promise<void> {
    const user = this.session.userData;
    if (!user || !this.examId) return;
    this.isLoading = true;
    this.errorMessage = '';

    try {
      const res = await this.api.getExamResultWithQuestions(
        user.tenantId || '',
        this.examId,
        user.admissionNo || ''
      );
      if (res?.status === true && res.data) {
        this.data = res.data;
        this.examName = this.data.examName || this.data.exam?.examName || this.examName;
        this.examCode = this.data.examCode || this.data.exam?.examCode || this.examCode;
        this.computeSections();
      } else {
        const msg = String(res?.message || '');
        if (this.handleKnownFailure(msg)) return;
        this.errorMessage = sanitizeApiMessage(msg, 'Unable to load your result right now. Please try again.');
      }
    } catch (err: any) {
      const msg = String(err?.error?.message || '');
      if (this.handleKnownFailure(msg)) return;
      this.errorMessage = toUserErrorMessage(err, 'Unable to load your result right now. Please try again.');
    } finally {
      this.isLoading = false;
    }
  }

  private handleKnownFailure(message: string): boolean {
    const lower = message.toLowerCase();
    if (lower.includes('not visible yet')) {
      this.errorMessage = 'Results for this exam have not been published yet. Please check back later.';
      return true;
    }
    if (lower.includes('result not found')) {
      this.router.navigate(['/absent-exam-questions', this.examId], {
        replaceUrl: true,
        state: { examId: this.examId, examCode: this.examCode, examName: this.examName },
      });
      return true;
    }
    return false;
  }

  get answers(): any[] {
    return Array.isArray(this.data?.answers) ? this.data.answers : [];
  }

  get filteredAnswerRows(): Array<{ index: number; ans: any }> {
    return this.answers
      .map((ans, index) => ({ index, ans }))
      .filter(({ ans }) => {
        if (this.questionFilter === 'correct') return !ans.isSkipped && ans.isCorrect === true;
        if (this.questionFilter === 'wrong') return !ans.isSkipped && ans.isCorrect === false;
        if (this.questionFilter === 'partial') return !ans.isSkipped && ans.isCorrect === null;
        if (this.questionFilter === 'skipped') return !!ans.isSkipped;
        return true;
      });
  }

  countForFilter(key: QuestionFilter): number {
    if (key === 'all') return this.answers.length;
    if (key === 'correct') return this.stats.correct;
    if (key === 'wrong') return this.stats.wrong;
    if (key === 'partial') return this.stats.partial;
    return this.stats.skipped;
  }

  private computeSections(): void {
    const metaMap = new Map<string, any>();
    this.sectionNameMap.clear();
    for (const s of this.data?.sectionResults || []) {
      const name = s?.subjectId?.subjectName || s?.sectionName || s?.sectionId || 'General';
      if (s?.sectionId) {
        metaMap.set(String(s.sectionId), s);
        this.sectionNameMap.set(String(s.sectionId), String(name));
      }
      if (s?.subjectId?._id) {
        metaMap.set(String(s.subjectId._id), s);
        this.sectionNameMap.set(String(s.subjectId._id), String(name));
      }
      if (typeof s?.subjectId === 'string') {
        metaMap.set(s.subjectId, s);
        this.sectionNameMap.set(s.subjectId, String(name));
      }
    }

    const grouped = new Map<string, any[]>();
    for (const a of this.answers) {
      const sid = String(a?.sectionId || 'General');
      if (!grouped.has(sid)) grouped.set(sid, []);
      grouped.get(sid)!.push(a);
    }

    const list: SectionStat[] = [];
    const perfList: SubjectPerf[] = [];

    for (const [sid, listAns] of grouped.entries()) {
      let correct = 0, wrong = 0, partial = 0, skipped = 0, answered = 0;
      let obtained = 0, totalM = 0, posMarks = 0, negMarks = 0, timeMs = 0;

      for (const a of listAns) {
        totalM += Number(a?.positiveMarks || 0);
        timeMs += Number(a?.timeTaken || 0);
        if (a?.isSkipped) {
          skipped++;
        } else {
          answered++;
          if (a?.isCorrect === null) partial++;
          else if (a?.isCorrect === true) correct++;
          else wrong++;
          const m = Number(a?.marksAwarded || 0);
          obtained += m;
          if (m > 0) posMarks += m;
          if (m < 0) negMarks += Math.abs(m);
        }
      }

      const meta = metaMap.get(sid);
      const name = meta?.subjectId?.subjectName || meta?.sectionName || sid || 'General';
      const acc = answered > 0 ? ((correct / answered) * 100).toFixed(1) : '0.0';

      list.push({
        sectionId: sid,
        sectionName: name,
        totalQuestions: listAns.length,
        correctCount: correct,
        wrongCount: wrong,
        partialCount: partial,
        skippedCount: skipped,
        answeredCount: answered,
        obtainedMarks: Number(obtained.toFixed(1)),
        totalMarks: Number(totalM.toFixed(1)),
        timeTaken: timeMs,
        accuracy: acc,
      });

      perfList.push({
        subjectName: name,
        totalScore: obtained,
        totalMarks: totalM,
        correct,
        wrong,
        positiveMarks: posMarks,
        negativeMarks: negMarks,
      });
    }
    this.sectionResults = list;
    this.subjectPerf = perfList;
  }

  getSectionName(sectionId: string): string {
    return this.sectionNameMap.get(String(sectionId || '')) || sectionId || 'General';
  }

  get stats() {
    let total = 0, correct = 0, wrong = 0, partial = 0, skipped = 0, answered = 0;
    for (const s of this.sectionResults) {
      total += s.totalQuestions;
      correct += s.correctCount;
      wrong += s.wrongCount;
      partial += s.partialCount;
      skipped += s.skippedCount;
      answered += s.answeredCount;
    }
    return { total, correct, wrong, partial, skipped, answered };
  }

  get hasAnyPartial(): boolean {
    return this.stats.partial > 0;
  }

  get obtainedMarks(): number {
    return Number((this.data?.obtainedMarks ?? 0).toFixed(2));
  }

  get totalMarks(): number {
    return Number((this.data?.totalMarks ?? 0).toFixed(2));
  }

  get scorePercentNum(): number {
    return this.totalMarks ? (this.obtainedMarks / this.totalMarks) * 100 : 0;
  }

  get scorePercent(): string {
    return this.scorePercentNum.toFixed(1);
  }

  get accuracyPercentNum(): number {
    return this.stats.answered ? (this.stats.correct / this.stats.answered) * 100 : 0;
  }

  get accuracyPercent(): string {
    return this.accuracyPercentNum.toFixed(1);
  }

  clampPct(val: number): number {
    return Math.max(0, Math.min(100, val));
  }

  pctOfTotal(count: number): number {
    return this.stats.total ? (count / this.stats.total) * 100 : 0;
  }

  get positiveMarksTotal(): string {
    return this.subjectPerf.reduce((s, p) => s + p.positiveMarks, 0).toFixed(1);
  }

  get negativeMarksTotal(): string {
    return this.subjectPerf.reduce((s, p) => s + p.negativeMarks, 0).toFixed(1);
  }

  get marksPosDash(): string {
    const pos = Number(this.positiveMarksTotal);
    const neg = Number(this.negativeMarksTotal);
    const sum = pos + neg || 1;
    const pct = (pos / sum) * 100;
    return `${pct} ${100 - pct}`;
  }

  get marksNegDash(): string {
    const pos = Number(this.positiveMarksTotal);
    const neg = Number(this.negativeMarksTotal);
    const sum = pos + neg || 1;
    const pct = (neg / sum) * 100;
    return `${pct} ${100 - pct}`;
  }

  get marksNegOffset(): number {
    const pos = Number(this.positiveMarksTotal);
    const neg = Number(this.negativeMarksTotal);
    const sum = pos + neg || 1;
    const pct = (pos / sum) * 100;
    return 100 - pct + 25;
  }

  get donutCorrectDash(): string {
    const t = this.stats.total || 1;
    const pct = (this.stats.correct / t) * 100;
    return `${pct} ${100 - pct}`;
  }

  get donutWrongDash(): string {
    const t = this.stats.total || 1;
    const pct = (this.stats.wrong / t) * 100;
    return `${pct} ${100 - pct}`;
  }

  get donutWrongOffset(): number {
    const t = this.stats.total || 1;
    const cPct = (this.stats.correct / t) * 100;
    return 100 - cPct + 25;
  }

  getStatusKey(ans: any): 'correct' | 'wrong' | 'partial' | 'skipped' {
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

  formatQType(t: string): string {
    return (t || '').replace(/_/g, ' ').toUpperCase();
  }

  formatDuration(ms: number | undefined): string {
    if (!ms || ms <= 0) return '0m 0s';
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}m ${secs}s`;
  }

  formatTimeSec(ms: number | undefined): string {
    if (!ms || ms <= 0) return '0s';
    return `${Math.floor(ms / 1000)}s`;
  }

  openSolutions(index: number): void {
    this.router.navigate(['/exam-question-review', this.examId], {
      state: {
        resultData: this.data,
        examCode: this.examCode,
        examName: this.examName,
        scrollToIndex: index,
      },
    });
  }
}
