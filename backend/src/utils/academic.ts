import type { Grade, StudyForm, Subject } from '@prisma/client';

type ScoreLike =
  | Pick<Grade, 'module' | 'midterm' | 'exam'>
  | { module?: number | null; midterm?: number | null; exam?: number | null };

function clampScore(value: number, max: number) {
  return Math.min(Math.max(value, 0), max);
}

export function normalizeScores(scores: ScoreLike) {
  return {
    module: scores.module === null || scores.module === undefined ? null : clampScore(scores.module, 30),
    midterm: scores.midterm === null || scores.midterm === undefined ? null : clampScore(scores.midterm, 30),
    exam: scores.exam === null || scores.exam === undefined ? null : clampScore(scores.exam, 40),
  };
}

export function calculateFinalScore(formula: string, scores: ScoreLike) {
  const normalized = normalizeScores(scores);
  const module = normalized.module ?? 0;
  const midterm = normalized.midterm ?? 0;
  const exam = normalized.exam ?? 0;

  try {
    const evaluator = new Function('module', 'midterm', 'exam', `return Number(${formula});`);
    const value = Number(evaluator(module, midterm, exam));
    if (Number.isFinite(value)) {
      return Number(clampScore(value, 100).toFixed(2));
    }
  } catch {
    // Fall back to the default formula below.
  }

  return Number((0.3 * module + 0.3 * midterm + 0.4 * exam).toFixed(2));
}

export function calculateGpa(grades: Array<Pick<Grade, 'finalScore'>>) {
  const completedGrades = grades.filter((grade) => grade.finalScore !== null);
  if (!completedGrades.length) {
    return 0;
  }

  const average = completedGrades.reduce((sum, grade) => sum + (grade.finalScore ?? 0), 0) / completedGrades.length;
  return Number((average / 25).toFixed(2));
}

export function mapStudyForm(studyForm: StudyForm | null | undefined) {
  if (studyForm === 'BUDGET') {
    return 'Бюджет';
  }
  if (studyForm === 'CONTRACT') {
    return 'Контракт';
  }
  return 'Не указана';
}

export function buildUserPayload(user: {
  id: number;
  login: string;
  fullName: string;
  role: 'ADMIN' | 'STUDENT' | 'TEACHER';
  student?: {
    group?: { id: number; name: string } | null;
    studyForm?: StudyForm | null;
    gpa?: number;
  } | null;
}) {
  const gpa = user.student?.gpa ?? 0;

  return {
    id: user.id,
    login: user.login,
    fullName: user.fullName,
    role: user.role,
    group: user.student?.group?.name,
    groupId: user.student?.group?.id ?? null,
    studyForm: user.student?.studyForm ?? null,
    gpa: Number(gpa.toFixed(2)),
  };
}

export function buildScheduleCsv(
  rows: Array<{
    subject: string;
    group: string;
    teacher: string;
    room: string;
    startTime: string;
    endTime: string;
  }>,
) {
  const header = ['Предмет', 'Группа', 'Преподаватель', 'Аудитория', 'Начало', 'Конец'];
  const data = rows.map((row) => [row.subject, row.group, row.teacher, row.room, row.startTime, row.endTime]);
  return [header, ...data]
    .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

export function buildDefaultSubjectName(subject: Subject) {
  return `${subject.name} (${subject.groupId})`;
}
