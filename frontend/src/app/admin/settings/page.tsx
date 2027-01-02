'use client';
import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { Settings, CustomLessonInfo } from '@/types';
import { WEEKS_LIST, getTimetableScheduleForWeek, getLessonsForDateAndSession, getLessonsByDate, SUBJECT_CATALOG } from '@/data/schedule';
import styles from './settings.module.css';

interface LessonModalState {
  dayKey: string;
  dayLabel: string;
  dateStr: string;
  session: 'morning' | 'afternoon' | 'evening';
  wasActive: boolean;
  hasTimetableLesson: boolean;
}

const SESSION_VI: Record<'morning' | 'afternoon' | 'evening', string> = {
  morning: 'Sáng',
  afternoon: 'Chiều',
  evening: 'Tối',
};

const UNIQUE_ROOMS = Array.from(new Set(SUBJECT_CATALOG.map((s) => s.room).concat(['702A1', '801A1', '802A1', '803A1', '807A1', 'Ngoài trời'])));
const UNIQUE_TEACHERS = Array.from(new Set(SUBJECT_CATALOG.map((s) => s.teacher)));

const DAYS = [
  { key: '1', label: 'Thứ 2', offset: 0 },
  { key: '2', label: 'Thứ 3', offset: 1 },
  { key: '3', label: 'Thứ 4', offset: 2 },
  { key: '4', label: 'Thứ 5', offset: 3 },
  { key: '5', label: 'Thứ 6', offset: 4 },
  { key: '6', label: 'Thứ 7', offset: 5 },
  { key: '0', label: 'Chủ Nhật', offset: 6 },
];

function addDaysToDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

const DEFAULT_SCHEDULE: Record<string, string[]> = {
  '1': ['morning'],
  '2': ['morning', 'afternoon'],
  '3': ['morning', 'afternoon'],
  '4': ['morning'],
  '5': ['morning', 'afternoon'],
  '6': [],
  '0': [],
};

