export type AttendanceSession = 'morning' | 'afternoon' | 'evening';

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused';

export interface Student {
  id: number;
  orderNum: number;
  name: string;
  dob: string;
  deviceId?: string | null;
  faceDescriptor?: string | null;
  createdAt?: string | null; // YYYY-MM-DD: Ngày vào lớp
}

export interface AttendanceRecord {
  id: number;
  studentId: number;
  deviceId: string;
  date: string;
  session: AttendanceSession;
  status: AttendanceStatus;
  checkInTime: string | null;
  latitude: number | null;
  longitude: number | null;
  note: string | null;
  student?: Student;
}

export interface CustomLessonInfo {
  subject: string;
  room?: string;
  teacher?: string;
  periods?: string;
  note?: string; // VD: "Học bù", "Đổi lịch từ ngày 29/12/2026"
}

export interface SessionInfo {
  session: AttendanceSession;
  label: string;
  isScheduled?: boolean;
  isOpen: boolean;
  isOnTime: boolean;
  isLate: boolean;
  start: string;
  onTimeEnd: string;
  lateEnd: string;
  customLesson?: CustomLessonInfo | null;
}

export interface SessionStatusResponse {
  today: string;
  currentTime: string;
  sessions: SessionInfo[];
}

export interface DailyAttendanceRow {
  student: Student;
  morning: AttendanceRecord | null;
  afternoon: AttendanceRecord | null;
  evening?: AttendanceRecord | null;
}

export interface Settings {
  id: number;
  schoolLat: number;
  schoolLng: number;
  radiusMeters: number;
  morningStart: string;
  morningOnTimeEnd: string;
  morningLateEnd: string;
  afternoonStart: string;
  afternoonOnTimeEnd: string;
  afternoonLateEnd: string;
  eveningStart?: string;
  eveningOnTimeEnd?: string;
  eveningLateEnd?: string;
  schedule?: Record<string, string[]>;
  weeklySchedules?: Record<string, Record<string, string[]>>;
  customLessons?: Record<string, CustomLessonInfo>;
  startDate?: string;
}

