import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AppShellComponent } from '../../shared/components/app-shell/app-shell.component';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { StorageService } from '../../core/services/storage.service';
import { NetworkService } from '../../core/services/network.service';
import { sanitizeApiMessage, toUserErrorMessage } from '../../core/utils/error-message.util';

@Component({
  selector: 'app-assignments',
  standalone: true,
  imports: [CommonModule, FormsModule, AppShellComponent],
  template: `
    <app-shell title="Assignments">
      <!-- Context Card -->
      <div class="card border-0 shadow-sm rounded-3 mb-4">
        <div class="card-body d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div class="d-flex align-items-center gap-3">
            <span class="text-muted small fw-semibold">Academic Year</span>
            <select
              *ngIf="academicYears.length"
              class="form-select form-select-sm w-auto"
              [(ngModel)]="selectedAcademicYear"
              (change)="onYearChange()"
            >
              <option *ngFor="let y of academicYears" [value]="y">{{ y }}</option>
            </select>
            <span *ngIf="!academicYears.length" class="fw-semibold">{{ selectedAcademicYear || 'Current' }}</span>
          </div>

          <span class="badge bg-primary-subtle text-primary px-3 py-2 fs-6">
            Class {{ classNo }}
          </span>
        </div>
      </div>

      <div *ngIf="isLoading" class="text-center py-5">
        <div class="spinner-border text-primary"></div>
        <div class="mt-2 text-muted">Loading subjects...</div>
      </div>

      <div *ngIf="errorMessage" class="alert alert-danger">{{ errorMessage }}</div>

      <div class="row g-3" *ngIf="!isLoading">
        <div class="col-12 col-sm-6 col-lg-4" *ngFor="let sub of subjects">
          <div
            class="card h-100 border-0 shadow-sm rounded-4 subject-card"
            role="button"
            (click)="openSubject(sub)"
          >
            <div class="card-body p-4 d-flex flex-column">
              <div class="d-flex align-items-center justify-content-between mb-3">
                <div class="icon-box">
                  <i class="fa-solid fa-book text-primary fs-4"></i>
                </div>
                <span class="badge bg-light text-dark border">{{ sub.subjectCode || 'SUB' }}</span>
              </div>
              <h5 class="fw-bold mb-1">{{ sub.subjectName || sub.name }}</h5>
              <p class="text-muted small mb-0 mt-auto">
                Click to view topics &amp; practice assignments
                <i class="fa-solid fa-arrow-right ms-1"></i>
              </p>
            </div>
          </div>
        </div>
      </div>
    </app-shell>
  `,
  styles: [`
    .subject-card {
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .subject-card:hover {
      transform: translateY(-3px);
      box-shadow: 0 0.5rem 1.25rem rgba(79, 70, 229, 0.12) !important;
    }
    .icon-box {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      background: #eef2ff;
      display: flex;
      align-items: center;
      justify-content: center;
    }
  `],
})
export class AssignmentsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly storage = inject(StorageService);
  private readonly network = inject(NetworkService);
  private readonly router = inject(Router);

  subjects: any[] = [];
  academicYears: string[] = [];
  selectedAcademicYear = '';
  classNo = 0;
  isLoading = false;
  errorMessage = '';

  async ngOnInit(): Promise<void> {
    const user = this.session.userData;
    if (!user) return;
    this.selectedAcademicYear = user.currentAcademicYear || user.academicYear || '';
    this.classNo = user.classNo || 0;
    const ay = user.ayHistory || [];
    this.academicYears = Array.from(new Set(ay.map((e) => String(e.academicYear))));

    await this.loadSubjects();
  }

  async onYearChange(): Promise<void> {
    const ay = this.session.userData?.ayHistory || [];
    const match = ay.find((e) => String(e.academicYear) === this.selectedAcademicYear);
    if (match?.classNo) this.classNo = match.classNo;
    await this.loadSubjects();
  }

  async loadSubjects(): Promise<void> {
    const user = this.session.userData;
    if (!user) return;
    this.isLoading = true;
    this.errorMessage = '';
    try {
      if (this.network.isOnline) {
        const res = await this.api.getAssignments(user.tenantId || '', user.admissionNo || '');
        if (res?.status === true) {
          this.subjects = res?.data?.subjects || [];
          await this.storage.save('subjects', res);
        } else {
          this.errorMessage = sanitizeApiMessage(res?.message, 'Unable to load subjects right now. Please try again.');
        }
      } else {
        const cached = await this.storage.read('subjects');
        if (cached?.data?.subjects) {
          this.subjects = cached.data.subjects;
        } else {
          this.errorMessage = 'You are offline and no saved subjects are available yet. Please connect to the internet and try again.';
        }
      }
    } catch (err: any) {
      const cached = await this.storage.read('subjects');
      if (cached?.data?.subjects) {
        this.subjects = cached.data.subjects;
      } else {
        this.errorMessage = toUserErrorMessage(err, 'Unable to load subjects right now. Please try again.');
      }
    } finally {
      this.isLoading = false;
    }
  }

  openSubject(sub: any): void {
    this.session.selectedSubject = {
      subjectId: sub.subjectId || sub._id || sub.id || '',
      subjectName: sub.subjectName || sub.name || '',
      subjectCode: sub.subjectCode || '',
    };
    this.router.navigate(['/topic-assignments'], {
      queryParams: {
        subjectName: this.session.selectedSubject.subjectName,
        classNo: this.classNo,
      },
    });
  }
}
