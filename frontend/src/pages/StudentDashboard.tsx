import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import TopNav from '../components/TopNav';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { StudentDashboardResponse } from '../types';

type StudentTab = 'overview' | 'performance' | 'strong' | 'focus' | 'journal';

function formatStudyForm(value?: string | null) {
  if (value === 'BUDGET') return 'Бюджет';
  if (value === 'CONTRACT') return 'Контракт';
  return 'Не указана';
}

export default function StudentDashboard() {
  const { user, token, logout, updateUser } = useAuth();
  const [tab, setTab] = useState<StudentTab>('overview');
  const [data, setData] = useState<StudentDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function loadDashboard() {
    if (!token) return;

    setLoading(true);
    setError('');

    try {
      const response = await apiRequest<StudentDashboardResponse>('/api/student/dashboard', { token });
      setData(response);
      updateUser(response.profile);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить кабинет.');
    } finally {
      setLoading(false);
    }
  }

  async function refreshProfile() {
    if (!token) return;

    setStatus('');
    setError('');

    try {
      const response = await apiRequest<{ message: string; profile: StudentDashboardResponse['profile'] }>(
        '/api/student/refresh',
        { method: 'POST', token },
      );
      setData((previous) => (previous ? { ...previous, profile: response.profile } : previous));
      updateUser(response.profile);
      setStatus(response.message);
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Не удалось обновить профиль.');
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, [token]);

  const profile = data?.profile ?? user;

  const stats = useMemo(() => {
    const grades = data?.grades ?? [];
    const completed = grades.filter((grade) => grade.finalScore !== null);
    const averageFinal = completed.length
      ? (completed.reduce((sum, grade) => sum + (grade.finalScore ?? 0), 0) / completed.length).toFixed(1)
      : '0.0';
    const strongest = [...completed].sort((a, b) => (b.finalScore ?? 0) - (a.finalScore ?? 0))[0];
    const weakest = [...completed].sort((a, b) => (a.finalScore ?? 0) - (b.finalScore ?? 0))[0];
    const latestComment =
      grades.find((grade) => grade.comment)?.comment ?? 'Пока нет новых комментариев от преподавателей.';

    return {
      totalSubjects: grades.length,
      averageFinal,
      strongest,
      weakest,
      latestComment,
      commentsCount: grades.filter((grade) => Boolean(grade.comment)).length,
    };
  }, [data]);

  const studentSections: Array<{ key: StudentTab; label: string; icon: string; hint: string }> = [
    { key: 'overview', label: 'Обзор', icon: 'О', hint: 'Личная карточка и сводка' },
    { key: 'performance', label: 'Успеваемость', icon: 'У', hint: 'Средние показатели и динамика' },
    { key: 'strong', label: 'Сильный предмет', icon: 'С', hint: 'Лучший результат по дисциплинам' },
    { key: 'focus', label: 'Зона внимания', icon: 'Ф', hint: 'Что стоит подтянуть в первую очередь' },
    { key: 'journal', label: 'Журнал', icon: 'Ж', hint: 'Все оценки по предметам' },
  ];

  return (
    <div className="page-shell page-shell-fluid">
      <div className="page-container page-container-fluid stack admin-panel-page">
        <TopNav
          items={[
            { label: 'Обзор', active: tab === 'overview', onClick: () => setTab('overview') },
            { label: 'Успеваемость', active: tab === 'performance', onClick: () => setTab('performance') },
            { label: 'Журнал', active: tab === 'journal', onClick: () => setTab('journal') },
            { label: 'Расписание', to: '/schedule' },
          ]}
        />

        <section className="admin-command-bar">
          <div className="admin-command-profile">
            <div className="admin-command-avatar">{(profile?.fullName ?? 'S').slice(0, 1)}</div>
            <div className="admin-command-copy">
              <span className="admin-command-kicker">Личный кабинет студента</span>
              <strong>{profile?.fullName ?? 'Студент'}</strong>
              <p>
                Учебная группа {profile?.group ?? 'не указана'}. Здесь собраны оценки, сводка по успеваемости и быстрый переход к расписанию.
              </p>
            </div>
          </div>

          <div className="admin-command-metrics">
            <div className="admin-command-metric">
              <span>Средний итог</span>
              <strong>{stats.averageFinal}</strong>
            </div>
            <div className="admin-command-metric">
              <span>Предметов</span>
              <strong>{stats.totalSubjects}</strong>
            </div>
            <div className="admin-command-metric">
              <span>Комментарии</span>
              <strong>{stats.commentsCount}</strong>
            </div>
            <div className="admin-command-metric">
              <span>Текущий GPA</span>
              <strong>{Number(profile?.gpa ?? 0).toFixed(2)}</strong>
            </div>
          </div>

          <div className="admin-command-actions">
            <button className="button button-secondary" onClick={refreshProfile} type="button">
              Обновить данные
            </button>
            <Link className="button button-secondary" to="/schedule">
              Открыть расписание
            </Link>
            <button className="button button-danger" onClick={logout} type="button">
              Выйти
            </button>
          </div>
        </section>

        <div className="schedule-layout schedule-layout-teacher">
          <aside className="schedule-sidebar-left">
            <div className="schedule-profile-card">
              <div className="schedule-avatar">{(profile?.fullName ?? 'S').slice(0, 1)}</div>
              <div>
                <strong>{profile?.fullName ?? 'Студент'}</strong>
                <div className="schedule-profile-role">
                  {profile?.group ?? 'Учебная группа не указана'} · {formatStudyForm(profile?.studyForm)}
                </div>
              </div>
            </div>

            <div className="schedule-side-card">
              <div className="schedule-side-header">Мои предметы</div>
              <div className="schedule-side-body">
                <div className="schedule-list">
                  {(data?.grades ?? []).map((grade) => (
                    <div className="schedule-list-item" key={grade.id}>
                      {grade.subject}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="schedule-side-card">
              <div className="schedule-side-header">Студенческие показатели</div>
              <div className="schedule-side-body">
                <div className="teacher-metrics-card">
                  <div className="teacher-metrics-hero student-metrics-hero">
                    <span>Средний итог по дисциплинам</span>
                    <strong>{stats.averageFinal}</strong>
                    <small>Текущая академическая динамика студента</small>
                  </div>

                  <div className="teacher-metrics-grid">
                    <div className="teacher-metric-tile">
                      <span>Предметов</span>
                      <strong>{stats.totalSubjects}</strong>
                    </div>
                    <div className="teacher-metric-tile">
                      <span>Комментарии</span>
                      <strong>{stats.commentsCount}</strong>
                    </div>
                    <div className="teacher-metric-tile teacher-metric-tile-wide">
                      <span>Шкала оценивания</span>
                      <strong>30 / 30 / 40</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="schedule-apps-card">
              <div className="schedule-apps-header">Разделы кабинета</div>
              <div className="schedule-apps-list">
                {studentSections.map((item) => (
                  <button
                    key={item.key}
                    className={`schedule-app-button ${tab === item.key ? 'active' : ''}`}
                    onClick={() => setTab(item.key)}
                    type="button"
                  >
                    <div className="schedule-app-item">
                      <div className="schedule-app-icon">{item.icon}</div>
                      <div className="schedule-app-copy">
                        <strong>{item.label}</strong>
                        <small>{item.hint}</small>
                      </div>
                    </div>
                  </button>
                ))}

                <Link className="schedule-app-button" to="/schedule">
                  <div className="schedule-app-item">
                    <div className="schedule-app-icon">Р</div>
                    <div className="schedule-app-copy">
                      <strong>Расписание</strong>
                      <small>Пары и учебный календарь</small>
                    </div>
                  </div>
                </Link>
              </div>
            </div>
          </aside>

          <main className="schedule-center">
            <section className="schedule-toolbar-card teacher-main-stage">
              <div className="teacher-stage-header">
                <div>
                  <div className="badge">Student Workspace</div>
                  <h1>
                    {tab === 'overview'
                      ? 'Личный кабинет студента'
                      : tab === 'performance'
                        ? 'Успеваемость'
                        : tab === 'strong'
                          ? 'Сильный предмет'
                          : tab === 'focus'
                            ? 'Зона внимания'
                            : 'Журнал оценок'}
                  </h1>
                  <p>
                    {tab === 'overview'
                      ? 'Главный экран студента с личной карточкой, сводкой и быстрым доступом к учебным разделам.'
                      : tab === 'performance'
                        ? 'Основные цифры по текущему семестру и комментарии преподавателей.'
                        : tab === 'strong'
                          ? 'Лучший результат студента в отдельном рабочем окне.'
                          : tab === 'focus'
                            ? 'Предмет, который стоит улучшить в первую очередь.'
                            : 'Понятный журнал оценок без лишних и неработающих кнопок.'}
                  </p>
                </div>

                <div className="schedule-toolbar-actions">
                </div>
              </div>

              {status ? <div className="status-message status-success">{status}</div> : null}
              {error ? <div className="status-message status-error">{error}</div> : null}
              {loading ? <div className="empty-state">Загрузка кабинета...</div> : null}

              {!loading && tab === 'overview' ? (
                <section className="teacher-stage-panel">
                  <div className="grid grid-4">
                    <div className="stat-card">
                      <div className="stat-label">Студент</div>
                      <div className="stat-value" style={{ fontSize: '1.25rem' }}>{profile?.fullName ?? '—'}</div>
                      <div className="stat-subtext">Личная карточка</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-label">Группа</div>
                      <div className="stat-value">{profile?.group ?? '—'}</div>
                      <div className="stat-subtext">Учебная группа</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-label">Форма</div>
                      <div className="stat-value">{formatStudyForm(profile?.studyForm)}</div>
                      <div className="stat-subtext">Статус обучения</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-label">GPA</div>
                      <div className="stat-value">{Number(profile?.gpa ?? 0).toFixed(2)}</div>
                      <div className="stat-subtext">Текущий показатель</div>
                    </div>
                  </div>
                  <div className="student-info-note">{stats.latestComment}</div>
                </section>
              ) : null}

              {!loading && tab === 'performance' ? (
                <section className="teacher-stage-panel">
                  <div className="student-performance-layout">
                    <div className="student-performance-hero">
                      <span>Средний итог по текущим дисциплинам</span>
                      <strong>{stats.averageFinal}</strong>
                      <small>Актуальная сводка успеваемости по модульной системе 30 / 30 / 40</small>
                    </div>

                    <div className="student-performance-grid">
                      <div className="student-performance-tile">
                        <span>Предметов</span>
                        <strong>{stats.totalSubjects}</strong>
                      </div>
                      <div className="student-performance-tile">
                        <span>Комментарии</span>
                        <strong>{stats.commentsCount}</strong>
                      </div>
                      <div className="student-performance-tile student-performance-tile-wide">
                        <span>Текущий GPA</span>
                        <strong>{Number(profile?.gpa ?? 0).toFixed(2)}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="student-performance-note">
                    <div className="student-performance-note-title">Последний комментарий преподавателя</div>
                    <div className="student-info-note">{stats.latestComment}</div>
                  </div>
                </section>
              ) : null}

              {!loading && tab === 'strong' ? (
                <section className="teacher-stage-panel">
                  {stats.strongest ? (
                    <div className="highlight-item">
                      <strong>{stats.strongest.subject}</strong>
                      <span className="small-muted">Итог: {stats.strongest.finalScore}</span>
                      <span className="small-muted">{stats.strongest.teacher}</span>
                      <span className="small-muted">{stats.strongest.comment || 'Комментарий пока не добавлен.'}</span>
                    </div>
                  ) : (
                    <div className="empty-state">Пока нет оценок.</div>
                  )}
                </section>
              ) : null}

              {!loading && tab === 'focus' ? (
                <section className="teacher-stage-panel">
                  {stats.weakest ? (
                    <div className="highlight-item">
                      <strong>{stats.weakest.subject}</strong>
                      <span className="small-muted">Итог: {stats.weakest.finalScore}</span>
                      <span className="small-muted">{stats.weakest.teacher}</span>
                      <span className="small-muted">{stats.weakest.comment || 'Нужна дополнительная обратная связь.'}</span>
                    </div>
                  ) : (
                    <div className="empty-state">Пока нет оценок.</div>
                  )}
                </section>
              ) : null}

              {!loading && tab === 'journal' ? (
                <section className="teacher-stage-panel">
                  <div className="panel action-panel">
                    <h2>Журнал оценок</h2>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Предмет</th>
                            <th>Преподаватель</th>
                            <th>1 модуль / 30</th>
                            <th>2 модуль / 30</th>
                            <th>Экзамен / 40</th>
                            <th>Итог / 100</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data?.grades.length ? (
                            data.grades.map((grade) => (
                              <tr key={grade.id}>
                                <td>{grade.subject}</td>
                                <td>{grade.teacher}</td>
                                <td>{grade.module ?? '—'}</td>
                                <td>{grade.midterm ?? '—'}</td>
                                <td>{grade.exam ?? '—'}</td>
                                <td>{grade.finalScore ?? '—'}</td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={6}>Пока нет оценок.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              ) : null}
            </section>
          </main>
        </div>

        {false ? <aside className="portal-floating-dock">
          <div className="portal-dock-card">
            <div className="portal-dock-summary">
              <div className="portal-dock-summary-icon">{(profile?.fullName ?? 'S').slice(0, 1)}</div>
              <div className="portal-dock-summary-copy">
                <strong>{profile?.fullName ?? 'Студент'}</strong>
                <small>{profile?.group ?? 'Учебная группа'} • GPA {Number(profile?.gpa ?? 0).toFixed(2)}</small>
              </div>
            </div>
            <div className="portal-dock-actions">
              <button className="button button-secondary" onClick={refreshProfile} type="button">
                Обновить GPA
              </button>
              <Link className="button button-secondary" to="/schedule">
                Расписание
              </Link>
              <button className="button button-danger" onClick={logout} type="button">
                Выйти
              </button>
            </div>
            <div className="portal-dock-list">
              <button className={`portal-dock-item ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')} type="button">
                <span className="portal-dock-icon">О</span>
                <span className="portal-dock-copy">
                  <strong>Обзор</strong>
                  <small>Личная карточка и сводка</small>
                </span>
              </button>
              <button className={`portal-dock-item ${tab === 'performance' ? 'active' : ''}`} onClick={() => setTab('performance')} type="button">
                <span className="portal-dock-icon">У</span>
                <span className="portal-dock-copy">
                  <strong>Успеваемость</strong>
                  <small>Основные показатели</small>
                </span>
              </button>
              <button className={`portal-dock-item ${tab === 'strong' ? 'active' : ''}`} onClick={() => setTab('strong')} type="button">
                <span className="portal-dock-icon">С</span>
                <span className="portal-dock-copy">
                  <strong>Сильный предмет</strong>
                  <small>Лучший результат</small>
                </span>
              </button>
              <button className={`portal-dock-item ${tab === 'focus' ? 'active' : ''}`} onClick={() => setTab('focus')} type="button">
                <span className="portal-dock-icon">З</span>
                <span className="portal-dock-copy">
                  <strong>Зона внимания</strong>
                  <small>Что улучшить</small>
                </span>
              </button>
              <button className={`portal-dock-item ${tab === 'journal' ? 'active' : ''}`} onClick={() => setTab('journal')} type="button">
                <span className="portal-dock-icon">Ж</span>
                <span className="portal-dock-copy">
                  <strong>Журнал</strong>
                  <small>Оценки по дисциплинам</small>
                </span>
              </button>
            </div>
          </div>
        </aside> : null}
      </div>
    </div>
  );
}
