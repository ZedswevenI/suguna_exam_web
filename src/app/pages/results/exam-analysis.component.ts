import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';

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
  imports: [CommonModule],
  template: `
    <div class="min-vh-100 d-flex flex-column" style="background-color: #f0f4f8;">
      <!-- Header (#3730A3 matching ExamAnalysisView) -->
      <header class="exam-header-bar px-3 px-md-4 py-3">
        <div class="container-fluid" style="max-width: 1200px;">
          <div class="d-flex justify-content-end mb-2">
            <button class="btn btn-outline-light btn-sm rounded-pill px-3" (click)="backToExams()">
              <i class="fa-solid fa-xmark me-1"></i> Back to Home
            </button>
          </div>
          <h2 class="fw-semibold text-white mb-2">Exam Analysis</h2>
          <div class="d-flex flex-wrap gap-4 small" style="color: rgba(255,255,255,0.8);">
            <span>ENo: {{ data?.admissionNo || session.userData?.admissionNo }}</span>
            <span class="fw-semibold">Exam Code: {{ examCode }}</span>
          </div>
        </div>
      </header>

      <main class="container-fluid py-4 px-3 px-md-4 flex-grow-1" style="max-width: 1200px;">
        <div *ngIf="isLoading" class="text-center py-5">
          <div class="spinner-border text-primary"></div>
          <div class="mt-2 text-muted">Loading analysis...</div>
        </div>

        <div *ngIf="!isLoading && errorMessage" class="exam-card p-5 text-center">
          <i class="fa-solid fa-circle-exclamation fa-3x text-danger mb-3"></i>
          <p class="text-muted mb-3">{{ errorMessage }}</p>
          <div class="d-flex justify-content-center gap-2">
            <button class="btn btn-exam-primary" (click)="backToExams()">Home</button>
            <button class="btn btn-outline-primary" (click)="loadAnalysis()">Retry</button>
          </div>
        </div>

        <div *ngIf="!isLoading && !errorMessage && data && !hasData" class="exam-card p-5 text-center">
          <i class="fa-solid fa-hourglass-half fa-3x text-muted mb-3"></i>
          <h6 class="fw-semibold">Your result is being processed.</h6>
          <p class="text-muted small mb-0">It will appear here shortly.</p>
        </div>

        <div *ngIf="!isLoading && !errorMessage && data && hasData">
          <!-- Performance Report 1 (Green #009741 / #22650B matching ExamAnalysisView) -->
          <div class="rounded-3 overflow-hidden mb-4" style="background-color: #009741; color: #ffffff;">
            <div class="px-3 px-md-4 pt-3 pb-2">
              <h4 class="fw-semibold mb-0">Performance Report 1</h4>
            </div>
            <div class="table-responsive">
              <table class="table table-borderless mb-0 text-white align-middle">
                <thead>
                  <tr style="background-color: #009741; font-size: 13px;">
                    <th class="ps-3 ps-md-4">Subject</th>
                    <th>Your score</th>
                    <th>Answered correct</th>
                    <th>Positive marks</th>
                    <th>Answered incorrect</th>
                    <th class="pe-3 pe-md-4">Negative marks</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let sub of subjects" style="background-color: #22650b; border-bottom: 1px solid rgba(255,255,255,0.12);">
                    <td class="ps-3 ps-md-4">
                      <span class="px-2 py-1 rounded fw-semibold d-inline-block" style="background-color: rgba(255,255,255,0.15);">
                        {{ sub.subjectName }}
                      </span>
                    </td>
                    <td class="fw-bold" style="color: #ffd700;">{{ sub.totalScore.toFixed(1) }} / {{ sub.totalMarks.toFixed(1) }}</td>
                    <td class="fw-semibold">{{ sub.correct }}</td>
                    <td class="fw-semibold">+{{ sub.positiveMarks.toFixed(1) }}</td>
                    <td class="fw-semibold">{{ sub.wrong }}</td>
                    <td class="fw-semibold pe-3 pe-md-4">-{{ sub.negativeMarks.toFixed(1) }}</td>
                  </tr>
                  <tr style="background-color: #22650b;">
                    <td class="ps-3 ps-md-4">
                      <span class="px-2 py-1 rounded fw-bold d-inline-block" style="background-color: rgba(255,255,255,0.2);">TOTAL</span>
                    </td>
                    <td class="fw-bold" style="color: #ffd700;">{{ totalScore.toFixed(1) }} / {{ totalMarks.toFixed(1) }}</td>
                    <td class="fw-bold">{{ totalCorrect }}</td>
                    <td class="fw-bold">+{{ totalPositiveMarks.toFixed(1) }}</td>
                    <td class="fw-bold">{{ totalWrong }}</td>
                    <td class="fw-bold pe-3 pe-md-4">-{{ totalNegativeMarks.toFixed(1) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Performance Breakdown Card (Donut + Per-Section Bars) -->
          <div class="exam-card p-3 p-md-4">
            <h5 class="fw-bold mb-4">Performance Breakdown</h5>
            <div class="row g-4 align-items-center">
              <!-- Donut -->
              <div class="col-12 col-md-5 text-center">
                <svg width="190" height="190" viewBox="0 0 42 42">
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#ffa726" stroke-width="5"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#4caf50" stroke-width="5"
                          [attr.stroke-dasharray]="donutCorrectDash" stroke-dashoffset="25"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e53935" stroke-width="5"
                          [attr.stroke-dasharray]="donutWrongDash" [attr.stroke-dashoffset]="donutWrongOffset"></circle>
                  <text x="21" y="20.5" text-anchor="middle" font-size="6.5" font-weight="bold" fill="#4caf50">{{ overallPct }}%</text>
                  <text x="21" y="25.5" text-anchor="middle" font-size="3" fill="#757575">Overall</text>
                </svg>
                <div class="d-flex justify-content-center gap-3 small mt-3">
                  <span><span class="d-inline-block rounded-circle me-1" style="width:10px;height:10px;background:#4caf50;"></span>Correct ({{ totalCorrect }})</span>
                  <span><span class="d-inline-block rounded-circle me-1" style="width:10px;height:10px;background:#e53935;"></span>Wrong ({{ totalWrong }})</span>
                  <span><span class="d-inline-block rounded-circle me-1" style="width:10px;height:10px;background:#ffa726;"></span>Skipped ({{ totalSkipped }})</span>
                </div>
              </div>

              <!-- Per-Section Stacked Bars -->
              <div class="col-12 col-md-7">
                <div *ngFor="let sub of subjects" class="mb-3">
                  <div class="d-flex justify-content-between small fw-semibold mb-1">
                    <span>{{ sub.subjectName }}</span>
                    <span class="text-muted">{{ sub.correct }}C / {{ sub.wrong }}W / {{ sub.skipped }}S</span>
                  </div>
                  <div class="progress" style="height: 18px; background-color: #ffa726;">
                    <div class="progress-bar" style="background-color: #4caf50;" [style.width.%]="pct(sub.correct, sub.totalQuestions)"></div>
                    <div class="progress-bar" style="background-color: #e53935;" [style.width.%]="pct(sub.wrong, sub.totalQuestions)"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  `,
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
        this.errorMessage = res?.message || 'Failed to load analysis.';
      }
    } catch (err: any) {
      this.errorMessage = err?.error?.message || err?.message || 'Failed to load analysis.';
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