function getCurrentOrUpcomingWeek(): string {
  const today = new Date().toLocaleDateString('en-CA');
  const found = WEEKS_LIST.find((w) => today >= w.from && today <= w.to);
  if (found) return found.from;
  if (today < WEEKS_LIST[0].from) return WEEKS_LIST[0].from;
  return WEEKS_LIST[WEEKS_LIST.length - 1].from;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState<Partial<Settings>>({});
  const [selectedWeek, setSelectedWeek] = useState<string>(getCurrentOrUpcomingWeek);
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Modal State for make-up / rescheduled lesson info
  const [lessonModal, setLessonModal] = useState<LessonModalState | null>(null);
  const [lessonSubject, setLessonSubject] = useState('');
  const [lessonRoom, setLessonRoom] = useState('');
  const [lessonTeacher, setLessonTeacher] = useState('');
  const [lessonPeriods, setLessonPeriods] = useState('');
  const [lessonType, setLessonType] = useState<'makeup' | 'swap' | 'other'>('makeup');
  const [lessonRefDate, setLessonRefDate] = useState('');
  const [lessonNote, setLessonNote] = useState('');
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    api.get<Settings>('/settings').then((r) => {
      setSettings(r.data);
      setForm(r.data);
    });
  }, []);

  const clearAllAttendance = async () => {
    if (!window.confirm('⚠️ Bạn có chắc chắn muốn xóa TOÀN BỘ dữ liệu điểm danh đã test không?\n\nDanh sách 29 sinh viên và cài đặt trường/thời khóa biểu vẫn được giữ nguyên 100%.')) {
      return;
    }
    setClearing(true);
    setMessage(null);
    try {
      const res = await api.delete('/admin/attendance/clear-all');
      setMessage({ text: res.data?.message || 'Đã xóa sạch dữ liệu điểm danh test thành công!', type: 'success' });
    } catch {
      setMessage({ text: 'Lỗi khi xóa dữ liệu. Vui lòng thử lại!', type: 'error' });
    } finally {
      setClearing(false);
    }
  };

  const clearMyDevice = () => {
    localStorage.removeItem('cqp22_device_id');
    localStorage.removeItem('cqp22_student');
    alert('✅ Đã xóa bộ nhớ thiết bị của bạn trên trình duyệt! Bây giờ máy bạn giống như một sinh viên mới mở app lần đầu.');
  };

  const getMyLocation = () => {
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          schoolLat: parseFloat(pos.coords.latitude.toFixed(6)),
          schoolLng: parseFloat(pos.coords.longitude.toFixed(6)),
        }));
        setGpsLoading(false);
        setMessage({ text: 'Đã cập nhật tọa độ GPS vị trí hiện tại của bạn!', type: 'success' });
      },
      () => {
        alert('Không lấy được GPS. Hãy bật định vị trình duyệt hoặc nhập thủ công!');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true },
    );
  };

  const save = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const token = localStorage.getItem('admin_token');
      if (!token) {
        setMessage({ text: 'Chưa đăng nhập quyền quản trị! Vui lòng đăng nhập lại.', type: 'error' });
        return;
      }
      const payload = {
        ...form,
        radiusMeters: Math.max(0, Math.min(200, Number(form.radiusMeters ?? 100))),
        startDate: form.startDate || '2026-09-15',
        eveningStart: form.eveningStart || '18:00',
        eveningOnTimeEnd: form.eveningOnTimeEnd || '18:15',
        eveningLateEnd: form.eveningLateEnd || '18:45',
      };
      const res = await api.patch<Settings>('/settings', payload);
      if (res.data) {
        setSettings(res.data);
        setForm(res.data);
      }
      setMessage({ text: 'Đã lưu cấu hình hệ thống thành công!', type: 'success' });
      setTimeout(() => setMessage(null), 4000);
    } catch (err: any) {
      const errText =
        err?.response?.data?.message ||
        (err?.response?.status === 401 ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!' : 'Lỗi khi lưu cài đặt. Vui lòng thử lại!');
      setMessage({ text: errText, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const update = (field: keyof Settings, value: string | number) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  // Lịch học đang được hiển thị và chỉnh sửa:
  // - Nếu chọn tuần cụ thể: MẶC ĐỊNH 100% THEO THỜI KHÓA BIỂU CỦA TUẦN ĐÓ.
  //   Tuyệt đối KHÔNG tự ý lấy lịch mặc định để chèn thêm các ca "Bổ sung".
  //   Chỉ ca nào trong TKB có tiết thì mới là Học, các ca còn lại là Nghỉ.
  const activeSchedule: Record<string, string[]> = useMemo(() => {
    if (selectedWeek === 'default') {
      return form.schedule || settings?.schedule || DEFAULT_SCHEDULE;
    }
    // 1. Ưu tiên: Lịch riêng tuần này nếu Admin đã chỉnh sửa
    if (form.weeklySchedules?.[selectedWeek]) {
      return form.weeklySchedules[selectedWeek];
    }
    // 2. Mặc định tự động: Lấy đúng 100% Thời khóa biểu CQP22 của tuần
    const timetable = getTimetableScheduleForWeek(selectedWeek);
    if (timetable) {
      return timetable;
    }
    // 3. Nếu tuần ngoài danh mục TKB: Mặc định là nghỉ tất cả
    return { '0': [], '1': [], '2': [], '3': [], '4': [], '5': [], '6': [] };
  }, [selectedWeek, form.weeklySchedules, form.schedule, settings?.schedule]);

  const isCustomizedWeek = selectedWeek !== 'default' && !!form.weeklySchedules?.[selectedWeek];

  const toggleSchedule = (dayKey: string, session: 'morning' | 'afternoon' | 'evening') => {
    const currentSessions = activeSchedule[dayKey] || [];
    const hasSession = currentSessions.includes(session);
    const updatedSessions = hasSession
      ? currentSessions.filter((s) => s !== session)
      : [...currentSessions, session];

    if (selectedWeek === 'default') {
      setForm((prev) => ({
        ...prev,
        schedule: {
          ...(prev.schedule || DEFAULT_SCHEDULE),
          [dayKey]: updatedSessions,
        },
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        weeklySchedules: {
          ...(prev.weeklySchedules || {}),
          [selectedWeek]: {
            ...activeSchedule,
            [dayKey]: updatedSessions,
          },
        },
      }));
    }
  };

  const setPresetSchedule = (type: 'timetable' | 'cqp22' | 'all' | 'none') => {
    if (type === 'timetable') {
      if (selectedWeek !== 'default') {
        resetCurrentWeekSchedule();
      } else {
        setForm((prev) => ({ ...prev, schedule: DEFAULT_SCHEDULE }));
        setMessage({ text: 'Đã đặt lại lịch mặc định theo khung chuẩn!', type: 'success' });
        setTimeout(() => setMessage(null), 3000);
      }
      return;
    }

    let newSched: Record<string, string[]> = {};
    if (type === 'cqp22') {
      newSched = {
        '1': ['morning'],
        '2': ['morning', 'afternoon'],
        '3': ['morning', 'afternoon'],
        '4': ['morning'],
        '5': ['morning', 'afternoon'],
        '6': [],
        '0': [],
      };
    } else if (type === 'all') {
      newSched = {
        '1': ['morning', 'afternoon', 'evening'],
        '2': ['morning', 'afternoon', 'evening'],
        '3': ['morning', 'afternoon', 'evening'],
        '4': ['morning', 'afternoon', 'evening'],
        '5': ['morning', 'afternoon', 'evening'],
        '6': ['morning', 'afternoon', 'evening'],
        '0': ['morning', 'afternoon', 'evening'],
      };
    } else {
      newSched = { '1': [], '2': [], '3': [], '4': [], '5': [], '6': [], '0': [] };
    }

    if (selectedWeek === 'default') {
      setForm((prev) => ({ ...prev, schedule: newSched }));
    } else {
      setForm((prev) => ({
        ...prev,
        weeklySchedules: {
          ...(prev.weeklySchedules || {}),
          [selectedWeek]: newSched,
        },
      }));
    }
  };

  const resetCurrentWeekSchedule = () => {
    if (selectedWeek === 'default') return;
    const weekDates = new Set(DAYS.map((d) => addDaysToDate(selectedWeek, d.offset)));
    setForm((prev) => {
      const nextWeekly = { ...(prev.weeklySchedules || {}) };
      delete nextWeekly[selectedWeek];
      const nextCustom = { ...(prev.customLessons || {}) };
      Object.keys(nextCustom).forEach((k) => {
        const dStr = k.split('_')[0];
        if (weekDates.has(dStr)) delete nextCustom[k];
      });
      return {
        ...prev,
        weeklySchedules: nextWeekly,
        customLessons: nextCustom,
      };
    });
    setMessage({ text: 'Đã đặt lại tuần này về chuẩn Thời khóa biểu gốc!', type: 'success' });
    setTimeout(() => setMessage(null), 3000);
  };

  const resetAllWeeksToTimetable = () => {
    if (!window.confirm('Bạn có chắc muốn xóa mọi tùy chỉnh và đưa TOÀN BỘ các tuần về chuẩn 100% Thời khóa biểu gốc không?')) {
      return;
    }
    setForm((prev) => ({
      ...prev,
      weeklySchedules: {},
      customLessons: {},
    }));
    setMessage({ text: 'Đã khôi phục toàn bộ các tuần về chuẩn Thời khóa biểu gốc!', type: 'success' });
    setTimeout(() => setMessage(null), 3000);
  };

  const formatVNDate = (iso: string) => {
    const parts = iso.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
  };

  const openLessonModal = (
    dayKey: string,
    dayLabel: string,
    dateStr: string,
    session: 'morning' | 'afternoon' | 'evening',
    wasActive: boolean,
    hasTimetableLesson: boolean,
  ) => {
    const key = `${dateStr}_${session}`;
    const existing = form.customLessons?.[key];
    const tkbLessons = getLessonsForDateAndSession(dateStr, session);
    const initialNote = existing?.note ?? (hasTimetableLesson ? '' : 'Học bù');

    setLessonSubject(existing?.subject || tkbLessons[0]?.subject || '');
    setLessonRoom(existing?.room || tkbLessons[0]?.room || '');
    setLessonTeacher(existing?.teacher || tkbLessons[0]?.teacher || '');
    setLessonPeriods(existing?.periods || tkbLessons[0]?.periods || '');
    setLessonNote(initialNote);
    setLessonRefDate('');
    if (initialNote.toLowerCase().includes('đổi lịch')) {
      setLessonType('swap');
    } else if (initialNote.toLowerCase().includes('học bù') || !hasTimetableLesson) {
      setLessonType('makeup');
    } else {
      setLessonType('other');
    }
    setModalError(null);
    setLessonModal({ dayKey, dayLabel, dateStr, session, wasActive, hasTimetableLesson });
  };

  const handleCellClick = (
    dayKey: string,
    dayLabel: string,
    dayDate: string | null,
    session: 'morning' | 'afternoon' | 'evening',
    active: boolean,
    hasTimetableLesson: boolean,
  ) => {
    if (selectedWeek === 'default' || !dayDate) {
      toggleSchedule(dayKey, session);
      return;
    }
    const customLesson = form.customLessons?.[`${dayDate}_${session}`];
    if (!active && !hasTimetableLesson && !customLesson) {
      // Bật buổi nghỉ thành Học -> mở form điền Tên môn, Hình thức (Học bù/Đổi lịch), Phòng học
      openLessonModal(dayKey, dayLabel, dayDate, session, false, false);
      return;
    }
    toggleSchedule(dayKey, session);
  };

  const persistFormUpdate = async (
    nextWeeklySchedules: Record<string, Record<string, string[]>>,
    nextCustomLessons: Record<string, CustomLessonInfo>,
    successMsg: string,
  ) => {
    const nextForm: Partial<Settings> = {
      ...form,
      weeklySchedules: nextWeeklySchedules,
      customLessons: nextCustomLessons,
    };
    setForm(nextForm);

    const token = localStorage.getItem('admin_token');
    if (!token) {
      setMessage({ text: successMsg + ' (Nhớ nhấn "Lưu tất cả cài đặt" để lưu vào máy chủ)', type: 'success' });
      setTimeout(() => setMessage(null), 4000);
      return;
    }

    setModalSaving(true);
    try {
      const payload = {
        ...nextForm,
        radiusMeters: Math.max(0, Math.min(200, Number(nextForm.radiusMeters ?? 100))),
        startDate: nextForm.startDate || '2026-09-15',
        eveningStart: nextForm.eveningStart || '18:00',
        eveningOnTimeEnd: nextForm.eveningOnTimeEnd || '18:15',
        eveningLateEnd: nextForm.eveningLateEnd || '18:45',
      };
      const res = await api.patch<Settings>('/settings', payload);
      if (res.data) {
        setSettings(res.data);
        setForm(res.data);
      }
      setMessage({ text: successMsg, type: 'success' });
      setTimeout(() => setMessage(null), 4000);
    } catch {
      setMessage({ text: 'Đã cập nhật tạm thời, hãy nhấn "Lưu tất cả cài đặt" để đồng bộ!', type: 'error' });
    } finally {
      setModalSaving(false);
    }
  };

  const handleSaveLessonModal = async () => {
    if (!lessonModal) return;
    if (!lessonSubject.trim()) {
      setModalError('Vui lòng nhập hoặc chọn Tên môn học!');
      return;
    }

    const { dayKey, dateStr, session } = lessonModal;
    const key = `${dateStr}_${session}`;

    const currentSessions = activeSchedule[dayKey] || [];
    const updatedSessions = currentSessions.includes(session)
      ? currentSessions
      : [...currentSessions, session];

    const nextWeeklySchedules = {
      ...(form.weeklySchedules || {}),
      [selectedWeek]: {
        ...activeSchedule,
        [dayKey]: updatedSessions,
      },
    };

    const lessonData: CustomLessonInfo = {
      subject: lessonSubject.trim(),
      ...(lessonRoom.trim() ? { room: lessonRoom.trim() } : {}),
      ...(lessonTeacher.trim() ? { teacher: lessonTeacher.trim() } : {}),
      ...(lessonPeriods.trim() ? { periods: lessonPeriods.trim() } : {}),
      ...(lessonNote.trim() ? { note: lessonNote.trim() } : {}),
    };

    const nextCustomLessons = {
      ...(form.customLessons || {}),
      [key]: lessonData,
    };

    setLessonModal(null);
    await persistFormUpdate(
      nextWeeklySchedules,
      nextCustomLessons,
      `Đã lưu buổi học "${lessonData.subject}" (${formatVNDate(dateStr)})!`,
    );
  };

  const handleTurnOffFromModal = async () => {
    if (!lessonModal) return;
    const { dayKey, dateStr, session } = lessonModal;
    const currentSessions = activeSchedule[dayKey] || [];
    const updatedSessions = currentSessions.filter((s) => s !== session);

    const nextWeeklySchedules = {
      ...(form.weeklySchedules || {}),
      [selectedWeek]: {
        ...activeSchedule,
        [dayKey]: updatedSessions,
      },
    };

    setLessonModal(null);
    await persistFormUpdate(
      nextWeeklySchedules,
      form.customLessons || {},
      `Đã chuyển ca ${SESSION_VI[session]} ngày ${formatVNDate(dateStr)} sang Nghỉ!`,
    );
  };

  const handleResetSlotToTimetable = async () => {
    if (!lessonModal) return;
    const { dateStr, session } = lessonModal;
    const nextCustom = { ...(form.customLessons || {}) };
    delete nextCustom[`${dateStr}_${session}`];
    setLessonModal(null);
    await persistFormUpdate(
      form.weeklySchedules || {},
      nextCustom,
      `Đã khôi phục thông tin ca ${SESSION_VI[session]} ngày ${formatVNDate(dateStr)} theo TKB gốc!`,
    );
  };

  const applySubjectPreset = (subjectName: string) => {
    setLessonSubject(subjectName);
    setModalError(null);
    const found = SUBJECT_CATALOG.find((s) => s.subject === subjectName);
    if (found) {
      setLessonTeacher(found.teacher);
      if (!lessonRoom.trim()) setLessonRoom(found.room);
      if (!lessonPeriods.trim()) setLessonPeriods(found.periods);
    }
  };

  const handleLessonTypeChange = (type: 'makeup' | 'swap' | 'other') => {
    setLessonType(type);
    if (type === 'makeup') {
      setLessonNote(lessonRefDate ? `Học bù ngày ${formatVNDate(lessonRefDate)}` : 'Học bù');
    } else if (type === 'swap') {
      setLessonNote(lessonRefDate ? `Đổi lịch với ngày ${formatVNDate(lessonRefDate)}` : 'Đổi lịch');
    } else {
      setLessonNote('');
    }
  };

  const handleRefDateChange = (isoDate: string) => {
    setLessonRefDate(isoDate);
    if (!isoDate) return;
    const vn = formatVNDate(isoDate);
    if (lessonType === 'swap') {
      setLessonNote(`Đổi lịch với ngày ${vn}`);
    } else if (lessonType === 'makeup') {
      setLessonNote(`Học bù ngày ${vn}`);
    }
    const refLessons = getLessonsByDate(isoDate);
    if (refLessons.length > 0 && !lessonSubject.trim()) {
      const picked = refLessons[0];
      setLessonSubject(picked.subject);
      setLessonTeacher(picked.teacher);
      setLessonRoom(picked.room);
      setLessonPeriods(picked.periods);
    }
  };

  const copyCredentials = () => {
    navigator.clipboard.writeText('ADMIN_USERNAME=giaovien\nADMIN_PASSWORD=admincqp22');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Helper calculating duration string
  const getWindowSummary = (start?: string, ontime?: string, late?: string) => {
    if (!start || !ontime || !late) return '';
    return `Đúng giờ: ${start} → ${ontime} • Muộn: ${ontime} → ${late}`;
  };

  const radiusFormatted = useMemo(() => {
    const r = form.radiusMeters !== undefined ? form.radiusMeters : 100;
    return `${r} m`;
  }, [form.radiusMeters]);

  if (!settings) {
    return (
      <div className={styles.page}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 40 }}>
          <div className="spinner" /> Đang tải dữ liệu cấu hình hệ thống...
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.pageHeader}>
        <div className={styles.titleArea}>
          <h1 className={styles.pageTitle}>Cài đặt hệ thống</h1>
          <p className={styles.pageSubtitle}>Cấu hình định vị GPS, thời gian điểm danh & thời khóa biểu</p>
        </div>
      </div>

      {/* Top 2-Column Grid */}
      <div className={styles.topGrid}>
        {/* Card 1: GPS Location & Geofence */}
        <div className={styles.sectionCard}>
          <div className={styles.cardHeader}>
            <h2 className={styles.sectionTitle}>Vị trí & Bán kính GPS</h2>
            <span className={styles.badgePill}>Geofence</span>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.field}>
              <label className={styles.label}>Vĩ độ (Latitude)</label>
              <input
                className="input"
                type="number"
                step="0.000001"
                value={form.schoolLat || ''}
                onChange={(e) => update('schoolLat', parseFloat(e.target.value))}
                id="settings-school-lat"
                placeholder="20.868382"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Kinh độ (Longitude)</label>
              <input
                className="input"
                type="number"
                step="0.000001"
                value={form.schoolLng || ''}
                onChange={(e) => update('schoolLng', parseFloat(e.target.value))}
                id="settings-school-lng"
                placeholder="105.857279"
              />
            </div>
          </div>

          <div className={styles.gpsActions}>
            <button
              type="button"
              className={styles.gpsBtn}
              onClick={getMyLocation}
              disabled={gpsLoading}
              id="settings-get-location"
            >
              {gpsLoading ? (
                <>
                  <div className="spinner" /> Đang dò sóng GPS...
                </>
              ) : (
                'Lấy vị trí hiện tại của tôi'
              )}
            </button>

            {form.schoolLat && form.schoolLng && (
              <a
                href={`https://www.google.com/maps?q=${form.schoolLat},${form.schoolLng}`}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.mapLink}
              >
                Xem trên Google Maps
              </a>
            )}
          </div>

          {/* Radius Slider & Box */}
          <div className={styles.radiusBox}>
            <div className={styles.radiusHeader}>
              <span className={styles.label}>Bán kính cho phép điểm danh (0 – 200 m)</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="number"
                  min={0}
                  max={200}
                  step={5}
                  value={form.radiusMeters !== undefined ? form.radiusMeters : 100}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(200, parseInt(e.target.value) || 0));
                    update('radiusMeters', val);
                  }}
                  className="input"
                  style={{ width: 80, padding: '4px 8px', textAlign: 'center', fontWeight: 700 }}
                  id="settings-radius-input"
                />
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={200}
              step={5}
              value={form.radiusMeters !== undefined ? form.radiusMeters : 100}
              onChange={(e) => update('radiusMeters', parseInt(e.target.value) || 0)}
              className={styles.rangeSlider}
              id="settings-radius-range"
            />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
              <span>0 m</span>
              <span>50 m (Trong lớp)</span>
              <span>100 m (Khuôn viên)</span>
              <span>200 m (Tối đa)</span>
            </div>
          </div>
        </div>

        {/* Card 2: Check-in Time Windows */}
        <div className={styles.sectionCard}>
          <div className={styles.cardHeader}>
            <h2 className={styles.sectionTitle}>Khung giờ điểm danh</h2>
          </div>

          {/* Morning Window */}
          <div className={styles.timeSessionBox}>
            <div className={styles.timeSessionHeader}>
              <span>Ca Sáng</span>
              <span className={styles.timePillBadge}>
                {getWindowSummary(form.morningStart, form.morningOnTimeEnd, form.morningLateEnd)}
              </span>
            </div>

            <div className={styles.timeFieldGrid}>
              <div className={styles.timeInputWrap}>
                <label className={styles.timeInputLabel}>Bắt đầu</label>
                <input
                  className="input"
                  type="time"
                  value={form.morningStart || '07:30'}
                  onChange={(e) => update('morningStart', e.target.value)}
                  id="settings-morning-start"
                />
              </div>
              <div className={styles.timeInputWrap}>
                <label className={styles.timeInputLabel}>Đúng giờ đến</label>
                <input
                  className="input"
                  type="time"
                  value={form.morningOnTimeEnd || '07:45'}
                  onChange={(e) => update('morningOnTimeEnd', e.target.value)}
                  id="settings-morning-ontime"
                />
              </div>
              <div className={styles.timeInputWrap}>
                <label className={styles.timeInputLabel}>Đóng cổng</label>
                <input
                  className="input"
                  type="time"
                  value={form.morningLateEnd || '08:15'}
                  onChange={(e) => update('morningLateEnd', e.target.value)}
                  id="settings-morning-late"
                />
              </div>
            </div>
          </div>

          {/* Afternoon Window */}
          <div className={styles.timeSessionBox}>
            <div className={styles.timeSessionHeader}>
              <span>Ca Chiều</span>
              <span className={styles.timePillBadge}>
                {getWindowSummary(form.afternoonStart, form.afternoonOnTimeEnd, form.afternoonLateEnd)}
              </span>
            </div>

            <div className={styles.timeFieldGrid}>
              <div className={styles.timeInputWrap}>
                <label className={styles.timeInputLabel}>Bắt đầu</label>
                <input
                  className="input"
                  type="time"
                  value={form.afternoonStart || '13:00'}
                  onChange={(e) => update('afternoonStart', e.target.value)}
                  id="settings-afternoon-start"
                />
              </div>
              <div className={styles.timeInputWrap}>
                <label className={styles.timeInputLabel}>Đúng giờ đến</label>
                <input
                  className="input"
                  type="time"
                  value={form.afternoonOnTimeEnd || '13:15'}
                  onChange={(e) => update('afternoonOnTimeEnd', e.target.value)}
                  id="settings-afternoon-ontime"
                />
              </div>
              <div className={styles.timeInputWrap}>
                <label className={styles.timeInputLabel}>Đóng cổng</label>
                <input
                  className="input"
                  type="time"
                  value={form.afternoonLateEnd || '13:45'}
                  onChange={(e) => update('afternoonLateEnd', e.target.value)}
                  id="settings-afternoon-late"
                />
              </div>
            </div>
          </div>

          {/* Evening Window */}
          <div className={styles.timeSessionBox}>
            <div className={styles.timeSessionHeader}>
              <span>Ca Tối (Sự kiện / Học tối)</span>
              <span className={styles.timePillBadge}>
                {getWindowSummary(form.eveningStart || '18:00', form.eveningOnTimeEnd || '18:15', form.eveningLateEnd || '18:45')}
              </span>
            </div>

            <div className={styles.timeFieldGrid}>
              <div className={styles.timeInputWrap}>
                <label className={styles.timeInputLabel}>Bắt đầu</label>
                <input
                  className="input"
                  type="time"
                  value={form.eveningStart || '18:00'}
                  onChange={(e) => update('eveningStart', e.target.value)}
                  id="settings-evening-start"
                />
              </div>
              <div className={styles.timeInputWrap}>
                <label className={styles.timeInputLabel}>Đúng giờ đến</label>
                <input
                  className="input"
                  type="time"
                  value={form.eveningOnTimeEnd || '18:15'}
                  onChange={(e) => update('eveningOnTimeEnd', e.target.value)}
                  id="settings-evening-ontime"
                />
              </div>
              <div className={styles.timeInputWrap}>
                <label className={styles.timeInputLabel}>Đóng cổng</label>
                <input
                  className="input"
                  type="time"
                  value={form.eveningLateEnd || '18:45'}
                  onChange={(e) => update('eveningLateEnd', e.target.value)}
                  id="settings-evening-late"
                />
              </div>
            </div>
          </div>

          {/* Start Date Setting */}
          <div style={{ marginTop: 16, padding: '14px 16px', background: 'rgba(59, 130, 246, 0.08)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-primary-light)' }}>
                Ngày bắt đầu áp dụng tính điểm danh
              </span>
              <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                Các ngày trước mốc này hiển thị &quot;–&quot; và không bị tính vắng
              </span>
            </div>
            <input
              className="input"
              type="date"
              value={form.startDate || '2026-09-15'}
              onChange={(e) => update('startDate', e.target.value)}
              id="settings-start-date"
              style={{ maxWidth: 220 }}
            />
          </div>
        </div>
      </div>

      {/* Card 3: Weekly Timetable Schedule & Attendance Control */}
      <div className={styles.scheduleCard}>
        <div className={styles.scheduleHeaderRow}>
          <div>
            <h2 className={styles.sectionTitle}>
              Thời khóa biểu (Lịch học & Điều khiển ca điểm danh)
            </h2>
            <p className={styles.sectionDesc} style={{ marginBottom: 0 }}>
              {selectedWeek === 'default'
                ? 'Đang xem: Lịch mặc định dự phòng (chỉ áp dụng nếu ngày ngoài các tuần TKB).'
                : isCustomizedWeek
                ? '★ Đang tùy chỉnh riêng cho tuần này (ghi đè Thời khóa biểu gốc). Nhấn "Đặt lại theo TKB gốc" để khôi phục.'
                : '✓ Đang áp dụng chuẩn tự động theo Thời khóa biểu lớp CQP22. Chỉ bấm vào ca học nếu cần điều chỉnh phát sinh (nghỉ học / học bù).'}
            </p>
          </div>

          <div className={styles.presetBar}>
            <button
              type="button"
              className={styles.presetBtn}
              onClick={() => setPresetSchedule('timetable')}
              title={selectedWeek !== 'default' ? 'Khôi phục tuần này về đúng Thời khóa biểu chuẩn' : 'Đặt lại lịch mặc định theo khung chuẩn'}
            >
              ✓ {selectedWeek !== 'default' ? 'Đặt lại theo TKB gốc' : 'Khung chuẩn CQP22'}
            </button>
            <button
              type="button"
              className={styles.presetBtn}
              onClick={() => setPresetSchedule('all')}
              title="Bật tất cả các ca trong tuần"
            >
              Bật tất cả
            </button>
            <button
              type="button"
              className={styles.presetBtn}
              onClick={() => setPresetSchedule('none')}
              title="Nghỉ tất cả các ca trong tuần"
            >
              Nghỉ tất cả
            </button>
          </div>
        </div>

        {/* Week Selector Toolbar */}
        <div className={styles.weekSelectorCard}>
          <div className={styles.weekSelectorLeft}>
            <span className={styles.weekSelectorLabel}>
              Chọn tuần:
            </span>
            <select
              className={styles.weekDropdown}
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(e.target.value)}
              id="settings-week-select"
            >
              <optgroup label="Thời khóa biểu từng tuần (Lớp CQP22)">
                {WEEKS_LIST.map((w) => {
                  const hasCustom = !!form.weeklySchedules?.[w.from];
                  return (
                    <option key={w.week} value={w.from}>
                      Tuần {w.week} ({w.from.split('-').reverse().slice(0, 2).join('/')} – {w.to.split('-').reverse().slice(0, 2).join('/')})
                      {hasCustom ? ' ★ [Đã chỉnh sửa riêng]' : ' ✓ [Theo TKB chuẩn]'}
                    </option>
                  );
                })}
              </optgroup>
              <option value="default">🌐 Lịch mặc định chung (dự phòng ngoài TKB)</option>
            </select>

            {selectedWeek === 'default' ? (
              <span className={styles.weekBadgeDefault}>Áp dụng ngoài TKB</span>
            ) : isCustomizedWeek ? (
              <span className={styles.weekBadgeCustom}>★ Đã chỉnh sửa riêng (Ghi đè TKB)</span>
            ) : (
              <span className={styles.weekBadgeDefault} style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', borderColor: 'rgba(34, 197, 94, 0.3)' }}>
                ✓ Đang theo Thời khóa biểu chuẩn
              </span>
            )}
          </div>

          <div className={styles.weekActionsRight} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {selectedWeek !== 'default' && isCustomizedWeek && (
              <button
                type="button"
                className={styles.weekResetBtn}
                onClick={resetCurrentWeekSchedule}
                title="Xóa lịch riêng của tuần này và quay lại dùng Thời khóa biểu gốc"
              >
                ✕ Đặt lại tuần này về TKB
              </button>
            )}
            {Object.keys(form.weeklySchedules || {}).length > 0 && (
              <button
                type="button"
                className={styles.weekResetBtn}
                onClick={resetAllWeeksToTimetable}
                style={{ background: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.3)', color: '#f87171' }}
                title="Xóa mọi tùy chỉnh để toàn bộ các tuần chạy theo chuẩn Thời khóa biểu gốc"
              >
                🔄 Khôi phục TẤT CẢ các tuần về TKB
              </button>
            )}
          </div>
        </div>

        <div className={styles.tableResponsive}>
          <table className={styles.scheduleTable}>
            <thead>
              <tr>
                <th style={{ width: 130, textAlign: 'left' }}>Ca học</th>
                {DAYS.map((d) => {
                  const dayDate = selectedWeek !== 'default' ? addDaysToDate(selectedWeek, d.offset) : null;
                  const dateShort = dayDate ? dayDate.split('-').reverse().slice(0, 2).join('/') : '';
                  return (
                    <th key={d.key}>
                      <div>{d.label}</div>
                      {dateShort && <div style={{ fontSize: '0.72rem', fontWeight: 500, opacity: 0.7, textTransform: 'none' }}>{dateShort}</div>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {(['morning', 'afternoon', 'evening'] as const).map((session) => (
                <tr key={session}>
                  <td style={{ fontWeight: 700, textAlign: 'left', color: 'var(--color-text-primary)' }}>
                    Buổi {SESSION_VI[session]}
                  </td>
                  {DAYS.map((d) => {
                    const active = activeSchedule[d.key]?.includes(session) ?? false;
                    const dayDate = selectedWeek !== 'default' ? addDaysToDate(selectedWeek, d.offset) : null;
                    const lessons = dayDate ? getLessonsForDateAndSession(dayDate, session) : [];
                    const customLesson = dayDate ? form.customLessons?.[`${dayDate}_${session}`] : undefined;
                    const subjectName = customLesson?.subject || lessons[0]?.subject;
                    const room = customLesson?.room || lessons[0]?.room;
                    const note = customLesson?.note;

                    let subText = 'Bỏ qua (không vắng)';
                    if (active) {
                      if (customLesson) {
                        subText = note || 'Đã cấu hình';
                      } else if (lessons.length > 0) {
                        subText = 'Điểm danh (TKB)';
                      } else if (session === 'evening') {
                        subText = 'Có điểm danh';
                      } else {
                        subText = 'Chưa nhập môn • Nhấn sửa';
                      }
                    } else if (lessons.length > 0) {
                      subText = 'Bỏ qua (Tắt điểm danh)';
                    }

                    return (
                      <td
                        key={`${session}-${d.key}`}
                        className={styles.scheduleCell}
                        onClick={() =>
                          handleCellClick(d.key, d.label, dayDate, session, active, lessons.length > 0)
                        }
                      >
                        <div className={`${styles.scheduleToggleCard} ${active ? styles.toggleActive : styles.toggleInactive}`}>
                          <div className={styles.toggleTitle}>
                            {active ? (session === 'evening' && !subjectName ? 'Học / Sự kiện' : 'Học') : 'Nghỉ'}
                          </div>

                          {subjectName && (
                            <div
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                color: active ? 'inherit' : 'var(--color-text-muted)',
                                textAlign: 'center',
                                maxWidth: 112,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                marginTop: 2,
                              }}
                              title={`${subjectName}${room ? ` (P.${room})` : ''}${note ? ` — ${note}` : ''}`}
                            >
                               {subjectName}
                            </div>
                          )}

                          {active && room && (
                            <span className={styles.cellRoomBadge} title={`Phòng ${room}`}>
                              Phòng {room}
                            </span>
                          )}

                          {active && customLesson && note ? (
                            <span className={styles.cellNoteBadge} title={note}>
                              {note}
                            </span>
                          ) : (
                            <div className={styles.toggleSub}>{subText}</div>
                          )}

                          {selectedWeek !== 'default' && dayDate && (
                            <button
                              type="button"
                              className={styles.editLessonBtn}
                              onClick={(e) => {
                                e.stopPropagation();
                                openLessonModal(d.key, d.label, dayDate, session, active, lessons.length > 0);
                              }}
                              title="Nhập hoặc sửa Tên môn học, Hình thức (Học bù / Đổi lịch), Phòng học"
                            >
                              {active ? 'Sửa môn / phòng' : '+ Thêm lịch học'}
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Grid: Info & Danger Zone */}
      <div className={styles.bottomGrid}>
        {/* Info Card */}
        <div className={styles.infoCard}>
          <div className={styles.cardHeader}>
            <h2 className={styles.sectionTitle}>Quản trị & Bảo mật</h2>
            <span className={styles.badgePill}>Hệ thống</span>
          </div>
          <p className={styles.sectionDesc}>
            Để thay đổi tài khoản hoặc mật khẩu quản trị viên, vui lòng chỉnh sửa file <code>.env</code> trong thư mục <code>backend/</code>:
          </p>
          <div className={styles.codeBox}>
            <div>ADMIN_USERNAME=giaovien</div>
            <div>ADMIN_PASSWORD=admincqp22</div>
          </div>
          <button
            type="button"
            className={styles.resetDevBtn}
            onClick={copyCredentials}
            style={{ marginTop: 12 }}
          >
            {copied ? 'Đã sao chép' : 'Sao chép thông tin'}
          </button>
        </div>

      </div>

      {/* Sticky Bottom Save Bar */}
      <div className={styles.stickySaveBar}>
        <div className={styles.saveBarLeft}>
          {message && (
            <div className={`${styles.toastMsg} ${message.type === 'success' ? styles.toastSuccess : styles.toastError}`}>
              {message.text}
            </div>
          )}
        </div>

        <button
          type="button"
          className={styles.saveBtn}
          onClick={save}
          disabled={loading}
          id="settings-save"
        >
          {loading ? (
            <>
              <div className="spinner" /> Đang lưu cấu hình...
            </>
          ) : (
            'Lưu tất cả cài đặt'
          )}
        </button>
      </div>

      {/* Modal nhập / sửa thông tin buổi học (Học bù / Đổi lịch / Phòng học) */}
      {lessonModal && (
        <div className={styles.modalOverlay} onClick={() => setLessonModal(null)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <h3 className={styles.modalTitle}>Thông tin buổi học</h3>
                <div className={styles.modalSub}>
                  {lessonModal.dayLabel} ({formatVNDate(lessonModal.dateStr)}) • Buổi {SESSION_VI[lessonModal.session]}
                </div>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setLessonModal(null)}
              >
                Đóng
              </button>
            </div>

            {modalError && (
              <div style={{
                padding: '8px 12px',
                borderRadius: 8,
                marginBottom: 12,
                background: 'var(--color-absent-bg)',
                border: '1px solid var(--color-absent-border)',
                color: 'var(--color-absent)',
                fontSize: '0.82rem',
                fontWeight: 600,
              }}>
                {modalError}
              </div>
            )}

            {/* Hình thức */}
            <div className={styles.modalSection}>
              <label className={styles.modalLabel}>Hình thức buổi học</label>
              <div className={styles.typePills}>
                <button
                  type="button"
                  className={`${styles.typePill} ${lessonType === 'makeup' ? styles.typePillActive : ''}`}
                  onClick={() => handleLessonTypeChange('makeup')}
                >
                  Học bù
                </button>
                <button
                  type="button"
                  className={`${styles.typePill} ${lessonType === 'swap' ? styles.typePillActive : ''}`}
                  onClick={() => handleLessonTypeChange('swap')}
                >
                  Đổi lịch
                </button>
                <button
                  type="button"
                  className={`${styles.typePill} ${lessonType === 'other' ? styles.typePillActive : ''}`}
                  onClick={() => handleLessonTypeChange('other')}
                >
                  Khác / Tùy chỉnh
                </button>
              </div>
            </div>

            {/* Ngày đổi lịch / bù (tùy chọn) */}
            {lessonType !== 'other' && (
              <div className={styles.modalSection}>
                <label className={styles.modalLabel}>
                  {lessonType === 'swap' ? 'Đổi lịch với ngày (nếu có)' : 'Học bù cho ngày (nếu có)'}
                </label>
                <input
                  type="date"
                  className="input"
                  value={lessonRefDate}
                  onChange={(e) => handleRefDateChange(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
            )}

            {/* Ghi chú chi tiết hiển thị trên lịch */}
            <div className={styles.modalSection}>
              <label className={styles.modalLabel}>Ghi chú (Học bù / Đổi lịch với ngày...)</label>
              <input
                type="text"
                className="input"
                placeholder="VD: Học bù, hoặc Đổi lịch với ngày 29/12/2026"
                value={lessonNote}
                onChange={(e) => setLessonNote(e.target.value)}
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>

            {/* Chọn nhanh môn học */}
            <div className={styles.modalSection}>
              <label className={styles.modalLabel}>Chọn nhanh môn lớp CQP22</label>
              <select
                className="input"
                value={SUBJECT_CATALOG.some((s) => s.subject === lessonSubject) ? lessonSubject : ''}
                onChange={(e) => {
                  if (e.target.value) applySubjectPreset(e.target.value);
                }}
                style={{ width: '100%', boxSizing: 'border-box' }}
              >
                <option value="">-- Chọn môn có sẵn hoặc nhập thủ công bên dưới --</option>
                {SUBJECT_CATALOG.map((s) => (
                  <option key={s.subject} value={s.subject}>
                    {s.subject} (GV: {s.teacher} • P.{s.room})
                  </option>
                ))}
              </select>
            </div>

            {/* Tên môn học */}
            <div className={styles.modalSection}>
              <label className={styles.modalLabel}>Tên môn học *</label>
              <input
                type="text"
                className="input"
                placeholder="Nhập tên môn học..."
                value={lessonSubject}
                onChange={(e) => {
                  setLessonSubject(e.target.value);
                  setModalError(null);
                }}
                id="modal-lesson-subject"
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
            </div>

            {/* Phòng học & Tiết học */}
            <div className={styles.fieldRow} style={{ marginBottom: 14 }}>
              <div>
                <label className={styles.modalLabel}>Phòng học</label>
                <input
                  type="text"
                  list="cqp22-rooms"
                  className="input"
                  placeholder="VD: 801A1"
                  value={lessonRoom}
                  onChange={(e) => setLessonRoom(e.target.value)}
                  id="modal-lesson-room"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
                <datalist id="cqp22-rooms">
                  {UNIQUE_ROOMS.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className={styles.modalLabel}>Tiết học (tùy chọn)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="VD: 1-4"
                  value={lessonPeriods}
                  onChange={(e) => setLessonPeriods(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </div>
            </div>

            {/* Giảng viên */}
            <div className={styles.modalSection}>
              <label className={styles.modalLabel}>Giảng viên</label>
              <input
                type="text"
                list="cqp22-teachers"
                className="input"
                placeholder="VD: Vũ Hồng Trang"
                value={lessonTeacher}
                onChange={(e) => setLessonTeacher(e.target.value)}
                id="modal-lesson-teacher"
                style={{ width: '100%', boxSizing: 'border-box' }}
              />
              <datalist id="cqp22-teachers">
                {UNIQUE_TEACHERS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>

            <div className={styles.modalActions}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {lessonModal.wasActive && (
                  <button
                    type="button"
                    className={styles.weekResetBtn}
                    onClick={handleTurnOffFromModal}
                    disabled={modalSaving}
                  >
                    Đặt thành Nghỉ
                  </button>
                )}
                {lessonModal.hasTimetableLesson && form.customLessons?.[`${lessonModal.dateStr}_${lessonModal.session}`] && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleResetSlotToTimetable}
                    disabled={modalSaving}
                  >
                    Về TKB gốc
                  </button>
                )}
              </div>

              <div className={styles.modalActionsRight}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setLessonModal(null)}
                >
                  Huỷ
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSaveLessonModal}
                  disabled={modalSaving}
                  id="modal-lesson-save"
                >
                  {modalSaving ? 'Đang lưu...' : 'Lưu buổi học'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
