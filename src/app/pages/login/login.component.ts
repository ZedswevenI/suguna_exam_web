import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { toUserErrorMessage, sanitizeApiMessage } from '../../core/utils/error-message.util';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="auth-shell">
      <!-- Left Editorial / Illustrated Panel -->
      <aside class="auth-brand-panel">
        <div class="brand-content">
          <!-- Brand Logo -->
          <header class="brand-logos">
            <img
              src="assets/z7i_logo.png"
              alt="Z7i Institute: JEE, NEET, Foundation"
              class="logo-img logo-img--z7i"
            />
          </header>

          <!-- Centered Editorial Headline -->
          <div class="brand-copy">
            <div class="eyebrow">
              ONLINE EXAMINATION PORTAL
            </div>
            <h1 class="brand-headline">
              Built for focus.<br />
              Ready for exam day.
            </h1>
          </div>

          <!-- Bespoke Editorial Illustration -->
          <div class="brand-illustration-wrap">
            <img
              src="assets/exam-hero-illustration.jpg"
              alt="Focused student taking an online exam at a study desk"
              class="brand-illustration"
            />
          </div>

          <!-- Specs Bar -->
          <div class="brand-bottom">
            <footer class="brand-specs">
              <div class="spec-item">
                <span class="spec-label">Auto-save</span>
                <span class="spec-value">Progress saved locally every 5s</span>
              </div>
              <div class="spec-item">
                <span class="spec-label">Exam Mode</span>
                <span class="spec-value">Fullscreen distraction-free player</span>
              </div>
              <div class="spec-item">
                <span class="spec-label">Analytics</span>
                <span class="spec-value">Section scores &amp; worked solutions</span>
              </div>
            </footer>
          </div>
        </div>
      </aside>

      <!-- Right Sign-In Desk -->
      <main class="auth-form-panel">
        <!-- Mobile Compact Brand Header -->
        <div class="mobile-brand-bar">
          <div class="mobile-logos">
            <img
              src="assets/z7i_logo.png"
              alt="Z7i Institute"
              class="mobile-logo-z7i"
            />
          </div>
        </div>

        <div class="form-desk">
          <!-- Top Utility Row (Desktop) -->
          <div class="desk-meta">
            <span class="desk-kicker">STUDENT ACCESS</span>
          </div>

          <div class="desk-heading">
            <h2>Sign in to your portal</h2>
            <p>
              Enter the enrolment number issued on your student ID card.
            </p>
          </div>

          <form (ngSubmit)="onLogin()" novalidate>
            <div class="field-group">
              <label for="enrolmentNo" class="field-label">
                Enrolment Number
              </label>
              <div class="field-wrap" [class.field-wrap--error]="!!errorMessage">
                <i class="fa-regular fa-id-card field-icon" aria-hidden="true"></i>
                <input
                  id="enrolmentNo"
                  type="text"
                  class="field-input"
                  [(ngModel)]="enrolmentNo"
                  (ngModelChange)="onInputChange()"
                  name="enrolmentNo"
                  placeholder="e.g. 9020642600001"
                  autocomplete="username"
                  autocapitalize="characters"
                  spellcheck="false"
                  autofocus
                  [disabled]="isLoading"
                />
                <button
                  *ngIf="enrolmentNo && !isLoading"
                  type="button"
                  class="field-clear"
                  (click)="clearInput()"
                  aria-label="Clear enrolment number"
                >
                  <i class="fa-solid fa-xmark"></i>
                </button>
              </div>
            </div>

            <div *ngIf="errorMessage" class="error-banner" role="alert">
              <i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
              <span>{{ errorMessage }}</span>
            </div>

            <button
              type="submit"
              class="submit-btn"
              [disabled]="isLoading"
            >
              <span *ngIf="isLoading" class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
              <span>{{ isLoading ? 'Signing in…' : 'Continue to Portal' }}</span>
              <i *ngIf="!isLoading" class="fa-solid fa-arrow-right submit-arrow" aria-hidden="true"></i>
            </button>
          </form>

          <!-- Practical Exam-Hall Notes -->
          <div class="lab-notes">
            <div class="lab-notes-title">Before you begin</div>
            <ul class="lab-notes-list">
              <li>
                <i class="fa-solid fa-check" aria-hidden="true"></i>
                <span>Keep this browser window open in fullscreen during live exams.</span>
              </li>
              <li>
                <i class="fa-solid fa-check" aria-hidden="true"></i>
                <span>Do not refresh mid-test. Saved responses stay intact if connectivity drops.</span>
              </li>
              <li>
                <i class="fa-solid fa-check" aria-hidden="true"></i>
                <span>Having trouble signing in? Contact your center exam coordinator.</span>
              </li>
            </ul>
          </div>
        </div>

        <footer class="desk-footer">
          <span>Z7i Institute</span>
          <span class="version-tag">v{{ appVersion }}</span>
        </footer>
      </main>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      font-family: var(--font-sans);
    }

    .auth-shell {
      display: grid;
      grid-template-columns: 1.18fr 1fr;
      height: 100vh;
      max-height: 100vh;
      overflow: hidden;
      background-color: #ffffff;
    }

    /* ── Left Illustrated Panel ───────────────────────────────────────────── */
    .auth-brand-panel {
      position: relative;
      background-color: #121734;
      color: #f8fafc;
      height: 100vh;
      overflow: hidden;
      display: flex;
      padding: clamp(20px, 3vh, 32px) clamp(28px, 3.5vw, 48px) clamp(18px, 2.8vh, 28px);
      border-right: 1px solid #1d244b;
    }

    .brand-content {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      min-height: 0;
      max-width: 620px;
      margin: 0 auto;
    }

    .brand-logos {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      margin-bottom: clamp(4px, 1vh, 12px);
    }

    .logo-img--z7i {
      height: clamp(36px, 5.5vh, 48px);
      width: auto;
      display: block;
    }

    .brand-illustration-wrap {
      position: relative;
      flex: 1 1 0;
      min-height: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      padding: 2px 0;
    }

    .brand-illustration {
      height: 100%;
      width: auto;
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      object-position: center;
      display: block;
      -webkit-mask-image: radial-gradient(ellipse 74% 80% at 50% 52%, #000 58%, transparent 100%);
      mask-image: radial-gradient(ellipse 74% 80% at 50% 52%, #000 58%, transparent 100%);
    }

    .brand-bottom {
      flex-shrink: 0;
      position: relative;
      z-index: 2;
      padding-top: clamp(6px, 1.2vh, 14px);
    }

    .brand-copy {
      flex-shrink: 0;
      margin: clamp(8px, 1.5vh, 16px) 0 0;
      text-align: center;
    }

    .eyebrow {
      display: inline-block;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.16em;
      color: #f5c400;
      margin-bottom: 8px;
    }

    .brand-headline {
      font-size: clamp(1.55rem, 3.2vh + 0.6vw, 2.35rem);
      line-height: 1.1;
      font-weight: 700;
      letter-spacing: -0.03em;
      color: #ffffff;
      margin: 0;
    }

    .brand-specs {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
      padding-top: clamp(10px, 1.6vh, 16px);
      border-top: 1px solid rgba(255, 255, 255, 0.14);
    }

    .spec-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 3px;
    }

    .spec-label {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #f5c400;
    }

    .spec-value {
      font-size: 12px;
      line-height: 1.4;
      color: #d7dcf0;
    }

    /* ── Right Sign-In Desk ───────────────────────────────────────────────── */
    .auth-form-panel {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      height: 100vh;
      overflow: hidden;
      background-color: #f8f9fb;
      padding: clamp(20px, 3vh, 32px) clamp(28px, 3.5vw, 48px) clamp(16px, 2.4vh, 24px);
    }

    .mobile-brand-bar {
      display: none;
    }

    .form-desk {
      width: 100%;
      max-width: 390px;
      margin: auto;
      padding: 8px 0;
    }

    .desk-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: clamp(14px, 2.5vh, 24px);
    }

    .desk-kicker {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #64748b;
    }

    .desk-heading {
      margin-bottom: clamp(16px, 2.8vh, 24px);
    }

    .desk-heading h2 {
      font-size: 27px;
      font-weight: 700;
      letter-spacing: -0.025em;
      color: #0f172a;
      margin: 0 0 8px;
    }

    .desk-heading p {
      font-size: 14px;
      line-height: 1.55;
      color: #475569;
      margin: 0;
    }

    .field-group {
      margin-bottom: 18px;
    }

    .field-label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 7px;
    }

    .field-wrap {
      display: flex;
      align-items: center;
      background-color: #ffffff;
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      padding: 0 12px;
      height: 50px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .field-wrap:focus-within {
      border-color: #1e1d72;
      box-shadow: 0 0 0 3px rgba(30, 29, 114, 0.12);
    }

    .field-wrap--error {
      border-color: #dc2626;
    }

    .field-wrap--error:focus-within {
      border-color: #dc2626;
      box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.12);
    }

    .field-icon {
      color: #64748b;
      font-size: 16px;
      margin-right: 10px;
      flex-shrink: 0;
    }

    .field-input {
      flex: 1;
      border: 0;
      outline: none;
      background: transparent;
      font-size: 15.5px;
      font-weight: 600;
      color: #0f172a;
      font-family: var(--font-mono);
      letter-spacing: 0.03em;
      width: 100%;
    }

    .field-input::placeholder {
      font-family: var(--font-sans);
      font-weight: 400;
      letter-spacing: normal;
      color: #94a3b8;
    }

    .field-clear {
      border: 0;
      background: transparent;
      color: #94a3b8;
      padding: 4px 6px;
      cursor: pointer;
      font-size: 13px;
      line-height: 1;
    }

    .field-clear:hover {
      color: #334155;
    }

    .error-banner {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      background-color: #fef2f2;
      border: 1px solid #fecaca;
      border-left: 3px solid #dc2626;
      color: #991b1b;
      border-radius: 6px;
      padding: 10px 12px;
      font-size: 13px;
      line-height: 1.45;
      margin-bottom: 16px;
    }

    .error-banner i {
      margin-top: 2px;
      flex-shrink: 0;
    }

    .submit-btn {
      width: 100%;
      height: 50px;
      border: 0;
      border-radius: 8px;
      background-color: #1e1d72;
      color: #ffffff;
      font-size: 15px;
      font-weight: 600;
      letter-spacing: 0.01em;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      cursor: pointer;
      transition: background-color 0.15s ease, transform 0.1s ease;
    }

    .submit-btn:hover:not(:disabled) {
      background-color: #131252;
    }

    .submit-btn:active:not(:disabled) {
      transform: translateY(1px);
    }

    .submit-btn:disabled {
      opacity: 0.72;
      cursor: not-allowed;
    }

    .submit-arrow {
      font-size: 13px;
      transition: transform 0.15s ease;
    }

    .submit-btn:hover:not(:disabled) .submit-arrow {
      transform: translateX(3px);
    }

    .lab-notes {
      margin-top: clamp(16px, 3vh, 28px);
      padding-top: clamp(12px, 2vh, 18px);
      border-top: 1px solid #e2e8f0;
    }

    .lab-notes-title {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #64748b;
      margin-bottom: 12px;
    }

    .lab-notes-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 9px;
    }

    .lab-notes-list li {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      font-size: 12.5px;
      line-height: 1.45;
      color: #475569;
    }

    .lab-notes-list i {
      color: #1e1d72;
      font-size: 11px;
      margin-top: 4px;
      flex-shrink: 0;
    }

    .desk-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      color: #94a3b8;
      padding-top: 16px;
      border-top: 1px solid #e2e8f0;
    }

    .version-tag {
      font-family: var(--font-mono);
      font-size: 11.5px;
      color: #64748b;
    }

    /* ── Responsive ───────────────────────────────────────────────────────── */
    @media (max-width: 991.98px) {
      .auth-shell {
        grid-template-columns: 1fr;
        height: auto;
        max-height: none;
        overflow: visible;
      }

      .auth-brand-panel {
        display: none;
      }

      .auth-form-panel {
        height: auto;
        min-height: 100vh;
        overflow: visible;
        padding: 20px 20px 24px;
      }

      .mobile-brand-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding-bottom: 18px;
        border-bottom: 1px solid #e2e8f0;
      }

      .mobile-logos {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .mobile-logo-z7i {
        height: 32px;
        width: auto;
      }

      .desk-meta {
        display: none;
      }

      .form-desk {
        padding: 28px 0;
      }
    }
  `],
})
export class LoginComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  enrolmentNo = '';
  isLoading = false;
  errorMessage = '';
  readonly appVersion = environment.appVersion;

  ngOnInit(): void {
    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'session_expired') {
      this.session.currentUser = null;
      this.errorMessage = 'Sign in again to continue. Saved exams will still be available in this browser.';
      return;
    }
    if (this.session.isLoggedIn) {
      this.router.navigate(['/exams']);
    }
  }

  onInputChange(): void {
    if (this.errorMessage) {
      this.errorMessage = '';
    }
  }

  clearInput(): void {
    this.enrolmentNo = '';
    this.errorMessage = '';
  }

  async onLogin(): Promise<void> {
    const regNo = this.enrolmentNo.trim();
    if (!regNo) {
      this.errorMessage = 'Please enter your enrolment or admission number to continue.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    try {
      const response = await this.api.login(regNo);
      if (response?.status === true && response?.data) {
        this.session.setSession(response);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const safeTarget =
          returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//') && returnUrl !== '/login'
            ? returnUrl
            : '/exams';
        this.router.navigateByUrl(safeTarget, { replaceUrl: true });
      } else {
        this.errorMessage = sanitizeApiMessage(response?.message, 'No active student record was found for that number.');
      }
    } catch (err: any) {
      this.errorMessage = toUserErrorMessage(
        err,
        'Unable to sign in right now. Please check your internet connection and try again.'
      );
    } finally {
      this.isLoading = false;
    }
  }
}
