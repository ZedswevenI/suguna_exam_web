import { Component, Input, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ExamParserService } from '../../../core/services/exam-parser.service';

@Component({
  selector: 'app-latex-html',
  standalone: true,
  template: `<div class="latex-content" [style.font-size.px]="fontSize" [innerHTML]="renderedHtml"></div>`,
})
export class LatexHtmlComponent {
  private readonly parser = inject(ExamParserService);
  private readonly sanitizer = inject(DomSanitizer);

  @Input() fontSize = 15;
  renderedHtml: SafeHtml = '';

  @Input() set html(value: string | null | undefined) {
    const raw = value || '';
    const rendered = this.parser.renderLatexHtml(raw);
    this.renderedHtml = this.sanitizer.bypassSecurityTrustHtml(rendered);
  }
}
