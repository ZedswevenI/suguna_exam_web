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
    this.api.onSessionExpired = () => this.resetContext();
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
    return !!this.userData?.sessionToken;
  }

  private resetContext(): void {
    this.currentUser = null;
    this.currentTestId = '';
    this.isNewTest = false;
    this.isRetest = false;
    this.isCompletedAssignment = false;
    this.selectedSubject = null;
    this.selectedTopic = null;
    this.selectedSubtopic = null;
    this.selectedSub = '';
    this.selectedCategory = '';
    this.storedAssignmentData = null;
    this.api.clearMedia();
  }

  setSession(res: StudentLoginResponse): void {
    if (!res.data?.sessionToken || !res.data.tenantId || !res.data.admissionNo) {
      throw new Error('Incomplete web session');
    }
    this.storage.saveUser(res);
    this.resetContext();
    this.currentUser = res;
  }

  logout(): void {
    void this.api.revokeWebSession().catch(() => {});
    this.resetContext();
    this.storage.clearUser();
    this.router.navigate(['/login']);
  }
}
