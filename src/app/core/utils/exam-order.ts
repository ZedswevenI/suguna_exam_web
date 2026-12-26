import { Question, QuestionCategory } from '../models/exam.models';

// Version 1 is fixed for the life of the attempt. Keep this algorithm stable.
function permute<T>(items: T[], seed: string): T[] {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  for (let i = items.length - 1; i > 0; i--) {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    const j = Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function plain(html: string): string {
  return html.replace(/<[^>]*>|&(?:nbsp|#160);/gi, ' ').replace(/\s+/g, ' ').trim();
}

const linked = /\b(?:previous|preceding|next)\s+questions?|\b(?:q(?:uestion)?s?\.?)\s*#?\d+|\banswer the following \w+ questions/i;
const positional = /\b(?:above|below|both|neither|either|only|except|following statements?|assertion|reason|first option|last option|option\s*\(?[a-z0-9]|choice\s*\(?[a-z0-9])\b|\b(?:[a-h]|\d+|[ivx]+)\b[().,\s]*(?:and|or|&|,|\+)[().,\s]*\b(?:[a-h]|\d+|[ivx]+)\b/i;

export function applyExamOrder(categories: QuestionCategory[], source: any[], seed: string): void {
  const raw = new Map(source.map(q => [String(q.questionId), q]));
  const all = categories.flatMap(c => c.questions);
  if (!seed || all.some(q => !q.questionId || !raw.has(q.questionId)) ||
      new Set(all.map(q => q.questionId)).size !== all.length) return;
  const keepOrder = all.some(q => linked.test(plain([q.text, q.questionHtml, q.passageHtml, ...q.options].join(' '))));
  let number = 0;
  for (const category of categories) {
    const questions = category.questions;
    // Only reorder contiguous runs. Never move a question across section boundaries.
    for (let start = 0; start < questions.length;) {
      const first = questions[start];
      let end = start + 1;
      while (end < questions.length && questions[end].sectionId === first.sectionId) end++;
      const groups = new Map<string, Question[]>();
      const run = questions.slice(start, end);
      for (const q of run) {
        const original = raw.get(q.questionId);
        const passage = original.passageId || q.passageHtml?.trim();
        const group = passage ? 'p:' + passage : 'q:' + q.questionId;
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group)!.push(q);
        const keys = q.optionKeys || [];
        const content = [q.text, q.questionHtml, q.passageHtml, ...q.options].join(' ');
        if (!['mcq_single', 'mcq_multi'].includes(original.questionType) ||
            original.shuffleOptions === false || keys.length < 2 || keys.length !== q.options.length ||
            original.questionOptions?.length !== keys.length || new Set(keys).size !== keys.length ||
            keys.some((key, i) => !key || key !== String(original.questionOptions[i]?.key ?? '').trim().toUpperCase()) ||
            /<img|<svg|&#|&amp;|[\u0900-\u0dff]/i.test(content) || positional.test(plain(content)) ||
            q.options.some(opt => !plain(opt) || /^\(?[a-h][.)]\s/i.test(plain(opt)))) continue;
        const pairs = permute(keys.map((key, i) => ({ key, text: q.options[i] })), seed + ':options:' + q.questionId);
        q.options = pairs.map(p => p.text);
        q.optionKeys = pairs.map(p => p.key);
        q.visualLabels = true;
      }
      if (!keepOrder && run.every(q => q.positiveMarks === first.positiveMarks && q.negativeMarks === first.negativeMarks &&
          (q.type === first.type || !!q.passageHtml) && raw.get(q.questionId).shuffleQuestion !== false)) {
        const order = permute([...groups.values()], seed + ':' + category.id + ':' + first.sectionId + ':' + start);
        questions.splice(start, run.length, ...order.flat());
      }
      start = end;
    }
    for (const q of questions) q.number = ++number;
  }
}
