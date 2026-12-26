import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ShellStateService {
  private readonly titleSubject = new BehaviorSubject<string>('Mock Exams');
  readonly title$ = this.titleSubject.asObservable();

  setTitle(title: string): void {
    const next = (title || '').trim();
    if (next && next !== this.titleSubject.value) {
      this.titleSubject.next(next);
    }
  }
}
