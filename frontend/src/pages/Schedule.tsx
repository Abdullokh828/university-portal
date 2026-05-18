import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import TopNav from '../components/TopNav';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { MetaResponse, ScheduleItem, ScheduleResponse } from '../types';

type DayFilter = 'all' | '1' | '2' | '3' | '4' | '5' | '6';

const dayLabels: Record<DayFilter, string> = {
  all: 'Все',
  '1': 'Пн',
  '2': 'Вт',
  '3': 'Ср',
  '4': 'Чт',
  '5': 'Пт',
  '6': 'Сб',
};

function formatTime(value: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatDateInput(date: Date) {
  return date.toISOString().slice(0, 10);
}

function getDayKey(item: ScheduleItem) {
  const day = new Date(item.startTime).getDay();
  return String(day === 0 ? 7 : day) as DayFilter;
}

export default function Schedule() {
  const { user, token, logout } = useAuth();
  const [view, setView] = useState<'week' | 'month'>('week');
  const [date, setDate] = useState(formatDateInput(new Date()));
  const [groupId, setGroupId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [selectedDay, setSelectedDay] = useState<DayFilter>('all');
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [data, setData] = useState<ScheduleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isTeacher = user?.role === 'TEACHER';

  const query = useMemo(() => {
    const params = new URLSearchParams({ view, date });
    if (groupId) params.set('groupId', groupId);
    if (teacherId) params.set('teacherId', teacherId);
    if (subjectId) params.set('subjectId', subjectId);
    return params.toString();
  }, [view, date, groupId, teacherId, subjectId]);

  async function loadData() {
    if (!token) return;

    setLoading(true);
    setError('');

    try {
      const [metaResponse, scheduleResponse] = await Promise.all([
        apiRequest<MetaResponse>('/api/meta', { token }),
        apiRequest<ScheduleResponse>(`/api/schedule?${query}`, { token }),
      ]);
      setMeta(metaResponse);
      setData(scheduleResponse);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить расписание.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, [token, query]);

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    if (selectedDay === 'all') return items;
    return items.filter((item) => getDayKey(item) === selectedDay);
  }, [data, selectedDay]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, ScheduleItem[]>();
    for (const item of filteredItems) {
      const key = new Date(item.startTime).toISOString().slice(0, 10);
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return Array.from(map.entries()).sort(([left], [right]) => left.localeCompare(right));
  }, [filteredItems]);

  const subjectEntries = meta?.subjects ?? [];
  const teacherGroups = useMemo(() => {
    const groups = new Map<string, number>();
    for (const subject of subjectEntries) {
      groups.set(subject.group, (groups.get(subject.group) ?? 0) + 1);
    }
    return Array.from(groups.entries()).map(([name, subjectsCount]) => ({ name, subjectsCount }));
  }, [subjectEntries]);

  const scheduleMetrics = isTeacher
    ? [
        { label: 'Занятий по фильтру', value: String(filteredItems.length) },
        { label: 'Учебных дней', value: String(groupedByDay.length) },
        { label: 'Групп', value: String(teacherGroups.length) },
        { label: 'Дисциплин', value: String(subjectEntries.length) },
      ]
    : [
        { label: 'Занятий по фильтру', value: String(filteredItems.length) },
        { label: 'Учебных дней', value: String(groupedByDay.length) },
        { label: 'Дисциплин', value: String(subjectEntries.length) },
        { label: 'Преподавателей', value: String(meta?.teachers.length ?? 0) },
      ];

  return (
    <div className="page-shell page-shell-fluid">
      <div className="page-container page-container-fluid stack admin-panel-page">
        <TopNav
          items={
            isTeacher
              ? [
                  { label: 'Журнал оценок', to: '/' },
                  { label: 'Мои пары', active: true, href: '#schedule-board' },
                ]
              : [
                  { label: 'Кабинет', to: '/' },
                  { label: 'Расписание студента', active: true, href: '#schedule-board' },
                ]
          }
        />

        <section className="admin-command-bar">
          <div className="admin-command-profile">
            <div className="admin-command-avatar">{(user?.fullName ?? 'U').slice(0, 1)}</div>
            <div className="admin-command-copy">
              <span className="admin-command-kicker">{isTeacher ? 'Расписание преподавателя' : 'Расписание студента'}</span>
              <strong>{user?.fullName ?? 'Пользователь'}</strong>
              <p>
                {isTeacher
                  ? 'Все ваши пары собраны в одном рабочем экране с фильтрами по периоду, группе и дисциплине.'
                  : 'Здесь удобно смотреть пары по дням, дисциплинам и преподавателям без лишних боковых плашек.'}
              </p>
            </div>
          </div>

          <div className="admin-command-metrics">
            {scheduleMetrics.map((metric) => (
              <div className="admin-command-metric" key={metric.label}>
                <span>{metric.label}</span>
                <strong>{metric.value}</strong>
              </div>
            ))}
          </div>

          <div className="admin-command-actions">
            <Link className="button button-secondary" to="/">
              {isTeacher ? 'Журнал оценок' : 'Вернуться в кабинет'}
            </Link>
            <button className="button button-secondary" onClick={() => void loadData()} type="button">
              Обновить данные
            </button>
            <button className="button button-danger" onClick={logout} type="button">
              Выйти
            </button>
          </div>
        </section>

        <div className={`schedule-layout ${isTeacher ? 'schedule-layout-teacher' : 'schedule-layout-wide'}`}>
          <aside className="schedule-sidebar-left">
            <div className="schedule-profile-card">
              <div className="schedule-avatar">{user?.fullName?.slice(0, 1) ?? 'U'}</div>
              <div>
                <strong>{user?.fullName ?? 'Пользователь'}</strong>
                <div className="small-muted schedule-profile-role">
                  {isTeacher ? 'Преподаватель' : user?.group ?? 'Студент'}
                </div>
              </div>
            </div>

            <div className="schedule-side-card">
              <div className="schedule-side-header">{isTeacher ? 'Параметры периода' : 'Учебный режим'}</div>
              <div className="schedule-side-body">
                <div className="schedule-side-row">
                  <span>{view === 'week' ? 'Недельный режим' : 'Месячный режим'}</span>
                </div>
                <div className="schedule-side-row">
                  <strong>{new Date(date).toLocaleDateString('ru-RU')}</strong>
                </div>
              </div>
            </div>

            {!isTeacher ? (
              <div className="schedule-side-card">
                <div className="schedule-side-header">Семестр</div>
                <div className="schedule-side-body">
                  <div className="schedule-list">
                    <div className="schedule-list-item active">Весенний семестр</div>
                    <div className="schedule-list-item">Осенний семестр</div>
                    <div className="schedule-list-item">Летний модуль</div>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="schedule-side-card">
              <div className="schedule-side-header">{isTeacher ? 'Мои группы' : 'Дисциплины'}</div>
              <div className="schedule-side-body">
                {isTeacher ? (
                  <div className="schedule-group-list">
                    {teacherGroups.map((group) => (
                      <div className="schedule-group-card" key={group.name}>
                        <div className="schedule-group-name">{group.name}</div>
                        <div className="schedule-group-meta">{group.subjectsCount} дисциплин</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="schedule-list">
                    {subjectEntries.map((subject) => (
                      <div className="schedule-list-item" key={`${subject.id}-left`}>
                        {subject.name}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="schedule-apps-card">
              <div className="schedule-apps-header">Быстрые переходы</div>
              <div className="schedule-apps-list">
                <Link className="schedule-app-button" to="/">
                  <div className="schedule-app-item">
                    <div className="schedule-app-icon">{isTeacher ? 'Ж' : 'К'}</div>
                    <div className="schedule-app-copy">
                      <strong>{isTeacher ? 'Журнал оценок' : 'Личный кабинет'}</strong>
                      <small>{isTeacher ? 'Оценки, группы и рабочие разделы' : 'Главный экран студента'}</small>
                    </div>
                  </div>
                </Link>

                <Link className="schedule-app-button active" to="/schedule">
                  <div className="schedule-app-item">
                    <div className="schedule-app-icon">Р</div>
                    <div className="schedule-app-copy">
                      <strong>{isTeacher ? 'Мои пары' : 'Моё расписание'}</strong>
                      <small>{isTeacher ? 'Календарь преподавателя' : 'Пары по дням и предметам'}</small>
                    </div>
                  </div>
                </Link>
              </div>
            </div>
          </aside>

          <main className="schedule-center" id="schedule-board">
            <section className="schedule-toolbar-card teacher-main-stage">
              <div className="teacher-stage-header">
                <div>
                  <div className="badge">{isTeacher ? 'My Classes' : 'Student Schedule'}</div>
                  <h1>{isTeacher ? 'Мои пары' : 'Расписание студента'}</h1>
                  <p>
                    {isTeacher
                      ? 'Главный экран расписания преподавателя в том же формате, что и основной кабинет.'
                      : 'Основной экран расписания студента с фильтрами и днями недели.'}
                  </p>
                </div>
              </div>

              <div className="schedule-toolbar-grid">
                <label className="stack">
                  <span>{isTeacher ? 'Период' : 'Учебный режим'}</span>
                  <select className="select" value={view} onChange={(event) => setView(event.target.value as 'week' | 'month')}>
                    <option value="week">Недельный режим</option>
                    <option value="month">Месячный режим</option>
                  </select>
                </label>

                <label className="stack">
                  <span>{isTeacher ? 'Дата начала' : 'Дата'}</span>
                  <input className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
                </label>

                {isTeacher ? (
                  <label className="stack">
                    <span>Группа</span>
                    <select className="select" value={groupId} onChange={(event) => setGroupId(event.target.value)}>
                      <option value="">Все группы</option>
                      {meta?.groups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="stack">
                    <span>Преподаватель</span>
                    <select className="select" value={teacherId} onChange={(event) => setTeacherId(event.target.value)}>
                      <option value="">Все преподаватели</option>
                      {meta?.teachers.map((teacher) => (
                        <option key={teacher.id} value={teacher.id}>
                          {teacher.fullName}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="stack">
                  <span>Дисциплина</span>
                  <select className="select" value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>
                    <option value="">Все дисциплины</option>
                    {subjectEntries.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="schedule-day-tabs">
                {(Object.keys(dayLabels) as DayFilter[]).map((day) => (
                  <button
                    key={day}
                    className={`schedule-day-tab ${selectedDay === day ? 'active' : ''}`}
                    onClick={() => setSelectedDay(day)}
                    type="button"
                  >
                    {dayLabels[day]}
                  </button>
                ))}
              </div>
            </section>

            <section className="schedule-board-card">
              <div className="schedule-board-title">
                {isTeacher ? 'Панель моих пар' : 'Панель расписания студента'}
              </div>

              {error ? <div className="status-message status-error">{error}</div> : null}

              {loading ? (
                <div className="empty-state">Загрузка расписания...</div>
              ) : groupedByDay.length ? (
                groupedByDay.map(([day, items]) => (
                  <div className="schedule-day-block" key={day}>
                    <div className="schedule-day-label">
                      {new Date(day).toLocaleDateString('ru-RU', { weekday: 'long', day: '2-digit', month: 'long' })}
                    </div>
                    <div className="schedule-events">
                      {items.map((item) => (
                        <div className="schedule-event-row" key={item.id}>
                          <div className="schedule-time-col">
                            <strong>{formatTime(item.startTime)}-{formatTime(item.endTime)}</strong>
                          </div>
                          <div className="schedule-event-main">
                            <strong>{item.subject}</strong>
                            <span>{isTeacher ? `Группа: ${item.group}` : `Преподаватель: ${item.teacher}`}</span>
                            <span>Аудитория: {item.room}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-state">По выбранным условиям занятий нет.</div>
              )}
            </section>
          </main>
        </div>

        {false && isTeacher ? (
          <aside className="portal-floating-dock">
            <div className="portal-dock-card">
              <div className="portal-dock-summary">
                <div className="portal-dock-summary-icon">{(user?.fullName ?? 'P').slice(0, 1)}</div>
                <div className="portal-dock-summary-copy">
                  <strong>{user?.fullName ?? 'Преподаватель'}</strong>
                  <small>Мои пары и связанные разделы</small>
                </div>
              </div>

              <div className="portal-dock-actions">
                <Link className="button button-secondary" to="/">
                  Журнал оценок
                </Link>
                <button className="button button-secondary" onClick={() => void loadData()} type="button">
                  Обновить
                </button>
                <button className="button button-danger" onClick={logout} type="button">
                  Выйти
                </button>
              </div>

              <div className="portal-dock-list">
                <Link className="portal-dock-item active" to="/schedule">
                  <span className="portal-dock-icon">М</span>
                  <span className="portal-dock-copy">
                    <strong>Мои пары</strong>
                    <small>Расписание преподавателя</small>
                  </span>
                </Link>
                <Link className="portal-dock-item" to="/">
                  <span className="portal-dock-icon">Ж</span>
                  <span className="portal-dock-copy">
                    <strong>Журнал группы</strong>
                    <small>Оценки и редактирование</small>
                  </span>
                </Link>
                <Link className="portal-dock-item" to="/">
                  <span className="portal-dock-icon">А</span>
                  <span className="portal-dock-copy">
                    <strong>Аудит оценок</strong>
                    <small>История изменений</small>
                  </span>
                </Link>
                <Link className="portal-dock-item" to="/">
                  <span className="portal-dock-icon">Г</span>
                  <span className="portal-dock-copy">
                    <strong>Группы и импорт</strong>
                    <small>Состав и загрузка</small>
                  </span>
                </Link>
              </div>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
