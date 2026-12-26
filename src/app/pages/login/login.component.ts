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
      <div class="auth-card">
        <!-- Left Sign-In Desk -->
        <main class="auth-form-panel">
          <div class="desk-top">
            <span class="portal-pill">
              <i class="fa-solid fa-graduation-cap portal-pill-icon" aria-hidden="true"></i>
              <span>Student Portal</span>
            </span>
          </div>

          <div class="form-desk">
            <div class="desk-heading">
              <h1>Built for focus.<br />Ready for exam day.</h1>
              <p>Sign in to your examination desk using your student enrolment number.</p>
            </div>

            <form (ngSubmit)="onLogin()" novalidate>
              <div class="field-group">
                <label for="enrolmentNo" class="field-label">Enrolment Number</label>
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

              <button type="submit" class="submit-btn" [disabled]="isLoading">
                <span *ngIf="isLoading" class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
                <span>{{ isLoading ? 'Signing in…' : 'Continue to Portal' }}</span>
                <i *ngIf="!isLoading" class="fa-solid fa-arrow-right submit-arrow" aria-hidden="true"></i>
              </button>
            </form>

            <div class="lab-notes">
              <div class="lab-notes-title">Before you begin</div>
              <ul class="lab-notes-list">
                <li>
                  <i class="fa-solid fa-check" aria-hidden="true"></i>
                  <span>Keep this browser window open in fullscreen during live exams.</span>
                </li>
                <li>
                  <i class="fa-solid fa-check" aria-hidden="true"></i>
                  <span>Saved responses stay intact even if connectivity drops.</span>
                </li>
                <li>
                  <i class="fa-solid fa-check" aria-hidden="true"></i>
                  <span>Need help signing in? Contact your center exam coordinator.</span>
                </li>
              </ul>
            </div>
          </div>

          <footer class="desk-footer">
            <span>Z7i Institute · Online Examination Desk</span>
            <span class="version-tag">v{{ appVersion }}</span>
          </footer>
        </main>

        <!-- Right Visual Showcase Panel -->
        <aside class="auth-hero-panel">
          <img
            src="assets/exam-hero-illustration.jpg"
            alt="Focused student taking an online exam at a study desk"
            class="hero-bg-img"
          />
          <div class="hero-scrim" aria-hidden="true"></div>

          <!-- Top-left Frosted Brand Pill -->
          <div class="hero-brand-pill">
            <img
              src="assets/z7i_logo.png"
              alt="Z7i Institute: JEE, NEET, Foundation"
              class="hero-logo"
            />
          </div>

          <!-- Bottom Frosted Spec Strip -->
          <div class="hero-specs-card">
            <div class="spec-item">
              <span class="spec-label">Auto-save</span>
              <span class="spec-value">Saved locally every 5s</span>
            </div>
            <div class="spec-item">
              <span class="spec-label">Exam Mode</span>
              <span class="spec-value">Distraction-free fullscreen</span>
            </div>
            <div class="spec-item">
              <span class="spec-label">Analytics</span>
              <span class="spec-value">Scores &amp; worked solutions</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      font-family: var(--font-sans);
    }

    .auth-shell {
      min-height: 100vh;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background-color: #f3f6fb;
      background-image:
        radial-gradient(at 15% 15%, rgba(59, 130, 246, 0.1) 0px, transparent 50%),
        radial-gradient(at 85% 85%, rgba(200, 155, 60, 0.09) 0px, transparent 50%);
    }

    .auth-card {
      width: 100%;
      max-width: 980px;
      background-color: #ffffff;
      border-radius: 32px;
      box-shadow: 0 24px 80px -20px rgba(11, 23, 54, 0.14);
      padding: 14px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      align-items: stretch;
    }

    /* ── Left Sign-In Desk ───────────────────────────────────────────────── */
    .auth-form-panel {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 24px 32px 20px;
    }

    .desk-top {
      display: flex;
      align-items: center;
    }

    .portal-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 14px;
      border-radius: 9999px;
      background-color: #0b1736;
      color: #ffffff;
      font-size: 12px;
      font-weight: 600;
      box-shadow: 0 4px 12px -4px rgba(11, 23, 54, 0.25);
    }

    .portal-pill-icon {
      color: #e5b94e;
      font-size: 12px;
    }

    .form-desk {
      width: 100%;
      max-width: 360px;
      margin: 28px auto;
    }

    .desk-heading {
      margin-bottom: 24px;
    }

    .desk-heading h1 {
      font-family: var(--font-display);
      font-size: 27px;
      font-weight: 700;
      letter-spacing: -0.025em;
      line-height: 1.18;
      color: #0b1736;
      margin: 0 0 8px;
    }

    .desk-heading p {
      font-size: 13.5px;
      line-height: 1.55;
      color: #64748b;
      margin: 0;
    }

    .field-group {
      margin-bottom: 16px;
    }

    .field-label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: #334155;
      margin-bottom: 7px;
      padding-left: 6px;
    }

    .field-wrap {
      display: flex;
      align-items: center;
      background-color: #eef3fa;
      border: 1.5px solid transparent;
      border-radius: 9999px;
      padding: 0 18px;
      height: 48px;
      transition: background-color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .field-wrap:focus-within {
      background-color: #ffffff;
      border-color: rgba(59, 130, 246, 0.35);
      box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.1);
    }

    .field-wrap--error {
      background-color: #fef2f2;
      border-color: #fca5a5;
    }

    .field-wrap--error:focus-within {
      border-color: #dc2626;
      box-shadow: 0 0 0 4px rgba(220, 38, 38, 0.1);
    }

    .field-icon {
      color: #94a3b8;
      font-size: 15px;
      margin-right: 10px;
      flex-shrink: 0;
    }

    .field-input {
      flex: 1;
      border: 0;
      outline: none;
      background: transparent;
      font-size: 14.5px;
      font-weight: 600;
      color: #0b1736;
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
      color: #0b1736;
    }

    .error-banner {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      background-color: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      border-radius: 16px;
      padding: 10px 14px;
      font-size: 12.5px;
      font-weight: 500;
      line-height: 1.45;
      margin-bottom: 14px;
    }

    .error-banner i {
      margin-top: 2px;
      flex-shrink: 0;
    }

    .submit-btn {
      width: 100%;
      height: 48px;
      border: 0;
      border-radius: 9999px;
      background: linear-gradient(90deg, #0b1736 0%, #152a62 55%, #1e3a8a 100%);
      color: #ffffff;
      font-size: 14px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      cursor: pointer;
      box-shadow: 0 12px 28px -10px rgba(11, 23, 54, 0.45);
      transition: filter 0.15s ease, transform 0.12s ease;
    }

    .submit-btn:hover:not(:disabled) {
      filter: brightness(1.08);
    }

    .submit-btn:active:not(:disabled) {
      transform: translateY(1px);
    }

    .submit-btn:disabled {
      opacity: 0.65;
      cursor: not-allowed;
    }

    .submit-arrow {
      font-size: 12.5px;
      transition: transform 0.15s ease;
    }

    .submit-btn:hover:not(:disabled) .submit-arrow {
      transform: translateX(3px);
    }

    .lab-notes {
      margin-top: 24px;
      padding-top: 16px;
      border-top: 1px solid #eef2f6;
    }

    .lab-notes-title {
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #94a3b8;
      margin-bottom: 10px;
    }

    .lab-notes-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .lab-notes-list li {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      font-size: 12px;
      line-height: 1.45;
      color: #64748b;
    }

    .lab-notes-list i {
      color: #152a62;
      font-size: 10.5px;
      margin-top: 4px;
      flex-shrink: 0;
    }

    .desk-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: #94a3b8;
      padding-top: 8px;
    }

    .version-tag {
      font-family: var(--font-mono);
      font-size: 11px;
      color: #64748b;
    }

    /* ── Right Visual Showcase Panel ─────────────────────────────────────── */
    .auth-hero-panel {
      position: relative;
      border-radius: 24px;
      overflow: hidden;
      background: linear-gradient(180deg, #0b1736 0%, #152a62 100%);
      min-height: 540px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 18px;
    }

    .hero-bg-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center;
    }

    .hero-scrim {
      position: absolute;
      inset: 0;
      background: linear-gradient(
        180deg,
        rgba(11, 23, 54, 0.12) 0%,
        rgba(11, 23, 54, 0.2) 55%,
        rgba(11, 23, 54, 0.82) 100%
      );
      pointer-events: none;
    }

    .hero-brand-pill {
      position: relative;
      z-index: 2;
      align-self: flex-start;
      display: inline-flex;
      align-items: center;
      padding: 7px 14px;
      border-radius: 9999px;
      background: rgba(11, 23, 54, 0.78);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 8px 24px -8px rgba(11, 23, 54, 0.45);
    }

    .hero-logo {
      height: 26px;
      width: auto;
      display: block;
    }

    .hero-specs-card {
      position: relative;
      z-index: 2;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      padding: 14px 16px;
      border-radius: 18px;
      background: rgba(11, 23, 54, 0.72);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.14);
    }

    .spec-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .spec-label {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #e5b94e;
    }

    .spec-value {
      font-size: 11.5px;
      line-height: 1.35;
      color: #e2e8f0;
    }

    /* ── Responsive ───────────────────────────────────────────────────────── */
    @media (max-width: 991.98px) {
      .auth-shell {
        padding: 16px;
      }

      .auth-card {
        grid-template-columns: 1fr;
        max-width: 480px;
        border-radius: 26px;
      }

      .auth-hero-panel {
        order: -1;
        min-height: 210px;
        border-radius: 18px;
      }

      .hero-specs-card {
        display: none;
      }

      .auth-form-panel {
        padding: 18px 18px 16px;
      }

      .form-desk {
        margin: 18px auto;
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
    if (this.isLoading) return;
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
