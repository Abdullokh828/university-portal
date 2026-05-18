import express from 'express';
import { Role, StudyForm } from '@prisma/client';
import { prisma } from '../prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { buildScheduleCsv, buildUserPayload, calculateFinalScore, calculateGpa, normalizeScores } from '../utils/academic';
import type { AuthenticatedRequest } from '../types';

const router = express.Router();

router.use(requireAuth);

function startOfWeek(date: Date) {
  const value = new Date(date);
  const day = value.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  value.setDate(value.getDate() + diff);
  value.setHours(0, 0, 0, 0);
  return value;
}

function endOfWeek(date: Date) {
  const value = startOfWeek(date);
  value.setDate(value.getDate() + 6);
  value.setHours(23, 59, 59, 999);
  return value;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
}

function endOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

async function recalculateStudentGpa(studentId: number) {
  const grades = await prisma.grade.findMany({
    where: { studentId },
    select: { finalScore: true },
  });

  const gpa = calculateGpa(grades);

  await prisma.student.update({
    where: { userId: studentId },
    data: { gpa },
  });

  return gpa;
}

async function teacherOwnsSubject(teacherId: number, subjectId: number) {
  return prisma.subject.findFirst({
    where: { id: subjectId, teacherId },
  });
}

async function getUserScope(userId: number) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      student: {
        select: {
          groupId: true,
        },
      },
    },
  });
}

router.get('/student/dashboard', async (req: AuthenticatedRequest, res) => {
  if (req.user?.role !== Role.STUDENT) {
    return res.status(403).json({ error: 'Только студент может просматривать этот раздел.' });
  }

  try {
    await recalculateStudentGpa(req.user.id);

    const student = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        student: {
          include: {
            group: true,
            grades: {
              include: {
                subject: {
                  include: {
                    teacher: {
                      include: {
                        user: true,
                      },
                    },
                  },
                },
              },
              orderBy: {
                updatedAt: 'desc',
              },
            },
          },
        },
      },
    });

    if (!student || !student.student) {
      return res.status(404).json({ error: 'Студент не найден.' });
    }

    return res.json({
      profile: buildUserPayload(student),
      grades: student.student.grades.map((grade) => ({
        id: grade.id,
        subjectId: grade.subjectId,
        subject: grade.subject.name,
        teacher: grade.subject.teacher.user.fullName,
        module: grade.module,
        midterm: grade.midterm,
        exam: grade.exam,
        finalScore: grade.finalScore,
        comment: grade.comment,
        updatedAt: grade.updatedAt,
      })),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Не удалось загрузить кабинет студента.' });
  }
});

router.post('/student/refresh', async (req: AuthenticatedRequest, res) => {
  if (req.user?.role !== Role.STUDENT) {
    return res.status(403).json({ error: 'Только студент может обновлять свой GPA.' });
  }

  try {
    const gpa = await recalculateStudentGpa(req.user.id);
    const student = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        student: {
          include: {
            group: true,
          },
        },
      },
    });

    return res.json({
      message: 'GPA пересчитан.',
      profile: buildUserPayload(student!),
      gpa,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Не удалось пересчитать GPA.' });
  }
});

