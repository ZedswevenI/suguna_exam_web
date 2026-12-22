import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-calculator-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="calc-floating shadow-lg rounded-4 border bg-white overflow-hidden">
      <div class="d-flex align-items-center justify-content-between px-3 py-2 text-white" style="background: #3730a3;">
        <span class="fw-semibold small">
          <i class="fa-solid fa-calculator me-1"></i>
          {{ mode === 'scientific' ? 'Scientific Calculator' : 'Calculator' }}
        </span>
        <button class="btn btn-sm text-white p-0" (click)="close.emit()">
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
            <button class="btn btn-outline-secondary btn-sm w-100 fw-semibold" (click)="applySci(fn)">
              {{ fn }}
            </button>
          </div>
        </div>

        <!-- Standard keypad -->
        <div class="row g-1">
          <div class="col-3" *ngFor="let btn of stdButtons">
            <button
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

  press(btn: string): void {
    if (btn === 'C') {
      this.display = '0';
      this.expression = '';
      return;
    }
    if (btn === '⌫') {
      this.display = this.display.length > 1 ? this.display.slice(0, -1) : '0';
      return;
    }
    if (btn === '±') {
      if (this.display !== '0') {
        this.display = this.display.startsWith('-') ? this.display.slice(1) : `-${this.display}`;
      }
      return;
    }
    if (btn === '=') {
      try {
        const trimmedExpr = this.expression.trimEnd();
        const combined = trimmedExpr.endsWith(')') && this.display === '0'
          ? trimmedExpr
          : this.expression + this.display;
        const expr = combined.replace(/\^/g, '**');
        // Safe arithmetic evaluation
        if (!/^[0-9+\-*/().%\s*]+$/.test(expr)) {
          this.display = 'Error';
          return;
        }
        const val = Function(`"use strict"; return (${expr})`)();
        this.expression = '';
        this.display = Number.isFinite(val) ? String(Number(val.toPrecision(10))) : 'Error';
      } catch {
        this.display = 'Error';
      }
      return;
    }
    if (['/', '*', '-', '+', '%'].includes(btn)) {
      const trimmedExpr = this.expression.trimEnd();
      if (trimmedExpr.endsWith(')') && this.display === '0') {
        this.expression = `${trimmedExpr} ${btn} `;
      } else {
        this.expression += `${this.display} ${btn} `;
      }
      this.display = '0';
      return;
    }
    if (btn === '.' && this.display.includes('.')) return;
    this.display = this.display === '0' && btn !== '.' ? btn : this.display + btn;
  }

  applySci(fn: string): void {
    const val = parseFloat(this.display) || 0;
    let res = val;
    switch (fn) {
      case 'sin': res = Math.sin((val * Math.PI) / 180); break;
      case 'cos': res = Math.cos((val * Math.PI) / 180); break;
      case 'tan': res = Math.tan((val * Math.PI) / 180); break;
      case '√': res = Math.sqrt(val); break;
      case 'log': res = Math.log10(val); break;
      case 'ln': res = Math.log(val); break;
      case 'x²': res = val * val; break;
      case 'π': res = Math.PI; break;
      case '1/x': res = val !== 0 ? 1 / val : NaN; break;
      case '(':
        this.expression += '(';
        return;
      case ')':
        this.expression += `${this.display})`;
        this.display = '0';
        return;
      case '^':
        this.expression += `${this.display}^`;
        this.display = '0';
        return;
    }
    this.display = Number.isFinite(res) ? String(Number(res.toPrecision(10))) : 'Error';
  }
}
