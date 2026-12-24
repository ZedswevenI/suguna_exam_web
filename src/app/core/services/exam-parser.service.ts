import { Injectable, inject } from '@angular/core';
import katex from 'katex';
import {
  MatchPair,
  Question,
  QuestionCategory,
  QuestionType,
  SubjectRef,
} from '../models/exam.models';
import { ApiService } from './api.service';

const EXAM_CATEGORY_ORDER = [
  'Single Correct',
  'Multi Correct',
  'Integer',
  'Numerical',
  'Comprehension',
  'Match the Following',
  'True / False',
  'Dropdown (Single Select)',
  'Dropdown (Multiple Select)',
  'Short Answer',
  'Subjective',
] as const;

@Injectable({ providedIn: 'root' })
export class ExamParserService {
  private readonly api = inject(ApiService);

  stripLatexSpans(html: string): string {
    if (!html) return '';
    return html
      .replace(/<span[^>]*class="[^"]*math-tex[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '$1')
      .replace(/&nbsp;/g, ' ');
  }

  renderLatexHtml(html: string): string {
    if (!html) return '';
    let out = this.sanitizeHtml(this.stripLatexSpans(html));

    // Block display math: $$ ... $$ and \[ ... \]
    out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) =>
      this.tryKatex(tex, true)
    );
    out = out.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) =>
      this.tryKatex(tex, true)
    );

    // Inline math: \( ... \) and $ ... $
    out = out.replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) =>
      this.tryKatex(tex, false)
    );
    out = out.replace(/\$([^$\n]+?)\$/g, (_, tex) =>
      this.tryKatex(tex, false)
    );

    return out;
  }

  private sanitizeHtml(raw: string): string {
    if (!raw || typeof DOMParser === 'undefined') return raw;
    try {
      const doc = new DOMParser().parseFromString(raw, 'text/html');
      const blocked = doc.querySelectorAll('script, iframe, object, embed, form, style, link, meta, base');
      blocked.forEach((el) => el.remove());
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
      let node = walker.nextNode() as Element | null;
      while (node) {
        const attrs = Array.from(node.attributes);
        for (const attr of attrs) {
          const name = attr.name.toLowerCase();
          const val = attr.value.trim();
          if (name.startsWith('on') || name === 'srcdoc') {
            node.removeAttribute(attr.name);
            continue;
          }
          if ((name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action')
              && /^(?:javascript|vbscript):/i.test(val.replace(/[\s\u0000-\u001f]+/g, ''))) {
            node.removeAttribute(attr.name);
            continue;
          }
          if (name === 'src' && /^data:/i.test(val) && !/^data:image\/(?:png|jpe?g|webp|gif|bmp|avif|svg\+xml);base64,/i.test(val)) {
            node.removeAttribute(attr.name);
          }
        }
        node = walker.nextNode() as Element | null;
      }
      return doc.body.innerHTML;
    } catch {
      return raw.replace(/<script[\s\S]*?<\/script>/gi, '');
    }
  }

  private tryKatex(tex: string, displayMode: boolean): string {
    try {
      const decoded = tex
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
      return katex.renderToString(decoded, {
        displayMode,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return tex;
    }
  }

  withAttachedImages(qJson: any, html: string): string {
    const rawImgs: any[] = [
      ...(Array.isArray(qJson?.questionImages) ? qJson.questionImages : []),
      ...(Array.isArray(qJson?.images) ? qJson.images : []),
    ];
    if (!rawImgs.length) return html;
    rawImgs.sort((a, b) => Number(a?.order ?? 0) - Number(b?.order ?? 0));
    const urls = Array.from(
      new Set(
        rawImgs
          .map((item) => (typeof item === 'string' ? item : item?.url || ''))
          .map((u) => String(u).trim())
          .filter((u) => u.length > 0)
      )
    );
    const extra = urls
      .filter((src) => !html.includes(src))
      .map((src) => `<div class="mt-2"><img src="${src}" alt="question image" /></div>`)
      .join('');
    return `${html}${extra}`;
  }

  async replaceImagesWithBase64(
    html: string,
    isExam: boolean,
    failedUrls: string[]
  ): Promise<string> {
    if (!html || !/<img\b/i.test(html)) return html || '';
    const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
    const matches = Array.from(html.matchAll(imgRegex));
    if (!matches.length) return html;

    const toFetch = new Map<string, string>();
    for (const match of matches) {
      const rawUrl = match[1];
      if (
        !rawUrl ||
        rawUrl.startsWith('data:') ||
        rawUrl.startsWith('blob:') ||
        rawUrl.startsWith('assets/') ||
        rawUrl.startsWith('/assets/') ||
        /[?&](X-Amz-Signature|Signature)=/i.test(rawUrl)
      ) {
        continue;
      }
      if (!toFetch.has(rawUrl)) {
        toFetch.set(rawUrl, rawUrl.replace(/&amp;/g, '&'));
      }
    }
    if (!toFetch.size) return html;

    const results = await Promise.all(
      Array.from(toFetch.entries()).map(async ([rawUrl, cleanUrl]) => {
        let b64 = await this.api.fetchImageAsBase64(cleanUrl, isExam);
        if (!b64) {
          b64 = await this.api.fetchImageAsBase64(cleanUrl, isExam);
        }
        return { rawUrl, cleanUrl, b64 };
      })
    );

    let updated = html;
    for (const { rawUrl, cleanUrl, b64 } of results) {
      if (b64) {
        updated = updated.split(rawUrl).join(b64);
      } else {
        failedUrls.push(cleanUrl);
      }
    }
    return updated;
  }

  async processQuestionsImages(
    questions: any[],
    isExam: boolean
  ): Promise<{ questions: any[]; failedUrls: string[] }> {
    const failedUrls: string[] = [];
    const out: any[] = new Array(questions.length);
    const BATCH_SIZE = 5;

    for (let start = 0; start < questions.length; start += BATCH_SIZE) {
      const slice = questions.slice(start, start + BATCH_SIZE);
      const processed = await Promise.all(
        slice.map(async (rawQ) => {
          const q = { ...rawQ };
          if (typeof q.questionHtml === 'string') {
            q.questionHtml = await this.replaceImagesWithBase64(q.questionHtml, isExam, failedUrls);
          }
          if (typeof q.questionText === 'string') {
            q.questionText = await this.replaceImagesWithBase64(q.questionText, isExam, failedUrls);
          }
          if (Array.isArray(q.questionImages)) {
            q.questionImages = await Promise.all(
              q.questionImages.map(async (item: any) => {
                const imgUrl = typeof item === 'string' ? item : item?.url;
                if (
                  typeof imgUrl === 'string' &&
                  imgUrl &&
                  !imgUrl.startsWith('data:') &&
                  !imgUrl.startsWith('blob:')
                ) {
                  const b64 = await this.api.fetchImageAsBase64(imgUrl.replace(/&amp;/g, '&'), isExam);
                  if (b64) {
                    return typeof item === 'string' ? b64 : { ...item, url: b64 };
                  }
                  failedUrls.push(imgUrl);
                }
                return item;
              })
            );
          }
          if (Array.isArray(q.images)) {
            q.images = await Promise.all(
              q.images.map(async (item: any) => {
                const imgUrl = typeof item === 'string' ? item : item?.url;
                if (
                  typeof imgUrl === 'string' &&
                  imgUrl &&
                  !imgUrl.startsWith('data:') &&
                  !imgUrl.startsWith('blob:')
                ) {
                  const b64 = await this.api.fetchImageAsBase64(imgUrl.replace(/&amp;/g, '&'), isExam);
                  if (b64) {
                    return typeof item === 'string' ? b64 : { ...item, url: b64 };
                  }
                  failedUrls.push(imgUrl);
                }
                return item;
              })
            );
          }
          if (Array.isArray(q.questionOptions)) {
            q.questionOptions = await Promise.all(
              q.questionOptions.map(async (opt: any) => {
                if (!opt) return opt;
                const nextOpt = { ...opt };
                if (typeof nextOpt.textHtml === 'string') {
                  nextOpt.textHtml = await this.replaceImagesWithBase64(nextOpt.textHtml, isExam, failedUrls);
                }
                if (typeof nextOpt.text === 'string') {
                  nextOpt.text = await this.replaceImagesWithBase64(nextOpt.text, isExam, failedUrls);
                }
                if (Array.isArray(nextOpt.images)) {
                  nextOpt.images = await Promise.all(
                    nextOpt.images.map(async (img: any) => {
                      const imgUrl = typeof img === 'string' ? img : img?.url;
                      if (typeof imgUrl === 'string' && imgUrl && !imgUrl.startsWith('data:') && !imgUrl.startsWith('blob:')) {
                        const b64 = await this.api.fetchImageAsBase64(imgUrl.replace(/&amp;/g, '&'), isExam);
                        if (b64) return typeof img === 'string' ? b64 : { ...img, url: b64 };
                        failedUrls.push(imgUrl);
                      }
                      return img;
                    })
                  );
                }
                return nextOpt;
              })
            );
          }
          if (Array.isArray(q.leftColumn)) {
            q.leftColumn = await Promise.all(
              q.leftColumn.map(async (entry: any) => {
                if (!entry) return entry;
                const next = { ...entry };
                if (typeof next.textHtml === 'string') {
                  next.textHtml = await this.replaceImagesWithBase64(next.textHtml, isExam, failedUrls);
                }
                if (typeof next.text === 'string') {
                  next.text = await this.replaceImagesWithBase64(next.text, isExam, failedUrls);
                }
                return next;
              })
            );
          }
          if (Array.isArray(q.rightColumn)) {
            q.rightColumn = await Promise.all(
              q.rightColumn.map(async (entry: any) => {
                if (!entry) return entry;
                const next = { ...entry };
                if (typeof next.textHtml === 'string') {
                  next.textHtml = await this.replaceImagesWithBase64(next.textHtml, isExam, failedUrls);
                }
                if (typeof next.text === 'string') {
                  next.text = await this.replaceImagesWithBase64(next.text, isExam, failedUrls);
                }
                return next;
              })
            );
          }
          if (q.passageData && typeof q.passageData.passageHtml === 'string') {
            q.passageData = {
              ...q.passageData,
              passageHtml: await this.replaceImagesWithBase64(q.passageData.passageHtml, isExam, failedUrls),
            };
          }
          if (typeof q.passageHtml === 'string') {
            q.passageHtml = await this.replaceImagesWithBase64(q.passageHtml, isExam, failedUrls);
          }
          if (typeof q.solutionHtml === 'string') {
            q.solutionHtml = await this.replaceImagesWithBase64(q.solutionHtml, isExam, failedUrls);
          }
          return q;
        })
      );
      for (let i = 0; i < processed.length; i++) {
        out[start + i] = processed[i];
      }
    }

    return { questions: out, failedUrls };
  }

  async processInstructionImages(
    instructions: any,
    isExam: boolean
  ): Promise<{ instructions: any; failedUrls: string[] }> {
    const failedUrls: string[] = [];
    if (!instructions || typeof instructions !== 'object') {
      return { instructions, failedUrls };
    }
    const copy = structuredClone(instructions);
    if (typeof copy.contentHtml === 'string') {
      copy.contentHtml = await this.replaceImagesWithBase64(
        copy.contentHtml,
        isExam,
        failedUrls
      );
    }
    return { instructions: copy, failedUrls };
  }

  parseQuestionType(apiType: string): QuestionType {
    switch ((apiType || '').toLowerCase()) {
      case 'mcq_single':
        return 'mcqSingle';
      case 'mcq_multi':
      case 'mcq_multiple':
        return 'mcqMultiple';
      case 'match_the_following':
      case 'maq':
      case 'matrix':
      case 'matrix_match':
        return 'matchTheFollowing';
      case 'integer':
        return 'integer';
      case 'numerical':
      case 'numeric':
        return 'numerical';
      case 'short_answer':
        return 'textType';
      case 'subjective':
        return 'subjective';
      case 'true_false':
      case 'boolean':
        return 'trueFalse';
      case 'single_dropdown':
      case 'dropdown':
        return 'singleDropdown';
      case 'multi_dropdown':
        return 'multiDropdown';
      default:
        return 'mcqSingle';
    }
  }

  private examCategoryFor(type: QuestionType, hasPassage: boolean): string {
    if (hasPassage) return 'Comprehension';
    switch (type) {
      case 'mcqSingle':
        return 'Single Correct';
      case 'mcqMultiple':
        return 'Multi Correct';
      case 'integer':
        return 'Integer';
      case 'numerical':
        return 'Numerical';
      case 'matchTheFollowing':
        return 'Match the Following';
      case 'trueFalse':
        return 'True / False';
      case 'singleDropdown':
        return 'Dropdown (Single Select)';
      case 'multiDropdown':
        return 'Dropdown (Multiple Select)';
      case 'textType':
        return 'Short Answer';
      case 'subjective':
        return 'Subjective';
    }
  }

  private parseOptionsWithKeys(optionsJson: any[]): { options: string[]; optionKeys: string[] } {
    const options: string[] = [];
    const optionKeys: string[] = [];
    (optionsJson || []).forEach((opt, idx) => {
      let html = this.stripLatexSpans(opt?.textHtml || opt?.text || '');
      if (Array.isArray(opt?.images)) {
        const extras = opt.images
          .map((img: any) => (typeof img === 'string' ? img : img?.url || ''))
          .filter((u: string) => u && !html.includes(u))
          .map((u: string) => `<div class="mt-1"><img src="${u}" alt="option image" /></div>`)
          .join('');
        html = `${html}${extras}`;
      }
      if (html.length > 0) {
        options.push(html);
        const rawKey = String(opt?.key || '').trim().toUpperCase();
        optionKeys.push(rawKey || String.fromCharCode(65 + idx));
      }
    });
    return { options, optionKeys };
  }

  private parseMatchPairs(qJson: any): MatchPair[] | null {
    const leftCol = Array.isArray(qJson?.leftColumn) ? qJson.leftColumn : [];
    const rightCol = Array.isArray(qJson?.rightColumn) ? qJson.rightColumn : [];
    if (!leftCol.length) return null;

    const rightLabels = rightCol.map((r: any, idx: number) =>
      String(r?.label || r?.key || String.fromCharCode(80 + idx))
    );
    const rightTexts = rightCol.map((r: any) =>
      this.stripLatexSpans(r?.textHtml || r?.text || '')
    );

    return leftCol.map((l: any, idx: number) => ({
      left: String(l?.label || l?.key || String.fromCharCode(65 + idx)),
      leftText: this.stripLatexSpans(l?.textHtml || l?.text || ''),
      rightOptions: rightLabels,
      rightTexts,
    }));
  }

  parseExamResponse(examData: any): QuestionCategory[] {
    const questionsJson: any[] = Array.isArray(examData?.questions)
      ? examData.questions
      : [];
    const bySubject = new Map<string, Map<string, Question[]>>();
    const subjectOrder = new Map<string, number>();
    const subjectLookup = new Map<string, SubjectRef | null>();
    let appearance = 0;

    const sectionSubjectNameMap = new Map<string, string>();
    const subjectIdNameMap = new Map<string, string>();
    for (const sec of Array.isArray(examData?.sections) ? examData.sections : []) {
      const secSubjName =
        String(sec?.subjectName || sec?.subjectId?.subjectName || sec?.sectionName || '').trim();
      if (sec?.sectionId && secSubjName) {
        sectionSubjectNameMap.set(String(sec.sectionId), secSubjName);
      }
      if (sec?.subjectId && typeof sec.subjectId === 'object' && sec.subjectId._id && sec.subjectId.subjectName) {
        subjectIdNameMap.set(String(sec.subjectId._id), String(sec.subjectId.subjectName).trim());
      } else if (typeof sec?.subjectId === 'string' && secSubjName) {
        subjectIdNameMap.set(sec.subjectId, secSubjName);
      }
    }

    questionsJson.forEach((qJson, i) => {
      let subject: SubjectRef | null = null;
      const rawSubject = qJson?.subjectId;
      const secIdStr = qJson?.sectionId ? String(qJson.sectionId) : '';
      const fallbackSecName =
        String(
          qJson?.subjectName ||
          (secIdStr ? sectionSubjectNameMap.get(secIdStr) : '') ||
          qJson?.sectionName ||
          ''
        ).trim();

      if (rawSubject && typeof rawSubject === 'object') {
        const sid = String(rawSubject._id ?? 'unknown');
        const resolvedName =
          String(rawSubject.subjectName || '').trim() ||
          subjectIdNameMap.get(sid) ||
          fallbackSecName ||
          String(rawSubject.subjectCode || '').trim() ||
          'General';
        subject = { id: sid, name: resolvedName };
      } else if (typeof rawSubject === 'string' && rawSubject.trim()) {
        const sid = rawSubject.trim();
        subject = {
          id: sid,
          name: subjectIdNameMap.get(sid) || fallbackSecName || 'General',
        };
      } else if (fallbackSecName) {
        subject = {
          id: secIdStr || 'general',
          name: fallbackSecName,
        };
      }

      const apiType = String(qJson?.questionType || 'mcq_single');
      const parsedType = this.parseQuestionType(apiType);
      const passageHtml = qJson?.passageData?.passageHtml
        ? this.stripLatexSpans(qJson.passageData.passageHtml)
        : qJson?.passageHtml
        ? this.stripLatexSpans(qJson.passageHtml)
        : null;

      const parsedOpts =
        parsedType === 'trueFalse' && !(qJson?.questionOptions || []).length
          ? { options: ['True', 'False'], optionKeys: ['TRUE', 'FALSE'] }
          : this.parseOptionsWithKeys(qJson?.questionOptions || []);

      const question: Question = {
        questionId: String(qJson?.questionId || ''),
        number: i + 1,
        subject,
        sectionId: qJson?.sectionId ? String(qJson.sectionId) : null,
        sectionSortOrder:
          qJson?.sectionSortOrder != null ? Number(qJson.sectionSortOrder) : null,
        positiveMarks: Number(qJson?.positiveMarks ?? 4),
        negativeMarks: Number(qJson?.negativeMarks ?? 1),
        text: String(qJson?.questionText || ''),
        questionHtml: this.withAttachedImages(
          qJson,
          this.stripLatexSpans(qJson?.questionHtml || '')
        ),
        passageHtml,
        type: parsedType,
        isInteger: apiType.toLowerCase() === 'integer',
        options: parsedOpts.options,
        optionKeys: parsedOpts.optionKeys,
        matchPairs:
          parsedType === 'matchTheFollowing' ? this.parseMatchPairs(qJson) : null,
        minRange: qJson?.numericMin != null ? Number(qJson.numericMin) : null,
        maxRange: qJson?.numericMax != null ? Number(qJson.numericMax) : null,
        status: 'notVisited',
      };

      const categoryName = this.examCategoryFor(
        parsedType,
        !!(passageHtml && passageHtml.trim().length > 0)
      );
      const subjectKey = subject?.name || 'General';
      if (!subjectLookup.has(subjectKey)) {
        subjectLookup.set(subjectKey, subject);
      }

      const order =
        question.sectionSortOrder != null
          ? question.sectionSortOrder
          : (1 << 20) + appearance++;
      const prevOrder = subjectOrder.get(subjectKey);
      if (prevOrder == null || order < prevOrder) {
        subjectOrder.set(subjectKey, order);
      }

      if (!bySubject.has(subjectKey)) {
        bySubject.set(subjectKey, new Map());
      }
      const catMap = bySubject.get(subjectKey)!;
      if (!catMap.has(categoryName)) {
        catMap.set(categoryName, []);
      }
      catMap.get(categoryName)!.push(question);
    });

    const subjectKeys = Array.from(bySubject.keys()).sort(
      (a, b) => (subjectOrder.get(a) ?? 0) - (subjectOrder.get(b) ?? 0)
    );

    const categories: QuestionCategory[] = [];
    let categoryIndex = 0;

    for (const subjectKey of subjectKeys) {
      const catMap = bySubject.get(subjectKey)!;
      for (const kind of EXAM_CATEGORY_ORDER) {
        const qs = catMap.get(kind);
        if (!qs || !qs.length) continue;
        categories.push({
          id: `category_${categoryIndex++}`,
          name: kind,
          subject: subjectLookup.get(subjectKey) ?? null,
          questionCount: qs.length,
          questions: qs,
        });
      }
    }

    return categories;
  }

  parseAssignmentResponse(jsonData: any): {
    categories: QuestionCategory[];
    correctAnswersMap: Record<string, any>;
  } {
    const testData = jsonData?.data || jsonData;
    const questionsJson: any[] = Array.isArray(testData?.questions)
      ? testData.questions
      : [];
    const correctAnswersMap: Record<string, any> = {};
    const byCategory = new Map<string, Question[]>();

    questionsJson.forEach((qJson, i) => {
      const apiType = String(qJson?.questionType || 'mcq_single');
      const parsedType = this.parseQuestionType(apiType);
      const subjectJson = qJson?.subject;
      const subject: SubjectRef | null = subjectJson
        ? {
            id: String(subjectJson.id || subjectJson._id || 'unknown'),
            name: String(subjectJson.subjectName || 'General'),
          }
        : null;

      const passageHtml = qJson?.passageData?.passageHtml
        ? this.stripLatexSpans(qJson.passageData.passageHtml)
        : qJson?.passageHtml
        ? this.stripLatexSpans(qJson.passageHtml)
        : null;

      const parsedAsgOpts =
        parsedType === 'trueFalse' && !(qJson?.questionOptions || []).length
          ? { options: ['True', 'False'], optionKeys: ['TRUE', 'FALSE'] }
          : this.parseOptionsWithKeys(qJson?.questionOptions || []);

      const question: Question = {
        questionId: String(qJson?.questionId || ''),
        number: i + 1,
        subject,
        positiveMarks: Number(qJson?.positiveMarks ?? 3),
        negativeMarks: Number(qJson?.negativeMarks ?? 1),
        text: String(qJson?.questionText || ''),
        questionHtml: this.withAttachedImages(
          qJson,
          this.stripLatexSpans(qJson?.questionHtml || '')
        ),
        passageHtml,
        type: parsedType,
        isInteger: apiType.toLowerCase() === 'integer',
        options: parsedAsgOpts.options,
        optionKeys: parsedAsgOpts.optionKeys,
        matchPairs:
          parsedType === 'matchTheFollowing' ? this.parseMatchPairs(qJson) : null,
        minRange: qJson?.numericMin != null ? Number(qJson.numericMin) : null,
        maxRange: qJson?.numericMax != null ? Number(qJson.numericMax) : null,
        correctAnswer: qJson?.correctAnswer,
        status: 'notVisited',
      };

      if (qJson?.correctAnswer != null) {
        correctAnswersMap[`question_${i + 1}`] = qJson.correctAnswer;
      }

      const categoryName = this.examCategoryFor(
        parsedType,
        !!(passageHtml && passageHtml.trim().length > 0)
      );
      if (!byCategory.has(categoryName)) {
        byCategory.set(categoryName, []);
      }
      byCategory.get(categoryName)!.push(question);
    });

    const categories: QuestionCategory[] = [];
    let idx = 0;
    for (const [name, qs] of byCategory.entries()) {
      categories.push({
        id: `category_${idx++}`,
        name,
        subject: qs[0]?.subject ?? null,
        questionCount: qs.length,
        questions: qs,
      });
    }

    return { categories, correctAnswersMap };
  }
}
