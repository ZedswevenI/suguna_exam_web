import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AppShellComponent } from '../../shared/components/app-shell/app-shell.component';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { LatexHtmlComponent } from '../../shared/components/latex-html/latex-html.component';

@Component({
  selector: 'app-absent-exam-questions',
  standalone: true,
  imports: [CommonModule, AppShellComponent, LatexHtmlComponent],
  template: `
    <app-shell [title]="examName || 'Question Paper'">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h5 class="fw-bold mb-0">{{ examName }} (Question Paper)</h5>
          <small class="text-muted">Absentee question paper view</small>
        </div>
        <button class="btn btn-outline-primary btn-sm" (click)="router.navigate(['/exams'])">
          <i class="fa-solid fa-arrow-left me-1"></i> Back to Exams
        </button>
      </div>

      <div *ngIf="isLoading" class="text-center py-5">
        <div class="spinner-border text-primary"></div>
      </div>

      <div *ngIf="errorMessage" class="alert alert-danger">{{ errorMessage }}</div>

      <div *ngIf="!isLoading && sections.length">
        <div class="d-flex flex-wrap gap-2 mb-3">
          <button
            *ngFor="let sec of sections; let i = index"
            class="btn btn-sm"
            [ngClass]="selectedSection === i ? 'btn-primary' : 'btn-outline-secondary'"
            (click)="selectedSection = i"
          >
            {{ sec.sectionName }} ({{ sec.questions.length }})
          </button>
        </div>

        <div class="card border-0 shadow-sm rounded-3 mb-3" *ngFor="let q of sections[selectedSection]?.questions || []; let qi = index">
          <div class="card-header bg-white fw-bold">Question {{ qi + 1 }}</div>
          <div class="card-body">
            <app-latex-html [html]="q.questionHtml || q.questionText || ''" [fontSize]="15"></app-latex-html>
            <div class="mt-2 d-flex flex-column gap-1" *ngIf="q.questionOptions?.length">
              <div *ngFor="let opt of q.questionOptions; let oi = index" class="p-2 border rounded bg-light small d-flex gap-2">
                <strong>{{ label(oi) }}.</strong>
                <app-latex-html [html]="opt.textHtml || opt.text || ''" [fontSize]="14"></app-latex-html>
              </div>
            </div>
          </div>
        </div>
      </div>
    </app-shell>
  `,
})
export class AbsentExamQuestionsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  examId = '';
  examCode = '';
  examName = 'Question Paper';
  sections: Array<{ sectionId: string; sectionName: string; questions: any[] }> = [];
  selectedSection = 0;
  isLoading = false;
  errorMessage = '';

  async ngOnInit(): Promise<void> {
    this.examId = this.route.snapshot.paramMap.get('examId') || '';
    const state = history.state || {};
    this.examCode = state.examCode || '';
    this.examName = state.examName || 'Question Paper';
    const user = this.session.userData;
    if (!user || !this.examId) return;

    this.isLoading = true;
    try {
      const res = await this.api.getAbsentExamQuestions(
        user.tenantId || '',
        this.examId,
        this.examCode
      );
      if (res?.status === true && res.data) {
        const data = res.data;
        const meta: any[] = [...(data.sections || [])].sort(
          (a, b) => Number(a?.sortOrder ?? 0) - Number(b?.sortOrder ?? 0)
        );
        const grouped = new Map<string, any[]>();
        for (const q of data.questions || []) {
          const sid = String(q.sectionId || '');
          if (!grouped.has(sid)) grouped.set(sid, []);
          grouped.get(sid)!.push(q);
        }
        this.sections = meta.map((m) => ({
          sectionId: m.sectionId,
          sectionName: m.sectionName || m.sectionId,
          questions: grouped.get(String(m.sectionId)) || [],
        }));
      } else {
        this.errorMessage = res?.message || 'Failed to load question paper.';
      }
    } catch (err: any) {
      this.errorMessage = err?.message || 'Failed to load question paper.';
    } finally {
      this.isLoading = false;
    }
  }

  label(i: number): string {
    return String.fromCharCode(65 + i);
  }
}
