import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { User } from '../types';

interface LoginResponse extends User {
  token: string;
}

export default function Login() {
  const [loginInput, setLoginInput] = useState('');
  const [password, setPassword] = useState('');
  const [attemptsLeft, setAttemptsLeft] = useState(5);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (attemptsLeft <= 0) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await apiRequest<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          login: loginInput.trim(),
          password,
        }),
      });

      login(data);
      navigate('/', { replace: true });
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : 'Ошибка входа.';
      const matchedAttempts = message.match(/Осталось попыток:\s*(\d+)/);
      const isCredentialError = message.includes('Неверный логин или пароль');
      const isLocked = message.toLowerCase().includes('заблок');

      if (matchedAttempts) {
        setAttemptsLeft(Number(matchedAttempts[1]));
      } else if (isLocked) {
        setAttemptsLeft(0);
      } else if (isCredentialError) {
        setAttemptsLeft((value) => Math.max(value - 1, 0));
      }

      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-card login-card-compact">
        <section className="hero-card login-promo">
          <div className="badge">Университетский портал</div>
          <div className="stack" style={{ marginTop: 18, position: 'relative', zIndex: 1 }}>
            <div className="hero-number">2026</div>
            <h1 style={{ margin: 0, maxWidth: 640 }}>Единый цифровой кампус для студентов и преподавателей</h1>
            <p className="muted-on-dark" style={{ margin: 0 }}>
              Оценки, расписание, группы, предметы и академический прогресс в одном интерфейсе. Быстрый вход,
              понятная структура и аккуратный рабочий ритм без лишних блоков.
            </p>

            <div className="metric-grid login-metrics">
              <div className="metric-card">
                <span>Единый доступ</span>
                <strong>Авторизация за секунды</strong>
              </div>
              <div className="metric-card">
                <span>Академические данные</span>
                <strong>GPA, журнал, расписание</strong>
              </div>
              <div className="metric-card">
                <span>Для ролей</span>
                <strong>Студенты и преподаватели</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="panel login-panel">
          <div className="login-panel-header">
            <h2>Вход в портал</h2>
            <p className="small-muted" style={{ marginTop: 0 }}>
              Введите логин и пароль. После пяти неудачных попыток вход временно блокируется.
            </p>
          </div>

          <form className="stack" onSubmit={handleSubmit}>
            <label className="stack">
              <span>Логин</span>
              <input
                className="input"
                value={loginInput}
                onChange={(event) => setLoginInput(event.target.value)}
                placeholder="Например, student1"
                required
              />
            </label>

            <label className="stack">
              <span>Пароль</span>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Введите пароль"
                required
              />
            </label>

            {error ? <div className="status-message status-error">{error}</div> : null}

            <button className="button button-primary" type="submit" disabled={loading || attemptsLeft <= 0}>
              {loading ? 'Выполняется вход...' : 'Войти'}
            </button>
          </form>

          <div className="login-footer-card">
            <strong>Осталось попыток: {attemptsLeft}</strong>
            <span className="small-muted">
              Если вход не проходит, проверьте раскладку клавиатуры и регистр символов.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
