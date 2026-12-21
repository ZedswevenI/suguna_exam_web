import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AppShellComponent } from '../../shared/components/app-shell/app-shell.component';
import { StorageService } from '../../core/services/storage.service';

@Component({
  selector: 'app-test-analysis',
  standalone: true,
  imports: [CommonModule, AppShellComponent],
  template: `
    <app-shell title="Assignment Summary">
      <div class="card border-0 shadow-sm rounded-4 p-4 mb-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div>
            <h5 class="fw-bold mb-1">{{ testName }}</h5>
            <p class="text-muted small mb-0">Submitted &amp; saved locally</p>
          </div>
          <div class="d-flex gap-2">
            <button class="btn btn-outline-primary btn-sm" (click)="retake()">
              <i class="fa-solid fa-rotate-right me-1"></i> Retake
            </button>
            <button class="btn btn-primary btn-sm" (click)="router.navigate(['/home'])">
              Back to Subjects
            </button>
          </div>
        </div>
      </div>

      <div class="card border-0 shadow-sm rounded-3">
        <div class="card-header bg-white fw-bold">Submitted Answers ({{ answers.length }})</div>
        <div class="table-responsive">
          <table class="table mb-0">
            <thead class="table-light">
              <tr>
                <th>#</th>
                <th>Question ID</th>
                <th>Your Answer</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let a of answers; let i = index">
                <td>{{ i + 1 }}</td>
                <td class="text-muted small">{{ a.questionId }}</td>
                <td class="fw-semibold">{{ a.answerRaw || 'Skipped' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </app-shell>
  `,
})
export class TestAnalysisComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);
  private readonly storage = inject(StorageService);

  testKey = '';
  testName = 'Assignment';
  answers: any[] = [];
  rawData: any = null;

  async ngOnInit(): Promise<void> {
    this.testKey = this.route.snapshot.paramMap.get('testKey') || '';
    const data = await this.storage.read(this.testKey);
    if (data) {
      this.rawData = data;
      this.testName = data?.testJson?.data?.testName || 'Assignment';
      this.answers = data?.result?.answers || [];
    }
  }

  async retake(): Promise<void> {
    if (!this.rawData) return;
    await this.storage.save(this.testKey, {
      ...this.rawData,
      completed: false,
      numberOfReattempts: (this.rawData.numberOfReattempts || 1) + 1,
    });
    this.router.navigate(['/test-player', this.testKey]);
  }
}
