import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'exams' },
  {
    path: 'login',
    title: 'Sign In · Zedsweven I Exam Portal',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'exams',
    title: 'Mock Exams · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/exams/exams.component').then((m) => m.ExamsComponent),
  },
  {
    path: 'bookmarks',
    title: 'Bookmarked Questions · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/bookmarks/bookmarked-questions.component').then(
        (m) => m.BookmarkedQuestionsComponent
      ),
  },
  {
    path: 'home',
    title: 'Assignments · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/assignments/assignments.component').then(
        (m) => m.AssignmentsComponent
      ),
  },
  {
    path: 'topic-assignments',
    title: 'Topic Assignments · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/assignments/topic-assignments.component').then(
        (m) => m.TopicAssignmentsComponent
      ),
  },
  {
    path: 'instructions/:testKey',
    title: 'Exam Instructions · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/instructions/instructions.component').then(
        (m) => m.InstructionsComponent
      ),
  },
  {
    path: 'test-player/:testKey',
    title: 'Live Exam · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/test-player/test-player.component').then(
        (m) => m.TestPlayerComponent
      ),
  },
  {
    path: 'exam-responses/:examId',
    title: 'My Responses · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/exam-responses.component').then(
        (m) => m.ExamResponsesComponent
      ),
  },
  {
    path: 'exam-analysis/:examId',
    title: 'Exam Analysis · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/exam-analysis.component').then(
        (m) => m.ExamAnalysisComponent
      ),
  },
  {
    path: 'exam-result/:examId',
    title: 'Result Dashboard · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/exam-result.component').then(
        (m) => m.ExamResultComponent
      ),
  },
  {
    path: 'exam-question-review/:examId',
    title: 'Solutions Review · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/exam-question-review.component').then(
        (m) => m.ExamQuestionReviewComponent
      ),
  },
  {
    path: 'absent-exam-questions/:examId',
    title: 'Question Paper · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/absent-exam-questions.component').then(
        (m) => m.AbsentExamQuestionsComponent
      ),
  },
  {
    path: 'test-analysis/:testKey',
    title: 'Assignment Analysis · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/results/test-analysis.component').then(
        (m) => m.TestAnalysisComponent
      ),
  },
  {
    path: 'usage',
    title: 'Storage Usage · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/utility/usage.component').then((m) => m.UsageComponent),
  },
  {
    path: 'file-manager',
    title: 'Offline Files · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/utility/file-manager.component').then(
        (m) => m.FileManagerComponent
      ),
  },
  {
    path: 'reset',
    title: 'Clear Cache · Zedsweven I Exam Portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/utility/reset.component').then((m) => m.ResetComponent),
  },
  { path: '**', redirectTo: 'exams' },
];
