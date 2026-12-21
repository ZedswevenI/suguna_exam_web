import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SyncService } from './core/services/sync.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet></router-outlet>`,
})
export class AppComponent implements OnInit {
  private readonly sync = inject(SyncService);

  ngOnInit(): void {
    this.sync.refreshPendingCount();
    this.sync.syncPendingExamSubmissions();
  }
}
