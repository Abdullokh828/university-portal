import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import TopNav from '../components/TopNav';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { AdminCatalogResponse, StudyForm } from '../types';

type TabKey = 'faculties' | 'students' | 'teachers' | 'subjects' | 'classrooms' | 'schedule' | 'timeSlots' | 'studyForms';

type FormMap = {
  faculties: { id: string; name: string; code: string };
  students: {
    id: string;
    login: string;
    password: string;
    fullName: string;
    facultyId: string;
    groupId: string;
    studyForm: string;
  };
  teachers: { id: string; login: string; password: string; fullName: string; facultyId: string };
  subjects: { id: string; name: string; groupId: string; teacherId: string; formula: string };
  classrooms: { id: string; name: string; capacity: string; facultyId: string };
  schedule: { id: string; subjectId: string; groupId: string; teacherId: string; classroomId: string; timeSlotId: string; date: string };
  timeSlots: { id: string; name: string; start: string; end: string; sortOrder: string };
  studyForms: { id: string; code: string; label: string };
};

const tabMeta: Array<{ key: TabKey; label: string; icon: string; hint: string }> = [
  { key: 'faculties', label: 'Факультеты', icon: 'Ф', hint: 'Структура университета' },
  { key: 'students', label: 'Студенты', icon: 'С', hint: 'Карточки и форма обучения' },
  { key: 'teachers', label: 'Преподаватели', icon: 'П', hint: 'Состав кафедр и ролей' },
  { key: 'subjects', label: 'Предметы', icon: 'Пр', hint: 'Учебные дисциплины по группам' },
  { key: 'classrooms', label: 'Аудитории', icon: 'А', hint: 'Кабинеты и вместимость' },
  { key: 'schedule', label: 'Расписание', icon: 'Р', hint: 'Пары, даты и привязки' },
  { key: 'timeSlots', label: 'Временные слоты', icon: 'В', hint: 'Сетка учебного дня' },
  { key: 'studyForms', label: 'Форма обучения', icon: 'О', hint: 'Бюджет и контракт' },
];

function createEmptyForms(): FormMap {
  const today = new Date().toISOString().slice(0, 10);

  return {
    faculties: { id: '', name: '', code: '' },
    students: { id: '', login: '', password: '', fullName: '', facultyId: '', groupId: '', studyForm: '' },
    teachers: { id: '', login: '', password: '', fullName: '', facultyId: '' },
    subjects: { id: '', name: '', groupId: '', teacherId: '', formula: '' },
    classrooms: { id: '', name: '', capacity: '', facultyId: '' },
    schedule: { id: '', subjectId: '', groupId: '', teacherId: '', classroomId: '', timeSlotId: '', date: today },
    timeSlots: { id: '', name: '', start: '', end: '', sortOrder: '' },
    studyForms: { id: '', code: '', label: '' },
  };
}

function formatStudyForm(value: StudyForm | string, studyForms: AdminCatalogResponse['studyForms']) {
  if (!value) return 'Не указана';
  const match = studyForms.find((item) => item.code === value);
  if (match) return match.label;
  if (value === 'BUDGET') return 'Бюджет';
  if (value === 'CONTRACT') return 'Контракт';
  return value;
}

