import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import TopNav from '../components/TopNav';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { TeacherDashboardResponse } from '../types';

type TeacherTab = 'journal' | 'groups' | 'history';

type GradeDraft = {
  module: string;
  midterm: string;
  exam: string;
  comment: string;
};

type DraftMap = Record<number, GradeDraft>;

function formatStudyForm(value?: string | null) {
  if (value === 'BUDGET') return 'Бюджет';
  if (value === 'CONTRACT') return 'Контракт';
  return 'Не указана';
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function createDraftMap(subjects: TeacherDashboardResponse['subjects']) {
  const drafts: DraftMap = {};

  for (const subject of subjects) {
    for (const grade of subject.grades) {
      drafts[grade.id] = {
        module: grade.module?.toString() ?? '',
        midterm: grade.midterm?.toString() ?? '',
        exam: grade.exam?.toString() ?? '',
        comment: grade.comment ?? '',
      };
    }
  }

  return drafts;
}

function toNullableNumber(value: string) {
  if (!value.trim()) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export default function TeacherDashboard() {
  const { user, token, logout, updateUser } = useAuth();
  const [tab, setTab] = useState<TeacherTab>('journal');
  const [data, setData] = useState<TeacherDashboardResponse | null>(null);
  const [drafts, setDrafts] = useState<DraftMap>({});
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function loadDashboard(showSuccessMessage = false) {
    if (!token) {
      return false;
    }

    setLoading(true);
    setError('');

    try {
      const response = await apiRequest<TeacherDashboardResponse>('/api/teacher/dashboard', { token });
      setData(response);
      setDrafts(createDraftMap(response.subjects));
      updateUser(response.teacher);
      setSelectedSubjectId((current) =>
        current && response.subjects.some((subject) => String(subject.id) === current)
          ? current
          : String(response.subjects[0]?.id ?? ''),
      );

      if (showSuccessMessage) {
        setStatus('Данные преподавателя обновлены.');
      }

      return true;
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить кабинет преподавателя.');
      return false;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, [token]);

  const teacher = data?.teacher ?? user;
  const subjects = data?.subjects ?? [];
  const groups = data?.groups ?? [];
  const audits = data?.audits ?? [];

  const selectedSubject =
    subjects.find((subject) => String(subject.id) === selectedSubjectId) ??
    subjects[0] ??
    null;

  const visibleGroups = useMemo(() => {
    const relatedIds = new Set(subjects.map((subject) => subject.groupId));
    return groups.filter((group) => relatedIds.has(group.id));
  }, [groups, subjects]);

  const selectedGroup = visibleGroups.find((group) => group.id === selectedSubject?.groupId) ?? null;

  const metrics = useMemo(() => {
    const uniqueStudents = new Set<number>();
    for (const subject of subjects) {
      for (const grade of subject.grades) {
        uniqueStudents.add(grade.studentId);
      }
    }

    return {
      subjects: subjects.length,
      groups: visibleGroups.length,
      students: uniqueStudents.size,
      audits: audits.length,
    };
  }, [subjects, visibleGroups.length, audits.length]);

  function setDraft(gradeId: number, field: keyof GradeDraft, value: string) {
    setDrafts((previous) => ({
      ...previous,
      [gradeId]: {
        ...previous[gradeId],
        [field]: value,
      },
    }));
  }

  async function saveGrade(subjectId: number, gradeId: number, studentId: number) {
    if (!token) {
      return;
    }

    const draft = drafts[gradeId];
    if (!draft) {
      return;
    }

    setSavingId(gradeId);
    setStatus('');
    setError('');

    try {
      await apiRequest(`/api/grades/${subjectId}/${studentId}`, {
        method: 'PUT',
        token,
        body: JSON.stringify({
          module: toNullableNumber(draft.module),
          midterm: toNullableNumber(draft.midterm),
          exam: toNullableNumber(draft.exam),
          comment: draft.comment.trim() || null,
        }),
      });

      const loaded = await loadDashboard();
      if (loaded) {
        setStatus('Оценка и комментарий сохранены.');
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Не удалось сохранить оценку.');
    } finally {
      setSavingId(null);
    }
  }

  const sectionTabs: Array<{ key: TeacherTab; label: string; icon: string; hint: string }> = [
    { key: 'journal', label: 'Журнал', icon: 'Ж', hint: 'Оценки по предметам' },
    { key: 'groups', label: 'Группы', icon: 'Г', hint: 'Состав учебных групп' },
    { key: 'history', label: 'История', icon: 'И', hint: 'Последние изменения оценок' },
  ];

  return (
    <div className="page-shell page-shell-fluid">
      <div className="page-container page-container-fluid stack admin-panel-page">
        <TopNav
          items={[
            { label: 'Журнал', active: tab === 'journal', onClick: () => setTab('journal') },
            { label: 'Группы', active: tab === 'groups', onClick: () => setTab('groups') },
            { label: 'История', active: tab === 'history', onClick: () => setTab('history') },
            { label: 'Расписание', to: '/schedule' },
          ]}
        />

        <section className="admin-command-bar">
          <div className="admin-command-profile">
            <div className="admin-command-avatar">{(teacher?.fullName ?? 'T').slice(0, 1)}</div>
            <div className="admin-command-copy">
              <span className="admin-command-kicker">Кабинет преподавателя</span>
              <strong>{teacher?.fullName ?? 'Преподаватель'}</strong>
              <p>
                Рабочая зона преподавателя: журнал оценок, состав групп, история изменений и быстрый переход к расписанию.
              </p>
            </div>
          </div>

          <div className="admin-command-metrics">
            <div className="admin-command-metric">
              <span>Предметов</span>
              <strong>{metrics.subjects}</strong>
            </div>
            <div className="admin-command-metric">
              <span>Групп</span>
              <strong>{metrics.groups}</strong>
            </div>
            <div className="admin-command-metric">
              <span>Студентов</span>
              <strong>{metrics.students}</strong>
            </div>
            <div className="admin-command-metric">
              <span>Последних изменений</span>
              <strong>{metrics.audits}</strong>
            </div>
          </div>

          <div className="admin-command-actions">
            <button className="button button-secondary" onClick={() => void loadDashboard(true)} type="button">
              {loading ? 'Обновление...' : 'Обновить данные'}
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
              <div className="schedule-avatar">{(teacher?.fullName ?? 'T').slice(0, 1)}</div>
              <div>
                <strong>{teacher?.fullName ?? 'Преподаватель'}</strong>
                <div className="schedule-profile-role">Роль преподавателя отделена от администрирования</div>
              </div>
            </div>

            <div className="schedule-side-card">
              <div className="schedule-side-header">Текущий предмет</div>
              <div className="schedule-side-body">
                {selectedSubject ? (
                  <>
                    <div className="schedule-side-row">
                      <span>Дисциплина</span>
                      <strong>{selectedSubject.name}</strong>
                    </div>
                    <div className="schedule-side-row">
                      <span>Группа</span>
                      <strong>{selectedSubject.group}</strong>
                    </div>
                    <div className="schedule-side-row">
                      <span>Формула</span>
                      <strong>{selectedSubject.formula}</strong>
                    </div>
                    <div className="schedule-side-row">
                      <span>Студентов</span>
                      <strong>{selectedSubject.grades.length}</strong>
                    </div>
                  </>
                ) : (
                  <div className="empty-state">Предметы пока не назначены.</div>
                )}
              </div>
            </div>

            <div className="schedule-apps-card">
              <div className="schedule-apps-header">Мои предметы</div>
              <div className="schedule-apps-list">
                {subjects.length ? (
                  subjects.map((subject) => (
                    <button
                      key={subject.id}
                      className={`schedule-app-button ${selectedSubject?.id === subject.id ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedSubjectId(String(subject.id));
                        setTab('journal');
                      }}
                      type="button"
                    >
                      <div className="schedule-app-item">
                        <div className="schedule-app-icon">{subject.name.slice(0, 1)}</div>
                        <div className="schedule-app-copy">
                          <strong>{subject.name}</strong>
                          <small>{subject.group}</small>
                        </div>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="empty-state">Нет назначенных предметов.</div>
                )}
              </div>
            </div>

            <div className="schedule-apps-card">
              <div className="schedule-apps-header">Разделы преподавателя</div>
              <div className="schedule-apps-list">
                {sectionTabs.map((item) => (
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
              </div>
            </div>
          </aside>

          <main className="schedule-center">
            <section className="schedule-toolbar-card teacher-main-stage">
              <div className="teacher-stage-header">
                <div>
                  <div className="badge">
                    {tab === 'journal' ? 'Журнал оценок' : tab === 'groups' ? 'Учебные группы' : 'История изменений'}
                  </div>
                  <h1>
                    {tab === 'journal'
                      ? 'Рабочий журнал преподавателя'
                      : tab === 'groups'
                        ? 'Состав и статус групп'
                        : 'История редактирования оценок'}
                  </h1>
                  <p>
                    {tab === 'journal'
                      ? 'Выберите предмет слева и вносите оценки по студентам без доступа к административному каталогу.'
                      : tab === 'groups'
                        ? 'Здесь показаны группы, связанные с вашими дисциплинами, и студенты внутри них.'
                        : 'Последние изменения оценок по вашим предметам с датой и автором правки.'}
                  </p>
                </div>
              </div>

              {status ? <div className="status-message status-success">{status}</div> : null}
              {error ? <div className="status-message status-error">{error}</div> : null}

              {loading && !data ? <div className="empty-state">Загрузка кабинета преподавателя...</div> : null}

              {!loading && tab === 'journal' ? (
                selectedSubject ? (
                  <section className="teacher-stage-panel">
                    <div className="panel admin-accent-card">
                      <div className="section-heading">
                        <div className="admin-accent-copy">
                          <strong>{selectedSubject.name}</strong>
                          <p>
                            Группа {selectedSubject.group}. Формула расчёта: {selectedSubject.formula}. Итог обновляется после сохранения строки.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="table-card">
                      <div className="schedule-board-title">Журнал по предмету</div>
                      <div className="table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Студент</th>
                              <th>Модуль / 30</th>
                              <th>Мид / 30</th>
                              <th>Экзамен / 40</th>
                              <th>Итог / 100</th>
                              <th>Комментарий</th>
                              <th>Действие</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedSubject.grades.length ? (
                              selectedSubject.grades.map((grade) => (
                                <tr key={grade.id}>
                                  <td>{grade.studentName}</td>
                                  <td>
                                    <input
                                      className="input teacher-grade-input"
                                      type="number"
                                      min="0"
                                      max="30"
                                      value={drafts[grade.id]?.module ?? ''}
                                      onChange={(event) => setDraft(grade.id, 'module', event.target.value)}
                                    />
                                  </td>
                                  <td>
                                    <input
                                      className="input teacher-grade-input"
                                      type="number"
                                      min="0"
                                      max="30"
                                      value={drafts[grade.id]?.midterm ?? ''}
                                      onChange={(event) => setDraft(grade.id, 'midterm', event.target.value)}
                                    />
                                  </td>
                                  <td>
                                    <input
                                      className="input teacher-grade-input"
                                      type="number"
                                      min="0"
                                      max="40"
                                      value={drafts[grade.id]?.exam ?? ''}
                                      onChange={(event) => setDraft(grade.id, 'exam', event.target.value)}
                                    />
                                  </td>
                                  <td>{grade.finalScore ?? '—'}</td>
                                  <td>
                                    <input
                                      className="input teacher-grade-input teacher-comment-input"
                                      value={drafts[grade.id]?.comment ?? ''}
                                      onChange={(event) => setDraft(grade.id, 'comment', event.target.value)}
                                      placeholder="Комментарий"
                                    />
                                  </td>
                                  <td>
                                    <button
                                      className="button button-primary button-small"
                                      onClick={() => void saveGrade(selectedSubject.id, grade.id, grade.studentId)}
                                      type="button"
                                      disabled={savingId === grade.id}
                                    >
                                      {savingId === grade.id ? 'Сохранение...' : 'Сохранить'}
                                    </button>
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={7}>Для этого предмета ещё нет студентов с оценками.</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </section>
                ) : (
                  <div className="empty-state">Слева выберите предмет, чтобы открыть журнал.</div>
                )
              ) : null}

              {!loading && tab === 'groups' ? (
                <section className="teacher-stage-panel">
                  <div className="teacher-group-grid">
                    {visibleGroups.length ? (
                      visibleGroups.map((group) => (
                        <div className="panel admin-accent-card" key={group.id}>
                          <div className="section-heading">
                            <div className="admin-accent-copy">
                              <strong>{group.name}</strong>
                              <p>{group.students.length} студентов в группе</p>
                            </div>
                          </div>

                          <div className="teacher-group-students">
                            {group.students.length ? (
                              group.students.map((student) => (
                                <div className="teacher-group-student" key={student.id}>
                                  <div>
                                    <strong>{student.fullName}</strong>
                                    <div className="small-muted">
                                      {student.login} · {formatStudyForm(student.studyForm)}
                                    </div>
                                  </div>
                                  <div className="score-chip">{Number(student.gpa ?? 0).toFixed(2)}</div>
                                </div>
                              ))
                            ) : (
                              <div className="empty-state">В этой группе пока нет студентов.</div>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="empty-state">Нет групп, связанных с вашими предметами.</div>
                    )}
                  </div>
                </section>
              ) : null}

              {!loading && tab === 'history' ? (
                <section className="teacher-stage-panel">
                  <div className="table-card">
                    <div className="schedule-board-title">Последние изменения</div>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Когда</th>
                            <th>Студент</th>
                            <th>Предмет</th>
                            <th>Изменил</th>
                            <th>Было</th>
                            <th>Стало</th>
                          </tr>
                        </thead>
                        <tbody>
                          {audits.length ? (
                            audits.map((audit) => (
                              <tr key={audit.id}>
                                <td>{formatDateTime(audit.changedAt)}</td>
                                <td>{audit.student}</td>
                                <td>{audit.subject}</td>
                                <td>{audit.changedBy}</td>
                                <td>
                                  {audit.previousModule ?? '—'} / {audit.previousMidterm ?? '—'} / {audit.previousExam ?? '—'} /{' '}
                                  {audit.previousFinal ?? '—'}
                                </td>
                                <td>
                                  {audit.newModule ?? '—'} / {audit.newMidterm ?? '—'} / {audit.newExam ?? '—'} / {audit.newFinal ?? '—'}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={6}>История изменений пока пуста.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {selectedGroup ? (
                    <div className="panel admin-accent-card">
                      <div className="admin-accent-copy">
                        <strong>Активная группа: {selectedGroup.name}</strong>
                        <p>
                          Сейчас выбран предмет «{selectedSubject?.name ?? '—'}». В группе {selectedGroup.students.length} студентов.
                        </p>
                      </div>
                    </div>
                  ) : null}
                </section>
              ) : null}
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
