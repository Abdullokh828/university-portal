import express from 'express';
import bcrypt from 'bcryptjs';
import { Role, StudyForm } from '@prisma/client';
import { prisma } from '../prisma';
import { requireAuth, requireRole } from '../middleware/auth';

const router = express.Router();

router.use(requireAuth);
router.use(requireRole([Role.ADMIN]));

function parseOptionalNumber(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseRequiredNumber(value: unknown, fieldName: string) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Поле ${fieldName} обязательно.`);
  }
  return parsed;
}

function parseStudyForm(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (value === StudyForm.BUDGET || value === StudyForm.CONTRACT) {
    return value;
  }
  throw new Error('Некорректная форма обучения.');
}

function toDate(date: string, time: string) {
  return new Date(`${date}T${time}:00`);
}

const DEFAULT_SUBJECT_FORMULA = '0.3*module + 0.3*midterm + 0.4*exam';

function parseSubjectPayload(body: Record<string, unknown>) {
  const name = String(body.name || '').trim();
  if (!name) {
    throw new Error('Поле name обязательно.');
  }

  return {
    name,
    groupId: parseRequiredNumber(body.groupId, 'groupId'),
    teacherId: parseRequiredNumber(body.teacherId, 'teacherId'),
    formula: String(body.formula || '').trim() || DEFAULT_SUBJECT_FORMULA,
  };
}

async function buildScheduleTiming(input: {
  classroomId?: unknown;
  timeSlotId?: unknown;
  date?: unknown;
}) {
  const classroomId = parseOptionalNumber(input.classroomId);
  const timeSlotId = parseRequiredNumber(input.timeSlotId, 'timeSlotId');
  const date = String(input.date || '').trim();

  if (!date) {
    throw new Error('Поле date обязательно.');
  }

  const [classroom, timeSlot] = await Promise.all([
    classroomId ? prisma.classroom.findUnique({ where: { id: classroomId } }) : Promise.resolve(null),
    prisma.timeSlot.findUnique({ where: { id: timeSlotId } }),
  ]);

  if (!timeSlot) {
    throw new Error('Временной слот не найден.');
  }

  return {
    classroomId,
    timeSlotId,
    room: classroom?.name ?? 'TBD',
    startTime: toDate(date, timeSlot.start),
    endTime: toDate(date, timeSlot.end),
  };
}

async function getCatalog() {
  const [faculties, groups, subjects, students, teachers, classrooms, timeSlots, studyForms, schedule] = await Promise.all([
    prisma.faculty.findMany({
      orderBy: { name: 'asc' },
    }),
    prisma.group.findMany({
      include: { faculty: true },
      orderBy: { name: 'asc' },
    }),
    prisma.subject.findMany({
      include: {
        group: true,
        teacher: {
          include: {
            user: true,
          },
        },
      },
      orderBy: [{ name: 'asc' }, { groupId: 'asc' }],
    }),
    prisma.user.findMany({
      where: { role: Role.STUDENT },
      include: {
        student: {
          include: {
            group: true,
            faculty: true,
          },
        },
      },
      orderBy: { fullName: 'asc' },
    }),
    prisma.user.findMany({
      where: { role: Role.TEACHER },
      include: {
        teacher: {
          include: {
            faculty: true,
          },
        },
      },
      orderBy: { fullName: 'asc' },
    }),
    prisma.classroom.findMany({
      include: { faculty: true },
      orderBy: { name: 'asc' },
    }),
    prisma.timeSlot.findMany({
      orderBy: [{ sortOrder: 'asc' }, { start: 'asc' }],
    }),
    prisma.studyFormOption.findMany({
      orderBy: { label: 'asc' },
    }),
    prisma.scheduleEntry.findMany({
      include: {
        subject: true,
        group: true,
        teacher: {
          include: {
            user: true,
          },
        },
        classroom: true,
        timeSlot: true,
      },
      orderBy: { startTime: 'asc' },
    }),
  ]);

  return {
    faculties: faculties.map((faculty) => ({
      id: faculty.id,
      name: faculty.name,
      code: faculty.code,
    })),
    groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      facultyId: group.facultyId,
      faculty: group.faculty?.name ?? null,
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
    students: students.map((student) => ({
      id: student.id,
      login: student.login,
      fullName: student.fullName,
      facultyId: student.student?.facultyId ?? null,
      faculty: student.student?.faculty?.name ?? null,
      groupId: student.student?.groupId ?? null,
      group: student.student?.group?.name ?? null,
      studyForm: student.student?.studyForm ?? null,
      gpa: student.student?.gpa ?? 0,
    })),
    teachers: teachers.map((teacher) => ({
      id: teacher.id,
      login: teacher.login,
      fullName: teacher.fullName,
      facultyId: teacher.teacher?.facultyId ?? null,
      faculty: teacher.teacher?.faculty?.name ?? null,
    })),
    classrooms: classrooms.map((classroom) => ({
      id: classroom.id,
      name: classroom.name,
      capacity: classroom.capacity,
      facultyId: classroom.facultyId,
      faculty: classroom.faculty?.name ?? null,
    })),
    timeSlots: timeSlots.map((slot) => ({
      id: slot.id,
      name: slot.name,
      start: slot.start,
      end: slot.end,
      sortOrder: slot.sortOrder,
    })),
    studyForms: studyForms.map((studyForm) => ({
      id: studyForm.id,
      code: studyForm.code,
      label: studyForm.label,
    })),
    schedule: schedule.map((item) => ({
      id: item.id,
      subjectId: item.subjectId,
      subject: item.subject.name,
      groupId: item.groupId,
      group: item.group.name,
      teacherId: item.teacherId,
      teacher: item.teacher.user.fullName,
      classroomId: item.classroomId,
      classroom: item.classroom?.name ?? item.room,
      timeSlotId: item.timeSlotId,
      timeSlot: item.timeSlot ? `${item.timeSlot.name} (${item.timeSlot.start}-${item.timeSlot.end})` : null,
      room: item.room,
      startTime: item.startTime,
      endTime: item.endTime,
      date: item.startTime.toISOString().slice(0, 10),
    })),
  };
}

router.get('/catalog', async (_req, res) => {
  try {
    return res.json(await getCatalog());
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Не удалось загрузить каталог.' });
  }
});

router.post('/faculties', async (req, res) => {
  try {
    const faculty = await prisma.faculty.create({
      data: {
        name: String(req.body.name || '').trim(),
        code: String(req.body.code || '').trim() || null,
      },
    });
    return res.status(201).json(faculty);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось создать факультет.' });
  }
});

router.put('/faculties/:facultyId', async (req, res) => {
  try {
    const faculty = await prisma.faculty.update({
      where: { id: Number(req.params.facultyId) },
      data: {
        name: String(req.body.name || '').trim(),
        code: String(req.body.code || '').trim() || null,
      },
    });
    return res.json(faculty);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось обновить факультет.' });
  }
});

router.delete('/faculties/:facultyId', async (req, res) => {
  try {
    await prisma.faculty.delete({
      where: { id: Number(req.params.facultyId) },
    });
    return res.json({ message: 'Факультет удален.' });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось удалить факультет. Сначала удалите связанные записи.' });
  }
});

router.post('/students', async (req, res) => {
  try {
    const groupId = parseOptionalNumber(req.body.groupId);
    const resolvedGroup = groupId ? await prisma.group.findUnique({ where: { id: groupId } }) : null;
    const password = String(req.body.password || '').trim();

    if (!password) {
      return res.status(400).json({ error: 'Пароль обязателен.' });
    }

    const student = await prisma.user.create({
      data: {
        login: String(req.body.login || '').trim(),
        passwordHash: await bcrypt.hash(password, 10),
        role: Role.STUDENT,
        fullName: String(req.body.fullName || '').trim(),
        student: {
          create: {
            groupId,
            facultyId: parseOptionalNumber(req.body.facultyId) ?? resolvedGroup?.facultyId ?? null,
            studyForm: parseStudyForm(req.body.studyForm),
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
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Не удалось создать студента.' });
  }
});

router.put('/students/:studentId', async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    const existing = await prisma.user.findUnique({
      where: { id: studentId },
      include: {
        student: true,
      },
    });

    if (!existing || existing.role !== Role.STUDENT) {
      return res.status(404).json({ error: 'Студент не найден.' });
    }

    const groupId = parseOptionalNumber(req.body.groupId);
    const resolvedGroup = groupId ? await prisma.group.findUnique({ where: { id: groupId } }) : null;
    const password = String(req.body.password || '').trim();

    const student = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: studentId },
        data: {
          login: String(req.body.login || existing.login).trim(),
          fullName: String(req.body.fullName || existing.fullName).trim(),
          ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
        },
      });

      await tx.student.update({
        where: { userId: studentId },
        data: {
          groupId,
          facultyId: parseOptionalNumber(req.body.facultyId) ?? resolvedGroup?.facultyId ?? null,
          studyForm: parseStudyForm(req.body.studyForm),
        },
      });

      return tx.user.findUnique({
        where: { id: studentId },
        include: {
          student: true,
        },
      });
    });

    return res.json(student);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Не удалось обновить студента.' });
  }
});

router.delete('/students/:studentId', async (req, res) => {
  try {
    await prisma.user.delete({
      where: { id: Number(req.params.studentId) },
    });
    return res.json({ message: 'Студент удален.' });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось удалить студента.' });
  }
});

router.post('/teachers', async (req, res) => {
  try {
    const password = String(req.body.password || '').trim();
    if (!password) {
      return res.status(400).json({ error: 'Пароль обязателен.' });
    }

    const teacher = await prisma.user.create({
      data: {
        login: String(req.body.login || '').trim(),
        passwordHash: await bcrypt.hash(password, 10),
        role: Role.TEACHER,
        fullName: String(req.body.fullName || '').trim(),
        teacher: {
          create: {
            facultyId: parseOptionalNumber(req.body.facultyId),
          },
        },
      },
      include: {
        teacher: true,
      },
    });

    return res.status(201).json(teacher);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось создать преподавателя.' });
  }
});

router.put('/teachers/:teacherId', async (req, res) => {
  try {
    const teacherId = Number(req.params.teacherId);
    const existing = await prisma.user.findUnique({
      where: { id: teacherId },
      include: {
        teacher: true,
      },
    });

    if (!existing || existing.role !== Role.TEACHER) {
      return res.status(404).json({ error: 'Преподаватель не найден.' });
    }

    const password = String(req.body.password || '').trim();

    const teacher = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: teacherId },
        data: {
          login: String(req.body.login || existing.login).trim(),
          fullName: String(req.body.fullName || existing.fullName).trim(),
          ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
        },
      });

      await tx.teacher.update({
        where: { userId: teacherId },
        data: {
          facultyId: parseOptionalNumber(req.body.facultyId),
        },
      });

      return tx.user.findUnique({
        where: { id: teacherId },
        include: {
          teacher: true,
        },
      });
    });

    return res.json(teacher);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось обновить преподавателя.' });
  }
});

router.delete('/teachers/:teacherId', async (req, res) => {
  try {
    await prisma.user.delete({
      where: { id: Number(req.params.teacherId) },
    });
    return res.json({ message: 'Преподаватель удален.' });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось удалить преподавателя.' });
  }
});

router.post('/subjects', async (req, res) => {
  try {
    const subject = await prisma.subject.create({
      data: parseSubjectPayload(req.body as Record<string, unknown>),
    });
    return res.status(201).json(subject);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Не удалось создать предмет.' });
  }
});

router.put('/subjects/:subjectId', async (req, res) => {
  try {
    const subject = await prisma.subject.update({
      where: { id: Number(req.params.subjectId) },
      data: parseSubjectPayload(req.body as Record<string, unknown>),
    });
    return res.json(subject);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Не удалось обновить предмет.' });
  }
});

router.delete('/subjects/:subjectId', async (req, res) => {
  try {
    await prisma.subject.delete({
      where: { id: Number(req.params.subjectId) },
    });
    return res.json({ message: 'Предмет удален.' });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось удалить предмет. Сначала удалите связанные записи.' });
  }
});

router.post('/classrooms', async (req, res) => {
  try {
    const classroom = await prisma.classroom.create({
      data: {
        name: String(req.body.name || '').trim(),
        capacity: Number(req.body.capacity || 0) || 0,
        facultyId: parseOptionalNumber(req.body.facultyId),
      },
    });
    return res.status(201).json(classroom);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось создать аудиторию.' });
  }
});

router.put('/classrooms/:classroomId', async (req, res) => {
  try {
    const classroom = await prisma.classroom.update({
      where: { id: Number(req.params.classroomId) },
      data: {
        name: String(req.body.name || '').trim(),
        capacity: Number(req.body.capacity || 0) || 0,
        facultyId: parseOptionalNumber(req.body.facultyId),
      },
    });
    return res.json(classroom);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось обновить аудиторию.' });
  }
});

router.delete('/classrooms/:classroomId', async (req, res) => {
  try {
    await prisma.classroom.delete({
      where: { id: Number(req.params.classroomId) },
    });
    return res.json({ message: 'Аудитория удалена.' });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось удалить аудиторию.' });
  }
});

router.post('/time-slots', async (req, res) => {
  try {
    const slot = await prisma.timeSlot.create({
      data: {
        name: String(req.body.name || '').trim(),
        start: String(req.body.start || '').trim(),
        end: String(req.body.end || '').trim(),
        sortOrder: Number(req.body.sortOrder || 0) || 0,
      },
    });
    return res.status(201).json(slot);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось создать временной слот.' });
  }
});

router.put('/time-slots/:timeSlotId', async (req, res) => {
  try {
    const slot = await prisma.timeSlot.update({
      where: { id: Number(req.params.timeSlotId) },
      data: {
        name: String(req.body.name || '').trim(),
        start: String(req.body.start || '').trim(),
        end: String(req.body.end || '').trim(),
        sortOrder: Number(req.body.sortOrder || 0) || 0,
      },
    });
    return res.json(slot);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось обновить временной слот.' });
  }
});

router.delete('/time-slots/:timeSlotId', async (req, res) => {
  try {
    await prisma.timeSlot.delete({
      where: { id: Number(req.params.timeSlotId) },
    });
    return res.json({ message: 'Временной слот удален.' });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось удалить временной слот.' });
  }
});

router.post('/study-forms', async (req, res) => {
  try {
    const code = parseStudyForm(req.body.code);
    if (!code) {
      return res.status(400).json({ error: 'Код формы обучения обязателен.' });
    }

    const studyForm = await prisma.studyFormOption.create({
      data: {
        code,
        label: String(req.body.label || code).trim(),
      },
    });

    return res.status(201).json(studyForm);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Не удалось создать форму обучения.' });
  }
});

router.put('/study-forms/:studyFormId', async (req, res) => {
  try {
    const studyForm = await prisma.studyFormOption.update({
      where: { id: Number(req.params.studyFormId) },
      data: {
        label: String(req.body.label || '').trim(),
      },
    });
    return res.json(studyForm);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось обновить форму обучения.' });
  }
});

router.delete('/study-forms/:studyFormId', async (req, res) => {
  try {
    await prisma.studyFormOption.delete({
      where: { id: Number(req.params.studyFormId) },
    });
    return res.json({ message: 'Форма обучения удалена.' });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось удалить форму обучения.' });
  }
});

router.post('/schedule', async (req, res) => {
  try {
    const timing = await buildScheduleTiming(req.body);
    const schedule = await prisma.scheduleEntry.create({
      data: {
        subjectId: parseRequiredNumber(req.body.subjectId, 'subjectId'),
        groupId: parseRequiredNumber(req.body.groupId, 'groupId'),
        teacherId: parseRequiredNumber(req.body.teacherId, 'teacherId'),
        classroomId: timing.classroomId,
        timeSlotId: timing.timeSlotId,
        room: timing.room,
        startTime: timing.startTime,
        endTime: timing.endTime,
      },
    });
    return res.status(201).json(schedule);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Не удалось создать запись расписания.' });
  }
});

router.put('/schedule/:scheduleId', async (req, res) => {
  try {
    const existing = await prisma.scheduleEntry.findUnique({
      where: { id: Number(req.params.scheduleId) },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Запись расписания не найдена.' });
    }

    const timing = await buildScheduleTiming({
      classroomId: req.body.classroomId ?? existing.classroomId,
      timeSlotId: req.body.timeSlotId ?? existing.timeSlotId,
      date: req.body.date ?? existing.startTime.toISOString().slice(0, 10),
    });

    const schedule = await prisma.scheduleEntry.update({
      where: { id: existing.id },
      data: {
        subjectId: req.body.subjectId ? Number(req.body.subjectId) : existing.subjectId,
        groupId: req.body.groupId ? Number(req.body.groupId) : existing.groupId,
        teacherId: req.body.teacherId ? Number(req.body.teacherId) : existing.teacherId,
        classroomId: timing.classroomId,
        timeSlotId: timing.timeSlotId,
        room: timing.room,
        startTime: timing.startTime,
        endTime: timing.endTime,
      },
    });
    return res.json(schedule);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Не удалось обновить запись расписания.' });
  }
});

router.delete('/schedule/:scheduleId', async (req, res) => {
  try {
    await prisma.scheduleEntry.delete({
      where: { id: Number(req.params.scheduleId) },
    });
    return res.json({ message: 'Запись расписания удалена.' });
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Не удалось удалить запись расписания.' });
  }
});

export default router;
