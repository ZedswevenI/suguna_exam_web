import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    loadComponent: () =>
      import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'exams',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/exams/exams.component').then((m) => m.ExamsComponent),
  },
  {
    path: 'home',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/assignments/assignments.component').then(
        (m) => m.AssignmentsComponent
      ),
  },
  {
    path: 'topic-assignments',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/assignments/topic-assignments.component').then(
        (m) => m.TopicAssignmentsComponent
      ),
  },
  {
    path: 'instructions/:testKey',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/instructions/instructions.component').then(
        (m) => m.InstructionsComponent
      ),
  },
  {
    path: 'test-player/:testKey',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/test-player/test-player.component').then(
        (m) => m.TestPlayerComponent
      ),
  },
  {
    path: 'exam-analysis/:examId',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/exam-analysis.component').then(
        (m) => m.ExamAnalysisComponent
      ),
  },
  {
    path: 'exam-result/:examId',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/exam-result.component').then(
        (m) => m.ExamResultComponent
      ),
  },
  {
    path: 'exam-question-review/:examId',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/exam-question-review.component').then(
        (m) => m.ExamQuestionReviewComponent
      ),
  },
  {
    path: 'absent-exam-questions/:examId',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/absent-exam-questions.component').then(
        (m) => m.AbsentExamQuestionsComponent
      ),
  },
  {
    path: 'test-analysis/:testKey',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/test-analysis.component').then(
        (m) => m.TestAnalysisComponent
      ),
  },
  {
    path: 'usage',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/utility/usage.component').then((m) => m.UsageComponent),
  },
  {
    path: 'file-manager',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/utility/file-manager.component').then(
        (m) => m.FileManagerComponent
      ),
  },
  {
    path: 'reset',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/utility/reset.component').then((m) => m.ResetComponent),
  },
  { path: '**', redirectTo: 'login' },
];
