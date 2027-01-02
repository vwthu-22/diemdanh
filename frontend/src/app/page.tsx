'use client';
import { useEffect, useState, useCallback, useMemo, lazy, Suspense } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { getLessonsByDate } from '@/data/schedule';
import { Student, SessionStatusResponse, SessionInfo, AttendanceRecord, AttendanceSession } from '@/types';
import styles from './page.module.css';

const FaceVerifyModal = lazy(() => import('./FaceVerifyModal'));
const FaceEnrollModal = lazy(() => import('./FaceEnrollModal'));

const SESSION_LABELS: Record<AttendanceSession, string> = {
  morning: 'Buổi Sáng',
  afternoon: 'Buổi Chiều',
  evening: 'Buổi Tối',
};

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  present: { label: 'Có mặt', className: styles.statusPresent },
  late:    { label: 'Muộn',   className: styles.statusLate },
  absent:  { label: 'Vắng',   className: styles.statusAbsent },
  excused: { label: 'Có phép', className: styles.statusExcused },
};

function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem('cqp22_device_id');
  if (!id) {
    id = 'dev_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem('cqp22_device_id', id);
  }
  return id;
}

function getStoredStudent(): { id: number; name: string } | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('cqp22_student');
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export default function StudentPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<{ id: number; name: string } | null>(null);
  const [selectedStudentFull, setSelectedStudentFull] = useState<Student | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [sessionStatus, setSessionStatus] = useState<SessionStatusResponse | null>(null);
  const [myRecords, setMyRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [currentTime, setCurrentTime] = useState('');
  const [faceVerifySession, setFaceVerifySession] = useState<AttendanceSession | null>(null);
  const [showFaceEnroll, setShowFaceEnroll] = useState(false);
  const [faceMsg, setFaceMsg] = useState<string | null>(null);

  // Update clock every second
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const h = String(now.getHours()).padStart(2, '0');
      const m = String(now.getMinutes()).padStart(2, '0');
      const s = String(now.getSeconds()).padStart(2, '0');
      setCurrentTime(`${h}:${m}:${s}`);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  const [isDeviceBound, setIsDeviceBound] = useState(false);

  // Check if this device is already bound to a student
  const checkDeviceBinding = useCallback(async () => {
    const deviceId = getOrCreateDeviceId();
    try {
      const r = await api.get<{ bound: boolean; student: Student | null }>(
        `/attendance/device-binding?deviceId=${deviceId}`,
      );
      if (r.data.bound && r.data.student) {
        setIsDeviceBound(true);
        const boundSt = r.data.student;
        setSelectedStudent({ id: boundSt.id, name: boundSt.name });
        setSelectedStudentFull(boundSt);
        localStorage.setItem('cqp22_student', JSON.stringify({ id: boundSt.id, name: boundSt.name }));
      } else {
        setIsDeviceBound(false);
      }
    } catch {}
  }, []);

  // Load students
  useEffect(() => {
    api.get<Student[]>('/students').then((r) => {
      setStudents(r.data);
      const stored = getStoredStudent();
      if (stored) {
        // Validate if stored student is still in the valid student list
        const found = r.data.find((s) => s.name === stored.name || s.id === stored.id);
        if (found) {
          setSelectedStudent({ id: found.id, name: found.name });
          setSelectedStudentFull(found);
        } else {
          localStorage.removeItem('cqp22_student');
          setSelectedStudent(null);
          setSelectedStudentFull(null);
        }
      }
    });
    checkDeviceBinding();
  }, [checkDeviceBinding]);

  const fetchStatus = useCallback(async () => {
    try {
      const r = await api.get<SessionStatusResponse>('/attendance/session-status');
      setSessionStatus(r.data);
    } catch {}
  }, []);

  const fetchMyRecords = useCallback(async () => {
    const deviceId = getOrCreateDeviceId();
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    try {
      const r = await api.get<AttendanceRecord[]>(`/attendance/my-status?deviceId=${deviceId}&date=${today}`);
      setMyRecords(r.data);
    } catch {}
  }, []);

  useEffect(() => {
    fetchStatus();
    fetchMyRecords();
    checkDeviceBinding();
    const interval = setInterval(() => {
      fetchStatus();
      fetchMyRecords();
      checkDeviceBinding();
    }, 30000);
    return () => clearInterval(interval);
  }, [fetchStatus, fetchMyRecords, checkDeviceBinding]);

  // Đồng bộ selectedStudentFull với danh sách students mới nhất (bao gồm faceDescriptor)
  useEffect(() => {
    if (selectedStudent && students.length > 0) {
      const found = students.find((s) => s.id === selectedStudent.id);
      if (found) {
        setSelectedStudentFull(found);
      }
    }
  }, [students, selectedStudent]);

  const selectStudent = (student: Student) => {
    const stored = { id: student.id, name: student.name };
    setSelectedStudent(stored);
    setSelectedStudentFull(student);
    localStorage.setItem('cqp22_student', JSON.stringify(stored));
    setShowPicker(false);
  };

  // Tự đăng ký khuôn mặt từ trang chính
  const handleSelfEnrollFace = async (descriptor: number[]) => {
    if (!selectedStudentFull) return;
    try {
      await api.put(`/students/${selectedStudentFull.id}/face-descriptor`, { descriptor });
      // Cập nhật local state để phản ánh ngay
      const updated = { ...selectedStudentFull, faceDescriptor: JSON.stringify(descriptor) };
      setSelectedStudentFull(updated);
      setStudents((prev) => prev.map((s) => s.id === updated.id ? updated : s));
      setShowFaceEnroll(false);
      setFaceMsg('Khuôn mặt đã được đăng ký! Hệ thống sẽ yêu cầu quét mặt khi điểm danh từ bây giờ.');
      setTimeout(() => setFaceMsg(null), 4000);
    } catch {
      setFaceMsg('Lỗi đăng ký khuôn mặt, vui lòng thử lại');
      setTimeout(() => setFaceMsg(null), 3000);
    }
  };

  const getPositionWithFallback = (): Promise<GeolocationPosition> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Trình duyệt không hỗ trợ GPS. Vui lòng dùng Chrome/Safari trên điện thoại!'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        resolve,
        (err) => {
          if (err.code === 1) {
            reject(new Error('Bạn đã chặn quyền truy cập vị trí GPS. Hãy bật quyền Vị trí cho trình duyệt và thử lại!'));
            return;
          }
          // Fallback to standard accuracy when indoors (e.g. Hội trường) or high-accuracy times out
          navigator.geolocation.getCurrentPosition(
            resolve,
            (fallbackErr) => {
              if (fallbackErr.code === 1) {
                reject(new Error('Bạn đã chặn quyền truy cập vị trí GPS. Hãy bật quyền Vị trí cho trình duyệt và thử lại!'));
              } else if (fallbackErr.code === 3) {
                reject(new Error('Hết thời gian lấy vị trí GPS. Hãy kiểm tra lại định vị trên máy và thử lại!'));
              } else {
                reject(new Error('Không lấy được vị trí GPS hiện tại. Hãy bật GPS / Wi-Fi và thử lại!'));
              }
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 },
          );
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      );
    });
  };

  const doCheckIn = useCallback(async (session: AttendanceSession) => {
    if (!selectedStudent) {
      setMessage({ text: 'Vui lòng chọn tên của bạn trước!', type: 'error' });
      setShowPicker(true);
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const position = await getPositionWithFallback();

      const deviceId = getOrCreateDeviceId();
      const r = await api.post('/attendance/checkin', {
        studentId: selectedStudent.id,
        deviceId,
        session,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });

      setMessage({ text: r.data.message, type: r.data.status === 'late' ? 'info' : 'success' });
      fetchMyRecords();
      fetchStatus();
      checkDeviceBinding();
    } catch (err: any) {
      const rawMsg = err?.response?.data?.message || err?.message;
      const errMsg = Array.isArray(rawMsg)
        ? rawMsg.join(', ')
        : rawMsg || 'Có lỗi xảy ra. Vui lòng thử lại!';
      setMessage({ text: errMsg, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [selectedStudent, fetchMyRecords, fetchStatus, checkDeviceBinding]);

  const checkIn = (session: AttendanceSession) => {
    if (!selectedStudent) {
      setMessage({ text: 'Vui lòng chọn tên của bạn trước khi bấm điểm danh!', type: 'error' });
      setShowPicker(true);
      return;
    }
    // Nếu sinh viên đã đăng ký khuôn mặt, yêu cầu quét mặt trước
    if (selectedStudentFull?.faceDescriptor) {
      setFaceVerifySession(session);
    } else {
      doCheckIn(session);
    }
  };

  const todayStr = sessionStatus?.today || new Date().toLocaleDateString('en-CA');
  const [ty, tm, td] = todayStr.split('-');
  const dayNames = ['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy'];
  const dayName = dayNames[new Date(todayStr).getDay()];

  const todayLessons = useMemo(() => {
    type TodayLessonItem = {
      id: string;
      session: AttendanceSession;
      sessionLabel: string;
      subject: string;
      room: string;
      teacher: string;
      periods: string;
      accentColor?: string;
      note?: string;
    };

    const tkbLessons = getLessonsByDate(todayStr);
    if (!sessionStatus) {
      return tkbLessons.map((l): TodayLessonItem => ({
        id: l.id,
        session: l.session,
        sessionLabel: l.sessionLabel,
        subject: l.subject,
        room: l.room,
        teacher: l.teacher,
        periods: l.periods,
        accentColor: l.accentColor,
      }));
    }

    const merged: TodayLessonItem[] = [];

    const sessionList: AttendanceSession[] = ['morning', 'afternoon', 'evening'];
    for (const sess of sessionList) {
      const sInfo = sessionStatus.sessions.find((s) => s.session === sess);
      const custom = sInfo?.customLesson;
      const tkb = tkbLessons.filter((l) => l.session === sess);

      if (sInfo && sInfo.isScheduled === false) {
        // Admin đã tắt buổi này thành Nghỉ
        continue;
      }

      if (custom?.subject) {
        merged.push({
          id: `custom-${todayStr}-${sess}`,
          session: sess,
          sessionLabel: sess === 'morning' ? 'Sáng' : sess === 'afternoon' ? 'Chiều' : 'Tối',
          subject: custom.subject,
          room: custom.room || tkb[0]?.room || '',
          teacher: custom.teacher || tkb[0]?.teacher || '',
          periods: custom.periods || tkb[0]?.periods || '',
          accentColor: '#3b82f6',
          note: custom.note,
        });
      } else {
        for (const l of tkb) {
          merged.push({
            id: l.id,
            session: l.session,
            sessionLabel: l.sessionLabel,
            subject: l.subject,
            room: l.room,
            teacher: l.teacher,
            periods: l.periods,
            accentColor: l.accentColor,
          });
        }
      }
    }

    return merged;
  }, [todayStr, sessionStatus]);

  const getRecordForSession = (session: AttendanceSession) =>
    myRecords.find((r) => r.session === session) || null;

  return (
    <div className={styles.page}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.logo}>
            <div>
              <div className={styles.logoTitle}>CQP 22</div>
              <div className={styles.logoSub}>Trường Cao đẳng Truyền hình</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Link href="/admin" className={`btn btn-secondary ${styles.adminLink}`} id="link-header-admin">
              Quản lý
            </Link>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        {/* Date & Time Card */}
        <div className={`card ${styles.timeCard} fade-in`}>
          <div className={styles.dayLabel}>{dayName}</div>
          <div className={styles.dateDisplay}>{td}/{tm}/{ty}</div>
          <div className={styles.clockDisplay}>{currentTime}</div>
        </div>

        {/* Today's Schedule Banner */}
        {todayLessons.length > 0 ? (
          <div
            className="card fade-in"
            style={{
              padding: '14px 18px',
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.1), rgba(139, 92, 246, 0.1))',
              border: '1px solid rgba(99, 102, 241, 0.3)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#60a5fa', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 6 }}>
                Môn học hôm nay ({todayLessons.length} ca)
              </span>
              <Link
                href="/schedule"
                style={{ fontSize: '0.78rem', color: '#38bdf8', textDecoration: 'none', fontWeight: 600 }}
              >
                Xem TKB đầy đủ →
              </Link>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {todayLessons.map((l) => (
                <div
                  key={l.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(15, 23, 42, 0.6)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#f8fafc', lineHeight: 1.35 }}>
                      {l.subject}
                      {l.note && (
                        <span style={{
                          marginLeft: 8,
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          color: '#fbbf24',
                          background: 'rgba(245, 158, 11, 0.14)',
                          border: '1px solid rgba(245, 158, 11, 0.3)',
                          padding: '1px 7px',
                          borderRadius: 6,
                        }}>
                          {l.note}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: 3 }}>
                      {l.room
                        ? l.room.toLowerCase().includes('ngoài trời')
                          ? l.room
                          : `Phòng ${l.room}`
                        : 'Phòng: Chưa rõ'}
                      {l.teacher ? ` • GV: ${l.teacher}` : ''}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '4px 9px',
                      borderRadius: 6,
                      background: l.session === 'morning' ? 'rgba(245, 158, 11, 0.18)' : 'rgba(59, 130, 246, 0.18)',
                      color: l.session === 'morning' ? '#fbbf24' : '#60a5fa',
                      border: l.session === 'morning' ? '1px solid rgba(245, 158, 11, 0.3)' : '1px solid rgba(59, 130, 246, 0.3)',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    {l.sessionLabel}{l.periods ? ` • Tiết ${l.periods}` : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            className="card fade-in"
            style={{
              padding: '12px 18px',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: '0.84rem', color: '#94a3b8' }}>
              Hôm nay lớp CQP 22 không có lịch học
            </span>
            <Link href="/schedule" style={{ fontSize: '0.78rem', color: '#38bdf8', textDecoration: 'none', fontWeight: 600 }}>
              Xem thời khóa biểu →
            </Link>
          </div>
        )}

        {/* Student Selector */}
        <div className={`card ${styles.studentCard} fade-in`}>
          <div className={styles.studentCardTitle} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Bạn là ai?</span>
            {isDeviceBound && (
              <span style={{ fontSize: '0.72rem', color: 'var(--color-present)', fontWeight: 600 }}>
                Máy đã liên kết
              </span>
            )}
          </div>
          {selectedStudent ? (
            <div className={styles.selectedStudentInfo}>
              <div className={styles.selectedName}>{selectedStudent.name}</div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {selectedStudentFull?.faceDescriptor ? (
                  <span style={{
                    fontSize: '0.72rem', color: '#22c55e', fontWeight: 700,
                    background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)',
                    padding: '2px 8px', borderRadius: 5,
                  }}>Khuôn mặt OK</span>
                ) : (
                  <button
                    style={{
                      fontSize: '0.72rem', fontWeight: 600, padding: '3px 10px', borderRadius: 6,
                      border: '1px solid rgba(59,130,246,0.4)', background: 'rgba(59,130,246,0.12)',
                      color: '#60a5fa', cursor: 'pointer', fontFamily: 'inherit',
                    }}
                    onClick={() => setShowFaceEnroll(true)}
                    id="btn-face-enroll"
                  >Đăng ký khuôn mặt</button>
                )}
                {!isDeviceBound ? (
                  <button
                    className={`btn btn-secondary btn-sm`}
                    onClick={() => setShowPicker(true)}
                    id="student-change-btn"
                  >Đổi</button>
                ) : (
                  <span
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--color-text-muted)',
                      background: 'rgba(255,255,255,0.06)',
                      padding: '3px 8px',
                      borderRadius: 6,
                      border: '1px solid rgba(255,255,255,0.1)',
                    }}
                    title="Thiết bị này đã được cố định vào bạn. Nếu đổi điện thoại, vui lòng báo giáo viên reset!"
                  >Cố định máy</span>
                )}
              </div>
            </div>
          ) : (
            <button
              className={`btn btn-primary w-full`}
              onClick={() => setShowPicker(true)}
            >Chọn tên của bạn</button>
          )}
        </div>

        {/* Face message */}
        {faceMsg && (
          <div className="fade-in" style={{
            padding: '10px 14px', borderRadius: 10, fontSize: '0.82rem', fontWeight: 500,
            background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', color: '#86efac',
          }}>{faceMsg}</div>
        )}

        {/* Feedback Message (visible right above check-in cards) */}
        {message && (
          <div className={`${styles.message} ${styles[`message-${message.type}`]} fade-in`} role="alert">
            {message.text}
          </div>
        )}

        {/* Student Picker Modal */}
        {showPicker && (
          <div className={styles.modalOverlay} onClick={() => setShowPicker(false)}>
            <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
              <div className={styles.modalHeader}>
                <h3>Chọn tên của bạn</h3>
                <button onClick={() => setShowPicker(false)} className={styles.modalClose}>Đóng</button>
              </div>
              <div className={styles.studentList}>
                {students.map((s) => (
                  <button
                    key={s.id}
                    className={`${styles.studentItem} ${selectedStudent?.id === s.id ? styles.studentItemActive : ''}`}
                    onClick={() => selectStudent(s)}
                  >
                    <span className={styles.studentNum}>{s.orderNum}</span>
                    <span className={styles.studentName}>{s.name}</span>
                    {s.faceDescriptor && (
                      <span style={{ fontSize: '0.7rem', color: '#22c55e', fontWeight: 600, marginLeft: 'auto' }}>Khuôn mặt</span>
                    )}
                    {selectedStudent?.id === s.id && <span className={styles.checkmark}>Đã chọn</span>}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Check-in Section: Trực tiếp theo Thời khóa biểu */}
        {sessionStatus && (
          <div className={`${styles.sessionsGrid} fade-in`}>
            {todayLessons.length === 0 && !sessionStatus.sessions.some((s) => s.isScheduled) ? (
              <div
                className="card fade-in"
                style={{
                  gridColumn: '1 / -1',
                  padding: '24px 20px',
                  textAlign: 'center',
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: 14,
                }}
              >
                <div style={{ fontSize: '2.4rem', marginBottom: 8 }}>🏖️</div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#f8fafc' }}>
                  Hôm nay lớp CQP 22 không có lịch học
                </div>
                <p style={{ color: '#94a3b8', fontSize: '0.84rem', marginTop: 6, marginBottom: 14 }}>
                  Theo Thời khóa biểu, hôm nay cả lớp được nghỉ. Không có ca điểm danh nào cần thực hiện.
                </p>
                <Link
                  href="/schedule"
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  📅 Xem Thời khóa biểu tuần này →
                </Link>
              </div>
            ) : todayLessons.length > 0 ? (
              todayLessons.map((lesson) => {
                const session = sessionStatus.sessions.find((s) => s.session === lesson.session);
                const record = getRecordForSession(lesson.session as AttendanceSession);
                const statusInfo = record ? STATUS_MAP[record.status] : null;

                return (
                  <div
                    key={lesson.id}
                    className={`card ${styles.sessionCard}`}
                    style={{ borderLeft: `4px solid ${lesson.accentColor || 'var(--color-primary)'}` }}
                  >
                    <div className={styles.sessionHeader}>
                      <div>
                        <div
                          style={{
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            color: lesson.session === 'morning' ? '#fbbf24' : '#60a5fa',
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                          }}
                        >
                          Ca {lesson.sessionLabel}
                          {lesson.periods ? ` • Tiết ${lesson.periods}` : ''}
                          {lesson.room
                            ? ` • ${lesson.room.toLowerCase().includes('ngoài trời') ? lesson.room : `P.${lesson.room}`}`
                            : ''}
                        </div>
                        <div className={styles.sessionLabel} style={{ fontSize: '1.1rem', marginTop: 2 }}>
                          {lesson.subject}
                        </div>
                        {lesson.note && (
                          <div style={{
                            display: 'inline-block',
                            marginTop: 4,
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            color: '#fbbf24',
                            background: 'rgba(245, 158, 11, 0.14)',
                            border: '1px solid rgba(245, 158, 11, 0.3)',
                            padding: '2px 8px',
                            borderRadius: 6,
                          }}>
                            {lesson.note}
                          </div>
                        )}
                        {lesson.teacher && (
                          <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: 2 }}>
                            Giảng viên: {lesson.teacher}
                          </div>
                        )}
                      </div>
                      <div
                        className={`${styles.sessionTimeBadge} ${
                          session?.isScheduled === false
                            ? styles.sessionClosed
                            : session?.isOpen
                            ? session.isOnTime
                              ? styles.sessionOpen
                              : styles.sessionLate
                            : styles.sessionClosed
                        }`}
                      >
                        {session?.isScheduled === false
                          ? 'Báo nghỉ'
                          : session?.isOpen
                          ? session.isOnTime
                            ? 'Đang mở'
                            : 'Muộn'
                          : 'Đã đóng'}
                      </div>
                    </div>

                    <div className={styles.sessionTime}>
                      Thời gian: {session?.start} – {session?.lateEnd}
                      <span className={styles.onTimeHint}>(Đúng giờ trước {session?.onTimeEnd})</span>
                    </div>

                    {record ? (
                      <div className={styles.checkedInState}>
                        <div className={`${styles.statusBig} ${statusInfo?.className}`}>
                          {statusInfo?.label}
                        </div>
                        <div className={styles.checkInTime}>
                          Đã điểm danh môn {lesson.subject} lúc {record.checkInTime?.substring(0, 5)}
                        </div>
                      </div>
                    ) : session?.isScheduled === false ? (
                      <div className={styles.closedState}>
                        Ca này được báo nghỉ theo Thời khóa biểu
                      </div>
                    ) : session?.isOpen ? (
                      <button
                        className={`btn btn-primary btn-lg w-full ${styles.checkinBtn}`}
                        onClick={() => checkIn(lesson.session as AttendanceSession)}
                        disabled={loading}
                      >
                        {loading ? (
                          <>
                            <div className="spinner" /> Đang xử lý...
                          </>
                        ) : (
                          `Điểm danh: ${lesson.subject}`
                        )}
                      </button>
                    ) : (
                      <div className={styles.closedState}>
                        Cổng điểm danh đã đóng
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              // Fallback khi không có bài học trong TKB nhưng có ca được mở
              sessionStatus.sessions
                .filter((s) => s.isScheduled)
                .map((session) => {
                  const record = getRecordForSession(session.session);
                  const statusInfo = record ? STATUS_MAP[record.status] : null;

                  return (
                    <div key={session.session} className={`card ${styles.sessionCard}`}>
                      <div className={styles.sessionHeader}>
                        <div className={styles.sessionLabel}>{session.label}</div>
                        <div
                          className={`${styles.sessionTimeBadge} ${
                            session.isOpen
                              ? session.isOnTime
                                ? styles.sessionOpen
                                : styles.sessionLate
                              : styles.sessionClosed
                          }`}
                        >
                          {session.isOpen ? (session.isOnTime ? 'Đang mở' : 'Muộn') : 'Đã đóng'}
                        </div>
                      </div>

                      <div className={styles.sessionTime}>
                        Thời gian: {session.start} – {session.lateEnd}
                        <span className={styles.onTimeHint}>(Đúng giờ trước {session.onTimeEnd})</span>
                      </div>

                      {record ? (
                        <div className={styles.checkedInState}>
                          <div className={`${styles.statusBig} ${statusInfo?.className}`}>
                            {statusInfo?.label}
                          </div>
                          <div className={styles.checkInTime}>
                            Điểm danh lúc {record.checkInTime?.substring(0, 5)}
                          </div>
                        </div>
                      ) : session.isOpen ? (
                        <button
                          className={`btn btn-primary btn-lg w-full ${styles.checkinBtn}`}
                          onClick={() => checkIn(session.session)}
                          disabled={loading}
                        >
                          {loading ? (
                            <>
                              <div className="spinner" /> Đang xử lý...
                            </>
                          ) : (
                            'Điểm danh ngay'
                          )}
                        </button>
                      ) : (
                        <div className={styles.closedState}>Cổng điểm danh đã đóng</div>
                      )}
                    </div>
                  );
                })
            )}

            {/* Extra: Ca Tối nếu được xếp lịch sự kiện riêng mà chưa có môn học */}
            {todayLessons.length > 0 &&
              sessionStatus.sessions
                .filter((s) => s.session === 'evening' && s.isScheduled && !todayLessons.some((l) => l.session === 'evening'))
                .map((session) => {
                  const record = getRecordForSession(session.session);
                  const statusInfo = record ? STATUS_MAP[record.status] : null;

                  return (
                    <div key="evening-extra" className={`card ${styles.sessionCard}`}>
                      <div className={styles.sessionHeader}>
                        <div className={styles.sessionLabel}>{session.label} (Sự kiện)</div>
                        <div
                          className={`${styles.sessionTimeBadge} ${
                            session.isOpen
                              ? session.isOnTime
                                ? styles.sessionOpen
                                : styles.sessionLate
                              : styles.sessionClosed
                          }`}
                        >
                          {session.isOpen ? (session.isOnTime ? 'Đang mở' : 'Muộn') : 'Đã đóng'}
                        </div>
                      </div>

                      <div className={styles.sessionTime}>
                        Thời gian: {session.start} – {session.lateEnd}
                      </div>

                      {record ? (
                        <div className={styles.checkedInState}>
                          <div className={`${styles.statusBig} ${statusInfo?.className}`}>
                            {statusInfo?.label}
                          </div>
                          <div className={styles.checkInTime}>
                            Điểm danh lúc {record.checkInTime?.substring(0, 5)}
                          </div>
                        </div>
                      ) : session.isOpen ? (
                        <button
                          className={`btn btn-primary btn-lg w-full ${styles.checkinBtn}`}
                          onClick={() => checkIn(session.session)}
                          disabled={loading}
                        >
                          {loading ? (
                            <>
                              <div className="spinner" /> Đang xử lý...
                            </>
                          ) : (
                            'Điểm danh Ca Tối'
                          )}
                        </button>
                      ) : (
                        <div className={styles.closedState}>Cổng điểm danh đã đóng</div>
                      )}
                    </div>
                  );
                })}
          </div>
        )}

        {/* Footer note */}
        <p className={`${styles.footerNote} text-muted text-center`}>
          {selectedStudentFull?.faceDescriptor
            ? 'Hệ thống sẽ yêu cầu quét khuôn mặt trước khi điểm danh'
            : 'Điểm danh yêu cầu có mặt tại trường và bật GPS'
          }
        </p>
      </main>

      {/* Bottom Navigation Bar */}
      <footer className={styles.bottomBar}>
        <div className={styles.bottomBarInner}>
          <Link href="/" className={`${styles.bottomNavBtn} ${styles.bottomNavBtnActive}`} id="btn-bottom-checkin">
            <span>Điểm danh</span>
          </Link>
          <Link href="/schedule" className={styles.bottomNavBtn} id="btn-bottom-schedule">
            <span>Thời khóa biểu</span>
          </Link>
          <Link href="/about" className={styles.bottomNavBtn} id="btn-bottom-about">
            <span>Về chúng tôi</span>
          </Link>
        </div>
      </footer>

      {/* Face Verify Modal — hiện khi sinh viên có khuôn mặt đăng ký và nhấn Điểm danh */}
      {faceVerifySession && selectedStudentFull?.faceDescriptor && (
        <Suspense fallback={null}>
          <FaceVerifyModal
            studentName={selectedStudentFull.name}
            storedDescriptor={JSON.parse(selectedStudentFull.faceDescriptor)}
            onVerified={() => {
              const session = faceVerifySession;
              setFaceVerifySession(null);
              doCheckIn(session);
            }}
            onClose={() => setFaceVerifySession(null)}
          />
        </Suspense>
      )}

      {/* Face Enroll Modal — người dùng tự đăng ký khuôn mặt */}
      {showFaceEnroll && selectedStudentFull && (
        <Suspense fallback={null}>
          <FaceEnrollModal
            studentName={selectedStudentFull.name}
            onSave={handleSelfEnrollFace}
            onClose={() => setShowFaceEnroll(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
