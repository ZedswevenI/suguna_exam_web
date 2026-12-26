export interface AyHistoryItem {
  academicYear: string;
  batchCode?: string;
  classNo?: number;
  changedOn?: number;
}

export interface StudentUserData {
  tenantId: string;
  studentId: string;
  admissionId?: string;
  admissionNo: string;
  registrationNumber?: string;
  portalStudentId?: string;
  name: string;
  phone?: string;
  email?: string;
  parentName?: string;
  parentPhone?: string;
  programId?: string;
  programName?: string;
  programCode?: string;
  centerId?: string;
  centerName?: string;
  centerCode?: string;
  batchId?: string;
  batchCode?: string;
  academicYear?: string;
  currentAcademicYear?: string;
  yearNo?: number;
  classNo?: number;
  ayHistory?: AyHistoryItem[];
  status?: string;
  sessionToken?: string;
}

export interface StudentLoginResponse {
  status: boolean;
  message?: string;
  data: StudentUserData;
}

export interface ExamSection {
  sectionId: string;
  sectionCode: string;
  sectionName: string;
  subjectId: string;
  numberOfQuestions: number;
  sortOrder: number;
  status: string;
}

export interface ExamModel {
  _id?: string;
  tenantId: string;
  examId: string;
  examCode: string;
  examName: string;
  description?: string;
  testType?: string;
  medium?: string;
  instructionId?: string;
  calculatorType?: string;
  sections: ExamSection[];
  totalQuestions: number;
  totalMarks: number;
  duration: number;
  startTime: number;
  endTime: number;
  status: string;
  isLive: boolean;
  isAttempted: boolean;
  canAttempt: boolean;
  isResultVisible: boolean;
}

export type QuestionType =
  | 'mcqSingle'
  | 'mcqMultiple'
  | 'matchTheFollowing'
  | 'numerical'
  | 'integer'
  | 'subjective'
  | 'trueFalse'
  | 'singleDropdown'
  | 'multiDropdown'
  | 'textType';

export type QuestionStatus =
  | 'answered'
  | 'notAnswered'
  | 'markedForReview'
  | 'answeredAndMarked'
  | 'notVisited';

export interface SubjectRef {
  id: string;
  name: string;
}

export interface MatchPair {
  left: string;
  leftText: string;
  rightOptions: string[];
  rightTexts: string[];
}

export interface Question {
  number: number;
  questionId: string;
  text: string;
  questionHtml?: string;
  passageHtml?: string | null;
  type: QuestionType;
  isInteger: boolean;
  positiveMarks: number;
  negativeMarks: number;
  subject?: SubjectRef | null;
  sectionId?: string | null;
  sectionSortOrder?: number | null;
  options: string[];
  optionKeys?: string[];
  visualLabels?: boolean;
  matchPairs?: MatchPair[] | null;
  minRange?: number | null;
  maxRange?: number | null;

  // Correct answer (present in practice assignments / review)
  correctAnswer?: any;
  correctAnswers?: string[];
  correctMatchAnswers?: Record<string, string>;
  correctNumericalAnswer?: number | null;

  // User answers
  selectedAnswer?: string | null;
  selectedAnswers?: string[];
  matchAnswers?: Record<string, string[]>;
  numericalAnswer?: number | null;
  textAnswer?: string;

  status: QuestionStatus;
}

export interface QuestionCategory {
  id: string;
  name: string;
  questionCount: number;
  subject?: SubjectRef | null;
  questions: Question[];
}

export interface SavedQuestionState {
  questionNumber: number;
  questionId: string;
  status: QuestionStatus;
  selectedAnswer?: string | null;
  selectedAnswers?: string[];
  matchAnswers?: Record<string, string[]>;
  numericalAnswer?: number | null;
  textAnswer?: string;
  timeSpentSeconds: number;
}

export interface ExamProgressBackup {
  draftVersion?: number;
  dirtyDraft?: boolean;
  testKey: string; // e.g. exam_<examId> or test_<testId>
  isExamMode: boolean;
  startedAtMs: number;
  lastSavedAtMs: number;
  remainingSeconds: number;
  currentCategoryIndex: number;
  currentQuestionIndex: number;
  selectedSubjectFilter: string;
  leaveAttempts?: number;
  isPaused?: boolean;
  pauseReason?: string;
  pausePendingSync?: boolean;
  pausedAtMs?: number;
  questionsState: Record<number, SavedQuestionState>;
  questionsById?: Record<string, SavedQuestionState>;
}

export interface WebExamAttempt {
  shuffleVersion?: number;
  attemptId: string;
  startedAt: number;
  deadline: number;
  serverTime: number;
}

export interface CachedExamEntry {
  examId: string;
  examCode: string;
  examName: string;
  duration: number;
  totalMarks: number;
  totalQuestions: number;
  startTime: number;
  endTime: number;
  calculatorType?: string;
  paperAccess?: string;
  instructionsAccepted?: boolean;
  attempt?: WebExamAttempt;
  serverOffsetMs?: number;
  instructions?: { title?: string; contentHtml?: string } | null;
  questions: any[];
  sections: any[];
  completed: boolean;
  timestamp: string;
}

export interface SubjectModel {
  subjectId: string;
  subjectName: string;
  subjectCode?: string;
  totalTopics?: number;
  completedTopics?: number;
  [key: string]: any;
}
