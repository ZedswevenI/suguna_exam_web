import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AppShellComponent } from '../../shared/components/app-shell/app-shell.component';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { ExamParserService } from '../../core/services/exam-parser.service';
import { LatexHtmlComponent } from '../../shared/components/latex-html/latex-html.component';
import { PageLoaderComponent } from '../../shared/components/page-loader/page-loader.component';

@Component({
  selector: 'app-absent-exam-questions',
  standalone: true,
  imports: [CommonModule, AppShellComponent, LatexHtmlComponent, PageLoaderComponent],
  template: `
    <app-shell [title]="examName || 'Question Paper'">
      <div class="qp-head">
        <div>
          <div class="qp-kicker mono-code" *ngIf="examCode">{{ examCode }}</div>
          <h2 class="qp-title">{{ examName }}</h2>
          <p class="qp-sub">Question paper view for reference</p>
        </div>
        <button class="back-btn" (click)="router.navigate(['/exams'])">
          <i class="fa-solid fa-arrow-left"></i>
          <span>Back to Exams</span>
        </button>
      </div>

      <app-page-loader *ngIf="isLoading" message="Loading question paper..."></app-page-loader>

      <div *ngIf="errorMessage" class="err-banner">
        <i class="fa-solid fa-circle-exclamation"></i>
        <span>{{ errorMessage }}</span>
      </div>

      <ng-container *ngIf="!isLoading && sections.length">
        <div class="sec-tabs">
          <button
            *ngFor="let sec of sections; let i = index"
            type="button"
            class="sec-tab"
            [class.active]="selectedSection === i"
            (click)="selectedSection = i"
          >
            <span>{{ sec.sectionName }}</span>
            <span class="tab-count tabular-nums">{{ sec.questions.length }}</span>
          </button>
        </div>

        <div class="q-list">
          <article class="q-card" *ngFor="let q of sections[selectedSection]?.questions || []; let qi = index">
            <div class="q-head">
              <span class="q-num mono-code">Q{{ qi + 1 }}</span>
            </div>
            <div class="q-body">
              <div *ngIf="extractPassage(q)" class="passage-box">
                <div class="box-kicker">
                  <i class="fa-regular fa-newspaper"></i>
                  <span>{{ q.passageData?.title || 'PASSAGE' }}</span>
                </div>
                <app-latex-html [html]="extractPassage(q)" [fontSize]="14"></app-latex-html>
              </div>

              <app-latex-html [html]="questionStemHtml(q)" [fontSize]="15"></app-latex-html>

              <div *ngIf="q.leftColumn?.length && q.rightColumn?.length" class="table-responsive">
                <table class="table table-bordered table-sm align-middle mb-0">
                  <thead class="table-light">
                    <tr>
                      <th>Column I</th>
                      <th>Column II</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let row of matchRows(q)">
                      <td>
                        <div class="d-flex gap-2" *ngIf="row.left">
                          <strong>{{ row.left.label || row.left.key || '' }}.</strong>
                          <app-latex-html [html]="row.left.textHtml || row.left.text || ''" [fontSize]="13.5"></app-latex-html>
                        </div>
                      </td>
                      <td>
                        <div class="d-flex gap-2" *ngIf="row.right">
                          <strong>{{ row.right.label || row.right.key || '' }}.</strong>
                          <app-latex-html [html]="row.right.textHtml || row.right.text || ''" [fontSize]="13.5"></app-latex-html>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div class="opt-list" *ngIf="q.questionOptions?.length">
                <div *ngFor="let opt of q.questionOptions; let oi = index" class="opt-row">
                  <span class="opt-key mono-code">{{ label(oi) }}</span>
                  <div class="opt-content">
                    <app-latex-html [html]="opt.textHtml || opt.text || ''" [fontSize]="14"></app-latex-html>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </div>
      </ng-container>
    </app-shell>
  `,
  styles: [`
    .qp-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 18px; }
    .qp-kicker { font-size: 11px; font-weight: 700; color: #64748b; margin-bottom: 2px; }
    .qp-title { font-size: 20px; font-weight: 700; color: #0f172a; margin: 0; letter-spacing: -0.02em; }
    .qp-sub { font-size: 13px; color: #64748b; margin: 3px 0 0; }
    .back-btn { height: 36px; padding: 0 14px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; color: #1e293b; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; gap: 7px; cursor: pointer; }
    .back-btn:hover { background: #f8fafc; border-color: #94a3b8; }

    .state-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 48px 20px; text-align: center; }
    .err-banner { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 9px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 13px; }

    .sec-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .sec-tab { display: inline-flex; align-items: center; gap: 7px; border: 1px solid #cbd5e1; background: #fff; color: #475569; font-size: 13px; font-weight: 600; padding: 7px 14px; border-radius: 8px; cursor: pointer; }
    .sec-tab.active { background: #121734; border-color: #121734; color: #fff; }
    .tab-count { font-size: 11px; font-weight: 700; opacity: 0.78; }

    .q-list { display: flex; flex-direction: column; gap: 14px; }
    .q-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
    .q-head { padding: 10px 18px; border-bottom: 1px solid #eef2f6; background: #fafbfc; }
    .q-num { font-size: 12.5px; font-weight: 700; color: #0f172a; background: #e9edf3; padding: 2px 8px; border-radius: 5px; }
    .q-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 14px; }

    .passage-box { padding: 12px 14px; border-radius: 8px; background: #f8fafc; border-left: 3px solid #121734; }
    .box-kicker { display: inline-flex; align-items: center; gap: 6px; font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; color: #475569; margin-bottom: 6px; }

    .opt-list { display: flex; flex-direction: column; gap: 8px; }
    .opt-row { display: flex; align-items: flex-start; gap: 10px; padding: 9px 12px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; }
    .opt-key { width: 24px; height: 24px; border-radius: 6px; background: #e2e8f0; color: #1e293b; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .opt-content { flex: 1; min-width: 0; }
  `],
})
export class AbsentExamQuestionsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly parser = inject(ExamParserService);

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

  questionStemHtml(q: any): string {
    return this.parser.withAttachedImages(q, q?.questionHtml || q?.questionText || '');
  }

  extractPassage(q: any): string {
    return q?.passageData?.passageHtml || q?.passageHtml || '';
  }

  matchRows(q: any): Array<{ left: any; right: any }> {
    const left = Array.isArray(q?.leftColumn) ? q.leftColumn : [];
    const right = Array.isArray(q?.rightColumn) ? q.rightColumn : [];
    const len = Math.max(left.length, right.length);
    return Array.from({ length: len }, (_, i) => ({
      left: left[i] || null,
      right: right[i] || null,
    }));
  }

  label(i: number): string {
    return String.fromCharCode(65 + i);
  }
}
