import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { SessionService } from '../../../core/services/session.service';
import { NetworkService } from '../../../core/services/network.service';
import { SyncService } from '../../../core/services/sync.service';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="d-flex min-vh-100">
      <!-- Sidebar -->
      <aside class="sidebar d-flex flex-column text-white" [class.sidebar-open]="mobileMenuOpen">
        <div class="p-3">
          <div class="d-flex align-items-center justify-content-between mb-3">
            <div class="fw-bold fs-5 d-flex align-items-center gap-2">
              <i class="fa-solid fa-graduation-cap"></i>
              <span>Suguna Exam</span>
            </div>
            <button class="btn btn-sm btn-outline-light d-lg-none" (click)="mobileMenuOpen = false">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div class="user-card p-3 rounded-3 mb-3">
            <div class="d-flex align-items-center gap-3">
              <div class="avatar-circle">{{ firstLetter }}</div>
              <div class="overflow-hidden">
                <div class="fw-semibold text-truncate">{{ user?.name || 'Student' }}</div>
                <div class="small text-white-50 text-truncate">ENo: {{ user?.admissionNo || '-' }}</div>
                <div class="small text-white-50 text-truncate" *ngIf="user?.batchCode">
                  Batch: {{ user?.batchCode }}
                </div>
              </div>
            </div>
          </div>

          <div class="text-uppercase small text-white-50 fw-semibold px-2 mb-2" style="font-size: 11px; letter-spacing: 1px;">
            Navigation
          </div>

          <nav class="nav flex-column gap-1">
            <a class="nav-link" routerLink="/exams" routerLinkActive="active" (click)="mobileMenuOpen = false">
              <i class="fa-solid fa-file-pen me-2"></i> Exams
            </a>
          </nav>
        </div>

        <div class="mt-auto p-3 border-top border-white border-opacity-10">
          <button class="btn btn-outline-light btn-sm w-100" (click)="logout()">
            <i class="fa-solid fa-right-from-bracket me-2"></i> Logout
          </button>
          <div class="text-center text-white-50 mt-2" style="font-size: 11px;">
            v{{ appVersion }} • Web Portal
          </div>
        </div>
      </aside>

      <!-- Main content -->
      <div class="flex-grow-1 d-flex flex-column min-w-0">
        <header class="bg-white border-bottom px-3 px-md-4 py-2 d-flex align-items-center justify-content-between sticky-top">
          <div class="d-flex align-items-center gap-2">
            <button class="btn btn-outline-secondary btn-sm d-lg-none" (click)="mobileMenuOpen = true">
              <i class="fa-solid fa-bars"></i>
            </button>
            <h5 class="mb-0 fw-semibold">{{ title }}</h5>
          </div>

          <div class="d-flex align-items-center gap-2">
            <button
              *ngIf="(sync.pendingCount$ | async) as pending"
              class="btn btn-warning btn-sm fw-semibold"
              (click)="syncNow()"
              title="Click to sync pending exam submissions"
            >
              <i class="fa-solid fa-cloud-arrow-up me-1"></i>
              {{ pending }} Pending Sync
            </button>

            <span
              class="badge rounded-pill px-3 py-2"
              [class.bg-success-subtle]="network.online$ | async"
              [class.text-success]="network.online$ | async"
              [class.bg-danger-subtle]="!(network.online$ | async)"
              [class.text-danger]="!(network.online$ | async)"
            >
              <i class="fa-solid fa-circle me-1" style="font-size: 8px;"></i>
              {{ (network.online$ | async) ? 'Online' : 'Offline Mode' }}
            </span>
          </div>
        </header>

        <main class="flex-grow-1 p-3 p-md-4">
          <ng-content></ng-content>
        </main>
      </div>
    </div>
  `,
  styles: [`
    .sidebar {
      width: 265px;
      min-width: 265px;
      background: #3730a3;
      transition: transform 0.2s ease;
    }
    .user-card {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12);
    }
    .avatar-circle {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: #6366f1;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 18px;
      flex-shrink: 0;
    }
    .nav-link {
      color: rgba(255, 255, 255, 0.8);
      border-radius: 8px;
      padding: 10px 12px;
      font-weight: 500;
    }
    .nav-link:hover, .nav-link.active {
      background: rgba(255, 255, 255, 0.14);
      color: #fff;
    }
    @media (max-width: 991.98px) {
      .sidebar {
        position: fixed;
        top: 0;
        left: 0;
        bottom: 0;
        z-index: 1050;
        transform: translateX(-100%);
      }
      .sidebar.sidebar-open {
        transform: translateX(0);
      }
    }
  `],
})
export class AppShellComponent {
  @Input() title = 'Exams';
  mobileMenuOpen = false;
  appVersion = environment.appVersion;

  readonly session = inject(SessionService);
  readonly network = inject(NetworkService);
  readonly sync = inject(SyncService);
  private readonly router = inject(Router);

  get user() {
    return this.session.userData;
  }

  get firstLetter(): string {
    const name = this.user?.name || 'S';
    return name.charAt(0).toUpperCase();
  }

  async syncNow(): Promise<void> {
    await this.sync.syncPendingExamSubmissions();
  }

  logout(): void {
    this.session.logout();
  }
}
