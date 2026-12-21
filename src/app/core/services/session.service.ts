import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  StudentLoginResponse,
  StudentUserData,
  SubjectModel,
} from '../models/exam.models';
import { StorageService } from './storage.service';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly storage = inject(StorageService);
  private readonly router = inject(Router);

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
  }

  get userData(): StudentUserData | null {
    return this.currentUser?.data ?? null;
  }

  get isLoggedIn(): boolean {
    return !!this.userData;
  }

  setSession(res: StudentLoginResponse): void {
    this.currentUser = res;
    this.storage.saveUser(res);
  }

  logout(): void {
    this.currentUser = null;
    this.storage.clearUser();
    this.router.navigate(['/login']);
  }
}
