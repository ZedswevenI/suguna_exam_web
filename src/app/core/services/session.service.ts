import { DestroyRef, Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  StudentLoginResponse,
  StudentUserData,
  SubjectModel,
} from '../models/exam.models';
import { StorageService } from './storage.service';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly storage = inject(StorageService);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);

  currentUser: StudentLoginResponse | null = null;

  // Navigation context for test/exam player & assignments
  currentTestId = '';
  isNewTest = false;
  isRetest = false;
  isCompletedAssignment = false;
  selectedSubject: SubjectModel | null = null;
  selectedTopic: any = null;
  selectedSubtopic: any = null;
  selectedSub = '';
  selectedCategory = '';
  storedAssignmentData: any = null;

  constructor() {
    this.currentUser = this.storage.getUser();
    this.api.onSessionExpired = () => {
      this.currentUser = null;
      this.selectedSubject = null;
      this.selectedTopic = null;
      this.selectedSubtopic = null;
    };
    let checking = false;
    const check = async () => {
      if (checking || !this.isLoggedIn || !navigator.onLine
          || this.router.url.startsWith('/login')
          || this.router.url.startsWith('/test-player/exam_')) return;
      checking = true;
      try {
        await this.api.checkWebSession();
      } catch {
        // The API layer redirects only on a definitive session-expired response.
      } finally {
        checking = false;
      }
    };
    const timer = setInterval(() => void check(), 15_000);
    window.addEventListener('online', check);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      window.removeEventListener('online', check);
    });
  }

  get userData(): StudentUserData | null {
    return this.currentUser?.data ?? null;
  }

  get isLoggedIn(): boolean {
    return !!this.userData;
  }

  setSession(res: StudentLoginResponse): void {
    this.api.clearMedia();
    this.currentUser = res;
    this.storage.saveUser(res);
  }

  logout(): void {
    void this.api.revokeWebSession().catch(() => {});
    this.currentUser = null;
    this.selectedSubject = null;
    this.selectedTopic = null;
    this.selectedSubtopic = null;
    this.storage.clearUser();
    this.api.clearMedia();
    this.router.navigate(['/login']);
  }
}
