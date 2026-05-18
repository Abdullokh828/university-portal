export type Role = 'ADMIN' | 'STUDENT' | 'TEACHER';
export type StudyForm = 'BUDGET' | 'CONTRACT' | null;

export interface User {
  id: number;
  login: string;
  fullName: string;
  role: Role;
  group?: string;
  groupId?: number | null;
  studyForm?: StudyForm;
  gpa: number;
  token?: string;
}

export interface StudentGrade {
  id: number;
  subjectId: number;
  subject: string;
  teacher: string;
  module: number | null;
  midterm: number | null;
  exam: number | null;
  finalScore: number | null;
  comment: string | null;
  updatedAt: string;
}

export interface StudentDashboardResponse {
  profile: User;
  grades: StudentGrade[];
}

export interface TeacherSubjectGrade {
  id: number;
  studentId: number;
  studentName: string;
  module: number | null;
  midterm: number | null;
  exam: number | null;
  finalScore: number | null;
  comment: string | null;
  updatedAt: string;
}

export interface TeacherSubject {
  id: number;
  name: string;
  groupId: number;
  group: string;
  formula: string;
  grades: TeacherSubjectGrade[];
}

export interface GroupStudent {
  id: number;
  fullName: string;
  login: string;
  studyForm?: StudyForm;
  gpa?: number;
}

export interface GroupData {
  id: number;
  name: string;
  students: GroupStudent[];
}

export interface GradeAudit {
  id: number;
  changedAt: string;
  changedBy: string;
  student: string;
  subject: string;
  previousModule: number | null;
  newModule: number | null;
  previousMidterm: number | null;
  newMidterm: number | null;
  previousExam: number | null;
  newExam: number | null;
  previousFinal: number | null;
  newFinal: number | null;
  previousComment: string | null;
  newComment: string | null;
}

export interface TeacherDashboardResponse {
  teacher: User;
  subjects: TeacherSubject[];
  groups: GroupData[];
  audits: GradeAudit[];
}

export interface ScheduleItem {
  id: number;
  subjectId: number;
  subject: string;
  groupId: number;
  group: string;
  teacherId: number;
  teacher: string;
  room: string;
  startTime: string;
  endTime: string;
}

export interface ScheduleResponse {
  view: 'week' | 'month';
  range: {
    start: string;
    end: string;
  };
  filters: {
    groupId: number | null;
    teacherId: number | null;
    subjectId: number | null;
  };
  items: ScheduleItem[];
}

export interface MetaOption {
  id: number;
  name?: string;
  fullName?: string;
  login?: string;
}

export interface MetaResponse {
  groups: Array<{ id: number; name: string }>;
  teachers: Array<{ id: number; fullName: string; login: string }>;
  subjects: Array<{
    id: number;
    name: string;
    groupId: number;
    group: string;
    teacherId: number;
    teacher: string;
    formula: string;
  }>;
}

export interface FacultyOption {
  id: number;
  name: string;
  code: string | null;
}

export interface GroupOption {
  id: number;
  name: string;
  facultyId: number | null;
  faculty: string | null;
}

export interface SubjectOption {
  id: number;
  name: string;
  groupId: number;
  group: string;
  teacherId: number;
  teacher: string;
  formula: string;
}

export interface CatalogStudent {
  id: number;
  login: string;
  fullName: string;
  facultyId: number | null;
  faculty: string | null;
  groupId: number | null;
  group: string | null;
  studyForm: StudyForm;
  gpa: number;
}

export interface CatalogTeacher {
  id: number;
  login: string;
  fullName: string;
  facultyId: number | null;
  faculty: string | null;
}

export interface ClassroomOption {
  id: number;
  name: string;
  capacity: number;
  facultyId: number | null;
  faculty: string | null;
}

export interface TimeSlotOption {
  id: number;
  name: string;
  start: string;
  end: string;
  sortOrder: number;
}

export interface StudyFormOption {
  id: number;
  code: Exclude<StudyForm, null>;
  label: string;
}

export interface ScheduleCatalogItem {
  id: number;
  subjectId: number;
  subject: string;
  groupId: number;
  group: string;
  teacherId: number;
  teacher: string;
  classroomId: number | null;
  classroom: string | null;
  timeSlotId: number | null;
  timeSlot: string | null;
  room: string;
  startTime: string;
  endTime: string;
  date: string;
}

export interface AdminCatalogResponse {
  faculties: FacultyOption[];
  groups: GroupOption[];
  subjects: SubjectOption[];
  students: CatalogStudent[];
  teachers: CatalogTeacher[];
  classrooms: ClassroomOption[];
  timeSlots: TimeSlotOption[];
  studyForms: StudyFormOption[];
  schedule: ScheduleCatalogItem[];
}
