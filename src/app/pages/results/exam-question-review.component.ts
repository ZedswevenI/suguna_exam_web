import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { LatexHtmlComponent } from '../../shared/components/latex-html/latex-html.component';

@Component({
  selector: 'app-exam-question-review',
  standalone: true,
  imports: [CommonModule, LatexHtmlComponent],
  template: `
    <div class="min-vh-100 d-flex flex-column" style="background-color: #f0f4f8;">
      <!-- Header (#3730A3 matching ExamQuestionReviewView) -->
      <header class="exam-header-bar px-3 px-md-4 py-3 d-flex align-items-center justify-content-between">
        <div class="d-flex align-items-center gap-3">
          <button class="btn btn-sm btn-outline-light" (click)="goBack()">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <h5 class="fw-bold mb-0">Solutions</h5>
            <small style="color: rgba(255,255,255,0.8);">{{ examName }}</small>
          </div>
        </div>
      </header>

      <!-- Section Tabs -->
      <div *ngIf="sections.length > 1" style="background-color: #3f38b5;" class="px-3 px-md-4 d-flex flex-wrap gap-2">
        <button
          *ngFor="let sec of sections; let si = index"
          class="btn btn-sm text-white py-2 px-3 rounded-0"
          [style.border-bottom]="selectedSectionIndex === si ? '3px solid #ffffff' : '3px solid transparent'"
          [style.font-weight]="selectedSectionIndex === si ? '700' : '400'"
          (click)="selectedSectionIndex = si"
        >
          {{ sec.name }}
        </button>
      </div>

      <!-- Status Filter Bar -->
      <div class="bg-white border-bottom px-3 px-md-4 py-2 d-flex flex-wrap gap-2 align-items-center">
        <span class="small text-muted fw-semibold me-1">Filter:</span>
        <button
          *ngFor="let f of filters"
          class="btn btn-sm"
          [ngClass]="statusFilter === f.key ? 'btn-exam-primary' : 'btn-outline-secondary'"
          (click)="statusFilter = f.key"
        >
          {{ f.label }}
        </button>
      </div>

      <main class="container-fluid py-4 px-3 px-md-4" style="max-width: 1000px;">
        <div *ngIf="isLoading" class="text-center py-5">
          <div class="spinner-border text-primary"></div>
        </div>

        <div *ngIf="!isLoading && filteredAnswers.length === 0" class="exam-card p-5 text-center text-muted">
          No questions match the selected filter.
        </div>

        <div
          *ngFor="let ans of filteredAnswers; let i = index"
          [id]="'review_q_' + i"
          class="exam-card mb-3 overflow-hidden"
        >
          <div class="px-3 py-2 bg-white border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div class="d-flex align-items-center gap-2">
              <span class="fw-bold">Question {{ ans._globalIndex + 1 }}</span>
              <span
                class="badge"
                [ngStyle]="statusBadgeStyle(ans)"
              >
                {{ statusLabel(ans) }}
              </span>
            </div>
            <div class="d-flex align-items-center gap-2 small">
              <span class="badge bg-light text-dark border">Marks: {{ ans.marksAwarded ?? 0 }}</span>
              <span class="text-muted" *ngIf="ans.timeTaken">
                <i class="fa-regular fa-clock me-1"></i>{{ formatTime(ans.timeTaken) }}
              </span>
            </div>
          </div>

          <div class="p-3 p-md-4">
            <div *ngIf="extractPassage(ans)" class="p-3 mb-3 rounded bg-light" style="border-left: 4px solid #4f46e5;">
              <div class="small fw-bold mb-1" style="color: #4f46e5;">PASSAGE</div>
              <app-latex-html [html]="extractPassage(ans)" [fontSize]="14"></app-latex-html>
            </div>

            <div class="mb-3">
              <app-latex-html [html]="ans.questionHtml || ans.questionText || ''" [fontSize]="15"></app-latex-html>
            </div>

            <!-- Options if available -->
            <div *ngIf="ans.questionOptions?.length" class="d-flex flex-column gap-2 mb-3">
              <div
                *ngFor="let opt of ans.questionOptions; let oi = index"
                class="p-2 px-3 rounded border d-flex align-items-start gap-2"
                [ngStyle]="optionStyle(ans, opt, optionLabel(oi))"
              >
                <strong>{{ optionLabel(oi) }}.</strong>
                <div class="flex-grow-1">
                  <app-latex-html [html]="opt.textHtml || opt.text || ''" [fontSize]="14"></app-latex-html>
                </div>
                <span *ngIf="opt?.isCorrect === true" class="badge bg-success ms-auto">Correct</span>
              </div>
            </div>

            <div class="row g-2 small">
              <div class="col-md-6">
                <div class="p-2 rounded bg-light border">
                  <strong>Your Answer:</strong> {{ ans.answerRaw || 'Not Answered' }}
                </div>
              </div>
              <div class="col-md-6">
                <div class="p-2 rounded border" style="background-color: #e8f5e9; color: #2e7d32;">
                  <strong>Correct Answer:</strong> {{ extractCorrectAnswer(ans) || '-' }}
                </div>
              </div>
            </div>

            <div *ngIf="extractSolution(ans)" class="mt-3 p-3 rounded border" style="background-color: #f8fafc;">
              <div class="small fw-bold mb-1" style="color: #4f46e5;">
                <i class="fa-solid fa-lightbulb me-1"></i> Solution
              </div>
              <app-latex-html [html]="extractSolution(ans)" [fontSize]="14"></app-latex-html>
            </div>
          </div>
        </div>
      </main>
    </div>
  `,
})
export class ExamQuestionReviewComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  examId = '';
  examName = 'Exam Solutions';
  data: any = null;
  isLoading = false;

  selectedSectionIndex = 0;
  statusFilter: 'all' | 'correct' | 'wrong' | 'partial' | 'skipped' = 'all';
  filters = [
    { key: 'all' as const, label: 'All' },
    { key: 'correct' as const, label: 'Correct' },
    { key: 'wrong' as const, label: 'Wrong' },
    { key: 'partial' as const, label: 'Partial' },
    { key: 'skipped' as const, label: 'Skipped' },
  ];

  async ngOnInit(): Promise<void> {
    this.examId = this.route.snapshot.paramMap.get('examId') || '';
    const state = history.state || {};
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

    if (typeof state.scrollToIndex === 'number' && state.scrollToIndex > 0) {
      setTimeout(() => {
        document.getElementById(`review_q_${state.scrollToIndex}`)?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    }
  }

  get allAnswers(): any[] {
    const list: any[] = Array.isArray(this.data?.answers) ? this.data.answers : [];
    return list.map((a, idx) => ({ ...a, _globalIndex: idx }));
  }

  private get sectionNameLookup(): Map<string, string> {
    const map = new Map<string, string>();
    for (const s of this.data?.sectionResults || []) {
      const name =
        s?.subjectId?.subjectName ||
        s?.sectionName ||
        s?.subjectName ||
        '';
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

  get sections(): Array<{ key: string; name: string }> {
    const lookup = this.sectionNameLookup;
    const seen = new Map<string, string>();
    for (const a of this.allAnswers) {
      const key = this.resolveSectionKey(a);
      if (!seen.has(key)) {
        seen.set(key, this.resolveSectionName(a, lookup));
      }
    }
    return Array.from(seen.entries()).map(([key, name]) => ({ key, name }));
  }

  get filteredAnswers(): any[] {
    const activeSec = this.sections[this.selectedSectionIndex];
    return this.allAnswers.filter((a) => {
      const matchesSec = !activeSec || this.resolveSectionKey(a) === activeSec.key;
      if (!matchesSec) return false;
      if (this.statusFilter === 'correct') return !a.isSkipped && a.isCorrect === true;
      if (this.statusFilter === 'wrong') return !a.isSkipped && a.isCorrect === false;
      if (this.statusFilter === 'partial') return !a.isSkipped && a.isCorrect === null;
      if (this.statusFilter === 'skipped') return !!a.isSkipped;
      return true;
    });
  }

  optionLabel(idx: number): string {
    return String.fromCharCode(65 + idx);
  }

  extractCorrectAnswer(ans: any): string {
    const direct = ans?.correctAnswer ?? ans?.correctAnswerRaw;
    if (direct != null && String(direct).trim() !== '') {
      return String(direct);
    }
    const opts: any[] = Array.isArray(ans?.questionOptions) ? ans.questionOptions : [];
    const correctLabels = opts
      .map((o, i) => (o?.isCorrect === true ? this.optionLabel(i) : null))
      .filter(Boolean);
    return correctLabels.join('; ');
  }

  optionStyle(ans: any, opt: any, label: string): Record<string, string> {
    const correctRaw = this.extractCorrectAnswer(ans);
    const correctList = correctRaw.split(';').map((s) => s.trim().toUpperCase());
    const userList = String(ans?.answerRaw || '').split(';').map((s) => s.trim().toUpperCase());
    const isCorrect = opt?.isCorrect === true || correctList.includes(label.toUpperCase());
    const isUser = userList.includes(label.toUpperCase());

    if (isCorrect) {
      return { 'background-color': '#e8f5e9', 'border-color': '#4caf50' };
    }
    if (isUser && !isCorrect) {
      return { 'background-color': '#ffebee', 'border-color': '#e53935' };
    }
    return { 'background-color': '#ffffff', 'border-color': '#e0e0e0' };
  }

  statusLabel(ans: any): string {
    if (ans?.isSkipped) return 'Skipped';
    if (ans?.isCorrect === true) return 'Correct';
    if (ans?.isCorrect === null) return 'Partial';
    return 'Wrong';
  }

  statusBadgeStyle(ans: any): Record<string, string> {
    if (ans?.isSkipped) return { 'background-color': '#e0e0e0', color: '#212121' };
    if (ans?.isCorrect === true) return { 'background-color': '#4caf50', color: '#ffffff' };
    if (ans?.isCorrect === null) return { 'background-color': '#ff9800', color: '#ffffff' };
    return { 'background-color': '#e53935', color: '#ffffff' };
  }

  extractPassage(ans: any): string {
    return (
      ans?.passageHtml ||
      ans?.passageData?.passageHtml ||
      ans?.passage?.passageHtml ||
      ans?.question?.passageHtml ||
      ''
    );
  }

  extractSolution(ans: any): string {
    return (
      ans?.solutionHtml ||
      ans?.solutionText ||
      ans?.solution ||
      ans?.question?.solutionHtml ||
      ''
    );
  }

  formatTime(ms: number): string {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}m ${s % 60}s`;
  }

  goBack(): void {
    this.router.navigate(['/exam-result', this.examId]);
  }
}
