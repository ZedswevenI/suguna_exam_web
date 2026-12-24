import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppShellComponent } from '../../shared/components/app-shell/app-shell.component';
import { StorageItemMeta, StorageService } from '../../core/services/storage.service';

@Component({
  selector: 'app-usage',
  standalone: true,
  imports: [CommonModule, AppShellComponent],
  template: `
    <app-shell title="Usage & Storage">
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm p-3">
            <div class="fs-4 fw-bold text-primary">{{ examCount }}</div>
            <small class="text-muted">Cached Exams</small>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm p-3">
            <div class="fs-4 fw-bold text-success">{{ assignmentCount }}</div>
            <small class="text-muted">Cached Assignments</small>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm p-3">
            <div class="fs-4 fw-bold text-warning">{{ pendingCount }}</div>
            <small class="text-muted">Pending Sync</small>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm p-3">
            <div class="fs-4 fw-bold text-dark">{{ formatSize(totalBytes) }}</div>
            <small class="text-muted">Offline Storage Used</small>
          </div>
        </div>
      </div>

      <div class="card border-0 shadow-sm rounded-3 p-4">
        <h6 class="fw-bold mb-2">Offline Backup &amp; Sync Health</h6>
        <p class="text-muted small mb-0">
          All downloaded exam papers, images, in-progress answers, and pending submissions are saved safely on this browser so they remain available during page refreshes and internet disconnections.
        </p>
      </div>
    </app-shell>
  `,
})
export class UsageComponent implements OnInit {
  private readonly storage = inject(StorageService);

  items: StorageItemMeta[] = [];

  async ngOnInit(): Promise<void> {
    this.items = await this.storage.getStorageSummary();
  }

  get examCount(): number {
    return this.items.filter((i) => i.type === 'exam').length;
  }

  get assignmentCount(): number {
    return this.items.filter((i) => i.type === 'assignment').length;
  }

  get pendingCount(): number {
    return this.items.filter((i) => i.pendingSync).length;
  }

  get totalBytes(): number {
    return this.items.reduce((sum, i) => sum + i.sizeBytes, 0);
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}
