'use client';
import { useEffect, useState, useCallback, useMemo } from 'react';
import api from '@/lib/api';
import { DailyAttendanceRow, AttendanceStatus, AttendanceSession, Settings, AttendanceRecord } from '@/types';
import { getTimetableScheduleForWeek, getLessonsForDateAndSession } from '@/data/schedule';
import styles from './dashboard.module.css';

const SESSION_NAMES_VI: Record<AttendanceSession, string> = {
  morning: 'Sáng',
  afternoon: 'Chiều',
  evening: 'Tối',
};

const STATUS_LABELS: Record<string, string> = {
  present: 'Có mặt',
  late: 'Muộn',
  absent: 'Vắng không phép',
  excused: 'Vắng có phép',
};

const ALL_STATUSES: AttendanceStatus[] = ['present', 'late', 'absent', 'excused'];

const QUICK_REASONS = [
  'Ốm có đơn',
  'Gia đình có việc',
  'Đi thi / Học bù',
  'Hỏng xe / Sự cố',
  'Công tác trường',
];

export default function DashboardPage() {
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [rows, setRows] = useState<DailyAttendanceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | AttendanceStatus>('all');
  const [settings, setSettings] = useState<Settings | null>(null);

  // Bulk attend state
  const [bulkSession, setBulkSession] = useState<AttendanceSession | 'both'>('morning');

  const [bulkLoading, setBulkLoading] = useState(false);

  // Modal State
  const [excuseModal, setExcuseModal] = useState<{ studentId: number; name: string; dob?: string } | null>(null);
  const [excuseNote, setExcuseNote] = useState('');
  const [excuseSession, setExcuseSession] = useState<AttendanceSession>('morning');
  const [excuseStatus, setExcuseStatus] = useState<AttendanceStatus | 'delete'>('excused');

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const r = await api.get<DailyAttendanceRow[]>(`/admin/attendance?date=${date}`);
      setRows(r.data);
    } catch {
      // ignore or redirect
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [date]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto-refresh every 60s so data stays live without manual reload
  useEffect(() => {
    const interval = setInterval(() => fetchData(true), 60_000);
    return () => clearInterval(interval);
  }, [fetchData]);

  useEffect(() => {
    api.get<Settings>('/settings').then((r) => setSettings(r.data)).catch(() => {});
  }, []);

  const changeDay = (delta: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + delta);
    setDate(d.toLocaleDateString('en-CA'));
  };

  const setToday = () => {
    setDate(new Date().toLocaleDateString('en-CA'));
  };

  const updateStatus = async (id: number, status: AttendanceStatus) => {
    try {
      await api.patch(`/admin/attendance/${id}`, { status });
      fetchData(true);
    } catch {}
  };

  const createOrUpdateStatus = async (
    record: AttendanceRecord | null,
    studentId: number,
    session: AttendanceSession,
    status: AttendanceStatus
  ) => {
    if (record) {
      await updateStatus(record.id, status);
    } else {
      try {
        await api.post('/admin/excuse', {
          studentId,
          date,
          session,
          note: '',
          status,
        });
        fetchData(true);
      } catch {}
    }
  };

  const deleteRecord = async (id: number) => {
    try {
      await api.delete(`/admin/attendance/${id}`);
      fetchData(true);
    } catch {}
  };

  const handleResetDevice = async (studentId: number, studentName: string) => {
    if (
      !window.confirm(
        `Bạn có chắc muốn mở khóa thiết bị cho sinh viên "${studentName}"?\nSau khi mở khóa, sinh viên có thể dùng điện thoại mới để điểm danh lại.`,
      )
    ) {
      return;
    }
    try {
      await api.post(`/admin/students/${studentId}/reset-device`);
      fetchData(true);
      alert(`Đã mở khóa thiết bị thành công cho ${studentName}!`);
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Có lỗi xảy ra khi reset thiết bị');
    }
  };

  const markAllPresent = async () => {
    const sessionLabel =
      bulkSession === 'both'
        ? 'cả 3 buổi'
        : bulkSession === 'morning'
        ? 'buổi sáng'
        : bulkSession === 'afternoon'
        ? 'buổi chiều'
        : 'buổi tối';

    const confirmed = window.confirm(
      `Điểm danh "Có mặt" cho toàn bộ sinh viên (${sessionLabel})?\n\nThao tác này sẽ cập nhật tất cả sinh viên chưa có mặt thành "Có mặt".`,
    );
    if (!confirmed) return;

    setBulkLoading(true);
    try {
      const res = await api.post('/admin/attendance/bulk', {
        date,
        session: bulkSession,
        status: 'present',
      });
      fetchData(true);
      alert(res.data?.message || 'Đã điểm danh có mặt cho toàn bộ sinh viên thành công!');
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Có lỗi xảy ra khi điểm danh hàng loạt!');
    } finally {
      setBulkLoading(false);
    }
  };

  const submitExcuse = async () => {
    if (!excuseModal) return;
    try {
      if (excuseStatus === 'delete') {
        const row = rows.find((r) => r.student.id === excuseModal.studentId);
        const target =
          excuseSession === 'morning' ? row?.morning
          : excuseSession === 'afternoon' ? row?.afternoon
          : row?.evening;
        if (target) {
          await api.delete(`/admin/attendance/${target.id}`);
        }
      } else {
        await api.post('/admin/excuse', {
          studentId: excuseModal.studentId,
          date,
          session: excuseSession,
          note: excuseNote,
          status: excuseStatus,
        });
      }
      setExcuseModal(null);
      setExcuseNote('');
      setExcuseStatus('excused');
      fetchData(true);
    } catch {}
  };

  const [viewSession, setViewSession] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all');
  const [copiedSession, setCopiedSession] = useState<AttendanceSession | null>(null);
  const [copyToastText, setCopyToastText] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Refresh clock every 30s so gate-closing state updates automatically
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // Compute time snapshot from live clock
  const timeSnapshot = useMemo(() => {
    const now = new Date(nowMs);
    const currentToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
    const currentTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    return { currentToday, currentTime };
  }, [nowMs]);

  const isSessionClosed = useCallback((session: 'morning' | 'afternoon' | 'evening') => {
    const { currentToday, currentTime } = timeSnapshot;
    if (date < currentToday) return true;
    if (date > currentToday) return false;
    const lateEnd =
      session === 'morning' ? (settings?.morningLateEnd || '08:15')
      : session === 'afternoon' ? (settings?.afternoonLateEnd || '13:45')
      : (settings?.eveningLateEnd || '18:45');
    return currentTime > lateEnd;
  }, [date, settings, timeSnapshot]);

  const getDayOfWeekKey = useCallback((dateStr: string) => {
    const d = new Date(dateStr + 'T00:00:00+07:00');
    return d.getDay().toString();
  }, []);

  // Tính ngày Thứ 2 (Monday) của tuần chứa dateStr (giống backend getScheduleForDate)
  const getWeekStart = useCallback((dateStr: string): string => {
    const d = new Date(dateStr + 'T00:00:00+07:00');
    const dow = d.getDay(); // 0=Sun, 1=Mon ... 6=Sat
    const diff = dow === 0 ? -6 : 1 - dow; // số ngày cần lùi để về Monday
    d.setDate(d.getDate() + diff);
    return d.toLocaleDateString('en-CA'); // YYYY-MM-DD
  }, []);

  const isSessionScheduled = useCallback((session: 'morning' | 'afternoon' | 'evening') => {
    const dow = getDayOfWeekKey(date);
    // 1. Ưu tiên: Lịch riêng tuần này nếu Admin tùy chỉnh
    const weekStart = getWeekStart(date);
    const weekOverride = settings?.weeklySchedules?.[weekStart];
    // 2. Mặc định tự động: Theo Thời khóa biểu CQP22 của tuần
    const timetableSched = getTimetableScheduleForWeek(weekStart);
    const schedule = weekOverride ?? timetableSched ?? settings?.schedule;
    if (!schedule) return session !== 'evening'; // mặc định không có tối
    return schedule[dow]?.includes(session) ?? false;
  }, [date, getDayOfWeekKey, getWeekStart, settings]);

  const getEffectiveSessionStatus = useCallback((
    record: AttendanceRecord | null | undefined,
    session: 'morning' | 'afternoon' | 'evening',
    student?: { createdAt?: string | null }
  ): AttendanceStatus | null => {
    if (record) return record.status;
    // Học sinh chưa vào lớp tại ngày này: KHÔNG tính vắng, không tính ca học
    if (student?.createdAt && date < student.createdAt) return null;
    if (!isSessionScheduled(session)) return null; // Ca nghỉ theo TKB
    if (isSessionClosed(session)) return 'absent'; // Tự động tính là vắng khi đã đóng cổng
    return null; // Đang mở cổng hoặc chưa tới giờ
  }, [date, isSessionScheduled, isSessionClosed]);

  // Compute Daily summary for a row
  const getRowSummary = useCallback((row: DailyAttendanceRow): AttendanceStatus | 'not_enrolled' | 'none' => {
    const morningStatus = getEffectiveSessionStatus(row.morning, 'morning', row.student);
    const afternoonStatus = getEffectiveSessionStatus(row.afternoon, 'afternoon', row.student);
    const eveningStatus = getEffectiveSessionStatus(row.evening, 'evening', row.student);

    const statuses = [morningStatus, afternoonStatus, eveningStatus].filter(Boolean) as AttendanceStatus[];
    if (statuses.length === 0) {
      if (row.student.createdAt && date < row.student.createdAt) {
        return 'not_enrolled';
      }
      return 'none';
    }

    // If viewing specific session
    if (viewSession === 'morning') return morningStatus || (row.student.createdAt && date < row.student.createdAt ? 'not_enrolled' : 'absent');
    if (viewSession === 'afternoon') return afternoonStatus || (row.student.createdAt && date < row.student.createdAt ? 'not_enrolled' : 'absent');
    if (viewSession === 'evening') return eveningStatus || (row.student.createdAt && date < row.student.createdAt ? 'not_enrolled' : 'absent');

    // When viewing whole day: chỉ cần có mặt ít nhất 1 buổi trong ngày là tính Có mặt / Muộn
    if (statuses.some((s) => s === 'late')) return 'late';
    if (statuses.some((s) => s === 'present')) return 'present';
    if (statuses.some((s) => s === 'excused')) return 'excused';
    return 'absent';
  }, [date, getEffectiveSessionStatus, viewSession]);

  // Stats computation
  const stats = useMemo(() => {
    if (viewSession === 'morning' || viewSession === 'afternoon' || viewSession === 'evening') {
      const scheduled = isSessionScheduled(viewSession);
      const enrolledRows = rows.filter((r) => {
        if (!r.student.createdAt || date >= r.student.createdAt) return true;
        const rec = viewSession === 'morning' ? r.morning : viewSession === 'afternoon' ? r.afternoon : r.evening;
        return !!rec;
      });
      const total = scheduled ? enrolledRows.length : 0;
      let present = 0, late = 0, absent = 0, excused = 0;

      if (scheduled) {
        enrolledRows.forEach((r) => {
          const record = viewSession === 'morning' ? r.morning : viewSession === 'afternoon' ? r.afternoon : r.evening;
          const st = getEffectiveSessionStatus(record, viewSession, r.student);
          if (st === 'present') present++;
          else if (st === 'late') late++;
          else if (st === 'absent') absent++;
          else if (st === 'excused') excused++;
        });
      }
      return {
        total,
        present,
        late,
        absent,
        excused,
        presentPct: total > 0 ? Math.round((present / total) * 100) : 0,
        latePct: total > 0 ? Math.round((late / total) * 100) : 0,
        absentPct: total > 0 ? Math.round((absent / total) * 100) : 0,
        excusedPct: total > 0 ? Math.round((excused / total) * 100) : 0,
      };
    }

    // Whole Day: Calculate across all scheduled sessions of the day
    let totalSlots = 0;
    let presentSlots = 0;
    let lateSlots = 0;
    let absentSlots = 0;
    let excusedSlots = 0;

    const morningScheduled = isSessionScheduled('morning');
    const afternoonScheduled = isSessionScheduled('afternoon');
    const eveningScheduled = isSessionScheduled('evening');

    rows.forEach((r) => {
      const hasAnyRec = !!(r.morning || r.afternoon || r.evening);
      const isEnrolled = !r.student.createdAt || date >= r.student.createdAt;
      // Bỏ qua nếu chưa vào lớp VÀ không có bất kỳ bản ghi điểm danh nào trong ngày
      if (!isEnrolled && !hasAnyRec) return;

      if (morningScheduled) {
        const st = getEffectiveSessionStatus(r.morning, 'morning', r.student);
        if (st) {
          totalSlots++;
          if (st === 'present') presentSlots++;
          else if (st === 'late') lateSlots++;
          else if (st === 'absent') absentSlots++;
          else if (st === 'excused') excusedSlots++;
        }
      }
      if (afternoonScheduled) {
        const st = getEffectiveSessionStatus(r.afternoon, 'afternoon', r.student);
        if (st) {
          totalSlots++;
          if (st === 'present') presentSlots++;
          else if (st === 'late') lateSlots++;
          else if (st === 'absent') absentSlots++;
          else if (st === 'excused') excusedSlots++;
        }
      }
      if (eveningScheduled) {
        const st = getEffectiveSessionStatus(r.evening, 'evening', r.student);
        if (st) {
          totalSlots++;
          if (st === 'present') presentSlots++;
          else if (st === 'late') lateSlots++;
          else if (st === 'absent') absentSlots++;
          else if (st === 'excused') excusedSlots++;
        }
      }
    });

    return {
      total: totalSlots,
      present: presentSlots,
      late: lateSlots,
      absent: absentSlots,
      excused: excusedSlots,
      presentPct: totalSlots > 0 ? Math.round((presentSlots / totalSlots) * 100) : 0,
      latePct: totalSlots > 0 ? Math.round((lateSlots / totalSlots) * 100) : 0,
      absentPct: totalSlots > 0 ? Math.round((absentSlots / totalSlots) * 100) : 0,
      excusedPct: totalSlots > 0 ? Math.round((excusedSlots / totalSlots) * 100) : 0,
    };
  }, [rows, viewSession, isSessionScheduled, getEffectiveSessionStatus]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = row.student.name.toLowerCase().includes(q);
        const matchDob = row.student.dob?.includes(q);
        const matchOrder = String(row.student.orderNum).includes(q);
        if (!matchName && !matchDob && !matchOrder) return false;
      }

      // Status chip filter
      if (activeFilter !== 'all') {
        const summary = getRowSummary(row);
        if (summary !== activeFilter) return false;
      }

      return true;
    });
  }, [rows, searchQuery, activeFilter, getRowSummary]);

  const [ty, tm, td] = date.split('-');
  const formattedDate = `${td}/${tm}/${ty}`;

  const copyableSessions = useMemo((): AttendanceSession[] => {
    const candidates: AttendanceSession[] =
      viewSession === 'all' ? ['morning', 'afternoon', 'evening'] : [viewSession];
    return candidates.filter((sess) => {
      if (!isSessionClosed(sess)) return false;
      if (isSessionScheduled(sess)) return true;
      return rows.some((r) => {
        const rec = sess === 'morning' ? r.morning : sess === 'afternoon' ? r.afternoon : r.evening;
        return !!rec;
      });
    });
  }, [viewSession, isSessionClosed, isSessionScheduled, rows]);

  const buildAbsentReportText = useCallback((session: AttendanceSession): string => {
    const shortDate = `${Number(td)}/${Number(tm)}/${ty.slice(-2)}`;
    const lessons = getLessonsForDateAndSession(date, session);
    const customLesson = settings?.customLessons?.[`${date}_${session}`];
    const subjects = customLesson?.subject
      ? [`${customLesson.subject}${customLesson.note ? ` (${customLesson.note})` : ''}`]
      : Array.from(new Set(lessons.map((l) => l.subject).filter(Boolean)));
    const teachers = customLesson?.teacher
      ? [customLesson.teacher]
      : Array.from(new Set(lessons.map((l) => l.teacher).filter(Boolean)));
    const classGroup = lessons[0]?.classGroup || 'CQP22';

    const excusedList: string[] = [];
    const absentList: string[] = [];

    rows.forEach((row) => {
      const rec = session === 'morning' ? row.morning : session === 'afternoon' ? row.afternoon : row.evening;
      const eff = getEffectiveSessionStatus(rec, session, row.student);
      if (eff === 'excused') {
        excusedList.push(`${row.student.name} (có phép)`);
      } else if (eff === 'absent') {
        absentList.push(row.student.name);
      }
    });

    const totalAbsent = excusedList.length + absentList.length;
    const lines: string[] = [
      `${SESSION_NAMES_VI[session]} ${shortDate}`,
      ...(subjects.length > 0 ? [`Môn: ${subjects.join(', ')}`] : ['Môn: Điểm danh bổ sung']),
      `Lớp ${classGroup}`,
      ...(teachers.length > 0 ? [`Gv: ${teachers.join(', ')}`] : []),
      `Vắng: ${totalAbsent}`,
      ...excusedList,
      ...absentList,
      'GV vào lớp: ',
    ];

    return lines.join('\n');
  }, [date, td, tm, ty, rows, getEffectiveSessionStatus, settings]);

  const copyToClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.top = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyAbsentReport = async (session: AttendanceSession) => {
    const text = buildAbsentReportText(session);
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedSession(session);
      setCopyToastText(text);
      setTimeout(() => {
        setCopiedSession((prev) => (prev === session ? null : prev));
      }, 2500);
      setTimeout(() => {
        setCopyToastText((prev) => (prev === text ? null : prev));
      }, 4500);
    } else {
      window.prompt('Không thể tự động copy, hãy bấm Ctrl+C để sao chép:', text);
    }
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.pageHeader}>
        <div className={styles.titleArea}>
          <h1 className={styles.pageTitle}>Dashboard Điểm danh</h1>
          <p className={styles.pageSubtitle}>
            Lớp CQP 22 — Trường Cao đẳng Truyền hình • Ngày {formattedDate}
          </p>
        </div>

        {/* Date Navigator */}
        <div className={styles.dateNav}>
          <button
            type="button"
            className={styles.navArrowBtn}
            onClick={() => changeDay(-1)}
            title="Lùi 1 ngày"
          >
            Trước
          </button>
          <input
            type="date"
            className={styles.dateInput}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            id="dashboard-date"
          />
          <button
            type="button"
            className={styles.navArrowBtn}
            onClick={() => changeDay(1)}
            title="Tiến 1 ngày"
          >
            Sau
          </button>
          <button
            type="button"
            className={styles.todayBtn}
            onClick={setToday}
          >
            Hôm nay
          </button>
        </div>
      </div>

      {/* Session Filter Bar for Stats */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255, 255, 255, 0.05)', padding: 4, borderRadius: 10, border: '1px solid rgba(255, 255, 255, 0.1)' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', padding: '0 8px', fontWeight: 600 }}>Thống kê:</span>
          {(['all', 'morning', 'afternoon', 'evening'] as const).map((s) => (
            <button
              key={s}
              type="button"
              style={{
                padding: '5px 12px',
                fontSize: '0.78rem',
                fontWeight: 600,
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                background: viewSession === s ? 'var(--color-primary)' : 'transparent',
                color: viewSession === s ? '#fff' : 'var(--color-text-secondary)',
              }}
              onClick={() => setViewSession(s)}
            >
              {s === 'all' ? 'Cả ngày' : s === 'morning' ? 'Ca Sáng' : s === 'afternoon' ? 'Ca Chiều' : 'Ca Tối'}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {copyableSessions.length > 0 && (
            <div className={styles.copyAbsentWrap}>
              {copyableSessions.map((sess) => {
                const isCopied = copiedSession === sess;
                return (
                  <button
                    key={sess}
                    type="button"
                    id={`btn-copy-absent-${sess}`}
                    className={`${styles.copyAbsentBtn} ${isCopied ? styles.copyAbsentBtnCopied : ''}`}
                    onClick={() => handleCopyAbsentReport(sess)}
                    title={`Copy báo cáo danh sách sinh viên vắng (có phép & không phép) ca ${SESSION_NAMES_VI[sess]}`}
                  >
                    {isCopied
                      ? `Đã copy`
                      : `Copy danh sách vắng ca ${SESSION_NAMES_VI[sess]}`}
                  </button>
                );
              })}
            </div>
          )}
          <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
            {viewSession === 'all' ? `Tổng cộng ${stats.total} lượt ca học trong ngày`
              : viewSession === 'morning' ? 'Thống kê riêng ca Sáng'
              : viewSession === 'afternoon' ? 'Thống kê riêng ca Chiều'
              : 'Thống kê riêng ca Tối'}
          </span>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className={styles.statsGrid}>
        {/* Total */}
        <div
          className={`${styles.statCard} ${styles.statTotal} ${activeFilter === 'all' ? styles.statCardActive : ''}`}
          onClick={() => setActiveFilter('all')}
          title="Bấm để xem tất cả"
        >
          <div className={styles.statHeader}>
            <div className={styles.statPercent}>100%</div>
          </div>
          <div className={styles.statNum}>{stats.total}</div>
          <div className={styles.statLabel}>{viewSession === 'all' ? 'Tổng lượt ca học' : 'Sĩ số ca'}</div>
          <div className={styles.statProgressTrack}>
            <div className={styles.statProgressBar} style={{ width: '100%' }} />
          </div>
        </div>

        {/* Present */}
        <div
          className={`${styles.statCard} ${styles.statPresent} ${activeFilter === 'present' ? styles.statCardActive : ''}`}
          onClick={() => setActiveFilter(activeFilter === 'present' ? 'all' : 'present')}
          title="Bấm để lọc sinh viên có mặt"
        >
          <div className={styles.statHeader}>
            <div className={styles.statPercent}>{stats.presentPct}%</div>
          </div>
          <div className={styles.statNum}>{stats.present}</div>
          <div className={styles.statLabel}>Có mặt</div>
          <div className={styles.statProgressTrack}>
            <div className={styles.statProgressBar} style={{ width: `${stats.presentPct}%` }} />
          </div>
        </div>

        {/* Late */}
        <div
          className={`${styles.statCard} ${styles.statLate} ${activeFilter === 'late' ? styles.statCardActive : ''}`}
          onClick={() => setActiveFilter(activeFilter === 'late' ? 'all' : 'late')}
          title="Bấm để lọc sinh viên đi muộn"
        >
          <div className={styles.statHeader}>
            <div className={styles.statPercent}>{stats.latePct}%</div>
          </div>
          <div className={styles.statNum}>{stats.late}</div>
          <div className={styles.statLabel}>Đi muộn</div>
          <div className={styles.statProgressTrack}>
            <div className={styles.statProgressBar} style={{ width: `${stats.latePct}%` }} />
          </div>
        </div>

        {/* Excused */}
        <div
          className={`${styles.statCard} ${styles.statExcused} ${activeFilter === 'excused' ? styles.statCardActive : ''}`}
          onClick={() => setActiveFilter(activeFilter === 'excused' ? 'all' : 'excused')}
          title="Bấm để lọc sinh viên vắng có phép"
        >
          <div className={styles.statHeader}>
            <div className={styles.statPercent}>{stats.excusedPct}%</div>
          </div>
          <div className={styles.statNum}>{stats.excused}</div>
          <div className={styles.statLabel}>Vắng có phép</div>
          <div className={styles.statProgressTrack}>
            <div className={styles.statProgressBar} style={{ width: `${stats.excusedPct}%` }} />
          </div>
        </div>

        {/* Absent */}
        <div
          className={`${styles.statCard} ${styles.statAbsent} ${activeFilter === 'absent' ? styles.statCardActive : ''}`}
          onClick={() => setActiveFilter(activeFilter === 'absent' ? 'all' : 'absent')}
          title="Bấm để lọc sinh viên vắng không phép"
        >
          <div className={styles.statHeader}>
            <div className={styles.statPercent}>{stats.absentPct}%</div>
          </div>
          <div className={styles.statNum}>{stats.absent}</div>
          <div className={styles.statLabel}>Vắng không phép</div>
          <div className={styles.statProgressTrack}>
            <div className={styles.statProgressBar} style={{ width: `${stats.absentPct}%` }} />
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className={styles.tableCard}>
        {/* Table Toolbar */}
        <div className={styles.tableToolbar}>
          <div className={styles.filterChips}>
            <button
              type="button"
              className={`${styles.filterChip} ${activeFilter === 'all' ? styles.filterChipActive : ''}`}
              onClick={() => setActiveFilter('all')}
            >
              Tất cả ({rows.length})
            </button>
            <button
              type="button"
              className={`${styles.filterChip} ${activeFilter === 'present' ? styles.filterChipActive : ''}`}
              onClick={() => setActiveFilter('present')}
            >
              Có mặt ({stats.present})
            </button>
            <button
              type="button"
              className={`${styles.filterChip} ${activeFilter === 'late' ? styles.filterChipActive : ''}`}
              onClick={() => setActiveFilter('late')}
            >
              Đi muộn ({stats.late})
            </button>
            <button
              type="button"
              className={`${styles.filterChip} ${activeFilter === 'excused' ? styles.filterChipActive : ''}`}
              onClick={() => setActiveFilter('excused')}
            >
              Vắng có phép ({stats.excused})
            </button>
            <button
              type="button"
              className={`${styles.filterChip} ${activeFilter === 'absent' ? styles.filterChipActive : ''}`}
              onClick={() => setActiveFilter('absent')}
            >
              Vắng không phép ({stats.absent})
            </button>
          </div>

          <div className={styles.searchWrap}>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Tìm kiếm theo tên, ngày sinh..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Bulk Attend */}
          <div className={styles.bulkAttendWrap}>
            <select
              className={styles.bulkSessionSelect}
              value={bulkSession}
              onChange={(e) => setBulkSession(e.target.value as AttendanceSession | 'both')}
              title="Chọn buổi muốn điểm danh hàng loạt"
            >
              <option value="morning">Sáng</option>
              <option value="afternoon">Chiều</option>
              <option value="evening">Tối</option>
              <option value="both">Cả 3 buổi</option>
            </select>
            <button
              type="button"
              className={styles.bulkAttendBtn}
              onClick={markAllPresent}
              disabled={bulkLoading}
              title="Điểm danh có mặt cho toàn bộ sinh viên chưa có lượt trong buổi đã chọn"
              id="btn-mark-all-present"
            >
              {bulkLoading ? (
                <><div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> Đang xử lý...</>
              ) : (
                'Điểm danh tất cả'
              )}
            </button>
          </div>
        </div>

        {/* Table */}
        <div className={styles.tableResponsive}>
          {loading ? (
            <div className={styles.emptyState}>
              <div className="spinner" style={{ margin: '0 auto 12px' }} />
              Đang tải danh sách điểm danh...
            </div>
          ) : filteredRows.length === 0 ? (
            <div className={styles.emptyState}>
              Không tìm thấy sinh viên nào khớp với điều kiện lọc.
            </div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.colSTT}>STT</th>
                  <th className={styles.colName}>Họ và Tên</th>
                  <th className={`${styles.colDob} ${styles.sectionDividerRight}`}>Ngày sinh</th>
                  <th className={`${styles.colSession} ${styles.dayDivider}`}>
                    Sáng
                    <div style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--color-text-muted)', marginTop: 2 }}>
                      {settings ? `${settings.morningStart} - ${settings.morningLateEnd}` : '07:30 - 08:15'}
                    </div>
                  </th>
                  <th className={`${styles.colSession} ${styles.dayDivider}`}>
                    Chiều
                    <div style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--color-text-muted)', marginTop: 2 }}>
                      {settings ? `${settings.afternoonStart} - ${settings.afternoonLateEnd}` : '13:00 - 13:45'}
                    </div>
                  </th>
                  {isSessionScheduled('evening') && (
                    <th className={`${styles.colSession} ${styles.dayDivider}`}>
                      Tối
                      <div style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--color-text-muted)', marginTop: 2 }}>
                        {settings?.eveningStart ? `${settings.eveningStart} - ${settings.eveningLateEnd}` : '18:00 - 18:45'}
                      </div>
                    </th>
                  )}
                  <th className={`${styles.colSummary} ${styles.sectionDividerLeft}`}>Tổng kết</th>
                  <th className={styles.colAction}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => {
                  const { student, morning, afternoon, evening } = row;
                  const daySummary = getRowSummary(row);

                  return (
                    <tr key={student.id}>
                      {/* STT */}
                      <td className={styles.colSTT}>
                        <span className={styles.sttBadge}>{student.orderNum}</span>
                      </td>

                      {/* Name with initials Avatar */}
                      <td className={styles.colName}>
                        <div className={styles.studentCell}>
                          <div className={styles.avatar}>
                            {getInitials(student.name)}
                          </div>
                          <div>
                            <div className={styles.studentName}>{student.name}</div>
                            {student.deviceId ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                                <span style={{ fontSize: '0.72rem', color: 'var(--color-present)', fontWeight: 600 }}>
                                  Đã khóa máy
                                </span>
                                <button
                                  type="button"
                                  style={{
                                    fontSize: '0.68rem',
                                    padding: '1px 6px',
                                    borderRadius: 4,
                                    border: '1px solid rgba(255,255,255,0.15)',
                                    background: 'rgba(255,255,255,0.08)',
                                    color: 'var(--color-text-secondary)',
                                    cursor: 'pointer',
                                  }}
                                  title="Nhấn để mở khóa nếu sinh viên đổi điện thoại mới"
                                  onClick={() => handleResetDevice(student.id, student.name)}
                                >
                                  Reset máy
                                </button>
                              </div>
                            ) : (
                              <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', marginTop: 2 }}>
                                Chưa liên kết máy
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Ngày sinh */}
                      <td className={`${styles.colDob} ${styles.sectionDividerRight}`}>
                        <span className={styles.dobText}>{student.dob || '—'}</span>
                      </td>

                      {/* Ca Sáng */}
                      <td className={`${styles.colSession} ${styles.dayDivider}`}>
                        {morning ? (
                          <div className={styles.sessionBox}>
                            <span
                              className={`${styles.sessionStatusPill} badge-${morning.status}`}
                              style={{
                                background: `var(--color-${morning.status}-bg)`,
                                color: `var(--color-${morning.status})`,
                                border: `1px solid var(--color-${morning.status}-border)`,
                              }}
                            >
                              {STATUS_LABELS[morning.status]}
                            </span>
                            {morning.checkInTime && (
                              <span className={styles.timePill}>
                                {morning.checkInTime.substring(0, 5)}
                              </span>
                            )}
                            {morning.note ? (
                              <span
                                className={styles.notePill}
                                title={`Lý do: ${morning.note}`}
                                onClick={() => {
                                  setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                  setExcuseSession('morning');
                                  setExcuseStatus(morning.status);
                                  setExcuseNote(morning.note || '');
                                }}
                              >
                                {morning.note}
                              </span>
                            ) : morning.status === 'excused' ? (
                              <button
                                type="button"
                                className={styles.addNoteLink}
                                onClick={() => {
                                  setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                  setExcuseSession('morning');
                                  setExcuseStatus('excused');
                                  setExcuseNote('');
                                }}
                              >
                                Thêm lý do
                              </button>
                            ) : null}
                            <div className={styles.quickActionRow}>
                              <select
                                className={styles.statusMiniSelect}
                                value={morning.status}
                                onChange={(e) => {
                                  if (e.target.value === 'delete') {
                                    deleteRecord(morning.id);
                                  } else {
                                    updateStatus(morning.id, e.target.value as AttendanceStatus);
                                  }
                                }}
                              >
                                {ALL_STATUSES.map((s) => (
                                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                                ))}
                                <option value="delete" style={{ color: 'var(--color-absent)' }}>Xóa</option>
                              </select>
                              <button
                                type="button"
                                className={styles.miniEditBtn}
                                title="Sửa lý do / trạng thái"
                                onClick={() => {
                                  setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                  setExcuseSession('morning');
                                  setExcuseStatus(morning.status);
                                  setExcuseNote(morning.note || '');
                                }}
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                className={styles.miniDeleteBtn}
                                title="Xóa lượt này"
                                onClick={() => deleteRecord(morning.id)}
                              >
                                Xóa
                              </button>
                            </div>
                          </div>
                        ) : !isSessionScheduled('morning') ? (
                          <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.78rem' }}>
                            — Nghỉ học
                          </div>
                        ) : student.createdAt && date < student.createdAt ? (
                          <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.78rem' }} title={`Học sinh vào lớp từ ${student.createdAt}`}>
                            — Chưa vào lớp
                          </div>
                        ) : isSessionClosed('morning') ? (
                          <div className={styles.sessionBox}>
                            <span
                              className={`${styles.sessionStatusPill} badge-absent`}
                              style={{
                                background: 'var(--color-absent-bg)',
                                color: 'var(--color-absent)',
                                border: '1px solid var(--color-absent-border)',
                              }}
                            >
                              Vắng không phép
                            </span>
                            <div className={styles.quickActionRow}>
                              <select
                                className={styles.statusMiniSelect}
                                value="absent"
                                onChange={(e) => {
                                  if (e.target.value !== 'absent' && e.target.value !== 'delete') {
                                    createOrUpdateStatus(null, student.id, 'morning', e.target.value as AttendanceStatus);
                                  }
                                }}
                              >
                                {ALL_STATUSES.map((s) => (
                                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className={styles.miniEditBtn}
                                title="Thêm phép / sửa trạng thái"
                                onClick={() => {
                                  setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                  setExcuseSession('morning');
                                  setExcuseStatus('excused');
                                  setExcuseNote('');
                                }}
                              >
                                Phép
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={styles.addExcuseBtn}
                            onClick={() => {
                              setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                              setExcuseSession('morning');
                              setExcuseStatus('excused');
                              setExcuseNote('');
                            }}
                          >
                            Điểm danh / Phép
                          </button>
                        )}
                      </td>

                      {/* Ca Chiều */}
                      <td className={`${styles.colSession} ${styles.sectionDividerRight}`}>
                        {afternoon ? (
                          <div className={styles.sessionBox}>
                            <span
                              className={`${styles.sessionStatusPill} badge-${afternoon.status}`}
                              style={{
                                background: `var(--color-${afternoon.status}-bg)`,
                                color: `var(--color-${afternoon.status})`,
                                border: `1px solid var(--color-${afternoon.status}-border)`,
                              }}
                            >
                              {STATUS_LABELS[afternoon.status]}
                            </span>
                            {afternoon.checkInTime && (
                              <span className={styles.timePill}>
                                {afternoon.checkInTime.substring(0, 5)}
                              </span>
                            )}
                            {afternoon.note ? (
                              <span
                                className={styles.notePill}
                                title={`Lý do: ${afternoon.note}`}
                                onClick={() => {
                                  setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                  setExcuseSession('afternoon');
                                  setExcuseStatus(afternoon.status);
                                  setExcuseNote(afternoon.note || '');
                                }}
                              >
                                {afternoon.note}
                              </span>
                            ) : afternoon.status === 'excused' ? (
                              <button
                                type="button"
                                className={styles.addNoteLink}
                                onClick={() => {
                                  setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                  setExcuseSession('afternoon');
                                  setExcuseStatus('excused');
                                  setExcuseNote('');
                                }}
                              >
                                Thêm lý do
                              </button>
                            ) : null}
                            <div className={styles.quickActionRow}>
                              <select
                                className={styles.statusMiniSelect}
                                value={afternoon.status}
                                onChange={(e) => {
                                  if (e.target.value === 'delete') {
                                    deleteRecord(afternoon.id);
                                  } else {
                                    updateStatus(afternoon.id, e.target.value as AttendanceStatus);
                                  }
                                }}
                              >
                                {ALL_STATUSES.map((s) => (
                                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                                ))}
                                <option value="delete" style={{ color: 'var(--color-absent)' }}>Xóa</option>
                              </select>
                              <button
                                type="button"
                                className={styles.miniEditBtn}
                                title="Sửa lý do / trạng thái"
                                onClick={() => {
                                  setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                  setExcuseSession('afternoon');
                                  setExcuseStatus(afternoon.status);
                                  setExcuseNote(afternoon.note || '');
                                }}
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                className={styles.miniDeleteBtn}
                                title="Xóa lượt này"
                                onClick={() => deleteRecord(afternoon.id)}
                              >
                                Xóa
                              </button>
                            </div>
                          </div>
                        ) : !isSessionScheduled('afternoon') ? (
                          <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.78rem' }}>
                            — Nghỉ học
                          </div>
                        ) : student.createdAt && date < student.createdAt ? (
                          <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.78rem' }} title={`Học sinh vào lớp từ ${student.createdAt}`}>
                            — Chưa vào lớp
                          </div>
                        ) : isSessionClosed('afternoon') ? (
                          <div className={styles.sessionBox}>
                            <span
                              className={`${styles.sessionStatusPill} badge-absent`}
                              style={{
                                background: 'var(--color-absent-bg)',
                                color: 'var(--color-absent)',
                                border: '1px solid var(--color-absent-border)',
                              }}
                            >
                              Vắng không phép
                            </span>
                            <div className={styles.quickActionRow}>
                              <select
                                className={styles.statusMiniSelect}
                                value="absent"
                                onChange={(e) => {
                                  if (e.target.value !== 'absent' && e.target.value !== 'delete') {
                                    createOrUpdateStatus(null, student.id, 'afternoon', e.target.value as AttendanceStatus);
                                  }
                                }}
                              >
                                {ALL_STATUSES.map((s) => (
                                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className={styles.miniEditBtn}
                                title="Thêm phép / sửa trạng thái"
                                onClick={() => {
                                  setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                  setExcuseSession('afternoon');
                                  setExcuseStatus('excused');
                                  setExcuseNote('');
                                }}
                              >
                                Phép
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={styles.addExcuseBtn}
                            onClick={() => {
                              setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                              setExcuseSession('afternoon');
                              setExcuseStatus('excused');
                              setExcuseNote('');
                            }}
                          >
                            Điểm danh / Phép
                          </button>
                        )}
                      </td>

                      {/* Ca Tối - only shown when evening is scheduled */}
                      {isSessionScheduled('evening') && (
                        <td className={`${styles.colSession} ${styles.dayDivider}`}>
                          {evening ? (
                            <div className={styles.sessionBox}>
                              <span
                                className={`${styles.sessionStatusPill} badge-${evening.status}`}
                                style={{
                                  background: `var(--color-${evening.status}-bg)`,
                                  color: `var(--color-${evening.status})`,
                                  border: `1px solid var(--color-${evening.status}-border)`,
                                }}
                              >
                                {STATUS_LABELS[evening.status]}
                              </span>
                              {evening.checkInTime && (
                                <span className={styles.timePill}>
                                  {evening.checkInTime.substring(0, 5)}
                                </span>
                              )}
                              {evening.note ? (
                                <span
                                  className={styles.notePill}
                                  title={`Lý do: ${evening.note}`}
                                  onClick={() => {
                                    setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                    setExcuseSession('evening');
                                    setExcuseStatus(evening.status);
                                    setExcuseNote(evening.note || '');
                                  }}
                                >
                                  {evening.note}
                                </span>
                              ) : evening.status === 'excused' ? (
                                <button
                                  type="button"
                                  className={styles.addNoteLink}
                                  onClick={() => {
                                    setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                    setExcuseSession('evening');
                                    setExcuseStatus('excused');
                                    setExcuseNote('');
                                  }}
                                >
                                  Thêm lý do
                                </button>
                              ) : null}
                              <div className={styles.quickActionRow}>
                                <select
                                  className={styles.statusMiniSelect}
                                  value={evening.status}
                                  onChange={(e) => {
                                    if (e.target.value === 'delete') {
                                      deleteRecord(evening.id);
                                    } else {
                                      updateStatus(evening.id, e.target.value as AttendanceStatus);
                                    }
                                  }}
                                >
                                  {ALL_STATUSES.map((s) => (
                                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                                  ))}
                                  <option value="delete" style={{ color: 'var(--color-absent)' }}>Xóa</option>
                                </select>
                                <button
                                  type="button"
                                  className={styles.miniEditBtn}
                                  title="Sửa lý do / trạng thái"
                                  onClick={() => {
                                    setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                    setExcuseSession('evening');
                                    setExcuseStatus(evening.status);
                                    setExcuseNote(evening.note || '');
                                  }}
                                >
                                  Sửa
                                </button>
                                <button
                                  type="button"
                                  className={styles.miniDeleteBtn}
                                  title="Xóa lượt này"
                                  onClick={() => deleteRecord(evening.id)}
                                >
                                  Xóa
                                </button>
                              </div>
                            </div>
                          ) : student.createdAt && date < student.createdAt ? (
                            <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.78rem' }} title={`Học sinh vào lớp từ ${student.createdAt}`}>
                              — Chưa vào lớp
                            </div>
                          ) : isSessionClosed('evening') ? (
                            <div className={styles.sessionBox}>
                              <span
                                className={`${styles.sessionStatusPill} badge-absent`}
                                style={{
                                  background: 'var(--color-absent-bg)',
                                  color: 'var(--color-absent)',
                                  border: '1px solid var(--color-absent-border)',
                                }}
                              >
                                Vắng không phép
                              </span>
                              <div className={styles.quickActionRow}>
                                <select
                                  className={styles.statusMiniSelect}
                                  value="absent"
                                  onChange={(e) => {
                                    if (e.target.value !== 'absent' && e.target.value !== 'delete') {
                                      createOrUpdateStatus(null, student.id, 'evening', e.target.value as AttendanceStatus);
                                    }
                                  }}
                                >
                                  {ALL_STATUSES.map((s) => (
                                    <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  className={styles.miniEditBtn}
                                  title="Thêm phép / sửa trạng thái"
                                  onClick={() => {
                                    setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                    setExcuseSession('evening');
                                    setExcuseStatus('excused');
                                    setExcuseNote('');
                                  }}
                                >
                                  Phép
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className={styles.addExcuseBtn}
                              onClick={() => {
                                setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                                setExcuseSession('evening');
                                setExcuseStatus('excused');
                                setExcuseNote('');
                              }}
                            >
                              Điểm danh / Phép
                            </button>
                          )}
                        </td>
                      )}

                      {/* Tổng kết ngày */}
                      <td className={`${styles.colSummary} ${styles.sectionDividerLeft}`}>
                        {(() => {
                          if (student.createdAt && date < student.createdAt) {
                            return (
                              <span
                                className={styles.daySummaryPill}
                                style={{
                                  background: 'rgba(255, 255, 255, 0.04)',
                                  color: 'var(--color-text-muted)',
                                  border: '1px solid rgba(255, 255, 255, 0.08)',
                                }}
                                title={`Học sinh vào lớp từ ngày ${student.createdAt}`}
                              >
                                — Chưa vào lớp
                              </span>
                            );
                          }

                          const m = getEffectiveSessionStatus(row.morning, 'morning', student);
                          const a = getEffectiveSessionStatus(row.afternoon, 'afternoon', student);
                          const ev = getEffectiveSessionStatus(row.evening, 'evening', student);

                          if (viewSession === 'morning') {
                            const s = m || 'absent';
                            return (
                              <span
                                className={styles.daySummaryPill}
                                style={{
                                  background: `var(--color-${s}-bg)`,
                                  color: `var(--color-${s})`,
                                  border: `1px solid var(--color-${s}-border)`,
                                }}
                              >
                                {STATUS_LABELS[s]}
                              </span>
                            );
                          }

                          if (viewSession === 'afternoon') {
                            const s = a || 'absent';
                            return (
                              <span
                                className={styles.daySummaryPill}
                                style={{
                                  background: `var(--color-${s}-bg)`,
                                  color: `var(--color-${s})`,
                                  border: `1px solid var(--color-${s}-border)`,
                                }}
                              >
                                {STATUS_LABELS[s]}
                              </span>
                            );
                          }

                          if (viewSession === 'evening') {
                            const s = ev || 'absent';
                            return (
                              <span
                                className={styles.daySummaryPill}
                                style={{
                                  background: `var(--color-${s}-bg)`,
                                  color: `var(--color-${s})`,
                                  border: `1px solid var(--color-${s}-border)`,
                                }}
                              >
                                {STATUS_LABELS[s]}
                              </span>
                            );
                          }

                          const mSched = isSessionScheduled('morning');
                          const aSched = isSessionScheduled('afternoon');

                          if (mSched && aSched) {
                            if (m === 'present' && a === 'present') {
                              return (
                                <span
                                  className={styles.daySummaryPill}
                                  style={{
                                    background: 'var(--color-present-bg)',
                                    color: 'var(--color-present)',
                                    border: '1px solid var(--color-present-border)',
                                  }}
                                >
                                  Có mặt đủ
                                </span>
                              );
                            }
                            if (m === 'absent' && a === 'absent') {
                              return (
                                <span
                                  className={styles.daySummaryPill}
                                  style={{
                                    background: 'var(--color-absent-bg)',
                                    color: 'var(--color-absent)',
                                    border: '1px solid var(--color-absent-border)',
                                  }}
                                >
                                  Vắng cả ngày
                                </span>
                              );
                            }
                            if ((m === 'present' && a === 'absent') || (m === 'absent' && a === 'present')) {
                              return (
                                <span
                                  className={styles.daySummaryPill}
                                  style={{
                                    background: 'rgba(239, 68, 68, 0.15)',
                                    color: '#f87171',
                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                  }}
                                  title="Sinh viên chỉ đi 1 ca và vắng 1 ca"
                                >
                                  Vắng 1 ca
                                </span>
                              );
                            }
                            if (m === 'late' || a === 'late') {
                              return (
                                <span
                                  className={styles.daySummaryPill}
                                  style={{
                                    background: 'var(--color-late-bg)',
                                    color: 'var(--color-late)',
                                    border: '1px solid var(--color-late-border)',
                                  }}
                                >
                                  Đi muộn
                                </span>
                              );
                            }
                            if (m === 'excused' || a === 'excused') {
                              return (
                                <span
                                  className={styles.daySummaryPill}
                                  style={{
                                    background: 'var(--color-excused-bg)',
                                    color: 'var(--color-excused)',
                                    border: '1px solid var(--color-excused-border)',
                                  }}
                                >
                                  Có phép
                                </span>
                              );
                            }
                          }

                          return (
                            <span
                              className={styles.daySummaryPill}
                              style={{
                                background: `var(--color-${daySummary}-bg)`,
                                color: `var(--color-${daySummary})`,
                                border: `1px solid var(--color-${daySummary}-border)`,
                              }}
                            >
                              {STATUS_LABELS[daySummary]}
                            </span>
                          );
                        })()}
                      </td>

                      {/* Thao tác */}
                      <td className={styles.colAction}>
                        <button
                          type="button"
                          className={styles.actionBtn}
                          onClick={() => {
                            setExcuseModal({ studentId: student.id, name: student.name, dob: student.dob });
                          }}
                        >
                          Phép
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modern Excuse Modal */}
      {excuseModal && (
        <div className={styles.modalOverlay} onClick={() => setExcuseModal(null)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <h3 className={styles.modalTitle}>Cập nhật điểm danh</h3>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setExcuseModal(null)}
              >
                Đóng
              </button>
            </div>

            {/* Student card info */}
            <div className={styles.modalStudentInfo}>
              <div className={styles.avatar}>
                {getInitials(excuseModal.name)}
              </div>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  {excuseModal.name}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                  Ngày sinh: {excuseModal.dob || '—'}
                </div>
              </div>
            </div>

            {/* Segment: Session */}
            <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-secondary)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>
              Chọn Buổi Học
            </label>
            <div className={styles.sessionSegment}>
              <button
                type="button"
                className={`${styles.sessionSegmentBtn} ${excuseSession === 'morning' ? styles.sessionSegmentBtnActive : ''}`}
                onClick={() => setExcuseSession('morning')}
              >
                Buổi Sáng
              </button>
              <button
                type="button"
                className={`${styles.sessionSegmentBtn} ${excuseSession === 'afternoon' ? styles.sessionSegmentBtnActive : ''}`}
                onClick={() => setExcuseSession('afternoon')}
              >
                Buổi Chiều
              </button>
              {isSessionScheduled('evening') && (
                <button
                  type="button"
                  className={`${styles.sessionSegmentBtn} ${excuseSession === 'evening' ? styles.sessionSegmentBtnActive : ''}`}
                  onClick={() => setExcuseSession('evening')}
                >
                  Buổi Tối
                </button>
              )}
            </div>

            {/* Status Options Grid */}
            <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-secondary)', textTransform: 'uppercase', marginBottom: 6, display: 'block' }}>
              Trạng thái thiết lập
            </label>
            <div className={styles.statusRadioGrid}>
              <div
                className={`${styles.statusOption} ${excuseStatus === 'present' ? styles.statusOptionActive : ''}`}
                onClick={() => setExcuseStatus('present')}
              >
                Có mặt
              </div>
              <div
                className={`${styles.statusOption} ${excuseStatus === 'late' ? styles.statusOptionActive : ''}`}
                onClick={() => setExcuseStatus('late')}
              >
                Đi muộn
              </div>
              <div
                className={`${styles.statusOption} ${excuseStatus === 'absent' ? styles.statusOptionActive : ''}`}
                onClick={() => setExcuseStatus('absent')}
              >
                Vắng mặt
              </div>
              <div
                className={`${styles.statusOption} ${excuseStatus === 'excused' ? styles.statusOptionActive : ''}`}
                onClick={() => setExcuseStatus('excused')}
              >
                Có phép
              </div>
              <div
                className={`${styles.statusOption} ${styles.statusOptionDelete} ${excuseStatus === 'delete' ? styles.statusOptionDeleteActive : ''}`}
                onClick={() => setExcuseStatus('delete')}
              >
                Xóa bản ghi (Không có lượt điểm danh)
              </div>
            </div>

            {/* Note & Quick Reasons */}
            {excuseStatus !== 'delete' && (
              <>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-secondary)', textTransform: 'uppercase', marginBottom: 4, display: 'block' }}>
                  Lý do / Ghi chú
                </label>
                <input
                  className="input"
                  type="text"
                  placeholder="Ví dụ: Ốm có đơn, Gia đình có việc..."
                  value={excuseNote}
                  onChange={(e) => setExcuseNote(e.target.value)}
                  id="excuse-note"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />

                <div className={styles.quickReasonList}>
                  {QUICK_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      className={styles.quickReasonChip}
                      onClick={() => setExcuseNote(reason)}
                    >
                      + {reason}
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Modal Actions */}
            <div className={styles.modalActions}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setExcuseModal(null)}
              >
                Huỷ
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={submitExcuse}
                id="excuse-confirm"
              >
                Lưu xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {copyToastText && (
        <div className={styles.copyToast} role="status">
          <div className={styles.copyToastTitle}>✓ Đã copy danh sách vắng vào Clipboard</div>
          <pre className={styles.copyToastPreview}>{copyToastText}</pre>
        </div>
      )}
    </div>
  );
}
