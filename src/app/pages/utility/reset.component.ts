import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AppShellComponent } from '../../shared/components/app-shell/app-shell.component';
import { StorageService } from '../../core/services/storage.service';
import { SyncService } from '../../core/services/sync.service';

@Component({
  selector: 'app-reset',
  standalone: true,
  imports: [CommonModule, AppShellComponent],
  template: `
    <app-shell title="Clear Cache / Reset">
      <div class="card border-0 shadow-sm rounded-4 p-4" style="max-width: 600px;">
        <h5 class="fw-bold text-danger mb-2">
          <i class="fa-solid fa-triangle-exclamation me-2"></i>
          Clear Local Exam &amp; Assignment Cache
        </h5>
        <p class="text-muted small mb-4">
          This will remove all downloaded exams, assignments, and cached progress from this browser while keeping your login session active. Make sure any pending exam submissions are synced first.
        </p>

        <div *ngIf="warningMessage" class="alert alert-warning py-2 small">
          {{ warningMessage }}
        </div>

        <div *ngIf="cleared" class="alert alert-success py-2 small">
          Local cache cleared successfully!
        </div>

        <div class="d-flex gap-2">
          <button class="btn btn-danger fw-semibold" (click)="clearCache()" [disabled]="isClearing">
            <span *ngIf="isClearing" class="spinner-border spinner-border-sm me-1"></span>
            Clear Cache Now
          </button>
          <button class="btn btn-light" (click)="router.navigate(['/exams'])">Cancel</button>
        </div>
      </div>
    </app-shell>
  `,
})
export class ResetComponent {
  private readonly storage = inject(StorageService);
  private readonly sync = inject(SyncService);
  readonly router = inject(Router);

  isClearing = false;
  cleared = false;
  warningMessage = '';

  async clearCache(): Promise<void> {
    this.warningMessage = '';
    this.cleared = false;
    await this.sync.refreshPendingCount();
    const entries = await this.storage.getAllEntries();
    const pendingCount = entries.filter(
      (e) =>
        e.key.startsWith('exam_') &&
        !e.key.startsWith('exam_progress_') &&
        !e.key.startsWith('exam_list_cache_') &&
        e.value?.pendingSync === true
    ).length;
    if (pendingCount > 0) {
      this.warningMessage = `Cannot clear cache while ${pendingCount} exam submission(s) are pending sync. Please reconnect and sync them first.`;
      return;
    }
    this.isClearing = true;
    await this.storage.clearAllExceptUser();
    await this.sync.refreshPendingCount();
    this.isClearing = false;
    this.cleared = true;
  }
}
