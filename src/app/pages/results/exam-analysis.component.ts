import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { toUserErrorMessage, sanitizeApiMessage } from '../../core/utils/error-message.util';
import { PageLoaderComponent } from '../../shared/components/page-loader/page-loader.component';

interface AnalysisSubjectRow {
  subjectName: string;
  totalQuestions: number;
  totalScore: number;
  totalMarks: number;
  correct: number;
  wrong: number;
  skipped: number;
  positiveMarks: number;
  negativeMarks: number;
}

@Component({
  selector: 'app-exam-analysis',
  standalone: true,
  imports: [CommonModule, PageLoaderComponent],
  template: `
    <div class="an-page">
      <header class="an-hero">
        <div class="an-container">
          <div class="hero-top">
            <div class="hero-crumb">
              <button type="button" class="crumb-back" (click)="backToExams()">
                <i class="fa-solid fa-arrow-left"></i>
                <span>Exams</span>
              </button>
              <span class="crumb-sep">/</span>
              <span>{{ examName }}</span>
              <span class="code-chip mono-code" *ngIf="examCode">{{ examCode }}</span>
            </div>
            <button class="ui-btn ui-btn--ghost" (click)="backToExams()">
              <i class="fa-solid fa-house"></i>
              <span>Back to Home</span>
            </button>
          </div>
          <h1 class="hero-title">Exam Analysis</h1>
          <div class="hero-meta tabular-nums">
            <span class="meta-item">
              <span class="meta-label">Enrolment</span>
              <strong class="mono-code">{{ data?.admissionNo || session.userData?.admissionNo }}</strong>
            </span>
            <span class="meta-item" *ngIf="examCode">
              <span class="meta-label">Exam Code</span>
              <strong class="mono-code">{{ examCode }}</strong>
            </span>
          </div>
        </div>
      </header>

      <main class="an-container an-main">
        <app-page-loader *ngIf="isLoading" message="Loading analysis..." subMessage="Preparing subject-wise breakdown"></app-page-loader>

        <div *ngIf="!isLoading && errorMessage" class="state-card">
          <div class="state-icon state-icon--err"><i class="fa-solid fa-circle-exclamation"></i></div>
          <h2>Unable to load analysis</h2>
          <p>{{ errorMessage }}</p>
          <div class="state-actions">
            <button class="ui-btn ui-btn--primary" (click)="backToExams()">Back to Exams</button>
            <button class="ui-btn ui-btn--secondary" (click)="loadAnalysis()">Retry</button>
          </div>
        </div>

        <div *ngIf="!isLoading && !errorMessage && data && !hasData" class="state-card">
          <div class="state-icon"><i class="fa-regular fa-hourglass-half"></i></div>
          <h2>Your result is being processed</h2>
          <p>Check back shortly to view your subject-wise breakdown.</p>
          <button class="ui-btn ui-btn--primary" (click)="backToExams()">Back to Exams</button>
        </div>

        <ng-container *ngIf="!isLoading && !errorMessage && data && hasData">
          <!-- KPI Strip -->
          <section class="kpi-grid">
            <div class="kpi-card">
              <span class="kpi-label">Total Score</span>
              <div class="kpi-value tabular-nums">
                <span class="c-navy">{{ totalScore.toFixed(1) }}</span>
                <span class="kpi-denom">/ {{ totalMarks.toFixed(1) }}</span>
              </div>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Correct</span>
              <div class="kpi-value tabular-nums c-emerald">{{ totalCorrect }}</div>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Wrong</span>
              <div class="kpi-value tabular-nums c-rose">{{ totalWrong }}</div>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Skipped</span>
              <div class="kpi-value tabular-nums c-slate">{{ totalSkipped }}</div>
            </div>
          </section>

          <!-- Subject Performance Table -->
          <section class="panel-card">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Subject Performance</h2>
                <p class="panel-sub">Detailed marks breakdown across all subjects</p>
              </div>
            </div>
            <div class="table-wrap">
              <table class="data-table tabular-nums">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Your Score</th>
                    <th class="text-center">Correct</th>
                    <th class="text-end">Positive</th>
                    <th class="text-center">Wrong</th>
                    <th class="text-end">Negative</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let sub of subjects">
                    <td><strong>{{ sub.subjectName }}</strong></td>
                    <td>
                      <strong class="c-navy">{{ sub.totalScore.toFixed(1) }}</strong>
                      <span class="score-denom"> / {{ sub.totalMarks.toFixed(1) }}</span>
                    </td>
                    <td class="text-center c-emerald fw-semibold">{{ sub.correct }}</td>
                    <td class="text-end c-emerald fw-semibold">+{{ sub.positiveMarks.toFixed(1) }}</td>
                    <td class="text-center c-rose fw-semibold">{{ sub.wrong }}</td>
                    <td class="text-end c-rose fw-semibold">-{{ sub.negativeMarks.toFixed(1) }}</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td><strong>TOTAL</strong></td>
                    <td>
                      <strong class="c-navy">{{ totalScore.toFixed(1) }}</strong>
                      <span class="score-denom"> / {{ totalMarks.toFixed(1) }}</span>
                    </td>
                    <td class="text-center"><strong>{{ totalCorrect }}</strong></td>
                    <td class="text-end c-emerald"><strong>+{{ totalPositiveMarks.toFixed(1) }}</strong></td>
                    <td class="text-center"><strong>{{ totalWrong }}</strong></td>
                    <td class="text-end c-rose"><strong>-{{ totalNegativeMarks.toFixed(1) }}</strong></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          <!-- Performance Breakdown -->
          <section class="panel-card">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Performance Breakdown</h2>
                <p class="panel-sub">Overall and section-by-section response distribution</p>
              </div>
            </div>
            <div class="breakdown-grid">
              <div class="donut-box">
                <svg class="donut-svg" viewBox="0 0 42 42" role="img" aria-label="Overall response breakdown">
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#cbd5e1" stroke-width="4.2"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#059669" stroke-width="4.2"
                          [attr.stroke-dasharray]="donutCorrectDash" stroke-dashoffset="25"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#dc2626" stroke-width="4.2"
                          [attr.stroke-dasharray]="donutWrongDash" [attr.stroke-dashoffset]="donutWrongOffset"></circle>
                  <text x="21" y="20.4" text-anchor="middle" font-size="6.4" font-weight="700" fill="#0f172a">{{ overallPct }}%</text>
                  <text x="21" y="25.2" text-anchor="middle" font-size="2.6" font-weight="600" fill="#64748b">CORRECT</text>
                </svg>
                <div class="legend-row tabular-nums">
                  <span><i class="dot dot--emerald"></i>Correct ({{ totalCorrect }})</span>
                  <span><i class="dot dot--rose"></i>Wrong ({{ totalWrong }})</span>
                  <span><i class="dot dot--slate"></i>Skipped ({{ totalSkipped }})</span>
                </div>
              </div>

              <div class="bars-box">
                <div *ngFor="let sub of subjects" class="bar-item">
                  <div class="bar-head tabular-nums">
                    <span class="bar-name">{{ sub.subjectName }}</span>
                    <span class="bar-meta">{{ sub.correct }}C &middot; {{ sub.wrong }}W &middot; {{ sub.skipped }}S</span>
                  </div>
                  <div class="stacked-track">
                    <div class="seg seg--emerald" [style.width.%]="pct(sub.correct, sub.totalQuestions)"></div>
                    <div class="seg seg--rose" [style.width.%]="pct(sub.wrong, sub.totalQuestions)"></div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </ng-container>
      </main>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .an-page { min-height: 100vh; background-color: #f4f6f9; display: flex; flex-direction: column; }
    .an-container { width: 100%; max-width: 1200px; margin: 0 auto; padding: 0 24px; }

    .an-hero { background-color: #121734; color: #fff; padding: 20px 0 26px; border-bottom: 1px solid #202a52; }
    .hero-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; }
    .hero-crumb { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 13px; color: #a9b5dc; }
    .crumb-back { display: inline-flex; align-items: center; gap: 6px; border: 0; background: rgba(255,255,255,0.08); color: #e2e8f0; font-size: 12.5px; font-weight: 600; padding: 4px 10px; border-radius: 6px; cursor: pointer; }
    .crumb-back:hover { background: rgba(255,255,255,0.16); color: #fff; }
    .crumb-sep { opacity: 0.45; }
    .code-chip { font-size: 11px; font-weight: 600; background: rgba(255,255,255,0.1); color: #f5c400; padding: 2px 7px; border-radius: 4px; }
    .hero-title { font-size: clamp(1.5rem, 2.4vw, 2rem); font-weight: 700; letter-spacing: -0.025em; margin: 0 0 12px; }
    .hero-meta { display: flex; flex-wrap: wrap; gap: 20px 28px; }
    .meta-item { display: flex; flex-direction: column; gap: 2px; font-size: 14px; }
    .meta-label { font-size: 10.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #8f9bc4; }

    .ui-btn { height: 36px; padding: 0 15px; border-radius: 8px; border: 1px solid transparent; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; gap: 7px; cursor: pointer; white-space: nowrap; }
    .ui-btn--ghost { background: transparent; border-color: rgba(255,255,255,0.25); color: #f1f5f9; }
    .ui-btn--ghost:hover { background: rgba(255,255,255,0.1); color: #fff; }
    .ui-btn--primary { background: #121734; border-color: #121734; color: #fff; }
    .ui-btn--secondary { background: #fff; border-color: #cbd5e1; color: #334155; }

    .an-main { padding-top: 24px; padding-bottom: 44px; display: flex; flex-direction: column; gap: 18px; }

    .state-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 52px 24px; text-align: center; }
    .state-icon { width: 54px; height: 54px; border-radius: 12px; background: #f1f5f9; color: #64748b; display: inline-flex; align-items: center; justify-content: center; font-size: 22px; margin-bottom: 14px; }
    .state-icon--err { background: #fef2f2; color: #dc2626; }
    .state-card h2 { font-size: 17px; font-weight: 700; color: #0f172a; margin: 0 0 6px; }
    .state-card p { font-size: 13.5px; color: #64748b; margin: 0 0 18px; }
    .state-actions { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; }

    .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
    .kpi-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px 20px; display: flex; flex-direction: column; gap: 6px; }
    .kpi-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; }
    .kpi-value { font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
    .kpi-denom { font-size: 14px; font-weight: 600; color: #94a3b8; }

    .c-navy { color: #121734; }
    .c-emerald { color: #059669; }
    .c-rose { color: #dc2626; }
    .c-slate { color: #475569; }

    .panel-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
    .panel-head { padding: 18px 20px 14px; border-bottom: 1px solid #eef2f6; }
    .panel-title { font-size: 15.5px; font-weight: 700; color: #0f172a; margin: 0; }
    .panel-sub { font-size: 12.5px; color: #64748b; margin: 2px 0 0; }

    .table-wrap { width: 100%; overflow-x: auto; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .data-table thead th { background: #f8fafc; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; padding: 11px 16px; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
    .data-table tbody td { padding: 13px 16px; border-bottom: 1px solid #f1f5f9; white-space: nowrap; }
    .data-table tfoot td { background: #f8fafc; border-top: 1.5px solid #e2e8f0; padding: 13px 16px; white-space: nowrap; }
    .score-denom { font-size: 12px; color: #64748b; }

    .breakdown-grid { display: grid; grid-template-columns: 300px 1fr; gap: 28px; align-items: center; padding: 24px; }
    .donut-box { display: flex; flex-direction: column; align-items: center; gap: 14px; }
    .donut-svg { width: 176px; height: 176px; }
    .legend-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px 14px; font-size: 12.5px; color: #475569; }
    .legend-row span { display: inline-flex; align-items: center; gap: 6px; }
    .dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
    .dot--emerald { background: #059669; }
    .dot--rose { background: #dc2626; }
    .dot--slate { background: #cbd5e1; }

    .bars-box { display: flex; flex-direction: column; gap: 16px; }
    .bar-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px; font-size: 13px; }
    .bar-name { font-weight: 700; color: #0f172a; }
    .bar-meta { font-size: 12px; color: #64748b; }
    .stacked-track { height: 12px; border-radius: 999px; background: #e2e8f0; overflow: hidden; display: flex; }
    .seg { height: 100%; }
    .seg--emerald { background: #059669; }
    .seg--rose { background: #dc2626; }

    @media (max-width: 767.98px) {
      .an-container { padding: 0 14px; }
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .breakdown-grid { grid-template-columns: 1fr; padding: 18px; }
    }
  `],
})
export class ExamAnalysisComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  readonly session = inject(SessionService);

  examId = '';
  examCode = '';
  examName = 'Exam Analysis';
  data: any = null;
  subjects: AnalysisSubjectRow[] = [];
  isLoading = false;
  errorMessage = '';

  ngOnInit(): void {
    this.examId = this.route.snapshot.paramMap.get('examId') || '';
    const state = history.state || {};
    this.examCode = state.examCode || '';
    this.examName = state.examName || 'Exam Analysis';
    this.loadAnalysis();
  }

  async loadAnalysis(): Promise<void> {
    const user = this.session.userData;
    if (!user || !this.examId) return;
    this.isLoading = true;
    this.errorMessage = '';
    try {
      const res = await this.api.getExamAnalysis(
        user.tenantId || '',
        this.examId,
        user.admissionNo || ''
      );
      if (res?.status === true) {
        this.data = res.data || { answers: [], sectionResults: [] };
        this.examName = this.data.examName || this.examName;
        this.examCode = this.data.examCode || this.examCode;
        this.computeReport();
      } else {
        this.errorMessage = sanitizeApiMessage(res?.message, 'Unable to load exam analysis right now. Please try again later.');
      }
    } catch (err: any) {
      this.errorMessage = toUserErrorMessage(err, 'Unable to load exam analysis right now. Please try again later.');
    } finally {
      this.isLoading = false;
    }
  }

  get answers(): any[] {
    return Array.isArray(this.data?.answers) ? this.data.answers : [];
  }

  get sectionResults(): any[] {
    return Array.isArray(this.data?.sectionResults) ? this.data.sectionResults : [];
  }

  get hasData(): boolean {
    return this.answers.length > 0 || this.sectionResults.length > 0;
  }

  private computeReport(): void {
    const nameMap = new Map<string, string>();
    for (const s of this.sectionResults) {
      const name = s?.subjectId?.subjectName || s?.sectionName || s?.sectionId || 'General';
      if (s?.sectionId) nameMap.set(String(s.sectionId), String(name));
      if (s?.subjectId?._id) nameMap.set(String(s.subjectId._id), String(name));
    }

    const grouped = new Map<string, any[]>();
    for (const a of this.answers) {
      const sid = String(a?.sectionId || 'General');
      if (!grouped.has(sid)) grouped.set(sid, []);
      grouped.get(sid)!.push(a);
    }

    const rows: AnalysisSubjectRow[] = [];
    for (const [sid, list] of grouped.entries()) {
      let correct = 0, wrong = 0, skipped = 0, pos = 0, neg = 0, score = 0, totalM = 0;
      for (const a of list) {
        totalM += Number(a?.positiveMarks || 0);
        if (a?.isSkipped) {
          skipped++;
        } else {
          if (a?.isCorrect === true) correct++;
          else if (a?.isCorrect === false) wrong++;
          const m = Number(a?.marksAwarded || 0);
          score += m;
          if (m > 0) pos += m;
          if (m < 0) neg += Math.abs(m);
        }
      }
      rows.push({
        subjectName: nameMap.get(sid) || sid,
        totalQuestions: list.length,
        totalScore: score,
        totalMarks: totalM,
        correct,
        wrong,
        skipped,
        positiveMarks: pos,
        negativeMarks: neg,
      });
    }
    this.subjects = rows;
  }

  get totalQuestions(): number {
    return this.subjects.reduce((s, r) => s + r.totalQuestions, 0);
  }
  get totalCorrect(): number {
    return this.subjects.reduce((s, r) => s + r.correct, 0);
  }
  get totalWrong(): number {
    return this.subjects.reduce((s, r) => s + r.wrong, 0);
  }
  get totalSkipped(): number {
    return this.subjects.reduce((s, r) => s + r.skipped, 0);
  }
  get totalScore(): number {
    return this.subjects.reduce((s, r) => s + r.totalScore, 0);
  }
  get totalMarks(): number {
    return this.subjects.reduce((s, r) => s + r.totalMarks, 0);
  }
  get totalPositiveMarks(): number {
    return this.subjects.reduce((s, r) => s + r.positiveMarks, 0);
  }
  get totalNegativeMarks(): number {
    return this.subjects.reduce((s, r) => s + r.negativeMarks, 0);
  }
  get overallPct(): string {
    return this.totalQuestions ? ((this.totalCorrect / this.totalQuestions) * 100).toFixed(0) : '0';
  }
  get donutCorrectDash(): string {
    const t = this.totalQuestions || 1;
    const p = (this.totalCorrect / t) * 100;
    return `${p} ${100 - p}`;
  }
  get donutWrongDash(): string {
    const t = this.totalQuestions || 1;
    const p = (this.totalWrong / t) * 100;
    return `${p} ${100 - p}`;
  }
  get donutWrongOffset(): number {
    const t = this.totalQuestions || 1;
    const p = (this.totalCorrect / t) * 100;
    return 100 - p + 25;
  }

  pct(v: number, total: number): number {
    return total > 0 ? (v / total) * 100 : 0;
  }

  backToExams(): void {
    this.router.navigate(['/exams']);
  }
}
