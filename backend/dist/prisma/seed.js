"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/// <reference types="node" />
require("dotenv/config");
const adapter_mariadb_1 = require("@prisma/adapter-mariadb");
const client_1 = require("@prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const prisma = new client_1.PrismaClient({
    adapter: new adapter_mariadb_1.PrismaMariaDb(process.env.DATABASE_URL),
});
const teacherSeed = [
    { login: 'sadykov_as', fullName: 'Садыков Азамат Сапарович' },
    { login: 'bekova_an', fullName: 'Бекова Алина Нурлановна' },
    { login: 'ismailov_tm', fullName: 'Исмаилов Тимур Муратович' },
    { login: 'orozbaeva_kg', fullName: 'Орозбаева Каныкей Галымовна' },
    { login: 'abdraimov_da', fullName: 'Абдраимов Данияр Айбекович' },
    { login: 'toktosunova_em', fullName: 'Токтосунова Эльмира Мирлановна' },
];
const facultySeed = [
    { name: 'Факультет компьютерных наук', code: 'ФКН' },
    { name: 'Факультет данных и ИИ', code: 'ФДИИ' },
    { name: 'Инженерный факультет', code: 'ИФ' },
];
const groupNames = ['CS-24-01', 'CS-24-02', 'DS-24-01', 'SE-24-01', 'IS-24-01', 'AI-24-01'];
const classroomSeed = [
    { name: 'A-201', capacity: 32 },
    { name: 'A-314', capacity: 28 },
    { name: 'B-105', capacity: 36 },
    { name: 'B-402', capacity: 24 },
    { name: 'C-210', capacity: 40 },
    { name: 'D-118', capacity: 26 },
    { name: 'D-305', capacity: 30 },
];
const timeSlotSeed = [
    { name: '1 пара', start: '08:30', end: '10:00', sortOrder: 1 },
    { name: '2 пара', start: '10:20', end: '11:50', sortOrder: 2 },
    { name: '3 пара', start: '12:10', end: '13:40', sortOrder: 3 },
    { name: '4 пара', start: '14:00', end: '15:30', sortOrder: 4 },
    { name: '5 пара', start: '15:50', end: '17:20', sortOrder: 5 },
    { name: '6 пара', start: '17:30', end: '19:00', sortOrder: 6 },
];
const subjectTemplates = [
    'Высшая математика',
    'Программирование',
    'Базы данных',
    'Академический английский',
    'Алгоритмы и структуры данных',
    'Компьютерные сети',
];
const firstNames = ['Айдана', 'Нурсултан', 'Элина', 'Руслан', 'Мадина', 'Адилет', 'Сезим', 'Бекзат', 'Жанара', 'Арсен'];
const lastNames = ['Касымова', 'Жумабаев', 'Осмонова', 'Токторов', 'Асаналиева', 'Сыдыков', 'Иманкулова', 'Абдылдаев', 'Нурбекова', 'Сариев'];
function toDate(date, time) {
    return new Date(`${date}T${time}:00`);
}
function calculateFinalScore(moduleValue, midtermValue, examValue) {
    const module = moduleValue ?? 0;
    const midterm = midtermValue ?? 0;
    const exam = examValue ?? 0;
    return Number((module + midterm + exam).toFixed(2));
}
function buildStudentName(index) {
    return `${lastNames[index % lastNames.length]} ${firstNames[index % firstNames.length]}`;
}
async function main() {
    const passwordHash = await bcryptjs_1.default.hash('password123', 10);
    await prisma.gradeAudit.deleteMany();
    await prisma.grade.deleteMany();
    await prisma.scheduleEntry.deleteMany();
    await prisma.subject.deleteMany();
    await prisma.student.deleteMany();
    await prisma.teacher.deleteMany();
    await prisma.user.deleteMany();
    await prisma.group.deleteMany();
    await prisma.classroom.deleteMany();
    await prisma.timeSlot.deleteMany();
    await prisma.studyFormOption.deleteMany();
    await prisma.faculty.deleteMany();
    const studyForms = await Promise.all([
        prisma.studyFormOption.create({
            data: {
                code: client_1.StudyForm.BUDGET,
                label: 'Бюджет',
            },
        }),
        prisma.studyFormOption.create({
            data: {
                code: client_1.StudyForm.CONTRACT,
                label: 'Контракт',
            },
        }),
    ]);
    const faculties = [];
    for (const faculty of facultySeed) {
        faculties.push(await prisma.faculty.create({ data: faculty }));
    }
    const classrooms = [];
    for (const [index, classroom] of classroomSeed.entries()) {
        classrooms.push(await prisma.classroom.create({
            data: {
                ...classroom,
                facultyId: faculties[index % faculties.length]?.id,
            },
        }));
    }
    const timeSlots = [];
    for (const slot of timeSlotSeed) {
        timeSlots.push(await prisma.timeSlot.create({ data: slot }));
    }
    await prisma.user.create({
        data: {
            login: 'admin',
            passwordHash,
            role: client_1.Role.ADMIN,
            fullName: 'Системный администратор',
        },
    });
    const teachers = [];
    for (const [index, teacher] of teacherSeed.entries()) {
        teachers.push(await prisma.user.create({
            data: {
                login: teacher.login,
                passwordHash,
                role: client_1.Role.TEACHER,
                fullName: teacher.fullName,
                teacher: {
                    create: {
                        facultyId: faculties[index % faculties.length]?.id,
                    },
                },
            },
        }));
    }
    const groups = [];
    for (const [index, name] of groupNames.entries()) {
        groups.push(await prisma.group.create({
            data: {
                name,
                facultyId: faculties[index % faculties.length]?.id,
            },
        }));
    }
    const students = [];
    let studentCounter = 1;
    for (const [groupIndex, group] of groups.entries()) {
        for (let i = 0; i < 8; i += 1) {
            const student = await prisma.user.create({
                data: {
                    login: `student${studentCounter}`,
                    passwordHash,
                    role: client_1.Role.STUDENT,
                    fullName: `${buildStudentName(studentCounter)} (${group.name})`,
                    student: {
                        create: {
                            groupId: group.id,
                            facultyId: group.facultyId,
                            studyForm: (groupIndex + i) % 3 === 0 ? client_1.StudyForm.CONTRACT : client_1.StudyForm.BUDGET,
                        },
                    },
                },
                include: {
                    student: true,
                },
            });
            students.push(student);
            studentCounter += 1;
        }
    }
    const personalGroup = groups[0];
    const personalStudent = await prisma.user.create({
        data: {
            login: 'makhamatzhanov_abdulloh',
            passwordHash,
            role: client_1.Role.STUDENT,
            fullName: 'Махаматжанов Абдуллох',
            student: {
                create: {
                    groupId: personalGroup.id,
                    facultyId: personalGroup.facultyId,
                    studyForm: client_1.StudyForm.CONTRACT,
                },
            },
        },
        include: {
            student: true,
        },
    });
    students.push(personalStudent);
    const subjects = [];
    for (const [groupIndex, group] of groups.entries()) {
        for (const [subjectIndex, name] of subjectTemplates.entries()) {
            const teacher = teachers[(groupIndex + subjectIndex) % teachers.length];
            subjects.push(await prisma.subject.create({
                data: {
                    name,
                    groupId: group.id,
                    teacherId: teacher.id,
                    formula: 'module + midterm + exam',
                },
            }));
        }
    }
    const scheduleTemplates = [
        { weekdayOffset: 0, timeSlotIndex: 0 },
        { weekdayOffset: 0, timeSlotIndex: 1 },
        { weekdayOffset: 1, timeSlotIndex: 2 },
        { weekdayOffset: 2, timeSlotIndex: 3 },
        { weekdayOffset: 3, timeSlotIndex: 4 },
        { weekdayOffset: 4, timeSlotIndex: 5 },
    ];
    const monday = '2026-03-23';
    for (const [index, subject] of subjects.entries()) {
        const template = scheduleTemplates[index % scheduleTemplates.length];
        const slot = timeSlots[template.timeSlotIndex];
        const classroom = classrooms[index % classrooms.length];
        const date = new Date(`${monday}T00:00:00`);
        date.setDate(date.getDate() + template.weekdayOffset);
        const isoDate = date.toISOString().slice(0, 10);
        await prisma.scheduleEntry.create({
            data: {
                subjectId: subject.id,
                groupId: subject.groupId,
                teacherId: subject.teacherId,
                classroomId: classroom.id,
                timeSlotId: slot.id,
                room: classroom.name,
                startTime: toDate(isoDate, slot.start),
                endTime: toDate(isoDate, slot.end),
            },
        });
    }
    const createdGrades = [];
    for (const subject of subjects) {
        const groupStudents = students.filter((student) => student.student?.groupId === subject.groupId);
        for (const [index, student] of groupStudents.entries()) {
            const moduleScore = 18 + ((subject.id + index * 4) % 13);
            const midtermScore = 17 + ((subject.id + index * 5) % 14);
            const examScore = 24 + ((subject.id + index * 6) % 17);
            const finalScore = calculateFinalScore(moduleScore, midtermScore, examScore);
            const grade = await prisma.grade.create({
                data: {
                    studentId: student.id,
                    subjectId: subject.id,
                    module: moduleScore,
                    midterm: midtermScore,
                    exam: examScore,
                    finalScore,
                    comment: index % 3 === 0
                        ? 'Стабильная работа на протяжении курса.'
                        : index % 3 === 1
                            ? 'Нужно усилить подготовку ко второму модулю.'
                            : 'Хороший темп, особенно в практической части.',
                },
            });
            createdGrades.push(grade);
        }
    }
    for (const student of students) {
        const studentGrades = createdGrades.filter((grade) => grade.studentId === student.id);
        const gpa = studentGrades.length
            ? Number((studentGrades.reduce((sum, item) => sum + (item.finalScore ?? 0), 0) / studentGrades.length / 25).toFixed(2))
            : 0;
        await prisma.student.update({
            where: { userId: student.id },
            data: { gpa },
        });
    }
    for (const grade of createdGrades.slice(0, 18)) {
        await prisma.gradeAudit.create({
            data: {
                gradeId: grade.id,
                changedById: subjects.find((subject) => subject.id === grade.subjectId).teacherId,
                previousModule: Math.max((grade.module ?? 0) - 2, 0),
                newModule: grade.module,
                previousMidterm: Math.max((grade.midterm ?? 0) - 2, 0),
                newMidterm: grade.midterm,
                previousExam: Math.max((grade.exam ?? 0) - 3, 0),
                newExam: grade.exam,
                previousFinal: Number(Math.max((grade.finalScore ?? 0) - 7, 0).toFixed(2)),
                newFinal: grade.finalScore,
                previousComment: 'Первичная проверка.',
                newComment: grade.comment,
            },
        });
    }
    console.log(`Сид завершён: факультеты ${faculties.length}, аудитории ${classrooms.length}, временные слоты ${timeSlots.length}, формы обучения ${studyForms.length}, пользователи, группы, предметы, расписание, оценки и аудит созданы.`);
}
main()
    .then(async () => {
    await prisma.$disconnect();
})
    .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
});
