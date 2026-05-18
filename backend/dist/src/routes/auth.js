"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const academic_1 = require("../utils/academic");
const router = express_1.default.Router();
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
async function syncStudentGpa(userId) {
    const grades = await prisma_1.prisma.grade.findMany({
        where: { studentId: userId },
        select: { finalScore: true },
    });
    const gpa = (0, academic_1.calculateGpa)(grades);
    await prisma_1.prisma.student.update({
        where: { userId },
        data: { gpa },
    });
    return gpa;
}
async function getFreshUser(userId) {
    return prisma_1.prisma.user.findUnique({
        where: { id: userId },
        include: {
            student: {
                include: {
                    group: true,
                },
            },
        },
    });
}
router.post('/login', async (req, res) => {
    const { login, password } = req.body;
    if (!login || !password) {
        return res.status(400).json({ error: 'Введите логин и пароль.' });
    }
    try {
        const user = await prisma_1.prisma.user.findUnique({
            where: { login },
            include: {
                student: {
                    include: {
                        group: true,
                    },
                },
            },
        });
        if (!user) {
            return res.status(401).json({ error: 'Неверный логин или пароль.' });
        }
        if (user.lockUntil && user.lockUntil > new Date()) {
            return res.status(423).json({
                error: 'Аккаунт временно заблокирован после 5 неудачных попыток.',
                lockUntil: user.lockUntil,
            });
        }
        const isPasswordValid = await bcryptjs_1.default.compare(password, user.passwordHash);
        if (!isPasswordValid) {
            const nextAttempts = user.failedLoginAttempts + 1;
            const shouldLock = nextAttempts >= MAX_LOGIN_ATTEMPTS;
            const lockUntil = shouldLock ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000) : null;
            await prisma_1.prisma.user.update({
                where: { id: user.id },
                data: {
                    failedLoginAttempts: shouldLock ? 0 : nextAttempts,
                    lockUntil,
                },
            });
            return res.status(401).json({
                error: shouldLock
                    ? 'Слишком много неудачных попыток. Аккаунт заблокирован на 15 минут.'
                    : `Неверный логин или пароль. Осталось попыток: ${MAX_LOGIN_ATTEMPTS - nextAttempts}.`,
                attemptsLeft: shouldLock ? 0 : MAX_LOGIN_ATTEMPTS - nextAttempts,
                lockUntil,
            });
        }
        if (user.role === 'STUDENT') {
            await syncStudentGpa(user.id);
        }
        await prisma_1.prisma.user.update({
            where: { id: user.id },
            data: {
                failedLoginAttempts: 0,
                lockUntil: null,
            },
        });
        const updatedUser = await getFreshUser(user.id);
        const token = (0, auth_1.signAuthToken)({
            id: user.id,
            login: user.login,
            role: user.role,
        });
        return res.json({
            ...(0, academic_1.buildUserPayload)(updatedUser),
            token,
        });
    }
    catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Ошибка сервера при авторизации.' });
    }
});
router.get('/me', auth_1.requireAuth, async (req, res) => {
    try {
        if (req.user.role === 'STUDENT') {
            await syncStudentGpa(req.user.id);
        }
        const user = await getFreshUser(req.user.id);
        if (!user) {
            return res.status(404).json({ error: 'Пользователь не найден.' });
        }
        return res.json((0, academic_1.buildUserPayload)(user));
    }
    catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Не удалось загрузить профиль.' });
    }
});
router.post('/refresh-profile', auth_1.requireAuth, async (req, res) => {
    try {
        if (req.user.role === 'STUDENT') {
            await syncStudentGpa(req.user.id);
        }
        const user = await getFreshUser(req.user.id);
        if (!user) {
            return res.status(404).json({ error: 'Пользователь не найден.' });
        }
        return res.json({
            message: 'Данные профиля обновлены.',
            user: (0, academic_1.buildUserPayload)(user),
        });
    }
    catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Не удалось обновить профиль.' });
    }
});
exports.default = router;
