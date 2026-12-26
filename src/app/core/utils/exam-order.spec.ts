import { applyExamOrder } from './exam-order';
import { Question, QuestionCategory } from '../models/exam.models';

function paper(seed: string) {
  const questions = Array.from({ length: 12 }, (_, i) => ({
    questionId: 'q' + i, number: i + 1, sectionId: i < 8 ? 'first' : 'last',
    positiveMarks: 4, negativeMarks: 1, type: 'mcqSingle', text: 'Pick a colour',
    passageHtml: [1, 3].includes(i) ? 'Shared passage' : null,
    options: ['Red', 'Green', 'Blue', i === 4 ? 'All of the above' : i === 5 ? 'Both (A) and (B)' : 'White'],
    optionKeys: ['R', 'G', 'B', 'W']
  } as Question));
  const raw = questions.map((q, i) => ({ questionId: q.questionId,
    questionType: i === 6 ? 'true_false' : i === 7 ? 'mcq_multi' : 'mcq_single',
    questionOptions: q.optionKeys!.map(key => ({ key: i === 9 ? '' : key }))
  }));
  applyExamOrder([{ id: 'cat', questions } as QuestionCategory], raw, seed);
  return questions;
}

describe('Web-only exam ordering', () => {
  it('reproduces the same paper and preserves scoring keys across 160 students', () => {
    const orders = new Set<string>();
    const options = new Set<string>();
    for (let i = 0; i < 160; i++) {
      const seed = 'v1:student-' + i;
      const list = paper(seed);
      expect(list).toEqual(paper(seed));
      orders.add(list.map(q => q.questionId).join());
      options.add(list.find(q => q.questionId === 'q7')!.optionKeys!.join());
      expect(list.findIndex(q => q.questionId === 'q3')).toBe(list.findIndex(q => q.questionId === 'q1') + 1);
      for (const [j, q] of list.entries()) {
        expect(q.number).toBe(j + 1);
        expect(q.sectionId).toBe(j < 8 ? 'first' : 'last');
        expect(q.optionKeys![q.options.indexOf('Green')]).toBe('G');
        if (['q4', 'q5', 'q6', 'q9'].includes(q.questionId)) expect(q.optionKeys).toEqual(['R','G','B','W']);
      }
    }
    expect(orders.size).toBeGreaterThan(100);
    expect(options.size).toBeGreaterThan(10);
  });
});
