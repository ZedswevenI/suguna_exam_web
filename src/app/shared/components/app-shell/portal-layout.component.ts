import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AppShellComponent } from './app-shell.component';
import { ShellStateService } from './shell-state.service';

@Component({
  selector: 'app-portal-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, AppShellComponent],
  template: `
    <app-shell [title]="(shell.title$ | async) || 'Mock Exams'">
      <router-outlet></router-outlet>
    </app-shell>
  `,
})
export class PortalLayoutComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly shell = inject(ShellStateService);

  ngOnInit(): void {
    this.syncTitleFromRoute();
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.syncTitleFromRoute());
  }

  private syncTitleFromRoute(): void {
    let active: ActivatedRoute | null = this.route;
    while (active?.firstChild) {
      active = active.firstChild;
    }
    const title = active?.snapshot?.data?.['shellTitle'];
    if (typeof title === 'string' && title) {
      this.shell.setTitle(title);
    }
  }
}
