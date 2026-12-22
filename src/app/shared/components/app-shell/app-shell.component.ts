import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { SessionService } from '../../../core/services/session.service';
import { NetworkService } from '../../../core/services/network.service';
import { SyncService } from '../../../core/services/sync.service';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="shell-root">
      <!-- Mobile backdrop -->
      <div
        *ngIf="mobileMenuOpen"
        class="sidebar-backdrop d-lg-none"
        (click)="mobileMenuOpen = false"
      ></div>

      <!-- Sidebar -->
      <aside class="sidebar" [class.sidebar-open]="mobileMenuOpen">
        <div class="sidebar-top">
          <!-- Brand header -->
          <div class="brand-row">
            <a routerLink="/exams" class="brand-link" (click)="mobileMenuOpen = false">
              <img src="assets/z7i_logo.png" alt="Z7i Institute" class="brand-logo" />
            </a>
            <button
              class="mobile-close-btn"
              (click)="mobileMenuOpen = false"
              aria-label="Close navigation"
            >
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <!-- Student profile card -->
          <div class="student-card">
            <div class="student-row">
              <div class="avatar-badge">{{ firstLetter }}</div>
              <div class="student-info">
                <div class="student-name" [title]="user?.name || 'Student'">
                  {{ user?.name || 'Student' }}
                </div>
                <div class="student-id mono-code">
                  {{ user?.admissionNo || '-' }}
                </div>
              </div>
            </div>
            <div class="student-chips" *ngIf="user?.batchCode || user?.classNo">
              <span class="info-chip mono-code" *ngIf="user?.batchCode">{{ user?.batchCode }}</span>
              <span class="info-chip" *ngIf="user?.classNo">Class {{ user?.classNo }}</span>
            </div>
          </div>

          <!-- Navigation -->
          <div class="nav-label">Workspace</div>
          <nav class="nav-list">
            <a
              class="nav-item"
              routerLink="/exams"
              routerLinkActive="active"
              (click)="mobileMenuOpen = false"
            >
              <span class="nav-indicator" aria-hidden="true"></span>
              <i class="fa-solid fa-file-signature nav-icon"></i>
              <span>Mock Exams</span>
            </a>
            <a
              class="nav-item"
              routerLink="/bookmarks"
              routerLinkActive="active"
              (click)="mobileMenuOpen = false"
            >
              <span class="nav-indicator" aria-hidden="true"></span>
              <i class="fa-solid fa-bookmark nav-icon"></i>
              <span>Bookmarked Questions</span>
            </a>
          </nav>
        </div>

        <!-- Bottom actions -->
        <div class="sidebar-bottom">
          <button class="logout-btn" (click)="logout()">
            <i class="fa-solid fa-arrow-right-from-bracket"></i>
            <span>Sign out</span>
          </button>
          <div class="version-meta">
            <span>Z7i Exam Portal</span>
            <span class="mono-code">v{{ appVersion }}</span>
          </div>
        </div>
      </aside>

      <!-- Main Area -->
      <div class="shell-main">
        <header class="topbar">
          <div class="topbar-left">
            <button
              class="menu-toggle"
              (click)="mobileMenuOpen = true"
              aria-label="Open navigation"
            >
              <i class="fa-solid fa-bars"></i>
            </button>
            <div class="topbar-title-group">
              <h1 class="topbar-title">{{ title }}</h1>
              <span class="topbar-branch d-none d-sm-inline" *ngIf="user?.centerName">
                {{ user?.centerName }}
              </span>
            </div>
          </div>

          <div class="topbar-right">
            <button
              *ngIf="(sync.pendingCount$ | async) as pending"
              class="sync-btn"
              (click)="syncNow()"
              title="Click to sync pending exam submissions"
            >
              <i class="fa-solid fa-cloud-arrow-up"></i>
              <span>{{ pending }} Pending Sync</span>
            </button>

            <span
              class="conn-pill"
              [class.conn-pill--offline]="!(network.online$ | async)"
            >
              <span class="conn-dot"></span>
              <span>{{ (network.online$ | async) ? 'Online' : 'Offline' }}</span>
            </span>
          </div>
        </header>

        <main class="shell-content">
          <div class="content-inner">
            <ng-content></ng-content>
          </div>
        </main>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
    }

    .shell-root {
      display: flex;
      min-height: 100vh;
      background-color: #f4f6f9;
    }

    /* ── Sidebar ──────────────────────────────────────────────────────────── */
    .sidebar {
      width: 244px;
      min-width: 244px;
      background-color: #121734;
      color: #f8fafc;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border-right: 1px solid #1e254d;
      position: sticky;
      top: 0;
      height: 100vh;
      z-index: 1040;
      transition: transform 0.2s ease;
    }

    .sidebar-top {
      padding: 20px 16px 12px;
      display: flex;
      flex-direction: column;
    }

    .brand-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 2px 4px 18px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      margin-bottom: 18px;
    }

    .brand-link {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      text-decoration: none;
    }

    .brand-logo {
      height: 36px;
      width: auto;
      display: block;
    }

    .mobile-close-btn {
      display: none;
      border: 0;
      background: rgba(255, 255, 255, 0.1);
      color: #fff;
      width: 30px;
      height: 30px;
      border-radius: 6px;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      margin-left: 8px;
    }

    /* Student card */
    .student-card {
      background-color: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.09);
      border-radius: 10px;
      padding: 12px;
      margin-bottom: 22px;
    }

    .student-row {
      display: flex;
      align-items: center;
      gap: 11px;
    }

    .avatar-badge {
      width: 38px;
      height: 38px;
      border-radius: 9px;
      background-color: #f5c400;
      color: #121734;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 16px;
      flex-shrink: 0;
    }

    .student-info {
      min-width: 0;
      flex: 1;
    }

    .student-name {
      font-size: 13px;
      font-weight: 700;
      color: #ffffff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.3;
    }

    .student-id {
      font-size: 11px;
      color: #a5b0d4;
      margin-top: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .student-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    .info-chip {
      font-size: 10.5px;
      font-weight: 600;
      color: #d7dcf0;
      background-color: rgba(255, 255, 255, 0.08);
      padding: 2px 7px;
      border-radius: 4px;
    }

    /* Navigation */
    .nav-label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: #7c88b2;
      padding: 0 10px;
      margin-bottom: 8px;
    }

    .nav-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .nav-item {
      position: relative;
      display: flex;
      align-items: center;
      gap: 11px;
      padding: 10px 12px;
      border-radius: 8px;
      color: #c5cde8;
      text-decoration: none;
      font-size: 13.5px;
      font-weight: 600;
      transition: background-color 0.15s ease, color 0.15s ease;
    }

    .nav-indicator {
      position: absolute;
      left: 0;
      top: 8px;
      bottom: 8px;
      width: 3px;
      border-radius: 0 3px 3px 0;
      background-color: transparent;
      transition: background-color 0.15s ease;
    }

    .nav-icon {
      font-size: 14px;
      width: 18px;
      text-align: center;
      color: #8f9bc4;
    }

    .nav-item:hover {
      background-color: rgba(255, 255, 255, 0.07);
      color: #ffffff;
    }

    .nav-item:hover .nav-icon {
      color: #ffffff;
    }

    .nav-item.active {
      background-color: rgba(255, 255, 255, 0.1);
      color: #ffffff;
    }

    .nav-item.active .nav-indicator {
      background-color: #f5c400;
    }

    .nav-item.active .nav-icon {
      color: #f5c400;
    }

    /* Footer */
    .sidebar-bottom {
      padding: 14px 16px 16px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    .logout-btn {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 9px 12px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background-color: transparent;
      color: #e2e8f0;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }

    .logout-btn:hover {
      background-color: rgba(239, 68, 68, 0.14);
      border-color: rgba(239, 68, 68, 0.45);
      color: #fecaca;
    }

    .version-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: #7c88b2;
      margin-top: 10px;
      padding: 0 2px;
    }

    /* ── Main Content ─────────────────────────────────────────────────────── */
    .shell-main {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .topbar {
      height: 60px;
      background-color: #ffffff;
      border-bottom: 1px solid #e2e8f0;
      padding: 0 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 1020;
    }

    .topbar-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .menu-toggle {
      display: none;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      width: 34px;
      height: 34px;
      border-radius: 7px;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .topbar-title-group {
      display: flex;
      align-items: baseline;
      gap: 12px;
      min-width: 0;
    }

    .topbar-title {
      font-size: 17px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #0f172a;
      margin: 0;
      white-space: nowrap;
    }

    .topbar-branch {
      font-size: 12.5px;
      color: #64748b;
      padding-left: 12px;
      border-left: 1px solid #e2e8f0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .topbar-right {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .sync-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
      background-color: #fef3c7;
      border: 1px solid #fcd34d;
      color: #92400e;
      padding: 5px 12px;
      border-radius: 999px;
      cursor: pointer;
    }

    .sync-btn:hover {
      background-color: #fde68a;
    }

    .conn-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
      color: #166534;
      background-color: #f0fdf4;
      border: 1px solid #bbf7d0;
      padding: 4px 11px;
      border-radius: 999px;
    }

    .conn-pill--offline {
      color: #991b1b;
      background-color: #fef2f2;
      border-color: #fecaca;
    }

    .conn-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background-color: #16a34a;
    }

    .conn-pill--offline .conn-dot {
      background-color: #dc2626;
    }

    .shell-content {
      flex: 1;
      padding: 24px 28px 36px;
    }

    .content-inner {
      max-width: 1320px;
      margin: 0 auto;
    }

    .sidebar-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.5);
      z-index: 1035;
    }

    @media (max-width: 991.98px) {
      .mobile-close-btn,
      .menu-toggle {
        display: inline-flex;
      }

      .sidebar {
        position: fixed;
        top: 0;
        left: 0;
        bottom: 0;
        transform: translateX(-100%);
      }

      .sidebar.sidebar-open {
        transform: translateX(0);
      }

      .brand-link {
        justify-content: flex-start;
      }

      .topbar {
        padding: 0 16px;
      }

      .shell-content {
        padding: 18px 16px 28px;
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
