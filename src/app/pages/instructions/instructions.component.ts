import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { StorageService } from '../../core/services/storage.service';
import { LatexHtmlComponent } from '../../shared/components/latex-html/latex-html.component';
import { PageLoaderComponent } from '../../shared/components/page-loader/page-loader.component';
import { toUserErrorMessage } from '../../core/utils/error-message.util';

@Component({
  selector: 'app-instructions',
  standalone: true,
  imports: [CommonModule, LatexHtmlComponent, PageLoaderComponent],
  template: `
    <div class="inst-page">
      <header class="inst-header">
        <div class="inst-container inst-header-inner">
          <div>
            <div class="inst-kicker">READ CAREFULLY BEFORE STARTING</div>
            <h1 class="inst-title">{{ title || 'Exam Instructions' }}</h1>
          </div>
          <button type="button" class="back-btn" (click)="onDecline()">
            <i class="fa-solid fa-arrow-left"></i>
            <span>Back</span>
          </button>
        </div>
      </header>

      <main class="inst-container inst-main">
        <app-page-loader *ngIf="isLoading" message="Preparing exam instructions..."></app-page-loader>

        <div *ngIf="!isLoading" class="inst-card">
          <!-- Meta Strip -->
          <div class="inst-meta tabular-nums">
            <div class="meta-cell">
              <span class="meta-label">Assessment</span>
              <strong>{{ examName }}</strong>
            </div>
            <div class="meta-cell" *ngIf="duration">
              <span class="meta-label">Duration</span>
              <strong>{{ duration }} min</strong>
            </div>
            <div class="meta-cell" *ngIf="totalQuestions">
              <span class="meta-label">Questions</span>
              <strong>{{ totalQuestions }}</strong>
            </div>
            <div class="meta-cell" *ngIf="totalMarks">
              <span class="meta-label">Total Marks</span>
              <strong>{{ totalMarks }}</strong>
            </div>
          </div>

          <div class="inst-body">
            <div *ngIf="contentHtml; else defaultInstr" class="instr-html">
              <app-latex-html [html]="contentHtml" [fontSize]="14.5"></app-latex-html>
            </div>

            <ng-template #defaultInstr>
              <ul class="default-list">
                <li>Read each question carefully before selecting your answer.</li>
                <li>Your answers and remaining time are automatically saved locally every 5 seconds.</li>
                <li>If your internet disconnects during the exam, continue answering normally. Your responses remain backed up until connection is restored.</li>
                <li>Click <strong>Submit Test</strong> only when you are ready to finish.</li>
              </ul>
            </ng-template>
          </div>

          <p *ngIf="startError" class="alert alert-danger mx-3" role="alert">{{ startError }}</p>
          <div class="inst-foot">
            <button type="button" class="ui-btn ui-btn--secondary" (click)="onDecline()">
              <i class="fa-solid fa-arrow-left"></i>
              <span>Go Back</span>
            </button>
            <button type="button" class="ui-btn ui-btn--primary" [disabled]="isStarting" (click)="onAccept()">
              <span>I Agree &amp; Start Test</span>
              <i class="fa-solid fa-arrow-right"></i>
            </button>
          </div>
        </div>
      </main>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .inst-page { min-height: 100vh; background: transparent; display: flex; flex-direction: column; }
    .inst-container { width: 100%; max-width: 920px; margin: 0 auto; padding: 0 20px; }

    .inst-header { background: linear-gradient(90deg, #0b1736 0%, #152a62 100%); color: #fff; padding: 18px 0; border-bottom: 1px solid rgba(255,255,255,0.1); }
    .inst-header-inner { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
    .inst-kicker { font-size: 10px; font-weight: 700; letter-spacing: 0.14em; color: #e5b94e; margin-bottom: 2px; }
    .inst-title { font-family: var(--font-display); font-size: 20px; font-weight: 700; letter-spacing: -0.02em; margin: 0; }
    .back-btn { display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 15px; border-radius: 9999px; border: 1px solid rgba(255,255,255,0.22); background: rgba(255,255,255,0.08); color: #f1f5f9; font-size: 12.5px; font-weight: 600; cursor: pointer; }
    .back-btn:hover { background: rgba(255,255,255,0.16); }

    .inst-main { padding-top: 26px; padding-bottom: 44px; flex: 1; }
    .inst-card { background: rgba(255,255,255,0.92); backdrop-filter: blur(20px); border: 1px solid rgba(255,255,255,0.98); border-radius: 22px; overflow: hidden; box-shadow: 0 16px 40px -18px rgba(11, 23, 54, 0.14); }

    .inst-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; padding: 18px 24px; background: #eef3fa; border-bottom: 1px solid #e2e8f0; }
    .meta-cell { display: flex; flex-direction: column; gap: 2px; font-size: 14px; color: #0b1736; }
    .meta-label { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; }

    .inst-body { padding: 24px; color: #1e293b; line-height: 1.65; }
    .default-list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 10px; font-size: 14px; }

    .inst-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; padding: 16px 24px; background: #f8fafc; border-top: 1px solid #e2e8f0; }
    .ui-btn { height: 42px; padding: 0 22px; border-radius: 9999px; border: 1px solid transparent; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; gap: 8px; cursor: pointer; transition: all 0.15s ease; }
    .ui-btn--primary { background: linear-gradient(90deg, #0b1736 0%, #152a62 55%, #1e3a8a 100%); color: #fff; box-shadow: 0 8px 20px -8px rgba(11, 23, 54, 0.35); }
    .ui-btn--primary:hover { filter: brightness(1.08); }
    .ui-btn--secondary { background: #fff; border-color: #cbd5e1; color: #0b1736; }
    .ui-btn--secondary:hover { background: #f1f5f9; }
  `],
})
export class InstructionsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly storage = inject(StorageService);

  testKey = '';
  title = '';
  contentHtml = '';
  examName = '';
  duration = 0;
  totalQuestions = 0;
  totalMarks = 0;
  isLoading = true;
  isStarting = false;
  startError = '';

  async ngOnInit(): Promise<void> {
    this.testKey = this.route.snapshot.paramMap.get('testKey') || '';
    const data = await this.storage.read(this.testKey);
    if (!data) {
      this.onDecline();
      return;
    }
    if (data.completed) {
      if (this.testKey.startsWith('exam_')) {
        const examId = this.testKey.replace(/^exam_/, '');
        this.router.navigate(['/exam-analysis', examId], {
          replaceUrl: true,
          state: { examId, examCode: data.examCode || '', examName: data.examName || 'Exam' },
        });
      } else {
        this.router.navigate(['/test-analysis', this.testKey], { replaceUrl: true });
      }
      return;
    }
    this.examName = data.examName || data.data?.testName || 'Test';
    this.duration = Number(data.duration || data.data?.duration || 0);
    this.totalQuestions = Number(data.totalQuestions || data.data?.questions?.length || 0);
    this.totalMarks = Number(data.totalMarks || 0);
    const instr = data.instructions || data.data?.instructions;
    if (instr && typeof instr === 'object') {
      this.title = instr.title || '';
      this.contentHtml = instr.contentHtml || '';
    }
    this.isLoading = false;
  }

  async onAccept(): Promise<void> {
    if (this.isStarting) return;
    this.isStarting = true;
    const isSEB = /\bSEB\//i.test(navigator.userAgent || '');
    const isExam = this.testKey.startsWith('exam_');
    if (isExam && !isSEB) {
      try {
        const el = document.documentElement as any;
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      } catch {
        // Test player will prompt fullscreen if browser blocked it
      }
    }
    try {
      if (isExam) {
        const scope = this.storage.scope;
        const data = await this.storage.read(this.testKey, scope);
        if (!data?.paperAccess || !scope) {
          this.startError = 'Please go back to the exam list and download this paper again.';
          return;
        }
        await this.storage.updateExam(this.testKey.slice(5), { instructionsAccepted: true }, scope);
      }
      await this.router.navigate(['/test-player', this.testKey], { replaceUrl: true });
    } catch (err: any) {
      this.startError = toUserErrorMessage(err, 'Unable to open this exam right now. Please go back and try again.');
    } finally {
      this.isStarting = false;
    }
  }

  onDecline(): void {
    if (this.testKey.startsWith('exam_')) {
      this.router.navigate(['/exams']);
    } else {
      this.router.navigate(['/home']);
    }
  }
}
