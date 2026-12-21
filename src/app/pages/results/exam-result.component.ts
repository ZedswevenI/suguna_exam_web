import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';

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

@Component({
  selector: 'app-exam-result',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="min-vh-100 d-flex flex-column" style="background-color: #f0f4f8;">
      <!-- Loading -->
      <div *ngIf="isLoading" class="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-5">
        <div class="spinner-border text-primary"></div>
        <div class="mt-2 text-muted">Loading exam result...</div>
      </div>

      <!-- Error -->
      <div *ngIf="!isLoading && errorMessage" class="flex-grow-1 d-flex flex-column align-items-center justify-content-center p-4 text-center">
        <i class="fa-regular fa-circle-xmark fa-3x text-danger mb-3"></i>
        <p class="text-muted mb-3">{{ errorMessage }}</p>
        <div class="d-flex gap-2">
          <button class="btn btn-exam-primary" (click)="router.navigate(['/exams'])">
            <i class="fa-solid fa-house me-1"></i> Home
          </button>
          <button class="btn btn-outline-primary" (click)="loadResult()">
            <i class="fa-solid fa-rotate-right me-1"></i> Retry
          </button>
        </div>
      </div>

      <!-- Result Dashboard (mirrors ExamResultView in suguna_exam_app) -->
      <ng-container *ngIf="!isLoading && !errorMessage && data">
        <!-- Header (#3730A3) -->
        <header class="exam-header-bar px-3 px-md-4 py-3">
          <div class="container-fluid" style="max-width: 1320px;">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <span class="small" style="color: rgba(255,255,255,0.85);">
                {{ examName }} <span *ngIf="examCode">({{ examCode }})</span>
              </span>
              <div class="d-flex gap-2">
                <button class="btn btn-light btn-sm fw-semibold rounded-pill px-3" (click)="openSolutions(0)">
                  <i class="fa-solid fa-book-open me-1"></i> View Solutions
                </button>
                <button class="btn btn-outline-light btn-sm rounded-pill px-3" (click)="router.navigate(['/exams'])">
                  <i class="fa-solid fa-xmark me-1"></i> Back to Home
                </button>
              </div>
            </div>

            <h2 class="fw-semibold text-white mb-2">Result Dashboard</h2>
            <div class="d-flex flex-wrap gap-4 small" style="color: rgba(255,255,255,0.8);">
              <span>ENo: {{ data.admissionNo || session.userData?.admissionNo }}</span>
              <span *ngIf="data.rank != null">
                Rank: <strong class="text-white">{{ data.rank }}</strong>
                <span *ngIf="data.totalStudents">/ {{ data.totalStudents }}</span>
              </span>
              <span *ngIf="data.percentile != null">
                Percentile: <strong class="text-white">{{ data.percentile }}%</strong>
              </span>
              <span>Time Taken: <strong class="text-white">{{ formatDuration(data.timeTaken) }}</strong></span>
            </div>
          </div>
        </header>

        <main class="container-fluid py-4 px-3 px-md-4" style="max-width: 1320px;">
          <!-- Score Overview -->
          <div class="row g-3 mb-4">
            <div class="col-6 col-md-3">
              <div class="exam-card p-3 text-center h-100">
                <div class="small text-muted mb-1">Total Score</div>
                <div class="fs-3 fw-bold" style="color: #4f46e5;">
                  {{ obtainedMarks }} <span class="fs-6 text-muted">/ {{ totalMarks }}</span>
                </div>
                <div class="small text-muted">{{ scorePercent }}%</div>
              </div>
            </div>
            <div class="col-6 col-md-3">
              <div class="exam-card p-3 text-center h-100">
                <div class="small text-muted mb-1">Accuracy</div>
                <div class="fs-3 fw-bold" style="color: #009741;">{{ accuracyPercent }}%</div>
                <div class="small text-muted">{{ stats.correct }} / {{ stats.answered }} attempted</div>
              </div>
            </div>
            <div class="col-6 col-md-3">
              <div class="exam-card p-3 text-center h-100">
                <div class="small text-muted mb-1">Correct / Wrong</div>
                <div class="fs-3 fw-bold">
                  <span style="color: #4caf50;">{{ stats.correct }}</span>
                  <span class="text-muted mx-1">/</span>
                  <span style="color: #e53935;">{{ stats.wrong }}</span>
                </div>
                <div class="small text-muted" *ngIf="stats.partial > 0">Partial: {{ stats.partial }}</div>
              </div>
            </div>
            <div class="col-6 col-md-3">
              <div class="exam-card p-3 text-center h-100">
                <div class="small text-muted mb-1">Skipped</div>
                <div class="fs-3 fw-bold" style="color: #757575;">{{ stats.skipped }}</div>
                <div class="small text-muted">of {{ stats.total }} questions</div>
              </div>
            </div>
          </div>

          <!-- Row 1: Performance Report 1 (Green #009741/#22650B) + Marks Donut -->
          <div class="row g-3 mb-4 align-items-stretch">
            <div class="col-12 col-lg-8">
              <div class="rounded-3 overflow-hidden h-100" style="background-color: #009741; color: #ffffff;">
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
                      <tr *ngFor="let sub of subjectPerf" style="background-color: #22650b; border-bottom: 1px solid rgba(255,255,255,0.12);">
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
                        <td class="fw-bold" style="color: #ffd700;">{{ obtainedMarks.toFixed(1) }} / {{ totalMarks.toFixed(1) }}</td>
                        <td class="fw-bold">{{ stats.correct }}</td>
                        <td class="fw-bold">+{{ positiveMarksTotal }}</td>
                        <td class="fw-bold">{{ stats.wrong }}</td>
                        <td class="fw-bold pe-3 pe-md-4">-{{ negativeMarksTotal }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div class="col-12 col-lg-4">
              <div class="exam-card p-3 p-md-4 h-100 d-flex flex-column justify-content-center align-items-center">
                <h6 class="fw-bold mb-3">Marks Breakdown</h6>
                <svg width="130" height="130" viewBox="0 0 42 42">
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e0e0e0" stroke-width="5"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#4caf50" stroke-width="5"
                          [attr.stroke-dasharray]="marksPosDash" stroke-dashoffset="25"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e53935" stroke-width="5"
                          [attr.stroke-dasharray]="marksNegDash" [attr.stroke-dashoffset]="marksNegOffset"></circle>
                  <text x="21" y="22.5" text-anchor="middle" font-size="6" font-weight="bold" fill="#212121">{{ obtainedMarks }}</text>
                </svg>
                <div class="d-flex gap-3 small mt-3">
                  <span><span class="d-inline-block rounded-circle me-1" style="width:10px;height:10px;background:#4caf50;"></span>+{{ positiveMarksTotal }}</span>
                  <span><span class="d-inline-block rounded-circle me-1" style="width:10px;height:10px;background:#e53935;"></span>-{{ negativeMarksTotal }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Row 2: Section-wise Performance (Green #009741/#22650B) + Questions Donut -->
          <div class="row g-3 mb-4 align-items-stretch">
            <div class="col-12 col-lg-8">
              <div class="rounded-3 overflow-hidden h-100" style="background-color: #009741; color: #ffffff;">
                <div class="px-3 px-md-4 pt-3 pb-2">
                  <h4 class="fw-semibold mb-0">Section-wise Performance</h4>
                </div>
                <div class="table-responsive">
                  <table class="table table-borderless mb-0 text-white align-middle">
                    <thead>
                      <tr style="background-color: #009741; font-size: 13px;">
                        <th class="ps-3 ps-md-4">Section</th>
                        <th>Score</th>
                        <th>Correct</th>
                        <th>Wrong</th>
                        <th *ngIf="hasAnyPartial">Partial</th>
                        <th>Skipped</th>
                        <th class="pe-3 pe-md-4">Accuracy</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr *ngFor="let sec of sectionResults" style="background-color: #22650b; border-bottom: 1px solid rgba(255,255,255,0.12);">
                        <td class="ps-3 ps-md-4">
                          <span class="px-2 py-1 rounded fw-semibold d-inline-block" style="background-color: rgba(255,255,255,0.15);">
                            {{ sec.sectionName }}
                          </span>
                        </td>
                        <td class="fw-bold" style="color: #ffd700;">{{ sec.obtainedMarks }} / {{ sec.totalMarks }}</td>
                        <td>{{ sec.correctCount }}</td>
                        <td>{{ sec.wrongCount }}</td>
                        <td *ngIf="hasAnyPartial">{{ sec.partialCount }}</td>
                        <td>{{ sec.skippedCount }}</td>
                        <td class="pe-3 pe-md-4">{{ sec.accuracy }}%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div class="col-12 col-lg-4">
              <div class="exam-card p-3 p-md-4 h-100 d-flex flex-column justify-content-center align-items-center">
                <h6 class="fw-bold mb-3">Questions Breakdown</h6>
                <svg width="130" height="130" viewBox="0 0 42 42">
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e0e0e0" stroke-width="5"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#4caf50" stroke-width="5"
                          [attr.stroke-dasharray]="donutCorrectDash" stroke-dashoffset="25"></circle>
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e53935" stroke-width="5"
                          [attr.stroke-dasharray]="donutWrongDash" [attr.stroke-dashoffset]="donutWrongOffset"></circle>
                  <text x="21" y="22.5" text-anchor="middle" font-size="6" font-weight="bold" fill="#212121">{{ stats.total }} Qs</text>
                </svg>
                <div class="d-flex flex-wrap justify-content-center gap-3 small mt-3">
                  <span><span class="d-inline-block rounded-circle me-1" style="width:10px;height:10px;background:#4caf50;"></span>Correct: {{ stats.correct }}</span>
                  <span><span class="d-inline-block rounded-circle me-1" style="width:10px;height:10px;background:#e53935;"></span>Wrong: {{ stats.wrong }}</span>
                  <span><span class="d-inline-block rounded-circle me-1" style="width:10px;height:10px;background:#bdbdbd;"></span>Skipped: {{ stats.skipped }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Question-wise Analysis Table (mirrors _buildQuestionsSection in suguna_exam_app) -->
          <div class="rounded-3 overflow-hidden exam-card">
            <div class="px-3 px-md-4 py-3 text-white d-flex justify-content-between align-items-center" style="background-color: #009741;">
              <h5 class="fw-semibold mb-0">Question-wise Analysis</h5>
              <button class="btn btn-light btn-sm fw-semibold" (click)="openSolutions(0)">
                View All Solutions <i class="fa-solid fa-arrow-right ms-1"></i>
              </button>
            </div>
            <div class="table-responsive">
              <table class="table mb-0 align-middle">
                <thead style="background-color: #009741; color: #ffffff;">
                  <tr>
                    <th class="ps-3">Q</th>
                    <th>Section</th>
                    <th>Type</th>
                    <th>Result</th>
                    <th>You Marked</th>
                    <th>Time</th>
                    <th>Marks</th>
                    <th class="text-end pe-3">View</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let ans of answers; let i = index">
                    <td class="ps-3 fw-bold">{{ i + 1 }}</td>
                    <td>{{ getSectionName(ans.sectionId) }}</td>
                    <td class="small text-muted">{{ formatQType(ans.questionType) }}</td>
                    <td>
                      <span class="badge" [ngStyle]="questionBadgeStyle(ans)">
                        {{ statusLabel(ans) }}
                      </span>
                    </td>
                    <td class="fw-semibold">{{ ans.isSkipped ? '-' : (ans.answerRaw || '-') }}</td>
                    <td class="small text-muted">{{ formatTimeSec(ans.timeTaken) }}</td>
                    <td class="fw-bold" [style.color]="(ans.marksAwarded ?? 0) > 0 ? '#388e3c' : (ans.marksAwarded ?? 0) < 0 ? '#e53935' : '#64748b'">
                      {{ (ans.marksAwarded ?? 0) > 0 ? '+' + ans.marksAwarded : (ans.marksAwarded ?? 0) }}
                    </td>
                    <td class="text-end pe-3">
                      <button class="btn btn-sm btn-outline-primary" (click)="openSolutions(i)">
                        <i class="fa-regular fa-eye me-1"></i> View
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </ng-container>
    </div>
  `,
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
        this.examName = this.data.examName || this.examName;
        this.examCode = this.data.examCode || this.examCode;
        this.computeSections();
      } else {
        const msg = String(res?.message || '');
        if (this.handleKnownFailure(msg)) return;
        this.errorMessage = msg || 'Failed to load result.';
      }
    } catch (err: any) {
      const msg = String(err?.error?.message || err?.message || '');
      if (this.handleKnownFailure(msg)) return;
      this.errorMessage = msg || 'Failed to load result.';
    } finally {
      this.isLoading = false;
    }
  }

  private handleKnownFailure(message: string): boolean {
    const lower = message.toLowerCase();
    if (lower.includes('result not found') || lower.includes('not visible yet')) {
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

  get scorePercent(): string {
    if (!this.totalMarks) return '0';
    return ((this.obtainedMarks / this.totalMarks) * 100).toFixed(1);
  }

  get accuracyPercent(): string {
    if (!this.stats.answered) return '0';
    return ((this.stats.correct / this.stats.answered) * 100).toFixed(1);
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

  statusLabel(ans: any): string {
    if (ans?.isSkipped) return 'Skipped';
    if (ans?.isCorrect === true) return 'Correct';
    if (ans?.isCorrect === null) return 'Partial';
    return 'Wrong';
  }

  questionBadgeStyle(ans: any): Record<string, string> {
    if (ans?.isSkipped) return { 'background-color': '#e0e0e0', color: '#212121' };
    if (ans?.isCorrect === true) return { 'background-color': '#4caf50', color: '#ffffff' };
    if (ans?.isCorrect === null) return { 'background-color': '#ff9800', color: '#ffffff' };
    return { 'background-color': '#e53935', color: '#ffffff' };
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
