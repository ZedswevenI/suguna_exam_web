import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly baseUrl = environment.apiBaseUrl;
  onSessionExpired?: () => void;

  private getSessionMeta(): { sessionToken?: string; admissionNo?: string } {
    try {
      const raw = localStorage.getItem('user');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return {
        sessionToken: parsed?.data?.sessionToken,
        admissionNo: parsed?.data?.admissionNo,
      };
    } catch {
      return {};
    }
  }

  private async post<T = any>(endpoint: string, body: any): Promise<T> {
    const meta = this.getSessionMeta();
    const payload =
      endpoint.startsWith('/exam/') && meta.sessionToken
        ? {
            ...body,
            clientType: 'web',
            sessionToken: meta.sessionToken,
            ...(body?.admissionNo ? {} : { admissionNo: meta.admissionNo }),
          }
        : body;

    try {
      return await firstValueFrom(this.http.post<T>(`${this.baseUrl}${endpoint}`, payload));
    } catch (err: any) {
      if (err?.status === 401 && err?.error?.code === 'SESSION_EXPIRED') {
        localStorage.removeItem('user');
        localStorage.removeItem('active_exam_id');
        this.onSessionExpired?.();
        try {
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
        } catch {}
        this.router.navigate(['/login'], { queryParams: { reason: 'session_expired' } });
      }
      throw err;
    }
  }

  // ── Auth ──────────────────────────────────────────────────────────────────
  login(regNo: string): Promise<any> {
    return this.post('/student/login', { regNo, clientType: 'web' });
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
    return this.post('/exam/questions/image/download', { url, asBase64 });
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
    return this.post('/student/get/assnsubjects', { entiId, regNo });
  }

  getAssignmentTopics(
    subjectName: string,
    classNo: number,
    regNo: string,
    entiId: string
  ): Promise<any> {
    return this.post('/student/get/assignments', {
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

  async fetchImageAsBase64(url: string, isExam: boolean): Promise<string | null> {
    try {
      const res = isExam
        ? await this.downloadExamQuestionImage(url, true)
        : await this.downloadAssignmentQuestionImage(url);
      if (res?.status && res?.data) {
        const dataStr = String(res.data);
        if (dataStr.startsWith('data:image')) return dataStr;
        return `data:image/png;base64,${dataStr}`;
      }
      if (typeof res?.base64 === 'string') {
        return res.base64.startsWith('data:image')
          ? res.base64
          : `data:image/png;base64,${res.base64}`;
      }
      const signedUrl = res?.url || res?.data?.url;
      if (typeof signedUrl === 'string' && signedUrl) {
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
        if (res?.status && res?.data) {
          const dataStr = String(res.data);
          return dataStr.startsWith('data:') ? dataStr : `data:image/png;base64,${dataStr}`;
        }
        if (typeof res?.base64 === 'string' && res.base64) {
          return res.base64.startsWith('data:')
            ? res.base64
            : `data:image/png;base64,${res.base64}`;
        }
        const signedUrl = res?.url || res?.data?.url;
        if (typeof signedUrl === 'string' && signedUrl) return signedUrl;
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
