import type { WebExamAttempt } from '../models/exam.models';
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly baseUrl = environment.apiBaseUrl;
  onSessionExpired?: () => void;

  private getSessionMeta(): { sessionToken?: string } {
    try {
      const raw = sessionStorage.getItem('web_exam_user');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return {
        sessionToken: parsed?.data?.sessionToken,
      };
    } catch {
      return {};
    }
  }

  private async post<T = any>(endpoint: string, body: any): Promise<T> {
    const meta = this.getSessionMeta();
    const web = endpoint.startsWith('/exam/') || endpoint.startsWith('/exam-web/');
    const target = endpoint.startsWith('/exam/') ? endpoint.replace('/exam/', '/exam-web/') : endpoint;
    const headers = web && meta.sessionToken ? { Authorization: `Bearer ${meta.sessionToken}` } : undefined;

    try {
      const response = await firstValueFrom(this.http.post<T>(`${this.baseUrl}${target}`, body, { headers }).pipe(timeout(20_000)));
      if (web && this.getSessionMeta().sessionToken === meta.sessionToken) {
        const access = (response as { mediaAccess?: Record<string, string> } | null)?.mediaAccess;
        for (const [url, ticket] of Object.entries(access || {})) this.mediaAccess.set(url, ticket);
      }
      return response;
    } catch (err: any) {
      if (err?.status === 401 && err?.error?.code === 'SESSION_EXPIRED'
          && this.getSessionMeta().sessionToken === meta.sessionToken) {
        sessionStorage.removeItem('web_exam_user');
        this.onSessionExpired?.();
        try {
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
        } catch {}
        if (!this.router.url.startsWith('/login')) {
          const returnUrl = this.router.url && this.router.url !== '/' ? this.router.url : undefined;
          this.router.navigate(['/login'], { queryParams: { reason: 'session_expired', ...(returnUrl ? { returnUrl } : {}) } });
        }
      }
      throw err;
    }
  }

  // ── Auth ──────────────────────────────────────────────────────────────────
  login(regNo: string): Promise<any> {
    return this.post('/exam-web/auth/login', { regNo });
  }

  checkWebSession(): Promise<unknown> {
    return this.post('/exam-web/auth/session', {});
  }

  revokeWebSession(): Promise<unknown> {
    return this.post('/exam-web/auth/logout', {});
  }

  examDraft(examId: string, attemptId: string, write?: { version: number; snapshot: string }) {
    return this.post<{ status: boolean; version: number; snapshot?: string; timing?: WebExamAttempt }>('/exam/attempt/draft', {
      examId, attemptId, ...write
    });
  }

  startExamAttempt(examId: string, paperAccess: string): Promise<any> {
    return this.post('/exam/attempt/start', { examId, paperAccess });
  }

  // ── Mock Exams ────────────────────────────────────────────────────────────
  getExamList(entiId: string, batchId: string, admissionNo: string): Promise<any> {
    return this.post('/exam/student-list', { entiId, batchId, admissionNo });
  }

  getExamQuestions(
    tenantId: string,
    examId: string,
    examCode: string,
    password: string
  ): Promise<any> {
    return this.post('/exam/questions/get-questions', {
      tenantId,
      examId,
      examCode,
      password,
    });
  }

  downloadExamQuestionImage(url: string, asBase64 = true): Promise<any> {
    return this.post('/exam/questions/image/download', { url, asBase64, ticket: this.mediaAccess.get(url) });
  }

  submitExamResult(body: any): Promise<any> {
    return this.post('/exam/result/submit', body);
  }

  getExamAnalysis(entiId: string, examId: string, admissionNo: string): Promise<any> {
    return this.post('/exam/result/my-result/analysis', {
      entiId,
      examId,
      admissionNo,
    });
  }

  getExamResultWithQuestions(
    entiId: string,
    examId: string,
    admissionNo: string
  ): Promise<any> {
    return this.post('/exam/result/my-result/with/questions', {
      entiId,
      examId,
      admissionNo,
    });
  }

  getMyExamResponses(examId: string): Promise<any> {
    return this.post('/exam/result/my-responses', { examId });
  }

  getAbsentExamQuestions(
    tenantId: string,
    examId: string,
    examCode: string
  ): Promise<any> {
    return this.post('/exam/questions/get-questions/absent', {
      tenantId,
      examId,
      examCode,
    });
  }

  // ── Assignments ───────────────────────────────────────────────────────────
  getAssignments(entiId: string, regNo: string): Promise<any> {
    return this.post('/exam-web/assignments/subjects', { entiId, regNo });
  }

  getAssignmentTopics(
    subjectName: string,
    classNo: number,
    regNo: string,
    entiId: string
  ): Promise<any> {
    return this.post('/exam-web/assignments/topics', {
      entiId,
      regNo,
      subjectId: subjectName,
      classNo,
    });
  }

  loadAssignmentQuestions(
    subjectName: string,
    classNo: number,
    testId: string,
    regNo: string,
    entiId: string
  ): Promise<any> {
    return this.post('/student/download/assignments', {
      entiId,
      regNo,
      testId,
      subjectId: subjectName,
      classNo,
    });
  }

  downloadWebAssignment(subjectIdOrName: string, classNo: number, testId: string): Promise<any> {
    return this.post('/exam-web/assignments/download', {
      subjectId: subjectIdOrName,
      classNo,
      testId,
    });
  }

  submitWebAssignmentResult(body: any): Promise<any> {
    return this.post('/exam-web/assignments/result/submit', body);
  }

  listWebAssignmentResults(testId?: string): Promise<any> {
    return this.post('/exam-web/assignments/result/list', testId ? { testId } : {});
  }

  submitAssignmentResult(body: any): Promise<any> {
    return this.post('/assignment/result/submit', body);
  }

  getAssignmentAnswers(
    batchId: string,
    testId: string,
    regNo: string,
    entiId: string
  ): Promise<any> {
    return this.post(`/assignment/result/list/student?testId=${encodeURIComponent(testId)}`, {
      entiId,
      admissionNo: regNo,
      batchId,
      testId,
    });
  }

  downloadAssignmentQuestionImage(url: string): Promise<any> {
    return this.post('/assignment/question/image/download', { url });
  }

  // ── Bookmarks & Question Reports ──────────────────────────────────────────
  bookmarkQuestion(body: any): Promise<any> {
    return this.post('/assignment/question/bookmark/create', body);
  }

  removeBookmark(body: any): Promise<any> {
    return this.post('/assignment/question/bookmark/remove', body);
  }

  loadBookmarks(studentId: string, entiId: string): Promise<any> {
    return this.post(
      `/assignment/question/bookmark/list/?studentId=${encodeURIComponent(studentId)}`,
      { entiId }
    );
  }

  reportQuestion(body: any): Promise<any> {
    return this.post('/assignment/question/report/create', body);
  }

  createExamBookmark(body: any): Promise<any> {
    return this.post('/exam/bookmarkqns/create', body);
  }

  listExamBookmarks(body: any): Promise<any> {
    return this.post('/exam/bookmarkqns/list', body);
  }

  deleteExamBookmark(body: any): Promise<any> {
    return this.post('/exam/bookmarkqns/delete', body);
  }

  reportExamQuestion(body: any): Promise<any> {
    return this.post('/exam/reportqns/create', body);
  }

  sendLiveHeartbeat(body: any): Promise<any> {
    return this.post('/exam/live/heartbeat', body);
  }

  pauseLiveExam(body: any): Promise<any> {
    return this.post('/exam/live/pause', body);
  }

  private extractImagePayload(res: any): { dataUri?: string; signedUrl?: string } {
    if (typeof res?.data === 'string' && res.data) {
      return { dataUri: res.data.startsWith('data:') ? res.data : `data:image/png;base64,${res.data}` };
    }
    if (typeof res?.base64 === 'string' && res.base64) {
      return { dataUri: res.base64.startsWith('data:') ? res.base64 : `data:image/png;base64,${res.base64}` };
    }
    const signedUrl = res?.url || (typeof res?.data === 'object' ? res.data?.url : undefined);
    if (typeof signedUrl === 'string' && signedUrl) {
      return { signedUrl };
    }
    return {};
  }

  async fetchImageAsBase64(url: string, isExam: boolean): Promise<string | null> {
    try {
      const res = isExam
        ? await this.downloadExamQuestionImage(url, true)
        : await this.downloadAssignmentQuestionImage(url);
      const { dataUri, signedUrl } = this.extractImagePayload(res);
      if (dataUri) return dataUri;
      if (signedUrl) {
        const resp = await fetch(signedUrl);
        if (resp.ok) {
          const blob = await resp.blob();
          return await new Promise<string | null>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          });
        }
      }
    } catch {
      // Fallback: try direct fetch if CORS allows
      try {
        const resp = await fetch(url);
        if (!resp.ok) return null;
        const blob = await resp.blob();
        return await new Promise<string | null>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
      } catch {
        return null;
      }
    }
    return null;
  }

  private readonly imageSrcCache = new Map<string, Promise<string>>();
  private readonly mediaAccess = new Map<string, string>();

  clearMedia(): void {
    this.mediaAccess.clear();
    this.imageSrcCache.clear();
  }

  /**
   * Resolves a private S3 question/solution image URL into a browser-loadable src
   * (base64 data URI if backend returns it, otherwise a pre-signed S3 URL).
   */
  resolveImageSrc(url: string, isExam = true): Promise<string> {
    if (
      !url ||
      url.startsWith('data:') ||
      url.startsWith('blob:') ||
      url.startsWith('assets/') ||
      url.startsWith('/assets/') ||
      /[?&](X-Amz-Signature|Signature)=/i.test(url)
    ) {
      return Promise.resolve(url);
    }
    const cleanUrl = url.replace(/&amp;/g, '&');
    const cacheKey = `${isExam ? '1' : '0'}:${cleanUrl}`;
    const existing = this.imageSrcCache.get(cacheKey);
    if (existing) return existing;

    const promise = (async () => {
      try {
        const res = isExam
          ? await this.downloadExamQuestionImage(cleanUrl, true)
          : await this.downloadAssignmentQuestionImage(cleanUrl);
        const { dataUri, signedUrl } = this.extractImagePayload(res);
        if (dataUri) return dataUri;
        if (signedUrl) {
          this.imageSrcCache.delete(cacheKey);
          return signedUrl;
        }
      } catch {
        // Fall back to original URL if download endpoint fails
      }
      // Do not cache failures permanently so subsequent renders/retries can succeed
      this.imageSrcCache.delete(cacheKey);
      return cleanUrl;
    })();

    this.imageSrcCache.set(cacheKey, promise);
    return promise;
  }
}