function sectionTitle(tab: TabKey) {
  switch (tab) {
    case 'faculties':
      return {
        eyebrow: 'Организационная структура',
        title: 'Факультеты университета',
        description: 'Добавляйте и редактируйте факультеты, чтобы связать с ними группы, аудитории и сотрудников.',
      };
    case 'students':
      return {
        eyebrow: 'Студенческий контур',
        title: 'Студенты и форма обучения',
        description: 'Управление карточками студентов, привязкой к группам и учебному статусу.',
      };
    case 'teachers':
      return {
        eyebrow: 'Академический состав',
        title: 'Преподаватели',
        description: 'Здесь создаются и обновляются учётные записи преподавателей и их привязка к факультетам.',
      };
    case 'subjects':
      return {
        eyebrow: 'Учебный план',
        title: 'Предметы',
        description: 'Создавайте дисциплины и связывайте их с группой, преподавателем и формулой итоговой оценки.',
      };
    case 'classrooms':
      return {
        eyebrow: 'Инфраструктура кампуса',
        title: 'Аудитории',
        description: 'Список помещений для расписания, вместимость и факультетская принадлежность.',
      };
    case 'schedule':
      return {
        eyebrow: 'Учебный ритм',
        title: 'Расписание занятий',
        description: 'Настройка пар по датам, слотам, аудиториям и предметам без перехода в отдельные экраны.',
      };
    case 'timeSlots':
      return {
        eyebrow: 'Сетка времени',
        title: 'Временные слоты',
        description: 'Удобное управление интервалами учебного дня, которые затем используются в расписании.',
      };
    case 'studyForms':
      return {
        eyebrow: 'Правила обучения',
        title: 'Формы обучения',
        description: 'Настройки бюджетной и контрактной формы, отображаемые в карточках студентов.',
      };
    default:
      return {
        eyebrow: 'Панель управления',
        title: 'Административный центр',
        description: 'Единая точка управления академическими данными.',
      };
  }
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export default function AdminDashboard() {
  const { user, token, logout } = useAuth();
  const [tab, setTab] = useState<TabKey>('faculties');
  const [catalog, setCatalog] = useState<AdminCatalogResponse | null>(null);
  const [forms, setForms] = useState<FormMap>(createEmptyForms());
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const faculties = catalog?.faculties ?? [];
  const groups = catalog?.groups ?? [];
  const subjects = catalog?.subjects ?? [];
  const students = catalog?.students ?? [];
  const teachers = catalog?.teachers ?? [];
  const classrooms = catalog?.classrooms ?? [];
  const timeSlots = catalog?.timeSlots ?? [];
  const studyForms = catalog?.studyForms ?? [];
  const schedule = catalog?.schedule ?? [];

  async function loadCatalog(showSuccessMessage = false) {
    if (!token) return false;

    setLoading(true);
    setError('');

    try {
      const response = await apiRequest<AdminCatalogResponse>('/api/admin/catalog', { token });
      setCatalog(response);
      if (showSuccessMessage) {
        setStatus('Данные панели обновлены.');
      }
      return true;
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить административный каталог.');
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function mutate(path: string, method: 'POST' | 'PUT' | 'DELETE', body: unknown, successMessage: string) {
    if (!token) return false;

    setStatus('');
    setError('');

    try {
      await apiRequest(path, {
        method,
        token,
        ...(body === null ? {} : { body: JSON.stringify(body) }),
      });

      const loaded = await loadCatalog();
      if (loaded) setStatus(successMessage);
      return loaded;
    } catch (mutationError) {
      setError(mutationError instanceof Error ? mutationError.message : 'Не удалось сохранить изменения.');
      return false;
    }
  }

  function setField<K extends keyof FormMap>(section: K, field: keyof FormMap[K], value: string) {
    setForms((previous) => ({
      ...previous,
      [section]: {
        ...(previous[section] as Record<string, string>),
        [field as string]: value,
      },
    }) as FormMap);
  }

  function resetForm(section: keyof FormMap) {
    const fresh = createEmptyForms();
    setForms((previous) => ({ ...previous, [section]: fresh[section] }));
  }

  function fillForm<K extends keyof FormMap>(section: K, value: FormMap[K]) {
    setForms((previous) => ({ ...previous, [section]: value }));
    setStatus('Режим редактирования включён. После сохранения данные обновятся в таблице.');
    setError('');
  }

  function handleScheduleSubject(subjectId: string) {
    const subject = subjects.find((item) => String(item.id) === subjectId);
    setForms((previous) => ({
      ...previous,
      schedule: {
        ...previous.schedule,
        subjectId,
        groupId: subject ? String(subject.groupId) : '',
        teacherId: subject ? String(subject.teacherId) : '',
      },
    }));
  }

  useEffect(() => {
    void loadCatalog();
  }, [token]);

  const selectedStudentGroupOptions = useMemo(() => {
    if (!forms.students.facultyId) return groups;
    return groups.filter((group) => String(group.facultyId ?? '') === forms.students.facultyId);
  }, [groups, forms.students.facultyId]);

  const selectedScheduleSubject = useMemo(
    () => subjects.find((subject) => String(subject.id) === forms.schedule.subjectId) ?? null,
    [subjects, forms.schedule.subjectId],
  );

  const summary = useMemo(() => {
    const totalEntities =
      faculties.length + students.length + teachers.length + subjects.length + classrooms.length + timeSlots.length + studyForms.length + schedule.length;
    return {
      totalEntities,
      totalPeople: students.length + teachers.length,
      totalSpaces: classrooms.length,
      totalSchedule: schedule.length,
    };
  }, [faculties.length, students.length, teachers.length, subjects.length, classrooms.length, timeSlots.length, studyForms.length, schedule.length]);

  const activeSection = sectionTitle(tab);
  const roleLabel = 'Администратор системы';
  const navItems = [{ label: 'Панель администратора', active: true, onClick: () => setTab(tab) }];

  async function submitFaculty() {
    const payload = { name: forms.faculties.name.trim(), code: forms.faculties.code.trim() };
    const success = forms.faculties.id
      ? await mutate(`/api/admin/faculties/${forms.faculties.id}`, 'PUT', payload, 'Факультет обновлён.')
      : await mutate('/api/admin/faculties', 'POST', payload, 'Факультет создан.');
    if (success) resetForm('faculties');
  }

  async function submitStudent() {
    const payload = {
      login: forms.students.login.trim(),
      password: forms.students.password.trim(),
      fullName: forms.students.fullName.trim(),
      facultyId: forms.students.facultyId || null,
      groupId: forms.students.groupId || null,
      studyForm: forms.students.studyForm || null,
    };
    const success = forms.students.id
      ? await mutate(`/api/admin/students/${forms.students.id}`, 'PUT', payload, 'Карточка студента обновлена.')
      : await mutate('/api/admin/students', 'POST', payload, 'Студент добавлен в базу.');
    if (success) resetForm('students');
  }

  async function submitTeacher() {
    const payload = {
      login: forms.teachers.login.trim(),
      password: forms.teachers.password.trim(),
      fullName: forms.teachers.fullName.trim(),
      facultyId: forms.teachers.facultyId || null,
    };
    const success = forms.teachers.id
      ? await mutate(`/api/admin/teachers/${forms.teachers.id}`, 'PUT', payload, 'Профиль преподавателя обновлён.')
      : await mutate('/api/admin/teachers', 'POST', payload, 'Преподаватель добавлен.');
    if (success) resetForm('teachers');
  }

  async function submitSubject() {
    const payload = {
      name: forms.subjects.name.trim(),
      groupId: forms.subjects.groupId,
      teacherId: forms.subjects.teacherId,
      formula: forms.subjects.formula.trim(),
    };
    const success = forms.subjects.id
      ? await mutate(`/api/admin/subjects/${forms.subjects.id}`, 'PUT', payload, 'Предмет обновлён.')
      : await mutate('/api/admin/subjects', 'POST', payload, 'Предмет добавлен в каталог.');
    if (success) resetForm('subjects');
  }

  async function submitClassroom() {
    const payload = {
      name: forms.classrooms.name.trim(),
      capacity: Number(forms.classrooms.capacity || 0),
      facultyId: forms.classrooms.facultyId || null,
    };
    const success = forms.classrooms.id
      ? await mutate(`/api/admin/classrooms/${forms.classrooms.id}`, 'PUT', payload, 'Аудитория обновлена.')
      : await mutate('/api/admin/classrooms', 'POST', payload, 'Аудитория создана.');
    if (success) resetForm('classrooms');
  }

  async function submitTimeSlot() {
    const payload = {
      name: forms.timeSlots.name.trim(),
      start: forms.timeSlots.start,
      end: forms.timeSlots.end,
      sortOrder: Number(forms.timeSlots.sortOrder || 0),
    };
    const success = forms.timeSlots.id
      ? await mutate(`/api/admin/time-slots/${forms.timeSlots.id}`, 'PUT', payload, 'Временной слот обновлён.')
      : await mutate('/api/admin/time-slots', 'POST', payload, 'Временной слот создан.');
    if (success) resetForm('timeSlots');
  }

  async function submitStudyForm() {
    const payload = forms.studyForms.id ? { label: forms.studyForms.label.trim() } : { code: forms.studyForms.code, label: forms.studyForms.label.trim() };
    const success = forms.studyForms.id
      ? await mutate(`/api/admin/study-forms/${forms.studyForms.id}`, 'PUT', payload, 'Форма обучения обновлена.')
      : await mutate('/api/admin/study-forms', 'POST', payload, 'Форма обучения добавлена.');
    if (success) resetForm('studyForms');
  }

  async function submitSchedule() {
    const payload = {
      subjectId: forms.schedule.subjectId,
      groupId: forms.schedule.groupId,
      teacherId: forms.schedule.teacherId,
      classroomId: forms.schedule.classroomId || null,
      timeSlotId: forms.schedule.timeSlotId,
      date: forms.schedule.date,
    };
    const success = forms.schedule.id
      ? await mutate(`/api/admin/schedule/${forms.schedule.id}`, 'PUT', payload, 'Запись расписания обновлена.')
      : await mutate('/api/admin/schedule', 'POST', payload, 'Запись расписания создана.');
    if (success) resetForm('schedule');
  }

  async function removeItem(path: string, successMessage: string, resetSection?: keyof FormMap) {
    if (!window.confirm('Удалить эту запись из базы данных?')) return;
    const success = await mutate(path, 'DELETE', null, successMessage);
    if (success && resetSection) resetForm(resetSection);
  }

  function renderFacultiesSection() {
    return (
      <section className="teacher-stage-panel">
        <div className="panel admin-accent-card">
          <div className="section-heading">
            <div className="admin-accent-copy">
              <strong>{forms.faculties.id ? 'Редактирование факультета' : 'Новый факультет'}</strong>
              <p>Заполните название и короткий код. Код можно оставить пустым, если он не используется в системе.</p>
            </div>
          </div>

          <div className="form-grid">
            <label className="stack">
              <span>Название факультета</span>
              <input
                className="input"
                placeholder="Например, Факультет информационных технологий"
                value={forms.faculties.name}
                onChange={(event) => setField('faculties', 'name', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Код</span>
              <input
                className="input"
                placeholder="ФИТ"
                value={forms.faculties.code}
                onChange={(event) => setField('faculties', 'code', event.target.value)}
              />
            </label>
          </div>

          <div className="button-row">
            <button className="button button-primary" onClick={submitFaculty} type="button">
              {forms.faculties.id ? 'Сохранить изменения' : 'Создать факультет'}
            </button>
            <button className="button button-secondary" onClick={() => resetForm('faculties')} type="button">
              Очистить форму
            </button>
          </div>
        </div>

        <div className="table-card">
          <div className="schedule-board-title">Список факультетов</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Название</th>
                  <th>Код</th>
                  <th>Групп</th>
                  <th>Аудиторий</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {faculties.length ? (
                  faculties.map((faculty) => (
                    <tr key={faculty.id}>
                      <td>{faculty.name}</td>
                      <td>{faculty.code || '—'}</td>
                      <td>{groups.filter((group) => group.facultyId === faculty.id).length}</td>
                      <td>{classrooms.filter((room) => room.facultyId === faculty.id).length}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="button button-secondary button-small"
                            onClick={() =>
                              fillForm('faculties', {
                                id: String(faculty.id),
                                name: faculty.name,
                                code: faculty.code ?? '',
                              })
                            }
                            type="button"
                          >
                            Изменить
                          </button>
                          <button
                            className="button button-danger button-small"
                            onClick={() => void removeItem(`/api/admin/faculties/${faculty.id}`, 'Факультет удалён.', 'faculties')}
                            type="button"
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5}>Факультеты пока не добавлены.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  function renderStudentsSection() {
    return (
      <section className="teacher-stage-panel">
        <div className="panel admin-accent-card">
          <div className="section-heading">
            <div className="admin-accent-copy">
              <strong>{forms.students.id ? 'Редактирование студента' : 'Новый студент'}</strong>
              <p>Для новой учётной записи пароль обязателен. При редактировании можно оставить пароль пустым.</p>
            </div>
          </div>

          <div className="form-grid">
            <label className="stack">
              <span>ФИО</span>
              <input
                className="input"
                placeholder="Айжан Садыкова"
                value={forms.students.fullName}
                onChange={(event) => setField('students', 'fullName', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Логин</span>
              <input
                className="input"
                placeholder="student01"
                value={forms.students.login}
                onChange={(event) => setField('students', 'login', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Пароль</span>
              <input
                className="input"
                type="password"
                placeholder={forms.students.id ? 'Оставьте пустым, чтобы не менять' : 'Введите пароль'}
                value={forms.students.password}
                onChange={(event) => setField('students', 'password', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Факультет</span>
              <select
                className="select"
                value={forms.students.facultyId}
                onChange={(event) => setField('students', 'facultyId', event.target.value)}
              >
                <option value="">Не выбран</option>
                {faculties.map((faculty) => (
                  <option key={faculty.id} value={faculty.id}>
                    {faculty.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="stack">
              <span>Группа</span>
              <select
                className="select"
                value={forms.students.groupId}
                onChange={(event) => {
                  const nextGroupId = event.target.value;
                  const nextGroup = groups.find((group) => String(group.id) === nextGroupId);
                  setField('students', 'groupId', nextGroupId);
                  if (nextGroup?.facultyId) {
                    setField('students', 'facultyId', String(nextGroup.facultyId));
                  }
                }}
              >
                <option value="">Не выбрана</option>
                {selectedStudentGroupOptions.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="stack">
              <span>Форма обучения</span>
              <select
                className="select"
                value={forms.students.studyForm}
                onChange={(event) => setField('students', 'studyForm', event.target.value)}
              >
                <option value="">Не указана</option>
                {studyForms.map((studyForm) => (
                  <option key={studyForm.id} value={studyForm.code}>
                    {studyForm.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="button-row">
            <button className="button button-primary" onClick={submitStudent} type="button">
              {forms.students.id ? 'Сохранить студента' : 'Добавить студента'}
            </button>
            <button className="button button-secondary" onClick={() => resetForm('students')} type="button">
              Очистить форму
            </button>
          </div>
        </div>

        <div className="table-card">
          <div className="schedule-board-title">Студенты в базе</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ФИО</th>
                  <th>Логин</th>
                  <th>Группа</th>
                  <th>Факультет</th>
                  <th>Форма</th>
                  <th>Средний балл</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {students.length ? (
                  students.map((student) => (
                    <tr key={student.id}>
                      <td>{student.fullName}</td>
                      <td>{student.login}</td>
                      <td>{student.group ?? '—'}</td>
                      <td>{student.faculty ?? '—'}</td>
                      <td>{formatStudyForm(student.studyForm, studyForms)}</td>
                      <td>{student.gpa.toFixed(2)}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="button button-secondary button-small"
                            onClick={() =>
                              fillForm('students', {
                                id: String(student.id),
                                login: student.login,
                                password: '',
                                fullName: student.fullName,
                                facultyId: student.facultyId ? String(student.facultyId) : '',
                                groupId: student.groupId ? String(student.groupId) : '',
                                studyForm: student.studyForm ?? '',
                              })
                            }
                            type="button"
                          >
                            Изменить
                          </button>
                          <button
                            className="button button-danger button-small"
                            onClick={() => void removeItem(`/api/admin/students/${student.id}`, 'Студент удалён.', 'students')}
                            type="button"
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7}>Студенты пока не добавлены.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  function renderTeachersSection() {
    return (
      <section className="teacher-stage-panel">
        <div className="panel admin-accent-card">
          <div className="section-heading">
            <div className="admin-accent-copy">
              <strong>{forms.teachers.id ? 'Редактирование преподавателя' : 'Новый преподаватель'}</strong>
              <p>Пароль обязателен только при создании. Факультет можно изменить в любой момент.</p>
            </div>
          </div>

          <div className="form-grid">
            <label className="stack">
              <span>ФИО</span>
              <input
                className="input"
                placeholder="Нурлан Абдыкадыров"
                value={forms.teachers.fullName}
                onChange={(event) => setField('teachers', 'fullName', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Логин</span>
              <input
                className="input"
                placeholder="teacher01"
                value={forms.teachers.login}
                onChange={(event) => setField('teachers', 'login', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Пароль</span>
              <input
                className="input"
                type="password"
                placeholder={forms.teachers.id ? 'Оставьте пустым, чтобы не менять' : 'Введите пароль'}
                value={forms.teachers.password}
                onChange={(event) => setField('teachers', 'password', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Факультет</span>
              <select
                className="select"
                value={forms.teachers.facultyId}
                onChange={(event) => setField('teachers', 'facultyId', event.target.value)}
              >
                <option value="">Не выбран</option>
                {faculties.map((faculty) => (
                  <option key={faculty.id} value={faculty.id}>
                    {faculty.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="button-row">
            <button className="button button-primary" onClick={submitTeacher} type="button">
              {forms.teachers.id ? 'Сохранить преподавателя' : 'Добавить преподавателя'}
            </button>
            <button className="button button-secondary" onClick={() => resetForm('teachers')} type="button">
              Очистить форму
            </button>
          </div>
        </div>

        <div className="table-card">
          <div className="schedule-board-title">Преподаватели</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ФИО</th>
                  <th>Логин</th>
                  <th>Факультет</th>
                  <th>Предметов</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {teachers.length ? (
                  teachers.map((teacher) => (
                    <tr key={teacher.id}>
                      <td>{teacher.fullName}</td>
                      <td>{teacher.login}</td>
                      <td>{teacher.faculty ?? '—'}</td>
                      <td>{subjects.filter((subject) => subject.teacherId === teacher.id).length}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="button button-secondary button-small"
                            onClick={() =>
                              fillForm('teachers', {
                                id: String(teacher.id),
                                login: teacher.login,
                                password: '',
                                fullName: teacher.fullName,
                                facultyId: teacher.facultyId ? String(teacher.facultyId) : '',
                              })
                            }
                            type="button"
                          >
                            Изменить
                          </button>
                          <button
                            className="button button-danger button-small"
                            onClick={() => void removeItem(`/api/admin/teachers/${teacher.id}`, 'Преподаватель удалён.', 'teachers')}
                            type="button"
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5}>Преподаватели пока не добавлены.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  function renderSubjectsSection() {
    return (
      <section className="teacher-stage-panel">
        <div className="panel admin-accent-card">
          <div className="section-heading">
            <div className="admin-accent-copy">
              <strong>{forms.subjects.id ? 'Редактирование предмета' : 'Новый предмет'}</strong>
              <p>Укажите название дисциплины, группу и преподавателя. Формулу оценки можно оставить пустой, тогда система подставит стандартный вариант.</p>
            </div>
          </div>

          <div className="form-grid">
            <label className="stack">
              <span>Название предмета</span>
              <input
                className="input"
                placeholder="Базы данных"
                value={forms.subjects.name}
                onChange={(event) => setField('subjects', 'name', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Группа</span>
              <select
                className="select"
                value={forms.subjects.groupId}
                onChange={(event) => setField('subjects', 'groupId', event.target.value)}
              >
                <option value="">Выберите группу</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                    {group.faculty ? ` · ${group.faculty}` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="stack">
              <span>Преподаватель</span>
              <select
                className="select"
                value={forms.subjects.teacherId}
                onChange={(event) => setField('subjects', 'teacherId', event.target.value)}
              >
                <option value="">Выберите преподавателя</option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.fullName}
                    {teacher.faculty ? ` · ${teacher.faculty}` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="stack">
              <span>Формула оценки</span>
              <input
                className="input"
                placeholder="0.3*module + 0.3*midterm + 0.4*exam"
                value={forms.subjects.formula}
                onChange={(event) => setField('subjects', 'formula', event.target.value)}
              />
            </label>
          </div>

          <div className="button-row">
            <button className="button button-primary" onClick={submitSubject} type="button">
              {forms.subjects.id ? 'Сохранить предмет' : 'Добавить предмет'}
            </button>
            <button className="button button-secondary" onClick={() => resetForm('subjects')} type="button">
              Очистить форму
            </button>
          </div>
        </div>

        <div className="table-card">
          <div className="schedule-board-title">Каталог предметов</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Предмет</th>
                  <th>Группа</th>
                  <th>Преподаватель</th>
                  <th>Формула</th>
                  <th>Занятий в расписании</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {subjects.length ? (
                  subjects.map((subject) => (
                    <tr key={subject.id}>
                      <td>{subject.name}</td>
                      <td>{subject.group}</td>
                      <td>{subject.teacher}</td>
                      <td>{subject.formula}</td>
                      <td>{schedule.filter((item) => item.subjectId === subject.id).length}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="button button-secondary button-small"
                            onClick={() =>
                              fillForm('subjects', {
                                id: String(subject.id),
                                name: subject.name,
                                groupId: String(subject.groupId),
                                teacherId: String(subject.teacherId),
                                formula: subject.formula,
                              })
                            }
                            type="button"
                          >
                            Изменить
                          </button>
                          <button
                            className="button button-danger button-small"
                            onClick={() => void removeItem(`/api/admin/subjects/${subject.id}`, 'Предмет удалён.', 'subjects')}
                            type="button"
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6}>Предметы пока не добавлены.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  function renderClassroomsSection() {
    return (
      <section className="teacher-stage-panel">
        <div className="panel admin-accent-card">
          <div className="section-heading">
            <div className="admin-accent-copy">
              <strong>{forms.classrooms.id ? 'Редактирование аудитории' : 'Новая аудитория'}</strong>
              <p>Укажите название кабинета, вместимость и при необходимости привяжите его к факультету.</p>
            </div>
          </div>

          <div className="form-grid">
            <label className="stack">
              <span>Название аудитории</span>
              <input
                className="input"
                placeholder="B-204"
                value={forms.classrooms.name}
                onChange={(event) => setField('classrooms', 'name', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Вместимость</span>
              <input
                className="input"
                type="number"
                min="0"
                placeholder="40"
                value={forms.classrooms.capacity}
                onChange={(event) => setField('classrooms', 'capacity', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Факультет</span>
              <select
                className="select"
                value={forms.classrooms.facultyId}
                onChange={(event) => setField('classrooms', 'facultyId', event.target.value)}
              >
                <option value="">Без привязки</option>
                {faculties.map((faculty) => (
                  <option key={faculty.id} value={faculty.id}>
                    {faculty.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="button-row">
            <button className="button button-primary" onClick={submitClassroom} type="button">
              {forms.classrooms.id ? 'Сохранить аудиторию' : 'Добавить аудиторию'}
            </button>
            <button className="button button-secondary" onClick={() => resetForm('classrooms')} type="button">
              Очистить форму
            </button>
          </div>
        </div>

        <div className="table-card">
          <div className="schedule-board-title">Аудитории</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Название</th>
                  <th>Вместимость</th>
                  <th>Факультет</th>
                  <th>Записей в расписании</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {classrooms.length ? (
                  classrooms.map((classroom) => (
                    <tr key={classroom.id}>
                      <td>{classroom.name}</td>
                      <td>{classroom.capacity}</td>
                      <td>{classroom.faculty ?? '—'}</td>
                      <td>{schedule.filter((item) => item.classroomId === classroom.id).length}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="button button-secondary button-small"
                            onClick={() =>
                              fillForm('classrooms', {
                                id: String(classroom.id),
                                name: classroom.name,
                                capacity: String(classroom.capacity),
                                facultyId: classroom.facultyId ? String(classroom.facultyId) : '',
                              })
                            }
                            type="button"
                          >
                            Изменить
                          </button>
                          <button
                            className="button button-danger button-small"
                            onClick={() => void removeItem(`/api/admin/classrooms/${classroom.id}`, 'Аудитория удалена.', 'classrooms')}
                            type="button"
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5}>Аудитории пока не добавлены.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  function renderTimeSlotsSection() {
    return (
      <section className="teacher-stage-panel">
        <div className="panel admin-accent-card">
          <div className="section-heading">
            <div className="admin-accent-copy">
              <strong>{forms.timeSlots.id ? 'Редактирование временного слота' : 'Новый временной слот'}</strong>
              <p>Слоты задают начало и конец пары. Порядок сортировки помогает красиво выводить их в расписании.</p>
            </div>
          </div>

          <div className="form-grid">
            <label className="stack">
              <span>Название</span>
              <input
                className="input"
                placeholder="1 пара"
                value={forms.timeSlots.name}
                onChange={(event) => setField('timeSlots', 'name', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Порядок</span>
              <input
                className="input"
                type="number"
                min="0"
                value={forms.timeSlots.sortOrder}
                onChange={(event) => setField('timeSlots', 'sortOrder', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Начало</span>
              <input
                className="input"
                type="time"
                value={forms.timeSlots.start}
                onChange={(event) => setField('timeSlots', 'start', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Конец</span>
              <input
                className="input"
                type="time"
                value={forms.timeSlots.end}
                onChange={(event) => setField('timeSlots', 'end', event.target.value)}
              />
            </label>
          </div>

          <div className="button-row">
            <button className="button button-primary" onClick={submitTimeSlot} type="button">
              {forms.timeSlots.id ? 'Сохранить слот' : 'Добавить слот'}
            </button>
            <button className="button button-secondary" onClick={() => resetForm('timeSlots')} type="button">
              Очистить форму
            </button>
          </div>
        </div>

        <div className="table-card">
          <div className="schedule-board-title">Временные слоты</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Название</th>
                  <th>Начало</th>
                  <th>Конец</th>
                  <th>Порядок</th>
                  <th>Использований</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {timeSlots.length ? (
                  timeSlots.map((slot) => (
                    <tr key={slot.id}>
                      <td>{slot.name}</td>
                      <td>{slot.start}</td>
                      <td>{slot.end}</td>
                      <td>{slot.sortOrder}</td>
                      <td>{schedule.filter((item) => item.timeSlotId === slot.id).length}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="button button-secondary button-small"
                            onClick={() =>
                              fillForm('timeSlots', {
                                id: String(slot.id),
                                name: slot.name,
                                start: slot.start,
                                end: slot.end,
                                sortOrder: String(slot.sortOrder),
                              })
                            }
                            type="button"
                          >
                            Изменить
                          </button>
                          <button
                            className="button button-danger button-small"
                            onClick={() => void removeItem(`/api/admin/time-slots/${slot.id}`, 'Временной слот удалён.', 'timeSlots')}
                            type="button"
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6}>Временные слоты пока не добавлены.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  function renderStudyFormsSection() {
    return (
      <section className="teacher-stage-panel">
        <div className="panel admin-accent-card">
          <div className="section-heading">
            <div className="admin-accent-copy">
              <strong>{forms.studyForms.id ? 'Редактирование формы обучения' : 'Новая форма обучения'}</strong>
              <p>Код формы фиксирован. При редактировании можно менять только подпись, которую видят пользователи.</p>
            </div>
          </div>

          <div className="form-grid">
            <label className="stack">
              <span>Код</span>
              <select
                className="select"
                value={forms.studyForms.code}
                onChange={(event) => setField('studyForms', 'code', event.target.value)}
                disabled={Boolean(forms.studyForms.id)}
              >
                <option value="">Выберите код</option>
                <option value="BUDGET">BUDGET · Бюджет</option>
                <option value="CONTRACT">CONTRACT · Контракт</option>
              </select>
            </label>

            <label className="stack">
              <span>Подпись</span>
              <input
                className="input"
                placeholder="Бюджет"
                value={forms.studyForms.label}
                onChange={(event) => setField('studyForms', 'label', event.target.value)}
              />
            </label>
          </div>

          <div className="button-row">
            <button className="button button-primary" onClick={submitStudyForm} type="button">
              {forms.studyForms.id ? 'Сохранить форму' : 'Добавить форму'}
            </button>
            <button className="button button-secondary" onClick={() => resetForm('studyForms')} type="button">
              Очистить форму
            </button>
          </div>
        </div>

        <div className="table-card">
          <div className="schedule-board-title">Формы обучения</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Код</th>
                  <th>Подпись</th>
                  <th>Студентов</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {studyForms.length ? (
                  studyForms.map((studyForm) => (
                    <tr key={studyForm.id}>
                      <td>{studyForm.code}</td>
                      <td>{studyForm.label}</td>
                      <td>{students.filter((student) => student.studyForm === studyForm.code).length}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="button button-secondary button-small"
                            onClick={() =>
                              fillForm('studyForms', {
                                id: String(studyForm.id),
                                code: studyForm.code,
                                label: studyForm.label,
                              })
                            }
                            type="button"
                          >
                            Изменить
                          </button>
                          <button
                            className="button button-danger button-small"
                            onClick={() => void removeItem(`/api/admin/study-forms/${studyForm.id}`, 'Форма обучения удалена.', 'studyForms')}
                            type="button"
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4}>Формы обучения пока не добавлены.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  function renderScheduleSection() {
    return (
      <section className="teacher-stage-panel">
        <div className="panel admin-accent-card">
          <div className="section-heading">
            <div className="admin-accent-copy">
              <strong>{forms.schedule.id ? 'Редактирование пары' : 'Новая запись расписания'}</strong>
              <p>Выберите предмет, и система автоматически подставит связанную группу и преподавателя.</p>
            </div>
          </div>

          <div className="form-grid">
            <label className="stack">
              <span>Предмет</span>
              <select className="select" value={forms.schedule.subjectId} onChange={(event) => handleScheduleSubject(event.target.value)}>
                <option value="">Выберите предмет</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name} · {subject.group}
                  </option>
                ))}
              </select>
            </label>

            <label className="stack">
              <span>Дата</span>
              <input
                className="input"
                type="date"
                value={forms.schedule.date}
                onChange={(event) => setField('schedule', 'date', event.target.value)}
              />
            </label>

            <label className="stack">
              <span>Временной слот</span>
              <select
                className="select"
                value={forms.schedule.timeSlotId}
                onChange={(event) => setField('schedule', 'timeSlotId', event.target.value)}
              >
                <option value="">Выберите слот</option>
                {timeSlots.map((slot) => (
                  <option key={slot.id} value={slot.id}>
                    {slot.name} · {slot.start}-{slot.end}
                  </option>
                ))}
              </select>
            </label>

            <label className="stack">
              <span>Аудитория</span>
              <select
                className="select"
                value={forms.schedule.classroomId}
                onChange={(event) => setField('schedule', 'classroomId', event.target.value)}
              >
                <option value="">Не выбрана</option>
                {classrooms.map((classroom) => (
                  <option key={classroom.id} value={classroom.id}>
                    {classroom.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="stack">
              <span>Группа</span>
              <select className="select" value={forms.schedule.groupId} disabled>
                <option value="">{selectedScheduleSubject?.group ?? 'Будет выбрана по предмету'}</option>
              </select>
            </label>

            <label className="stack">
              <span>Преподаватель</span>
              <select className="select" value={forms.schedule.teacherId} disabled>
                <option value="">{selectedScheduleSubject?.teacher ?? 'Будет выбран по предмету'}</option>
              </select>
            </label>
          </div>

          <div className="admin-form-note">
            {selectedScheduleSubject
              ? `Выбран предмет «${selectedScheduleSubject.name}», группа ${selectedScheduleSubject.group}, преподаватель ${selectedScheduleSubject.teacher}.`
              : 'Сначала выберите предмет, чтобы автоматически привязать группу и преподавателя.'}
          </div>

          <div className="button-row">
            <button className="button button-primary" onClick={submitSchedule} type="button">
              {forms.schedule.id ? 'Сохранить запись' : 'Добавить в расписание'}
            </button>
            <button className="button button-secondary" onClick={() => resetForm('schedule')} type="button">
              Очистить форму
            </button>
          </div>
        </div>

        <div className="table-card">
          <div className="schedule-board-title">Текущее расписание</div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Время</th>
                  <th>Предмет</th>
                  <th>Группа</th>
                  <th>Преподаватель</th>
                  <th>Аудитория</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {schedule.length ? (
                  schedule.map((item) => (
                    <tr key={item.id}>
                      <td>{formatDate(item.date)}</td>
                      <td>
                        {item.timeSlot ??
                          new Date(item.startTime).toLocaleTimeString('ru-RU', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                      </td>
                      <td>{item.subject}</td>
                      <td>{item.group}</td>
                      <td>{item.teacher}</td>
                      <td>{item.classroom ?? item.room}</td>
                      <td>
                        <div className="table-actions">
                          <button
                            className="button button-secondary button-small"
                            onClick={() =>
                              fillForm('schedule', {
                                id: String(item.id),
                                subjectId: String(item.subjectId),
                                groupId: String(item.groupId),
                                teacherId: String(item.teacherId),
                                classroomId: item.classroomId ? String(item.classroomId) : '',
                                timeSlotId: item.timeSlotId ? String(item.timeSlotId) : '',
                                date: item.date,
                              })
                            }
                            type="button"
                          >
                            Изменить
                          </button>
                          <button
                            className="button button-danger button-small"
                            onClick={() => void removeItem(`/api/admin/schedule/${item.id}`, 'Запись расписания удалена.', 'schedule')}
                            type="button"
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7}>Расписание пока не заполнено.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  function renderContent() {
    switch (tab) {
      case 'faculties':
        return renderFacultiesSection();
      case 'students':
        return renderStudentsSection();
      case 'teachers':
        return renderTeachersSection();
      case 'subjects':
        return renderSubjectsSection();
      case 'classrooms':
        return renderClassroomsSection();
      case 'schedule':
        return renderScheduleSection();
      case 'timeSlots':
        return renderTimeSlotsSection();
      case 'studyForms':
        return renderStudyFormsSection();
      default:
        return null;
    }
  }

  return (
    <div className="page-shell page-shell-fluid">
      <div className="page-container page-container-fluid stack admin-panel-page">
        <TopNav items={navItems} />

        <section className="admin-command-bar">
          <div className="admin-command-profile">
            <div className="admin-command-avatar">{(user?.fullName ?? 'A').slice(0, 1)}</div>
            <div className="admin-command-copy">
              <span className="admin-command-kicker">Центр администрирования</span>
              <strong>{user?.fullName ?? 'Администратор'}</strong>
              <p>
                {roleLabel}. Здесь можно управлять факультетами, студентами, преподавателями, предметами, аудиториями,
                временными слотами и расписанием в одной аккуратной панели.
              </p>
            </div>
          </div>

          <div className="admin-command-metrics">
            <div className="admin-command-metric">
              <span>Всего записей</span>
              <strong>{summary.totalEntities}</strong>
            </div>
            <div className="admin-command-metric">
              <span>Людей в системе</span>
              <strong>{summary.totalPeople}</strong>
            </div>
            <div className="admin-command-metric">
              <span>Аудиторий</span>
              <strong>{summary.totalSpaces}</strong>
            </div>
            <div className="admin-command-metric">
              <span>Позиции расписания</span>
              <strong>{summary.totalSchedule}</strong>
            </div>
          </div>

          <div className="admin-command-actions">
            <button className="button button-secondary" onClick={() => void loadCatalog(true)} type="button">
              {loading ? 'Обновление...' : 'Обновить данные'}
            </button>
            {user?.role !== 'ADMIN' ? (
              <Link className="button button-secondary" to="/schedule">
                Открыть расписание
              </Link>
            ) : null}
            <button className="button button-danger" onClick={logout} type="button">
              Выйти
            </button>
          </div>
        </section>

        <div className="schedule-layout schedule-layout-teacher admin-panel-layout">
          <aside className="schedule-sidebar-left">
            <div className="schedule-profile-card">
              <div className="schedule-avatar">{(user?.fullName ?? 'A').slice(0, 1)}</div>
              <div>
                <strong>{roleLabel}</strong>
                <div className="schedule-profile-role">Доступ ко всем ключевым академическим справочникам</div>
              </div>
            </div>

            <div className="schedule-side-card">
              <div className="schedule-side-header">Краткая сводка</div>
              <div className="schedule-side-body">
                <div className="schedule-side-row">
                  <span>Факультеты</span>
                  <strong>{faculties.length}</strong>
                </div>
                <div className="schedule-side-row">
                  <span>Студенты</span>
                  <strong>{students.length}</strong>
                </div>
                <div className="schedule-side-row">
                  <span>Преподаватели</span>
                  <strong>{teachers.length}</strong>
                </div>
                <div className="schedule-side-row">
                  <span>Предметы</span>
                  <strong>{subjects.length}</strong>
                </div>
                <div className="schedule-side-row">
                  <span>Аудитории</span>
                  <strong>{classrooms.length}</strong>
                </div>
                <div className="schedule-side-row">
                  <span>Слоты</span>
                  <strong>{timeSlots.length}</strong>
                </div>
                <div className="schedule-side-row">
                  <span>Расписание</span>
                  <strong>{schedule.length}</strong>
                </div>
              </div>
            </div>

            <div className="schedule-side-card admin-accent-card">
              <div className="schedule-side-header">Центр управления</div>
              <div className="schedule-side-body admin-accent-copy">
                <strong>Все рабочие разделы собраны слева и сверху</strong>
                <p>
                  Большие кнопки убраны из боковой колонны. Теперь главные действия находятся в верхнем управляющем блоке,
                  а разделы доступны как аккуратное меню.
                </p>
              </div>
            </div>

            <div className="schedule-apps-card">
              <div className="schedule-apps-header">Разделы панели</div>
              <div className="schedule-apps-list">
                {tabMeta.map((item) => (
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
                  <div className="badge">{activeSection.eyebrow}</div>
                  <h1>{activeSection.title}</h1>
                  <p>{activeSection.description}</p>
                </div>
              </div>

              {status ? <div className="status-message status-success">{status}</div> : null}
              {error ? <div className="status-message status-error">{error}</div> : null}

              {loading && !catalog ? <div className="empty-state">Загрузка административной панели...</div> : renderContent()}
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
