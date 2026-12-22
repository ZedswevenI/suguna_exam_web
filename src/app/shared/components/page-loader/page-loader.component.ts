import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-page-loader',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="loader-wrap" [class.loader-wrap--full]="fullscreen" role="status" aria-live="polite">
      <div class="loader-card">
        <div class="loader-ring" aria-hidden="true"></div>
        <div class="loader-text">
          <div class="loader-title">{{ message }}</div>
          <div class="loader-sub" *ngIf="subMessage">{{ subMessage }}</div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .loader-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 64px 20px;
      width: 100%;
    }

    .loader-wrap--full {
      min-height: 100vh;
      background-color: #f4f6f9;
    }

    .loader-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
      text-align: center;
    }

    .loader-ring {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 3px solid #e2e8f0;
      border-top-color: #121734;
      animation: loaderSpin 0.72s linear infinite;
    }

    .loader-title {
      font-size: 14px;
      font-weight: 600;
      color: #0f172a;
    }

    .loader-sub {
      font-size: 12.5px;
      color: #64748b;
      margin-top: 2px;
    }

    @keyframes loaderSpin {
      to { transform: rotate(360deg); }
    }
  `],
})
export class PageLoaderComponent {
  @Input() message = 'Loading...';
  @Input() subMessage = '';
  @Input() fullscreen = false;
}
