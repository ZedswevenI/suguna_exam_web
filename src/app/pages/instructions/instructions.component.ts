import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { StorageService } from '../../core/services/storage.service';
import { LatexHtmlComponent } from '../../shared/components/latex-html/latex-html.component';

@Component({
  selector: 'app-instructions',
  standalone: true,
  imports: [CommonModule, LatexHtmlComponent],
  template: `
    <div class="min-vh-100 bg-light py-4 px-3">
      <div class="container" style="max-width: 900px;">
        <div class="card border-0 shadow-sm rounded-4 overflow-hidden">
          <div class="card-header text-white py-3 px-4" style="background: #4f46e5;">
            <h5 class="mb-0 fw-bold">
              <i class="fa-solid fa-circle-info me-2"></i>
              {{ title || 'Exam Instructions' }}
            </h5>
          </div>

          <div class="card-body p-4">
            <div *ngIf="isLoading" class="text-center py-5">
              <div class="spinner-border text-primary"></div>
            </div>

            <div *ngIf="!isLoading">
              <div class="mb-3 p-3 bg-light rounded-3 d-flex flex-wrap gap-4 small">
                <div><strong>Name:</strong> {{ examName }}</div>
                <div *ngIf="duration"><strong>Duration:</strong> {{ duration }} mins</div>
                <div *ngIf="totalQuestions"><strong>Questions:</strong> {{ totalQuestions }}</div>
                <div *ngIf="totalMarks"><strong>Total Marks:</strong> {{ totalMarks }}</div>
              </div>

              <div *ngIf="contentHtml; else defaultInstr" class="border rounded-3 p-3 bg-white">
                <app-latex-html [html]="contentHtml" [fontSize]="15"></app-latex-html>
              </div>

              <ng-template #defaultInstr>
                <div class="border rounded-3 p-3 bg-white">
                  <ul class="mb-0">
                    <li>Read each question carefully before selecting your answer.</li>
                    <li>Your answers and remaining time are automatically backed up locally.</li>
                    <li>If your internet disconnects during the exam, you can continue answering; keep this tab open or resume from the Exams page once reconnected to submit.</li>
                    <li>Click <strong>Submit Test</strong> only when you are ready to finish.</li>
                  </ul>
                </div>
              </ng-template>
            </div>
          </div>

          <div class="card-footer bg-white border-top px-4 py-3 d-flex justify-content-between">
            <button class="btn btn-outline-secondary" (click)="onDecline()">
              <i class="fa-solid fa-arrow-left me-1"></i> Back
            </button>
            <button class="btn btn-success px-4 fw-semibold" (click)="onAccept()">
              I Agree & Start Test <i class="fa-solid fa-arrow-right ms-1"></i>
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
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

  async ngOnInit(): Promise<void> {
    this.testKey = this.route.snapshot.paramMap.get('testKey') || '';
    const data = await this.storage.read(this.testKey);
    if (data) {
      this.examName = data.examName || data.data?.testName || 'Test';
      this.duration = Number(data.duration || data.data?.duration || 0);
      this.totalQuestions = Number(data.totalQuestions || data.data?.questions?.length || 0);
      this.totalMarks = Number(data.totalMarks || 0);
      const instr = data.instructions || data.data?.instructions;
      if (instr && typeof instr === 'object') {
        this.title = instr.title || '';
        this.contentHtml = instr.contentHtml || '';
      }
    }
    this.isLoading = false;
  }

  async onAccept(): Promise<void> {
    if (this.testKey.startsWith('exam_')) {
      try {
        const el = document.documentElement as any;
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      } catch {
        // Test player will show a fullscreen lock prompt if browser blocked it
      }
    }
    this.router.navigate(['/test-player', this.testKey]);
  }

  onDecline(): void {
    if (this.testKey.startsWith('exam_')) {
      this.router.navigate(['/exams']);
    } else {
      this.router.navigate(['/home']);
    }
  }
}
