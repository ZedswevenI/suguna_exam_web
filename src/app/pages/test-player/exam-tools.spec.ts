import { TestBed } from '@angular/core/testing';
import { CalculatorModalComponent } from './calculator-modal.component';
import { ExamParserService } from '../../core/services/exam-parser.service';
import { ApiService } from '../../core/services/api.service';

describe('Web exam tools', () => {
  it('evaluates precedence and degree-based functions, rejects undefined operations', () => {
    const calc = new CalculatorModalComponent();
    calc.mode = 'scientific';
    for (const key of '2+3*4=') calc.press(key);
    expect(calc.display).toBe('14');
    calc.press('C');
    calc.press('3');
    calc.press('0');
    calc.applySci('sin');
    expect(Number(calc.display)).toBeCloseTo(0.5, 8);
    calc.press('C');
    calc.press('9');
    calc.press('0');
    calc.applySci('tan');
    expect(calc.display).toBe('Error');
    calc.press('C');
    for (const key of '1/0=') calc.press(key);
    expect(calc.display).toBe('Error');
  });
  it('renders inline and block mathematics and removes active elements from question HTML', () => {
    TestBed.configureTestingModule({providers: [{provide: ApiService, useValue:{}}]});
    const parser = TestBed.inject(ExamParserService);
    const html = parser.renderLatexHtml('<p>$x^2$</p>$$\\frac{1}{2}$$<script>void 0</script>');
    const page = new DOMParser().parseFromString(html, 'text/html');
    expect(page.querySelectorAll('.katex').length).toBe(2);
    expect(page.querySelector('script')).toBeNull();
  });
});
