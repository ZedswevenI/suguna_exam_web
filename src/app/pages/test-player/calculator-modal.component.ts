import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-calculator-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="calc-floating shadow-lg rounded-4 border bg-white overflow-hidden">
      <div class="d-flex align-items-center justify-content-between px-3 py-2 text-white" style="background: #3730a3;">
        <span class="fw-semibold small d-inline-flex align-items-center gap-2">
          <span>
            <i class="fa-solid fa-calculator me-1"></i>
            {{ mode === 'scientific' ? 'Scientific Calculator' : 'Calculator' }}
          </span>
          <span *ngIf="mode === 'scientific'" class="badge bg-warning text-dark" style="font-size: 9.5px;">DEG</span>
        </span>
        <button type="button" class="btn btn-sm text-white p-0" (click)="close.emit()" aria-label="Close calculator">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="p-3">
        <div class="bg-light border rounded-3 p-2 text-end mb-2 font-monospace">
          <div class="small text-muted text-truncate" style="min-height: 18px;">{{ expression || ' ' }}</div>
          <div class="fs-4 fw-bold text-truncate">{{ display }}</div>
        </div>

        <!-- Scientific row -->
        <div *ngIf="mode === 'scientific'" class="row g-1 mb-1">
          <div class="col-3" *ngFor="let fn of sciButtons">
            <button type="button" class="btn btn-outline-secondary btn-sm w-100 fw-semibold" (click)="applySci(fn)">
              {{ fn }}
            </button>
          </div>
        </div>

        <!-- Standard keypad -->
        <div class="row g-1">
          <div class="col-3" *ngFor="let btn of stdButtons">
            <button
              type="button"
              class="btn btn-sm w-100 fw-semibold py-2"
              [ngClass]="btnClass(btn)"
              (click)="press(btn)"
            >
              {{ btn }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .calc-floating {
      position: fixed;
      bottom: 24px;
      right: 24px;
      width: 300px;
      z-index: 1060;
    }
  `],
})
export class CalculatorModalComponent {
  @Input() mode: 'basic' | 'scientific' = 'basic';
  @Output() close = new EventEmitter<void>();

  display = '0';
  expression = '';
  private justEvaluated = false;

  sciButtons = ['sin', 'cos', 'tan', '√', 'log', 'ln', 'x²', 'π', '(', ')', '^', '1/x'];
  stdButtons = [
    'C', '⌫', '%', '/',
    '7', '8', '9', '*',
    '4', '5', '6', '-',
    '1', '2', '3', '+',
    '±', '0', '.', '=',
  ];

  btnClass(b: string): string {
    if (b === '=') return 'btn-primary';
    if (['/', '*', '-', '+', '%'].includes(b)) return 'btn-light text-primary border';
    if (['C', '⌫'].includes(b)) return 'btn-outline-danger';
    return 'btn-light border';
  }

  private resetIfError(): boolean {
    if (this.display === 'Error') {
      this.display = '0';
      this.expression = '';
      this.justEvaluated = false;
      return true;
    }
    return false;
  }

  private formatNumber(val: number): string {
    if (!Number.isFinite(val)) return 'Error';
    if (Math.abs(val) < 1e-12) return '0';
    return String(Number(val.toPrecision(12)));
  }

  /**
   * Safe recursive-descent arithmetic evaluator (no Function/eval).
   * Grammar:
   *   expr   := term (('+' | '-') term)*
   *   term   := power (('*' | '/') power)*
   *   power  := unary ('^' power)?          (right-associative)
   *   unary  := ('+' | '-') unary | postfix
   *   postfix:= primary '%'*
   *   primary:= NUMBER | '(' expr ')'
   */
  private evaluateExpression(raw: string): number {
    const src = raw.replace(/\s+/g, '');
    if (!src || !/^[0-9+\-*/^().%eE]+$/.test(src)) return NaN;
    let pos = 0;

    const parseNumber = (): number => {
      const start = pos;
      let hasDot = false;
      while (pos < src.length) {
        const ch = src[pos];
        if (ch >= '0' && ch <= '9') pos++;
        else if (ch === '.' && !hasDot) { hasDot = true; pos++; }
        else break;
      }
      if ((src[pos] === 'e' || src[pos] === 'E') && pos > start) {
        pos++;
        if (src[pos] === '+' || src[pos] === '-') pos++;
        const expStart = pos;
        while (pos < src.length && src[pos] >= '0' && src[pos] <= '9') pos++;
        if (pos === expStart) return NaN;
      }
      if (pos === start) return NaN;
      return Number(src.slice(start, pos));
    };

    const parsePrimary = (): number => {
      if (src[pos] === '(') {
        pos++;
        const v = parseExpr();
        if (src[pos] !== ')') return NaN;
        pos++;
        return v;
      }
      return parseNumber();
    };

    const parsePostfix = (): number => {
      let v = parsePrimary();
      while (src[pos] === '%') {
        pos++;
        v = v / 100;
      }
      return v;
    };

    const parseUnary = (): number => {
      if (src[pos] === '+') { pos++; return parseUnary(); }
      if (src[pos] === '-') { pos++; return -parseUnary(); }
      return parsePostfix();
    };

    const parsePower = (): number => {
      const base = parseUnary();
      if (src[pos] === '^') {
        pos++;
        const exp = parsePower();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parseTerm = (): number => {
      let v = parsePower();
      while (src[pos] === '*' || src[pos] === '/') {
        const op = src[pos++];
        const r = parsePower();
        if (op === '*') v *= r;
        else {
          if (r === 0) return NaN;
          v /= r;
        }
      }
      return v;
    };

    const parseExpr = (): number => {
      let v = parseTerm();
      while (src[pos] === '+' || src[pos] === '-') {
        const op = src[pos++];
        const r = parseTerm();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    };

    const result = parseExpr();
    return pos === src.length ? result : NaN;
  }

  press(btn: string): void {
    if (btn === 'C') {
      this.display = '0';
      this.expression = '';
      this.justEvaluated = false;
      return;
    }
    if (btn === '⌫') {
      if (this.resetIfError() || this.justEvaluated) {
        this.display = '0';
        this.justEvaluated = false;
        return;
      }
      this.display = this.display.length > 1 && this.display !== '-0'
        ? this.display.slice(0, -1)
        : '0';
      if (this.display === '-' || this.display === '') this.display = '0';
      return;
    }
    if (btn === '±') {
      if (this.resetIfError()) return;
      if (this.display !== '0') {
        this.display = this.display.startsWith('-') ? this.display.slice(1) : `-${this.display}`;
      }
      return;
    }
    if (btn === '%') {
      if (this.resetIfError()) return;
      const val = Number(this.display);
      this.display = Number.isFinite(val) ? this.formatNumber(val / 100) : 'Error';
      this.justEvaluated = true;
      return;
    }
    if (btn === '=') {
      if (this.resetIfError()) return;
      const trimmedExpr = this.expression.trimEnd();
      const combined = trimmedExpr.endsWith(')') && (this.display === '0' || this.justEvaluated)
        ? trimmedExpr
        : `${this.expression}${this.display.startsWith('-') && this.expression ? `(${this.display})` : this.display}`;
      const val = this.evaluateExpression(combined);
      this.expression = '';
      this.display = this.formatNumber(val);
      this.justEvaluated = true;
      return;
    }
    if (['/', '*', '-', '+'].includes(btn)) {
      if (this.display === 'Error') {
        this.display = '0';
        this.expression = '';
      }
      const trimmedExpr = this.expression.trimEnd();
      if (trimmedExpr.endsWith(')') && (this.display === '0' || this.justEvaluated)) {
        this.expression = `${trimmedExpr} ${btn} `;
      } else {
        const operand = this.display.startsWith('-') && this.expression ? `(${this.display})` : this.display;
        this.expression += `${operand} ${btn} `;
      }
      this.display = '0';
      this.justEvaluated = false;
      return;
    }
    if (this.resetIfError() || this.justEvaluated) {
      this.display = btn === '.' ? '0.' : btn;
      this.justEvaluated = false;
      return;
    }
    if (btn === '.' && this.display.includes('.')) return;
    this.display = this.display === '0' && btn !== '.' ? btn : this.display + btn;
  }

  applySci(fn: string): void {
    if (fn === '(') {
      this.resetIfError();
      const trimmed = this.expression.trimEnd();
      if (trimmed && /[0-9)]$/.test(trimmed)) {
        this.expression = `${trimmed} * (`;
      } else {
        this.expression += '(';
      }
      this.display = '0';
      this.justEvaluated = false;
      return;
    }
    if (fn === ')') {
      if (this.resetIfError()) return;
      const openCount = (this.expression.match(/\(/g) || []).length;
      const closeCount = (this.expression.match(/\)/g) || []).length;
      if (openCount <= closeCount) return;
      const trimmed = this.expression.trimEnd();
      const operand = trimmed.endsWith(')') && this.display === '0'
        ? ''
        : (this.display.startsWith('-') ? `(${this.display})` : this.display);
      this.expression = `${this.expression}${operand})`;
      this.display = '0';
      this.justEvaluated = true;
      return;
    }
    if (fn === '^') {
      if (this.display === 'Error') return;
      const trimmed = this.expression.trimEnd();
      if (trimmed.endsWith(')') && (this.display === '0' || this.justEvaluated)) {
        this.expression = `${trimmed}^`;
      } else {
        const operand = this.display.startsWith('-') ? `(${this.display})` : this.display;
        this.expression += `${operand}^`;
      }
      this.display = '0';
      this.justEvaluated = false;
      return;
    }
    if (fn === 'π') {
      this.resetIfError();
      this.display = this.formatNumber(Math.PI);
      this.justEvaluated = true;
      return;
    }

    if (this.resetIfError()) return;
    const val = parseFloat(this.display);
    if (!Number.isFinite(val)) {
      this.display = 'Error';
      return;
    }
    let res = val;
    switch (fn) {
      case 'sin': res = Math.sin((val * Math.PI) / 180); break;
      case 'cos': res = Math.cos((val * Math.PI) / 180); break;
      case 'tan': {
        const mod = ((val % 180) + 180) % 180;
        res = Math.abs(mod - 90) < 1e-10 ? NaN : Math.tan((val * Math.PI) / 180);
        break;
      }
      case '√': res = val < 0 ? NaN : Math.sqrt(val); break;
      case 'log': res = val <= 0 ? NaN : Math.log10(val); break;
      case 'ln': res = val <= 0 ? NaN : Math.log(val); break;
      case 'x²': res = val * val; break;
      case '1/x': res = val !== 0 ? 1 / val : NaN; break;
    }
    this.display = this.formatNumber(res);
    this.justEvaluated = true;
  }
}
