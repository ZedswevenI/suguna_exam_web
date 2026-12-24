import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppShellComponent } from '../../shared/components/app-shell/app-shell.component';
import { StorageItemMeta, StorageService } from '../../core/services/storage.service';

@Component({
  selector: 'app-file-manager',
  standalone: true,
  imports: [CommonModule, AppShellComponent],
  template: `
    <app-shell title="File Manager">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <p class="text-muted small mb-0">Manage locally cached exams, assignments, and progress backups.</p>
        <button class="btn btn-outline-primary btn-sm" (click)="refresh()">
          <i class="fa-solid fa-arrows-rotate me-1"></i> Refresh
        </button>
      </div>

      <div *ngIf="errorMessage" class="alert alert-warning py-2 small">{{ errorMessage }}</div>
      <div class="card border-0 shadow-sm rounded-3">
        <div class="table-responsive">
          <table class="table mb-0 align-middle">
            <thead class="table-light">
              <tr>
                <th>Item</th>
                <th>Type</th>
                <th>Status</th>
                <th>Size</th>
                <th class="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let item of items">
                <td>
                  <div class="fw-semibold">{{ item.title }}</div>
                  <div class="small text-muted">{{ item.key }}</div>
                </td>
                <td><span class="badge bg-light text-dark border text-uppercase">{{ item.type }}</span></td>
                <td>
                  <span *ngIf="item.pendingSync" class="badge bg-warning text-dark">Pending Sync</span>
                  <span *ngIf="!item.pendingSync && item.completed" class="badge bg-success-subtle text-success">Completed</span>
                  <span *ngIf="!item.pendingSync && item.completed === false" class="badge bg-primary-subtle text-primary">In Progress</span>
                </td>
                <td class="small">{{ formatSize(item.sizeBytes) }}</td>
                <td class="text-end">
                  <button
                    class="btn btn-outline-danger btn-sm"
                    [disabled]="isProtected(item.key) || item.pendingSync"
                    (click)="deleteItem(item.key)"
                    [title]="isProtected(item.key) || item.pendingSync ? 'Protected: unsynced or active exam data' : 'Delete cached item'"
                  >
                    <i class="fa-solid fa-trash"></i>
                  </button>
                </td>
              </tr>
              <tr *ngIf="items.length === 0">
                <td colspan="5" class="text-center text-muted py-4">No cached files found.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </app-shell>
  `,
})
export class FileManagerComponent implements OnInit {
  private readonly storage = inject(StorageService);
  items: StorageItemMeta[] = [];
  errorMessage = '';

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  isProtected(key: string): boolean {
    return this.storage.isProtectedKey(key);
  }

  async refresh(): Promise<void> {
    this.errorMessage = '';
    this.items = await this.storage.getStorageSummary();
  }

  async deleteItem(key: string): Promise<void> {
    if (this.storage.isProtectedKey(key)) {
      this.errorMessage = 'Cannot delete active exam progress or unsynced submissions.';
      return;
    }
    this.errorMessage = '';
    await this.storage.remove(key);
    await this.refresh();
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}
