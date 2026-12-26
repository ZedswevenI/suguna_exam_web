import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { SessionService } from '../../core/services/session.service';
import { ExamParserService } from '../../core/services/exam-parser.service';
import { LatexHtmlComponent } from '../../shared/components/latex-html/latex-html.component';
import { PageLoaderComponent } from '../../shared/components/page-loader/page-loader.component';
import { sanitizeApiMessage, toUserErrorMessage } from '../../core/utils/error-message.util';

interface SubjectTab {
  key: string;
  label: string;
  count: number;
}

@Component({
  selector: 'app-bookmarked-questions',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    LatexHtmlComponent,
    PageLoaderComponent,
  ],
  template: `
      <div class="bm-page">
        <!-- Top Header -->
        <div class="bm-header">
          <div>
            <h1 class="bm-title">Bookmarked Questions</h1>
            <p class="bm-sub">
              Review your saved questions organized by subject.
            </p>
          </div>
          <div class="bm-actions">
            <div class="font-ctrl" title="Adjust question font size">
              <button
                type="button"
                class="font-btn"
                (click)="adjustFont(-1)"
                [disabled]="fontSize <= 12"
              >
                A-
              </button>
              <span class="font-val">{{ fontSize }}px</span>
              <button
                type="button"
                class="font-btn"
                (click)="adjustFont(1)"
                [disabled]="fontSize >= 20"
              >
                A+
              </button>
            </div>
            <button
              type="button"
              class="refresh-btn"
              (click)="loadBookmarks()"
              [disabled]="isLoading"
            >
              <i class="fa-solid fa-rotate" [class.fa-spin]="isLoading"></i>
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <app-page-loader *ngIf="isLoading" label="Loading bookmarked questions..."></app-page-loader>

        <div *ngIf="actionError" class="alert alert-danger py-2 px-3 small mb-3" role="alert">
          {{ actionError }}
        </div>

        <!-- Error State -->
        <div *ngIf="!isLoading && errorMsg" class="empty-card">
          <i class="fa-solid fa-triangle-exclamation empty-icon empty-icon--warn"></i>
          <h3>Unable to load bookmarks</h3>
          <p>{{ errorMsg }}</p>
          <button type="button" class="primary-btn" (click)="loadBookmarks()">Try Again</button>
        </div>

        <!-- Empty State -->
        <div *ngIf="!isLoading && !errorMsg && bookmarks.length === 0" class="empty-card">
          <i class="fa-regular fa-bookmark empty-icon"></i>
          <h3>No bookmarked questions yet</h3>
          <p>
            Bookmark important or tricky questions while reviewing exam solutions to practice them here by subject.
          </p>
          <a routerLink="/exams" class="primary-btn">Go to Mock Exams</a>
        </div>

        <!-- Subject Tabs + Questions List -->
        <ng-container *ngIf="!isLoading && !errorMsg && bookmarks.length > 0">
          <div class="tabs-bar" role="tablist" aria-label="Filter bookmarks by subject">
            <button
              *ngFor="let tab of subjectTabs"
              type="button"
              role="tab"
              class="subj-tab"
              [class.subj-tab--active]="selectedSubjectKey === tab.key"
              [attr.aria-selected]="selectedSubjectKey === tab.key"
              (click)="selectSubject(tab.key)"
            >
              <span class="subj-tab-label">{{ tab.label }}</span>
              <span class="subj-tab-count">{{ tab.count }}</span>
            </button>
          </div>

          <div class="cards-stack">
            <article
              *ngFor="let item of filteredBookmarks; let i = index; trackBy: trackByBookmark"
              class="q-card"
            >
              <header class="q-head">
                <div class="q-head-left">
                  <span class="q-num">Q{{ i + 1 }}</span>
                  <span class="chip chip--subj">{{ resolveSubjectLabel(item) }}</span>
                  <span
                    *ngIf="item.questionDetails?.questionType"
                    class="chip chip--muted"
                  >
                    {{ formatQType(item.questionDetails.questionType) }}
                  </span>
                  <span
                    *ngIf="item.questionDetails?.difficulty"
                    class="chip chip--diff"
                  >
                    {{ item.questionDetails.difficulty }}
                  </span>
                </div>

                <button
                  type="button"
                  class="remove-btn"
                  (click)="removeBookmark(item)"
                  [disabled]="removingIds.has(item.questionId)"
                  title="Remove from bookmarks"
                >
                  <i class="fa-solid fa-bookmark"></i>
                  <span>{{ removingIds.has(item.questionId) ? 'Removing...' : 'Saved' }}</span>
                </button>
              </header>

              <div class="q-body">
                <div *ngIf="!item.questionDetails" class="missing-q">
                  {{ item.sourceType === 'mockexam'
                    ? 'Question details and solutions will appear after this exam result is published.'
                    : 'Question details are no longer available for ID ' }}<code *ngIf="item.sourceType !== 'mockexam'">{{ item.questionId }}</code>
                </div>

                <ng-container *ngIf="item.questionDetails as qd">
                  <!-- Passage -->
                  <div *ngIf="qd.passage?.passageHtml" class="passage-box">
                    <div class="box-kicker">
                      <i class="fa-regular fa-newspaper"></i>
                      <span>{{ qd.passage.title || 'PASSAGE' }}</span>
                    </div>
                    <app-latex-html
                      [html]="qd.passage.passageHtml"
                      [fontSize]="fontSize - 1"
                      [isExam]="item.sourceType !== 'assignment'"
                    ></app-latex-html>
                  </div>

                  <!-- Question Stem -->
                  <div class="stem-box">
                    <app-latex-html
                      [html]="questionStemHtml(qd)"
                      [fontSize]="fontSize"
                      [isExam]="item.sourceType !== 'assignment'"
                    ></app-latex-html>
                  </div>

                  <!-- Options -->
                  <div
                    *ngIf="qd.questionOptions?.length"
                    class="options-grid"
                    [class.options-grid--two]="shouldUseTwoCols(qd.questionOptions)"
                  >
                    <div
                      *ngFor="let opt of qd.questionOptions; let oi = index"
                      class="opt-row"
                      [class.opt-row--ok]="isCorrectOption(qd, opt, optionLabel(oi))"
                    >
                      <span class="opt-key">{{ optionLabel(oi) }}</span>
                      <div class="opt-content">
                        <app-latex-html
                          [html]="opt.textHtml || opt.text || ''"
                          [fontSize]="fontSize - 1"
                          [isExam]="item.sourceType !== 'assignment'"
                        ></app-latex-html>
                      </div>
                      <span
                        *ngIf="isCorrectOption(qd, opt, optionLabel(oi))"
                        class="opt-tag-ok"
                      >
                        <i class="fa-solid fa-check"></i>
                        <span>Correct</span>
                      </span>
                    </div>
                  </div>

                  <!-- Correct Answer Pill -->
                  <div *ngIf="extractCorrectAnswer(qd)" class="ans-row">
                    <span class="ans-label">Correct Answer</span>
                    <span class="ans-val">{{ extractCorrectAnswer(qd) }}</span>
                  </div>

                  <!-- Solution -->
                  <div *ngIf="qd.solutionHtml" class="sol-box">
                    <div class="sol-head">
                      <i class="fa-regular fa-lightbulb"></i>
                      <span>Worked Solution</span>
                    </div>
                    <app-latex-html
                      [html]="qd.solutionHtml"
                      [fontSize]="fontSize - 1"
                      [isExam]="item.sourceType !== 'assignment'"
                    ></app-latex-html>
                  </div>
                </ng-container>
              </div>
            </article>
          </div>
        </ng-container>
      </div>
  `,
  styles: [`
    .bm-page {
      max-width: 1120px;
      margin: 0 auto;
      padding: 4px 0 36px;
    }

    .bm-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 14px;
      margin-bottom: 18px;
    }

    .bm-title {
      margin: 0;
      font-family: var(--font-display);
      font-size: 26px;
      font-weight: 700;
      color: #0b1736;
      letter-spacing: -0.02em;
    }

    .bm-sub {
      margin: 4px 0 0;
      font-size: 13px;
      color: #64748b;
    }

    .bm-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .font-ctrl {
      display: inline-flex;
      align-items: center;
      background: rgba(255, 255, 255, 0.9);
      border: 1px solid rgba(226, 232, 240, 0.95);
      border-radius: 9999px;
      overflow: hidden;
    }

    .font-btn {
      border: 0;
      background: transparent;
      padding: 7px 12px;
      font-size: 12px;
      font-weight: 700;
      color: #0b1736;
      cursor: pointer;
    }

    .font-btn:hover:not(:disabled) {
      background: #eef3fa;
    }

    .font-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .font-val {
      padding: 0 8px;
      font-size: 12px;
      font-weight: 600;
      color: #64748b;
      border-left: 1px solid #e2e8f0;
      border-right: 1px solid #e2e8f0;
    }

    .refresh-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 36px;
      padding: 0 15px;
      border-radius: 9999px;
      border: 1px solid rgba(226, 232, 240, 0.95);
      background: rgba(255, 255, 255, 0.92);
      color: #0b1736;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }

    .refresh-btn:hover:not(:disabled) {
      background: #ffffff;
      border-color: #cbd5e1;
    }

    .tabs-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 10px 12px;
      margin-bottom: 18px;
      background: rgba(255, 255, 255, 0.86);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(255, 255, 255, 0.95);
      box-shadow: 0 10px 32px -14px rgba(11, 23, 54, 0.08);
      border-radius: 18px;
    }

    .subj-tab {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 14px;
      border-radius: 9999px;
      border: 1px solid transparent;
      background: #eef3fa;
      color: #475569;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .subj-tab:hover {
      background: #e2e9f5;
      color: #0b1736;
    }

    .subj-tab--active {
      background: #0b1736;
      border-color: #0b1736;
      color: #ffffff;
      box-shadow: 0 4px 10px -4px rgba(11, 23, 54, 0.3);
    }

    .subj-tab--active:hover {
      background: #152a62;
      border-color: #152a62;
      color: #ffffff;
    }

    .subj-tab-count {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 22px;
      height: 20px;
      padding: 0 6px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
      background: #ffffff;
      color: #475569;
    }

    .subj-tab--active .subj-tab-count {
      background: rgba(255, 255, 255, 0.16);
      color: #e5b94e;
    }

    .cards-stack {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .q-card {
      background: rgba(255, 255, 255, 0.92);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border: 1px solid rgba(255, 255, 255, 0.98);
      border-radius: 20px;
      overflow: hidden;
      box-shadow: 0 10px 32px -14px rgba(11, 23, 54, 0.08);
      content-visibility: auto;
      contain-intrinsic-size: 280px;
    }

    .q-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      padding: 12px 18px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }

    .q-head-left {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .q-num {
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
      padding: 3px 9px;
      border-radius: 7px;
      background: #e2e8f0;
    }

    .chip {
      font-size: 11.5px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 999px;
    }

    .chip--subj {
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
    }

    .chip--muted {
      background: #f1f5f9;
      color: #475569;
    }

    .chip--diff {
      background: #fef3c7;
      color: #92400e;
      text-transform: capitalize;
    }

    .remove-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid #fde68a;
      background: #fffbeb;
      color: #b45309;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
    }

    .remove-btn:hover:not(:disabled) {
      background: #fef2f2;
      border-color: #fecaca;
      color: #dc2626;
    }

    .q-body {
      padding: 18px;
    }

    .passage-box {
      padding: 14px 16px;
      margin-bottom: 14px;
      background: #f8fafc;
      border-left: 4px solid #2563eb;
      border-radius: 8px;
    }

    .box-kicker {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #2563eb;
      margin-bottom: 8px;
      text-transform: uppercase;
    }

    .stem-box {
      margin-bottom: 14px;
      color: #0f172a;
      line-height: 1.65;
    }

    .options-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 10px;
      margin-bottom: 14px;
    }

    .options-grid--two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .opt-row {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
    }

    .opt-row--ok {
      border-color: #86efac;
      background: #f0fdf4;
    }

    .opt-key {
      flex: 0 0 auto;
      width: 26px;
      height: 26px;
      border-radius: 7px;
      background: #f1f5f9;
      color: #334155;
      font-size: 12px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .opt-row--ok .opt-key {
      background: #16a34a;
      color: #ffffff;
    }

    .opt-content {
      flex: 1 1 auto;
      min-width: 0;
    }

    .opt-tag-ok {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 999px;
      background: #16a34a;
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
    }

    .ans-row {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 8px 14px;
      border-radius: 10px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      margin-bottom: 12px;
    }

    .ans-label {
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #15803d;
    }

    .ans-val {
      font-size: 13.5px;
      font-weight: 800;
      color: #14532d;
    }

    .sol-box {
      padding: 14px 16px;
      border-radius: 10px;
      background: #fffbeb;
      border: 1px solid #fde68a;
    }

    .sol-head {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 12px;
      font-weight: 800;
      color: #b45309;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .missing-q {
      padding: 14px;
      border-radius: 8px;
      background: #f8fafc;
      color: #64748b;
      font-size: 13px;
    }

    .empty-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 44px 24px;
      text-align: center;
      max-width: 520px;
      margin: 24px auto;
    }

    .empty-icon {
      font-size: 38px;
      color: #94a3b8;
      margin-bottom: 12px;
    }

    .empty-icon--warn {
      color: #f59e0b;
    }

    .empty-card h3 {
      margin: 0 0 6px;
      font-size: 18px;
      font-weight: 700;
      color: #0f172a;
    }

    .empty-card p {
      margin: 0 0 18px;
      font-size: 13.5px;
      color: #64748b;
    }

    .primary-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 9px 18px;
      border-radius: 10px;
      border: 0;
      background: #2563eb;
      color: #ffffff;
      font-size: 13.5px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
    }

    .primary-btn:hover {
      background: #1d4ed8;
    }

    @media (max-width: 767px) {
      .options-grid--two {
        grid-template-columns: 1fr;
      }
      .q-head,
      .q-body {
        padding-left: 14px;
        padding-right: 14px;
      }
    }
  `],
})
export class BookmarkedQuestionsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly parser = inject(ExamParserService);

  bookmarks: any[] = [];
  isLoading = false;
  errorMsg = '';
  actionError = '';
  selectedSubjectKey = 'ALL';
  fontSize = 15;
  removingIds = new Set<string>();

  ngOnInit(): void {
    this.loadBookmarks();
  }

  adjustFont(delta: number): void {
    this.fontSize = Math.min(20, Math.max(12, this.fontSize + delta));
  }

  async loadBookmarks(): Promise<void> {
    const user = this.session.userData;
    if (!user?.tenantId || !user?.studentId) {
      this.errorMsg = 'Student session not found. Please sign in again.';
      return;
    }

    this.isLoading = true;
    this.errorMsg = '';
    try {
      const res = await this.api.listExamBookmarks({
        tenantId: user.tenantId,
        studentId: user.studentId,
        limit: 100,
      });
      if (res?.status && Array.isArray(res.data)) {
        this.bookmarks = res.data;
        if (
          this.selectedSubjectKey !== 'ALL' &&
          !this.subjectTabs.some((t) => t.key === this.selectedSubjectKey)
        ) {
          this.selectedSubjectKey = 'ALL';
        }
        void this.resolveBookmarkImages();
      } else {
        this.bookmarks = [];
        this.errorMsg = sanitizeApiMessage(res?.message, 'Could not load your saved questions right now. Please try again.');
      }
    } catch (err: any) {
      this.errorMsg = toUserErrorMessage(err, 'Unable to load your saved questions right now. Please check your connection and try again.');
    } finally {
      this.isLoading = false;
    }
  }

  resolveSubjectKey(item: any): string {
    const label = this.resolveSubjectLabel(item);
    return label.toLowerCase();
  }

  resolveSubjectLabel(item: any): string {
    const direct =
      item?.subjectName ||
      item?.questionDetails?.subjectName ||
      item?.subjectId?.subjectName ||
      item?.questionDetails?.subjectId?.subjectName ||
      '';
    if (String(direct).trim()) return String(direct).trim();
    const sid = item?.subjectId || item?.questionDetails?.subjectId;
    if (typeof sid === 'string' && sid.trim() && !/^[0-9a-fA-F]{24}$/.test(sid.trim())) {
      return sid.trim();
    }
    return 'General';
  }

  get subjectTabs(): SubjectTab[] {
    const counts = new Map<string, { label: string; count: number }>();
    for (const item of this.bookmarks) {
      const label = this.resolveSubjectLabel(item);
      const key = label.toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.count++;
      } else {
        counts.set(key, { label, count: 1 });
      }
    }
    const subjectList: SubjectTab[] = Array.from(counts.entries())
      .map(([key, v]) => ({ key, label: v.label, count: v.count }))
      .sort((a, b) => a.label.localeCompare(b.label));

    return [
      { key: 'ALL', label: 'All Subjects', count: this.bookmarks.length },
      ...subjectList,
    ];
  }

  get filteredBookmarks(): any[] {
    if (this.selectedSubjectKey === 'ALL') return this.bookmarks;
    return this.bookmarks.filter((b) => this.resolveSubjectKey(b) === this.selectedSubjectKey);
  }

  selectSubject(key: string): void {
    this.selectedSubjectKey = key;
  }

  async removeBookmark(item: any): Promise<void> {
    const user = this.session.userData;
    const questionId = String(item?.questionId || '').trim();
    if (!user?.tenantId || !user?.studentId || !questionId) return;
    if (this.removingIds.has(questionId)) return;

    this.removingIds.add(questionId);
    this.actionError = '';
    try {
      const res = await this.api.deleteExamBookmark({
        tenantId: user.tenantId,
        studentId: user.studentId,
        questionId,
        sourceType: item?.sourceType || 'mockexam',
      });
      if (res?.status) {
        this.bookmarks = this.bookmarks.filter(
          (b) => !(String(b?.questionId || '') === questionId && (b?.sourceType || 'mockexam') === (item?.sourceType || 'mockexam'))
        );
        if (
          this.selectedSubjectKey !== 'ALL' &&
          !this.subjectTabs.some((t) => t.key === this.selectedSubjectKey)
        ) {
          this.selectedSubjectKey = 'ALL';
        }
      } else {
        this.actionError = sanitizeApiMessage(res?.message, 'Could not remove bookmark. Please try again.');
      }
    } catch (err: any) {
      this.actionError = toUserErrorMessage(err, 'Could not remove bookmark. Please check your connection and try again.');
    } finally {
      this.removingIds.delete(questionId);
    }
  }

  optionLabel(idx: number): string {
    return String.fromCharCode(65 + idx);
  }

  formatQType(t: string): string {
    return (t || '').replace(/_/g, ' ').toUpperCase();
  }

  shouldUseTwoCols(opts: any[]): boolean {
    if (!Array.isArray(opts) || opts.length !== 4) return false;
    return opts.every((o) => {
      const raw = String(o?.textHtml || o?.text || '');
      if (/<img|<table|<br/i.test(raw)) return false;
      const plain = raw.replace(/<[^>]+>/g, '').replace(/\$+/g, '').trim();
      return plain.length <= 36;
    });
  }

  private cleanAnswerText(value: any): string {
    if (value == null) return '';
    if (Array.isArray(value)) {
      return value
        .map((v) => this.cleanAnswerText(v))
        .filter(Boolean)
        .join(', ');
    }
    return String(value)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  extractCorrectAnswer(qd: any): string {
    const opts: any[] = Array.isArray(qd?.questionOptions) ? qd.questionOptions : [];
    const correctLabels = opts
      .map((o, i) => {
        if (o?.isCorrect !== true) return null;
        const key = String(o?.key || '').trim().toUpperCase();
        return key || this.optionLabel(i);
      })
      .filter(Boolean);
    if (correctLabels.length) return correctLabels.join(', ');

    for (const candidate of [qd?.correctAnswer, qd?.correctAnswerRaw]) {
      const cleaned = this.cleanAnswerText(candidate);
      if (cleaned) return cleaned;
    }

    return '';
  }

  questionStemHtml(qd: any): string {
    return this.parser.withAttachedImages(qd, qd?.questionHtml || qd?.questionText || '');
  }

  trackByBookmark(index: number, item: any): string | number {
    return item?._id || item?.questionId || index;
  }

  isCorrectOption(qd: any, opt: any, label: string): boolean {
    if (opt?.isCorrect === true) return true;
    const correctList = this.extractCorrectAnswer(qd)
      .split(/[;,]/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    return correctList.includes(label.toUpperCase());
  }

  private async resolveHtmlImages(html: string, isExam: boolean): Promise<string> {
    if (!html || !html.includes('<img')) return html;
    const matches = Array.from(html.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi));
    if (!matches.length) return html;

    let updated = html;
    const uniqueUrls = Array.from(
      new Set(matches.map((m) => m[1]).filter((u) => !!u && !u.startsWith('data:')))
    );
    await Promise.all(
      uniqueUrls.map(async (url) => {
        const resolved = await this.api.resolveImageSrc(url, isExam);
        if (resolved && resolved !== url) {
          updated = updated.split(url).join(resolved);
        }
      })
    );
    return updated;
  }

  private async resolveBookmarkImages(): Promise<void> {
    const list = this.bookmarks;
    if (!list.length) return;

    const updated = await Promise.all(
      list.map(async (rawItem) => {
        if (!rawItem?.questionDetails) return rawItem;
        const isExam = rawItem?.sourceType !== 'assignment';
        const qd = { ...rawItem.questionDetails };

        if (typeof qd.questionHtml === 'string') {
          qd.questionHtml = await this.resolveHtmlImages(qd.questionHtml, isExam);
        }
        if (typeof qd.solutionHtml === 'string') {
          qd.solutionHtml = await this.resolveHtmlImages(qd.solutionHtml, isExam);
        }
        if (qd.passage && typeof qd.passage.passageHtml === 'string') {
          qd.passage = {
            ...qd.passage,
            passageHtml: await this.resolveHtmlImages(qd.passage.passageHtml, isExam),
          };
        }
        if (Array.isArray(qd.questionOptions)) {
          qd.questionOptions = await Promise.all(
            qd.questionOptions.map(async (opt: any) => {
              const nextOpt = { ...opt };
              if (typeof nextOpt.textHtml === 'string') {
                nextOpt.textHtml = await this.resolveHtmlImages(nextOpt.textHtml, isExam);
              } else if (typeof nextOpt.text === 'string') {
                nextOpt.text = await this.resolveHtmlImages(nextOpt.text, isExam);
              }
              return nextOpt;
            })
          );
        }

        return { ...rawItem, questionDetails: qd };
      })
    );

    this.bookmarks = updated;
  }
}
