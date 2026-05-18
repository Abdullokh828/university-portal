import express from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../prisma';
import { requireAuth, signAuthToken } from '../middleware/auth';
import { buildUserPayload, calculateGpa } from '../utils/academic';
import type { AuthenticatedRequest } from '../types';

const router = express.Router();
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

async function syncStudentGpa(userId: number) {
  const grades = await prisma.grade.findMany({
    where: { studentId: userId },
    select: { finalScore: true },
  });
  const gpa = calculateGpa(grades);

  await prisma.student.update({
    where: { userId },
    data: { gpa },
  });

  return gpa;
}

async function getFreshUser(userId: number) {
  return prisma.user.findUnique({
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
  const { login, password } = req.body as { login?: string; password?: string };

  if (!login || !password) {
    return res.status(400).json({ error: 'Введите логин и пароль.' });
  }

  try {
    const user = await prisma.user.findUnique({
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

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_LOGIN_ATTEMPTS;
      const lockUntil = shouldLock ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000) : null;

      await prisma.user.update({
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

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockUntil: null,
      },
    });

    const updatedUser = await getFreshUser(user.id);

    const token = signAuthToken({
      id: user.id,
      login: user.login,
      role: user.role,
    });

    return res.json({
      ...buildUserPayload(updatedUser!),
      token,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Ошибка сервера при авторизации.' });
  }
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user!.role === 'STUDENT') {
      await syncStudentGpa(req.user!.id);
    }

    const user = await getFreshUser(req.user!.id);
    if (!user) {
      return res.status(404).json({ error: 'Пользователь не найден.' });
    }

    return res.json(buildUserPayload(user));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Не удалось загрузить профиль.' });
  }
});

router.post('/refresh-profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user!.role === 'STUDENT') {
      await syncStudentGpa(req.user!.id);
    }

    const user = await getFreshUser(req.user!.id);
    if (!user) {
      return res.status(404).json({ error: 'Пользователь не найден.' });
    }

    return res.json({
      message: 'Данные профиля обновлены.',
      user: buildUserPayload(user),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Не удалось обновить профиль.' });
  }
});

export default router;
