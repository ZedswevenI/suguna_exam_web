import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ShellStateService } from '../../shared/components/app-shell/shell-state.service';
import { LatexHtmlComponent } from '../../shared/components/latex-html/latex-html.component';
import { PageLoaderComponent } from '../../shared/components/page-loader/page-loader.component';
import { ApiService } from '../../core/services/api.service';
import { ExamParserService } from '../../core/services/exam-parser.service';
import { toUserErrorMessage, sanitizeApiMessage } from '../../core/utils/error-message.util';

interface ResponseSection {
  sectionId: string;
  sectionName: string;
  subjectName: string;
  sortOrder: number;
}

@Component({
  selector: 'app-exam-responses',
  standalone: true,
  imports: [CommonModule, LatexHtmlComponent, PageLoaderComponent],
  template: `
      <div class="resp-head">
        <div>
          <div class="resp-kicker mono-code" *ngIf="examCode">{{ examCode }}</div>
          <h2 class="resp-title">{{ examName }}</h2>
          <p class="resp-sub" *ngIf="completedAt">
            Original paper order · Submitted on {{ completedAt | date:'dd MMM yyyy, hh:mm a' }}
          </p>
        </div>
        <div class="resp-head-actions">
          <button
            *ngIf="isResultVisible"
            type="button"
            class="act-btn act-btn--primary"
            (click)="openResult()"
          >
            <i class="fa-solid fa-chart-column"></i>
            <span>View Result &amp; Analysis</span>
          </button>
          <button type="button" class="act-btn act-btn--secondary" (click)="router.navigate(['/exams'])">
            <i class="fa-solid fa-arrow-left"></i>
            <span>Back to Exams</span>
          </button>
        </div>
      </div>

      <app-page-loader *ngIf="isLoading" message="Loading your submitted responses..."></app-page-loader>

      <div *ngIf="!isLoading && errorMessage" class="err-banner" role="alert">
        <i class="fa-solid fa-circle-exclamation"></i>
        <span>{{ errorMessage }}</span>
      </div>

      <ng-container *ngIf="!isLoading && !errorMessage && responses.length">
        <!-- Publication status banner -->
        <div *ngIf="!isResultVisible" class="info-banner">
          <i class="fa-solid fa-clock"></i>
          <span>
            Your submission is recorded. Below are the answers you submitted. Marks, correct answers, and analysis will appear once results are published.
          </span>
        </div>

        <div *ngIf="isResultVisible" class="pub-banner">
          <i class="fa-solid fa-circle-check"></i>
          <span>Results for this exam have been published!</span>
          <button type="button" class="pub-link" (click)="openResult()">
            View Result &amp; Analysis <i class="fa-solid fa-arrow-right ms-1"></i>
          </button>
        </div>

        <!-- Summary Strip -->
        <div class="sum-grid tabular-nums">
          <div class="sum-card">
            <span class="sum-label">Total Questions</span>
            <strong class="sum-val">{{ totalQuestions }}</strong>
          </div>
          <div class="sum-card">
            <span class="sum-label">Answered</span>
            <strong class="sum-val c-navy">{{ answeredCount }}</strong>
          </div>
          <div class="sum-card">
            <span class="sum-label">Skipped</span>
            <strong class="sum-val c-muted">{{ skippedCount }}</strong>
          </div>
        </div>

        <!-- Section Filter Tabs -->
        <div class="sec-tabs" *ngIf="sections.length > 1">
          <button
            type="button"
            class="sec-tab"
            [class.active]="selectedSectionId === 'ALL'"
            (click)="selectedSectionId = 'ALL'"
          >
            <span>All Sections</span>
            <span class="tab-count tabular-nums">{{ responses.length }}</span>
          </button>
          <button
            *ngFor="let sec of sections"
            type="button"
            class="sec-tab"
            [class.active]="selectedSectionId === sec.sectionId"
            (click)="selectedSectionId = sec.sectionId"
          >
            <span>{{ sec.sectionName }}</span>
            <span class="tab-count tabular-nums">{{ countInSection(sec.sectionId) }}</span>
          </button>
        </div>

        <!-- Responses List -->
        <div class="q-list">
          <article
            class="q-card"
            *ngFor="let q of filteredResponses; let qi = index; trackBy: trackByQuestion"
          >
            <div class="q-head">
              <div class="q-head-left">
                <span class="q-num mono-code">Q{{ q._num }}</span>
                <span class="chip chip--sec">{{ sectionName(q.sectionId) }}</span>
                <span class="chip chip--muted">{{ formatQType(q.questionType) }}</span>
              </div>
              <span class="resp-badge" [class.resp-badge--ans]="!q.isSkipped" [class.resp-badge--skip]="q.isSkipped">
                {{ q.isSkipped ? 'Skipped' : 'Answered' }}
              </span>
            </div>

            <div class="q-body">
              <div *ngIf="q._passageHtml" class="passage-box">
                <div class="box-kicker">
                  <i class="fa-regular fa-newspaper"></i>
                  <span>{{ q.passageData?.title || 'PASSAGE' }}</span>
                </div>
                <app-latex-html [html]="q._passageHtml" [fontSize]="14"></app-latex-html>
              </div>

              <app-latex-html [html]="q._stemHtml" [fontSize]="15"></app-latex-html>

              <!-- Options (Single / Multi / True-False) -->
              <div class="opt-list" *ngIf="q.questionOptions?.length">
                <div
                  *ngFor="let opt of q.questionOptions; let oi = index"
                  class="opt-row"
                  [class.opt-row--selected]="isOptionSelected(q, opt, oi)"
                >
                  <span class="opt-key mono-code">{{ optionBadge(opt, oi) }}</span>
                  <div class="opt-content">
                    <app-latex-html [html]="opt.textHtml || ''" [fontSize]="14"></app-latex-html>
                  </div>
                  <span *ngIf="isOptionSelected(q, opt, oi)" class="your-pill">Your Answer</span>
                </div>
              </div>

              <!-- Matrix Table -->
              <div *ngIf="q._matchRows?.length" class="table-responsive">
                <table class="table table-bordered table-sm align-middle mb-0">
                  <thead class="table-light">
                    <tr>
                      <th>Column I</th>
                      <th>Column II</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let row of q._matchRows">
                      <td>
                        <div class="d-flex gap-2" *ngIf="row.left">
                          <strong>{{ row.left.key || '' }}.</strong>
                          <app-latex-html [html]="row.left.textHtml || row.left.text || ''" [fontSize]="13.5"></app-latex-html>
                        </div>
                      </td>
                      <td>
                        <div class="d-flex gap-2" *ngIf="row.right">
                          <strong>{{ row.right.key || '' }}.</strong>
                          <app-latex-html [html]="row.right.textHtml || row.right.text || ''" [fontSize]="13.5"></app-latex-html>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <!-- Recorded Response Summary Box -->
              <div class="ans-summary" [class.ans-summary--skip]="q.isSkipped">
                <span class="ans-label">Your Response:</span>
                <span class="ans-value mono-code" *ngIf="!q.isSkipped">{{ formatAnswerDisplay(q) }}</span>
                <span class="ans-skip" *ngIf="q.isSkipped">Not answered (Skipped)</span>
              </div>
            </div>
          </article>
        </div>
      </ng-container>
  `,
  styles: [`
    .resp-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 18px; }
    .resp-kicker { font-size: 11px; font-weight: 700; color: #64748b; margin-bottom: 2px; }
    .resp-title { font-family: var(--font-display); font-size: 22px; font-weight: 700; color: #0b1736; margin: 0; letter-spacing: -0.02em; }
    .resp-sub { font-size: 13px; color: #64748b; margin: 3px 0 0; }
    .resp-head-actions { display: flex; flex-wrap: wrap; gap: 8px; }

    .act-btn { height: 38px; padding: 0 16px; border-radius: 9999px; font-size: 12.5px; font-weight: 600; display: inline-flex; align-items: center; gap: 7px; cursor: pointer; border: 1px solid transparent; transition: all 0.15s ease; }
    .act-btn--primary { background: linear-gradient(90deg, #0b1736 0%, #152a62 55%, #1e3a8a 100%); color: #fff; box-shadow: 0 8px 20px -8px rgba(11, 23, 54, 0.35); }
    .act-btn--primary:hover { filter: brightness(1.08); }
    .act-btn--secondary { background: rgba(255, 255, 255, 0.92); border-color: #e2e8f0; color: #0b1736; }
    .act-btn--secondary:hover { background: #ffffff; border-color: #cbd5e1; }

    .err-banner { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 9px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 13px; }
    .info-banner { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-radius: 10px; background: #eef2ff; border: 1px solid #c7d2fe; color: #1e293b; font-size: 13px; margin-bottom: 16px; }
    .info-banner i { color: #1e1d72; flex-shrink: 0; }
    .pub-banner { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 12px 16px; border-radius: 10px; background: #dcfce7; border: 1px solid #86efac; color: #166534; font-size: 13px; font-weight: 600; margin-bottom: 16px; }
    .pub-link { margin-left: auto; border: 0; background: #166534; color: #fff; font-size: 12.5px; font-weight: 600; padding: 6px 12px; border-radius: 7px; cursor: pointer; }

    .sum-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
    .sum-card { background: rgba(255, 255, 255, 0.9); backdrop-filter: blur(18px); border: 1px solid rgba(255, 255, 255, 0.95); box-shadow: 0 10px 32px -14px rgba(11, 23, 54, 0.08); border-radius: 18px; padding: 16px 20px; display: flex; flex-direction: column; gap: 2px; }
    .sum-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; }
    .sum-val { font-size: 22px; font-weight: 700; color: #0b1736; }
    .c-navy { color: #0b1736; }
    .c-muted { color: #64748b; }

    .sec-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .sec-tab { display: inline-flex; align-items: center; gap: 7px; border: 1px solid transparent; background: #eef3fa; color: #475569; font-size: 12.5px; font-weight: 600; padding: 7px 15px; border-radius: 9999px; cursor: pointer; }
    .sec-tab.active { background: #0b1736; border-color: #0b1736; color: #fff; }
    .tab-count { font-size: 11px; font-weight: 700; opacity: 0.78; }

    .q-list { display: flex; flex-direction: column; gap: 14px; }
    .q-card { background: rgba(255, 255, 255, 0.92); backdrop-filter: blur(18px); border: 1px solid rgba(255, 255, 255, 0.98); box-shadow: 0 10px 32px -14px rgba(11, 23, 54, 0.08); border-radius: 20px; overflow: hidden; }
    .q-head { padding: 10px 18px; border-bottom: 1px solid #eef2f6; background: #fafbfc; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
    .q-head-left { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .q-num { font-size: 12.5px; font-weight: 700; color: #fff; background: #121734; padding: 2px 9px; border-radius: 5px; }
    .chip { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 5px; }
    .chip--sec { background: #eef2ff; color: #1e1d72; border: 1px solid #c7d2fe; }
    .chip--muted { background: #f1f5f9; color: #475569; border: 1px solid #e2e8f0; }

    .resp-badge { font-size: 11.5px; font-weight: 700; padding: 3px 10px; border-radius: 999px; }
    .resp-badge--ans { background: #eef2ff; color: #121734; border: 1px solid #c7d2fe; }
    .resp-badge--skip { background: #f1f5f9; color: #64748b; border: 1px solid #cbd5e1; }

    .q-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 14px; }
    .passage-box { padding: 12px 14px; border-radius: 8px; background: #f8fafc; border-left: 3px solid #121734; }
    .box-kicker { display: inline-flex; align-items: center; gap: 6px; font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; color: #475569; margin-bottom: 6px; }

    .opt-list { display: flex; flex-direction: column; gap: 8px; }
    .opt-row { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; }
    .opt-row--selected { background: #eef2ff; border-color: #121734; box-shadow: 0 0 0 1px #121734; }
    .opt-key { min-width: 26px; height: 26px; padding: 0 6px; border-radius: 6px; background: #f1f5f9; color: #1e293b; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .opt-row--selected .opt-key { background: #121734; color: #fff; }
    .opt-content { flex: 1; min-width: 0; }
    .your-pill { font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #121734; color: #fff; white-space: nowrap; flex-shrink: 0; }

    .ans-summary { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 14px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0; font-size: 13px; }
    .ans-summary--skip { background: #fafbfc; border-style: dashed; }
    .ans-label { font-weight: 600; color: #475569; }
    .ans-value { font-weight: 700; color: #121734; }
    .ans-skip { font-weight: 600; color: #64748b; }

    @media (max-width: 639.98px) {
      .sum-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class ExamResponsesComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly parser = inject(ExamParserService);
  private readonly shell = inject(ShellStateService);

  examId = '';
  examCode = '';
  examName = 'My Responses';
  completedAt: number | null = null;
  totalQuestions = 0;
  answeredCount = 0;
  skippedCount = 0;
  isResultVisible = false;
  sections: ResponseSection[] = [];
  selectedSectionId = 'ALL';
  responses: any[] = [];
  isLoading = false;
  errorMessage = '';

  private sectionNameMap = new Map<string, string>();

  async ngOnInit(): Promise<void> {
    this.examId = this.route.snapshot.paramMap.get('examId') || '';
    const state = history.state || {};
    this.examCode = state.examCode || '';
    this.examName = state.examName || 'My Responses';
    this.shell.setTitle(this.examName);
    if (!this.examId) {
      this.errorMessage = 'Invalid exam link.';
      return;
    }
    this.isLoading = true;
    try {
      const res = await this.api.getMyExamResponses(this.examId);
      if (res?.status === true && res.data) {
        const d = res.data;
        this.examCode = d.examCode || this.examCode;
        this.examName = d.examName || this.examName;
        this.shell.setTitle(this.examName);
        this.completedAt = d.completedAt || null;
        this.totalQuestions = Number(d.totalQuestions || 0);
        this.answeredCount = Number(d.answeredCount || 0);
        this.skippedCount = Number(d.skippedCount || 0);
        this.isResultVisible = !!d.isResultVisible;
        this.sections = Array.isArray(d.sections) ? d.sections : [];
        this.sectionNameMap = new Map(this.sections.map((s) => [s.sectionId, s.sectionName]));
        this.responses = (Array.isArray(d.responses) ? d.responses : []).map((q: any, idx: number) => ({
          ...q,
          _num: idx + 1,
          _stemHtml: this.parser.withAttachedImages(q, q.questionHtml || ''),
          _passageHtml: q.passageData?.passageHtml || '',
          _matchRows: this.buildMatchRows(q),
        }));
      } else {
        this.errorMessage = sanitizeApiMessage(res?.message, 'Your submitted responses are not available right now. Please try again shortly.');
      }
    } catch (err: any) {
      this.errorMessage = toUserErrorMessage(
        err,
        'We could not load your submitted responses right now. Please refresh and try again.'
      );
    } finally {
      this.isLoading = false;
    }
  }

  private buildMatchRows(q: any): Array<{ left: any; right: any }> {
    const left = Array.isArray(q?.leftColumn) ? q.leftColumn : [];
    const right = Array.isArray(q?.rightColumn) ? q.rightColumn : [];
    const len = Math.max(left.length, right.length);
    return Array.from({ length: len }, (_, i) => ({ left: left[i] || null, right: right[i] || null }));
  }

  get filteredResponses(): any[] {
    if (this.selectedSectionId === 'ALL') return this.responses;
    return this.responses.filter((r) => r.sectionId === this.selectedSectionId);
  }

  countInSection(sectionId: string): number {
    return this.responses.filter((r) => r.sectionId === sectionId).length;
  }

  sectionName(sectionId: string): string {
    return this.sectionNameMap.get(sectionId) || sectionId || 'General';
  }

  formatQType(t: string): string {
    return String(t || '').replace(/_/g, ' ').toUpperCase();
  }

  optionKey(opt: any, idx: number): string {
    return String(opt?.key || String.fromCharCode(65 + idx)).trim().toUpperCase();
  }

  optionBadge(opt: any, idx: number): string {
    const key = this.optionKey(opt, idx);
    return key.length <= 2 ? key : String.fromCharCode(65 + idx);
  }

  isOptionSelected(q: any, opt: any, idx: number): boolean {
    if (q.isSkipped || !q.answerRaw) return false;
    const key = this.optionKey(opt, idx);
    const parts = String(q.answerRaw)
      .split(';')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    return parts.includes(key) || (q.questionType === 'true_false' && parts.includes(String.fromCharCode(65 + idx)));
  }

  formatAnswerDisplay(q: any): string {
    const raw = String(q.answerRaw || '').trim();
    if (!raw) return '';
    if (q.questionType === 'mcq_multi') return raw.split(';').filter(Boolean).join(', ');
    if (q.questionType === 'true_false') return raw.toUpperCase();
    if (q.questionType === 'matrix') return raw.split(';').filter(Boolean).join('  |  ');
    return raw;
  }

  trackByQuestion(_index: number, q: any): string {
    return q.questionId;
  }

  openResult(): void {
    this.router.navigate(['/exam-result', this.examId], {
      state: { examId: this.examId, examCode: this.examCode, examName: this.examName },
    });
  }
}
