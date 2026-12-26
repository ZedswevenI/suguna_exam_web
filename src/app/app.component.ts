import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  RouterOutlet,
} from '@angular/router';
import { Subscription } from 'rxjs';
import { SyncService } from './core/services/sync.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet],
  template: `
    <div class="route-progress" *ngIf="isNavigating" aria-hidden="true">
      <div class="route-progress-bar"></div>
    </div>
    <router-outlet></router-outlet>
  `,
  styles: [`
    .route-progress {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      z-index: 9999;
      background-color: rgba(18, 23, 52, 0.08);
      overflow: hidden;
      pointer-events: none;
    }

    .route-progress-bar {
      height: 100%;
      width: 45%;
      background: linear-gradient(90deg, #121734 0%, #f5c400 50%, #121734 100%);
      animation: progressSlide 0.9s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }

    @keyframes progressSlide {
      0% { transform: translateX(-110%); }
      100% { transform: translateX(330%); }
    }
  `],
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly sync = inject(SyncService);
  private sub?: Subscription;
  private showTimer: any = null;
  private hideTimer: any = null;
  isNavigating = false;

  ngOnInit(): void {
    void this.sync.refreshPendingCount().catch(() => {});
    void this.sync.syncPendingExamSubmissions().catch(() => {});

    this.sub = this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        if (this.hideTimer) {
          clearTimeout(this.hideTimer);
          this.hideTimer = null;
        }
        if (!this.showTimer && !this.isNavigating) {
          this.showTimer = setTimeout(() => {
            this.showTimer = null;
            this.isNavigating = true;
          }, 180);
        }
      } else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        if (this.showTimer) {
          clearTimeout(this.showTimer);
          this.showTimer = null;
        }
        if (this.isNavigating) {
          this.hideTimer = setTimeout(() => {
            this.hideTimer = null;
            this.isNavigating = false;
          }, 100);
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    if (this.showTimer) clearTimeout(this.showTimer);
    if (this.hideTimer) clearTimeout(this.hideTimer);
  }
}