router.get('/schedule', async (req: AuthenticatedRequest, res) => {
  const view = String(req.query.view || 'week');
  const anchorDate = req.query.date ? new Date(String(req.query.date)) : new Date();
  const groupId = req.query.groupId ? Number(req.query.groupId) : undefined;
  const teacherId = req.query.teacherId ? Number(req.query.teacherId) : undefined;
  const subjectId = req.query.subjectId ? Number(req.query.subjectId) : undefined;

  const startDate = view === 'month' ? startOfMonth(anchorDate) : startOfWeek(anchorDate);
  const endDate = view === 'month' ? endOfMonth(anchorDate) : endOfWeek(anchorDate);

  try {
    const currentUser = await getUserScope(req.user!.id);

    const items = await prisma.scheduleEntry.findMany({
      where: {
        startTime: {
          gte: startDate,
          lte: endDate,
        },
        ...(currentUser?.role === Role.STUDENT ? { groupId: currentUser.student?.groupId ?? -1 } : {}),
        ...(currentUser?.role === Role.TEACHER ? { teacherId: currentUser.id } : {}),
        ...(currentUser?.role !== Role.STUDENT && groupId ? { groupId } : {}),
        ...(currentUser?.role !== Role.TEACHER && teacherId ? { teacherId } : {}),
        ...(subjectId ? { subjectId } : {}),
      },
      include: {
        group: true,
        teacher: {
          include: {
            user: true,
          },
        },
        subject: true,
      },
      orderBy: {
        startTime: 'asc',
      },
    });

    return res.json({
      view,
      range: {
        start: startDate,
        end: endDate,
      },
      filters: {
        groupId: groupId ?? null,
        teacherId: teacherId ?? null,
        subjectId: subjectId ?? null,
      },
      items: items.map((item) => ({
        id: item.id,
        subjectId: item.subjectId,
        subject: item.subject.name,
        groupId: item.groupId,
        group: item.group.name,
        teacherId: item.teacherId,
        teacher: item.teacher.user.fullName,
        room: item.room,
        startTime: item.startTime,
        endTime: item.endTime,
      })),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Не удалось загрузить расписание.' });
  }
});

router.get('/schedule/export/csv', async (req: AuthenticatedRequest, res) => {
  const anchorDate = req.query.date ? new Date(String(req.query.date)) : new Date();
  const view = String(req.query.view || 'week');
  const startDate = view === 'month' ? startOfMonth(anchorDate) : startOfWeek(anchorDate);
  const endDate = view === 'month' ? endOfMonth(anchorDate) : endOfWeek(anchorDate);

  const currentUser = await getUserScope(req.user!.id);

  const rows = await prisma.scheduleEntry.findMany({
    where: {
      startTime: {
        gte: startDate,
        lte: endDate,
      },
      ...(currentUser?.role === Role.STUDENT ? { groupId: currentUser.student?.groupId ?? -1 } : {}),
      ...(currentUser?.role === Role.TEACHER ? { teacherId: currentUser.id } : {}),
      ...(currentUser?.role !== Role.STUDENT && req.query.groupId ? { groupId: Number(req.query.groupId) } : {}),
      ...(currentUser?.role !== Role.TEACHER && req.query.teacherId ? { teacherId: Number(req.query.teacherId) } : {}),
      ...(req.query.subjectId ? { subjectId: Number(req.query.subjectId) } : {}),
    },
    include: {
      group: true,
      teacher: {
        include: {
          user: true,
        },
      },
      subject: true,
    },
    orderBy: {
      startTime: 'asc',
    },
  });

  const csv = buildScheduleCsv(
    rows.map((row) => ({
      subject: row.subject.name,
      group: row.group.name,
      teacher: row.teacher.user.fullName,
      room: row.room,
      startTime: row.startTime.toISOString(),
      endTime: row.endTime.toISOString(),
    })),
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="schedule.csv"');
  return res.send(`\uFEFF${csv}`);
});

router.get('/teacher/dashboard', requireRole([Role.TEACHER]), async (req: AuthenticatedRequest, res) => {
  try {
    const teacher = await prisma.teacher.findUnique({
      where: { userId: req.user!.id },
      include: {
        user: true,
        subjects: {
          include: {
            group: true,
            grades: {
              include: {
                student: {
                  include: {
                    user: true,
                  },
                },
              },
            },
          },
          orderBy: [{ groupId: 'asc' }, { name: 'asc' }],
        },
      },
    });

    if (!teacher) {
      return res.status(404).json({ error: 'Преподаватель не найден.' });
    }

    const groups = await prisma.group.findMany({
      include: {
        students: {
          include: {
            user: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const audits = await prisma.gradeAudit.findMany({
      where: {
        grade: {
          subject: {
            teacherId: req.user!.id,
          },
        },
      },
      include: {
        grade: {
          include: {
            student: {
              include: {
                user: true,
              },
            },
            subject: true,
          },
        },
        changedBy: true,
      },
      orderBy: {
        changedAt: 'desc',
      },
      take: 50,
    });

    return res.json({
      teacher: buildUserPayload(teacher.user),
      subjects: teacher.subjects.map((subject) => ({
        id: subject.id,
        name: subject.name,
        groupId: subject.groupId,
        group: subject.group.name,
        formula: subject.formula,
        grades: subject.grades.map((grade) => ({
          id: grade.id,
          studentId: grade.studentId,
          studentName: grade.student.user.fullName,
          module: grade.module,
          midterm: grade.midterm,
          exam: grade.exam,
          finalScore: grade.finalScore,
          comment: grade.comment,
          updatedAt: grade.updatedAt,
        })),
      })),
      groups: groups.map((group) => ({
        id: group.id,
        name: group.name,
        students: [...group.students]
          .sort((left, right) => left.user.fullName.localeCompare(right.user.fullName, 'ru'))
          .map((student) => ({
            id: student.userId,
            fullName: student.user.fullName,
            login: student.user.login,
            studyForm: student.studyForm,
            gpa: student.gpa,
          })),
      })),
      audits: audits.map((audit) => ({
        id: audit.id,
        changedAt: audit.changedAt,
        changedBy: audit.changedBy.fullName,
        student: audit.grade.student.user.fullName,
        subject: audit.grade.subject.name,
        previousModule: audit.previousModule,
        newModule: audit.newModule,
        previousMidterm: audit.previousMidterm,
        newMidterm: audit.newMidterm,
        previousExam: audit.previousExam,
        newExam: audit.newExam,
        previousFinal: audit.previousFinal,
        newFinal: audit.newFinal,
        previousComment: audit.previousComment,
        newComment: audit.newComment,
      })),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Не удалось загрузить кабинет преподавателя.' });
  }
});

router.put('/grades/:subjectId/:studentId', requireRole([Role.TEACHER]), async (req: AuthenticatedRequest, res) => {
  const subjectId = Number(req.params.subjectId);
  const studentId = Number(req.params.studentId);
  const { module, midterm, exam, comment } = req.body as {
    module?: number | null;
    midterm?: number | null;
    exam?: number | null;
    comment?: string | null;
  };

  try {
    const subject = await teacherOwnsSubject(req.user!.id, subjectId);
    if (!subject) {
      return res.status(403).json({ error: 'Можно редактировать оценки только по своим предметам.' });
    }

    const existing = await prisma.grade.findUnique({
      where: {
        studentId_subjectId: {
          studentId,
          subjectId,
        },
      },
    });

    const normalizedScores = normalizeScores({ module, midterm, exam });
    const finalScore = calculateFinalScore(subject.formula, normalizedScores);

    const grade = existing
      ? await prisma.grade.update({
          where: { id: existing.id },
          data: {
            module: normalizedScores.module,
            midterm: normalizedScores.midterm,
            exam: normalizedScores.exam,
            comment: comment ?? null,
            finalScore,
          },
        })
      : await prisma.grade.create({
          data: {
            studentId,
            subjectId,
            module: normalizedScores.module,
            midterm: normalizedScores.midterm,
            exam: normalizedScores.exam,
            comment: comment ?? null,
            finalScore,
          },
        });

    await prisma.gradeAudit.create({
      data: {
        gradeId: grade.id,
        changedById: req.user!.id,
        previousModule: existing?.module ?? null,
        newModule: grade.module,
        previousMidterm: existing?.midterm ?? null,
        newMidterm: grade.midterm,
        previousExam: existing?.exam ?? null,
        newExam: grade.exam,
        previousFinal: existing?.finalScore ?? null,
        newFinal: grade.finalScore,
        previousComment: existing?.comment ?? null,
        newComment: grade.comment ?? null,
      },
    });

    const gpa = await recalculateStudentGpa(studentId);

    return res.json({
      message: 'Оценка сохранена.',
      grade,
      gpa,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Не удалось сохранить оценку.' });
  }
});

router.get('/grades/history', async (req: AuthenticatedRequest, res) => {
  const subjectId = req.query.subjectId ? Number(req.query.subjectId) : undefined;
  const studentId = req.query.studentId ? Number(req.query.studentId) : undefined;

  try {
    const audits = await prisma.gradeAudit.findMany({
      where: {
        ...(subjectId ? { grade: { subjectId } } : {}),
        ...(studentId ? { grade: { studentId } } : {}),
        ...(req.user!.role === Role.TEACHER
          ? { grade: { subject: { teacherId: req.user!.id } } }
          : { grade: { studentId: req.user!.id } }),
      },
      include: {
        changedBy: true,
        grade: {
          include: {
            student: {
              include: {
                user: true,
              },
            },
            subject: true,
          },
        },
      },
      orderBy: {
        changedAt: 'desc',
      },
    });

    return res.json(
      audits.map((audit) => ({
        id: audit.id,
        changedAt: audit.changedAt,
        changedBy: audit.changedBy.fullName,
        student: audit.grade.student.user.fullName,
        subject: audit.grade.subject.name,
        previousModule: audit.previousModule,
        newModule: audit.newModule,
        previousMidterm: audit.previousMidterm,
        newMidterm: audit.newMidterm,
        previousExam: audit.previousExam,
        newExam: audit.newExam,
        previousFinal: audit.previousFinal,
        newFinal: audit.newFinal,
        previousComment: audit.previousComment,
        newComment: audit.newComment,
      })),
    );
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Не удалось загрузить историю изменений.' });
  }
});

router.get('/groups', async (req: AuthenticatedRequest, res) => {
  const groups = await prisma.group.findMany({
    include: {
      students: {
        where: req.user!.role === Role.TEACHER ? undefined : { userId: req.user!.id },
        include: {
          user: true,
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  return res.json(
    groups.map((group) => ({
      id: group.id,
      name: group.name,
      students: [...group.students]
        .sort((left, right) => left.user.fullName.localeCompare(right.user.fullName, 'ru'))
        .map((student) => ({
          id: student.userId,
          fullName: student.user.fullName,
          login: student.user.login,
        })),
    })),
  );
});

router.post('/groups', requireRole([Role.TEACHER]), async (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name?.trim()) {
    return res.status(400).json({ error: 'Название группы обязательно.' });
  }

  try {
    const group = await prisma.group.create({ data: { name: name.trim() } });
    return res.status(201).json(group);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось создать группу. Возможно, такое имя уже существует.' });
  }
});

router.put('/groups/:groupId', requireRole([Role.TEACHER]), async (req, res) => {
  try {
    const group = await prisma.group.update({
      where: { id: Number(req.params.groupId) },
      data: { name: String(req.body.name || '').trim() },
    });
    return res.json(group);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось обновить группу.' });
  }
});

router.delete('/groups/:groupId', requireRole([Role.TEACHER]), async (req, res) => {
  try {
    await prisma.group.delete({
      where: { id: Number(req.params.groupId) },
    });
    return res.json({ message: 'Группа удалена.' });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось удалить группу. Проверьте связанные данные.' });
  }
});

router.post('/groups/:groupId/students', requireRole([Role.TEACHER]), async (req, res) => {
  const groupId = Number(req.params.groupId);
  const { fullName, login, password, studyForm } = req.body as {
    fullName?: string;
    login?: string;
    password?: string;
    studyForm?: StudyForm;
  };

  if (!fullName || !login || !password) {
    return res.status(400).json({ error: 'Нужны ФИО, логин и пароль.' });
  }

  try {
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      select: { facultyId: true },
    });

    const passwordHash = await import('bcryptjs').then((module) => module.default.hash(password, 10));
    const student = await prisma.user.create({
      data: {
        fullName,
        login,
        passwordHash,
        role: Role.STUDENT,
        student: {
          create: {
            groupId,
            facultyId: group?.facultyId ?? null,
            studyForm: studyForm ?? StudyForm.CONTRACT,
          },
        },
      },
      include: {
        student: true,
      },
    });
    return res.status(201).json(student);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось добавить студента.' });
  }
});

router.post('/groups/:groupId/assign-students', requireRole([Role.TEACHER]), async (req, res) => {
  const groupId = Number(req.params.groupId);
  const studentIds = Array.isArray(req.body.studentIds) ? req.body.studentIds.map(Number) : [];

  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: { facultyId: true },
  });

  await prisma.student.updateMany({
    where: {
      userId: {
        in: studentIds,
      },
    },
    data: {
      groupId,
      facultyId: group?.facultyId ?? null,
    },
  });

  return res.json({ message: 'Студенты привязаны к группе.' });
});

router.post('/groups/:groupId/import-csv', requireRole([Role.TEACHER]), async (req, res) => {
  const groupId = Number(req.params.groupId);
  const csv = String(req.body.csv || '');

  if (!csv.trim()) {
    return res.status(400).json({ error: 'CSV содержимое пустое.' });
  }

  try {
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      select: { facultyId: true },
    });

    const rows = csv
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const imported = [];
    for (const row of rows.slice(1)) {
      const [fullName, login, password, studyFormRaw] = row.split(',').map((item) => item.trim());
      if (!fullName || !login || !password) {
        continue;
      }

      const passwordHash = await import('bcryptjs').then((module) => module.default.hash(password, 10));
      const student = await prisma.user.create({
        data: {
          fullName,
          login,
          passwordHash,
          role: Role.STUDENT,
          student: {
            create: {
              groupId,
              facultyId: group?.facultyId ?? null,
              studyForm: studyFormRaw === 'BUDGET' ? StudyForm.BUDGET : StudyForm.CONTRACT,
            },
          },
        },
      });
      imported.push(student);
    }

    return res.json({
      message: `Импорт завершён. Добавлено студентов: ${imported.length}.`,
      importedCount: imported.length,
    });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось выполнить импорт CSV.' });
  }
});

router.get('/subjects', async (req: AuthenticatedRequest, res) => {
  const subjects = await prisma.subject.findMany({
    where: req.user!.role === Role.TEACHER ? undefined : { group: { students: { some: { userId: req.user!.id } } } },
    include: {
      group: true,
      teacher: {
        include: {
          user: true,
        },
      },
    },
    orderBy: [{ name: 'asc' }],
  });

  return res.json(
    subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      groupId: subject.groupId,
      group: subject.group.name,
      teacherId: subject.teacherId,
      teacher: subject.teacher.user.fullName,
      formula: subject.formula,
    })),
  );
});

router.post('/subjects', requireRole([Role.TEACHER]), async (req: AuthenticatedRequest, res) => {
  const { name, groupId, teacherId, formula } = req.body as {
    name?: string;
    groupId?: number;
    teacherId?: number;
    formula?: string;
  };

  if (!name || !groupId || !teacherId) {
    return res.status(400).json({ error: 'Нужно указать название, группу и преподавателя.' });
  }

  if (teacherId !== req.user!.id) {
    return res.status(403).json({ error: 'Можно создавать только свои предметы.' });
  }

  try {
    const subject = await prisma.subject.create({
      data: {
        name,
        groupId: Number(groupId),
        teacherId: Number(teacherId),
        formula: formula?.trim() || '0.3*module + 0.3*midterm + 0.4*exam',
      },
    });
    return res.status(201).json(subject);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось создать предмет.' });
  }
});

router.put('/subjects/:subjectId', requireRole([Role.TEACHER]), async (req: AuthenticatedRequest, res) => {
  const subjectId = Number(req.params.subjectId);
  const current = await teacherOwnsSubject(req.user!.id, subjectId);
  if (!current) {
    return res.status(403).json({ error: 'Можно редактировать только свои предметы.' });
  }

  try {
    const subject = await prisma.subject.update({
      where: { id: subjectId },
      data: {
        name: req.body.name ?? current.name,
        groupId: req.body.groupId ? Number(req.body.groupId) : current.groupId,
        formula: req.body.formula ?? current.formula,
      },
    });
    return res.json(subject);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось обновить предмет.' });
  }
});

router.delete('/subjects/:subjectId', requireRole([Role.TEACHER]), async (req: AuthenticatedRequest, res) => {
  const subjectId = Number(req.params.subjectId);
  const current = await teacherOwnsSubject(req.user!.id, subjectId);
  if (!current) {
    return res.status(403).json({ error: 'Можно удалять только свои предметы.' });
  }

  try {
    await prisma.subject.delete({ where: { id: subjectId } });
    return res.json({ message: 'Предмет удалён.' });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось удалить предмет.' });
  }
});

router.get('/meta', async (req: AuthenticatedRequest, res) => {
  const currentUser = await getUserScope(req.user!.id);

  const [groups, teachers, subjects] = await Promise.all([
    prisma.group.findMany({
      where: currentUser?.role === Role.STUDENT ? { id: currentUser.student?.groupId ?? -1 } : undefined,
      orderBy: { name: 'asc' },
    }),
    prisma.teacher.findMany({
      where: currentUser?.role === Role.TEACHER ? { userId: currentUser.id } : undefined,
      include: {
        user: true,
      },
    }),
    prisma.subject.findMany({
      where:
        currentUser?.role === Role.STUDENT
          ? { groupId: currentUser.student?.groupId ?? -1 }
          : currentUser?.role === Role.TEACHER
            ? { teacherId: currentUser.id }
            : undefined,
      include: {
        group: true,
        teacher: {
          include: {
            user: true,
          },
        },
      },
      orderBy: [{ name: 'asc' }],
    }),
  ]);

  return res.json({
    groups,
    teachers: [...teachers]
      .sort((left, right) => left.user.fullName.localeCompare(right.user.fullName, 'ru'))
      .map((teacher) => ({
        id: teacher.userId,
        fullName: teacher.user.fullName,
        login: teacher.user.login,
      })),
    subjects: subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      groupId: subject.groupId,
      group: subject.group.name,
      teacherId: subject.teacherId,
      teacher: subject.teacher.user.fullName,
      formula: subject.formula,
    })),
  });
});

export default router;
