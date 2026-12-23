import { ChangeDetectorRef, Component, Input, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ExamParserService } from '../../../core/services/exam-parser.service';
import { ApiService } from '../../../core/services/api.service';

const IMG_PLACEHOLDER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const IMG_SRC_REGEX = /(<img\b[^>]*?\bsrc=["'])([^"']+)(["'][^>]*>)/gi;

function needsImageResolution(src: string): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  return !(
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('assets/') ||
    trimmed.startsWith('/assets/') ||
    /[?&](X-Amz-Signature|Signature)=/i.test(trimmed)
  );
}

@Component({
  selector: 'app-latex-html',
  standalone: true,
  template: `<div class="latex-content" [style.font-size.px]="fontSize" [innerHTML]="renderedHtml"></div>`,
})
export class LatexHtmlComponent {
  private readonly parser = inject(ExamParserService);
  private readonly api = inject(ApiService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly cdr = inject(ChangeDetectorRef);

  @Input() fontSize = 15;
  @Input() isExam = true;
  renderedHtml: SafeHtml = '';

  private renderSeq = 0;
  private lastRaw: string | null = null;
  private lastIsExam = true;

  @Input() set html(value: string | null | undefined) {
    const raw = value || '';
    if (raw === this.lastRaw && this.isExam === this.lastIsExam) return;
    this.lastRaw = raw;
    this.lastIsExam = this.isExam;
    const seq = ++this.renderSeq;
    const rendered = this.parser.renderLatexHtml(raw);

    if (!rendered || !/<img\b/i.test(rendered)) {
      this.renderedHtml = this.sanitizer.bypassSecurityTrustHtml(rendered);
      return;
    }

    const pendingUrls = new Set<string>();
    const placeholderHtml = rendered.replace(IMG_SRC_REGEX, (full, pre, src, post) => {
      if (!needsImageResolution(src)) return full;
      pendingUrls.add(src);
      return `${pre}${IMG_PLACEHOLDER}${post}`;
    });

    if (!pendingUrls.size) {
      this.renderedHtml = this.sanitizer.bypassSecurityTrustHtml(rendered);
      return;
    }

    // Show transparent placeholder while private S3 images are resolved
    this.renderedHtml = this.sanitizer.bypassSecurityTrustHtml(placeholderHtml);

    const urlList = Array.from(pendingUrls);
    Promise.all(
      urlList.map(async (src) => {
        const resolved = await this.api.resolveImageSrc(src, this.isExam);
        return [src, resolved || src] as const;
      })
    ).then((pairs) => {
      if (seq !== this.renderSeq) return;
      const map = new Map<string, string>(pairs);
      const finalHtml = rendered.replace(IMG_SRC_REGEX, (full, pre, src, post) => {
        const nextSrc = map.get(src);
        return nextSrc ? `${pre}${nextSrc}${post}` : full;
      });
      this.renderedHtml = this.sanitizer.bypassSecurityTrustHtml(finalHtml);
      this.cdr.markForCheck();
    });
  }
}
