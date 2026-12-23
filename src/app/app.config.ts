import { ApplicationConfig, Injectable, provideZoneChangeDetection } from '@angular/core';
import {
  PreloadingStrategy,
  Route,
  provideRouter,
  withInMemoryScrolling,
  withPreloading,
  withViewTransitions,
} from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';

import { routes } from './app.routes';

const PRELOAD_PATHS = new Set(['exams', 'instructions/:testKey', 'test-player/:testKey']);

@Injectable({ providedIn: 'root' })
class SelectivePreloadStrategy implements PreloadingStrategy {
  preload(route: Route, load: () => Observable<any>): Observable<any> {
    return route.path && PRELOAD_PATHS.has(route.path) ? load() : of(null);
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withPreloading(SelectivePreloadStrategy),
      withInMemoryScrolling({
        scrollPositionRestoration: 'top',
        anchorScrolling: 'enabled',
      }),
      withViewTransitions({ skipInitialTransition: true })
    ),
    provideHttpClient(),
  ],
};
