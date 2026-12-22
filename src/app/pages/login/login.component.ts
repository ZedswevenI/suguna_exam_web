import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-page d-flex align-items-center justify-content-center min-vh-100 p-3">
      <div class="card shadow-lg border-0 rounded-4 overflow-hidden" style="max-width: 440px; width: 100%;">
        <div class="card-header text-white text-center py-4 border-0" style="background: linear-gradient(135deg, #4f46e5, #3730a3);">
          <div class="mb-2">
            <i class="fa-solid fa-graduation-cap fa-2x"></i>
          </div>
          <h4 class="fw-bold mb-1">Suguna Exam Portal</h4>
          <p class="small text-white-50 mb-0">Sign in with your Enrolment Number</p>
        </div>

        <div class="card-body p-4">
          <form (ngSubmit)="onLogin()">
            <div class="mb-3">
              <label class="form-label fw-semibold">Enrolment / Admission Number</label>
              <div class="input-group input-group-lg">
                <span class="input-group-text bg-light border-end-0">
                  <i class="fa-solid fa-id-card text-muted"></i>
                </span>
                <input
                  type="text"
                  class="form-control border-start-0"
                  [(ngModel)]="enrolmentNo"
                  name="enrolmentNo"
                  placeholder="Enter your enrolment number"
                  autocomplete="username"
                  [disabled]="isLoading"
                />
              </div>
            </div>

            <div *ngIf="errorMessage" class="alert alert-danger py-2 small">
              <i class="fa-solid fa-circle-exclamation me-1"></i> {{ errorMessage }}
            </div>

            <button
              type="submit"
              class="btn btn-primary btn-lg w-100 fw-semibold"
              style="background: #4f46e5; border-color: #4f46e5;"
              [disabled]="isLoading"
            >
              <span *ngIf="isLoading" class="spinner-border spinner-border-sm me-2"></span>
              {{ isLoading ? 'Signing in...' : 'Login' }}
            </button>
          </form>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-page {
      background: linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%);
    }
  `],
})
export class LoginComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  enrolmentNo = '';
  isLoading = false;
  errorMessage = '';

  ngOnInit(): void {
    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'session_expired') {
      this.session.currentUser = null;
      this.errorMessage = 'You were logged out because this account logged in on another browser.';
      return;
    }
    if (this.session.isLoggedIn) {
      this.router.navigate(['/exams']);
    }
  }

  async onLogin(): Promise<void> {
    const regNo = this.enrolmentNo.trim();
    if (!regNo) {
      this.errorMessage = 'Please enter your enrolment number to login.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    try {
      const response = await this.api.login(regNo);
      if (response?.status === true && response?.data) {
        this.session.setSession(response);
        this.router.navigate(['/exams']);
      } else {
        this.errorMessage = response?.message || 'Student not found';
      }
    } catch (err: any) {
      this.errorMessage =
        err?.error?.message || err?.message || 'Unable to login. Check your connection.';
    } finally {
      this.isLoading = false;
    }
  }
}
