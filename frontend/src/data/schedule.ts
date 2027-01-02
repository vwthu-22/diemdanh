export interface ScheduleLesson {
  id: string;
  week: number;
  dayOfWeek: number; // 2..7 (2=Thứ 2, 3=Thứ 3... 7=Thứ 7)
  dayLabel: string; // 'Thứ 2', 'Thứ 3'...
  date: string; // 'YYYY-MM-DD'
  dateDisplay: string; // 'DD/MM/YYYY'
  classGroup: string; // 'CQP22'
  subject: string;
  credits: number;
  totalPeriods: number;
  format: string; // '3LT', '4THNT', '2LT+2TH', '4LT'...
  room: string;
  periods: string; // '1-3', '1-4', '6-9'...
  session: 'morning' | 'afternoon';
  sessionLabel: string; // 'Sáng' | 'Chiều'
  periodCount: number;
  teacher: string;
  badgeColor: string;
  accentColor: string;
  icon: string;
}

export const SCHEDULE_DATA: ScheduleLesson[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // TUẦN 23 (18/01/2027 – 24/01/2027) — HỌC KỲ 2, NĂM HỌC 2026-2027
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'na-t23-t3',
    week: 23,
    dayOfWeek: 3,
    dayLabel: 'Thứ 3',
    date: '2027-01-19',
    dateDisplay: '19/01/2027',
    classGroup: 'CQP22',
    subject: 'Nhiếp ảnh nghệ thuật',
    credits: 2,
    totalPeriods: 45,
    format: '4LT',
    room: '801A1',
    periods: '6-9',
    session: 'afternoon',
    sessionLabel: 'Chiều',
    periodCount: 4,
    teacher: 'Đặng Đức Thành',
    badgeColor: '#38bdf8',
    accentColor: '#0284c7',
    icon: '📷',
  },
  {
    id: 'qp1-t23-t4',
    week: 23,
    dayOfWeek: 4,
    dayLabel: 'Thứ 4',
    date: '2027-01-20',
    dateDisplay: '20/01/2027',
    classGroup: 'CQP22',
    subject: 'Nghệ thuật Quay phim 1',
    credits: 4,
    totalPeriods: 90,
    format: '2LT+2TH',
    room: '702A1',
    periods: '6-9',
    session: 'afternoon',
    sessionLabel: 'Chiều',
    periodCount: 4,
    teacher: 'Vũ Thanh Quang',
    badgeColor: '#a855f7',
    accentColor: '#7e22ce',
    icon: '🎥',
  },
  {
    id: 'dp-t23-t5',
    week: 23,
    dayOfWeek: 5,
    dayLabel: 'Thứ 5',
    date: '2027-01-21',
    dateDisplay: '21/01/2027',
    classGroup: 'CQP22',
    subject: 'Dựng phim',
    credits: 3,
    totalPeriods: 75,
    format: '3LT',
    room: '801A1',
    periods: '1-3',
    session: 'morning',
    sessionLabel: 'Sáng',
    periodCount: 3,
    teacher: 'Vũ Hồng Trang',
    badgeColor: '#06b6d4',
    accentColor: '#0e7490',
    icon: '🎬',
  },
  {
    id: 'na-t23-t6',
    week: 23,
    dayOfWeek: 6,
    dayLabel: 'Thứ 6',
    date: '2027-01-22',
    dateDisplay: '22/01/2027',
    classGroup: 'CQP22',
    subject: 'Nhiếp ảnh nghệ thuật',
    credits: 2,
    totalPeriods: 45,
    format: '4LT',
    room: '802A1',
    periods: '1-4',
    session: 'morning',
    sessionLabel: 'Sáng',
    periodCount: 4,
    teacher: 'Đặng Đức Thành',
    badgeColor: '#38bdf8',
    accentColor: '#0284c7',
    icon: '📷',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // TUẦN 24 (25/01/2027 – 31/01/2027) — HỌC KỲ 2, NĂM HỌC 2026-2027
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'qp1-t24-t2',
    week: 24,
    dayOfWeek: 2,
    dayLabel: 'Thứ 2',
    date: '2027-01-25',
    dateDisplay: '25/01/2027',
    classGroup: 'CQP22',
    subject: 'Nghệ thuật Quay phim 1',
    credits: 4,
    totalPeriods: 90,
    format: '2LT+2TH',
    room: '702A1',
    periods: '6-9',
    session: 'afternoon',
    sessionLabel: 'Chiều',
    periodCount: 4,
    teacher: 'Vũ Thanh Quang',
    badgeColor: '#a855f7',
    accentColor: '#7e22ce',
    icon: '🎥',
  },
  {
    id: 'na-t24-t3',
    week: 24,
    dayOfWeek: 3,
    dayLabel: 'Thứ 3',
    date: '2027-01-26',
    dateDisplay: '26/01/2027',
    classGroup: 'CQP22',
    subject: 'Nhiếp ảnh nghệ thuật',
    credits: 2,
    totalPeriods: 45,
    format: '4LT',
    room: '801A1',
    periods: '6-9',
    session: 'afternoon',
    sessionLabel: 'Chiều',
    periodCount: 4,
    teacher: 'Đặng Đức Thành',
    badgeColor: '#38bdf8',
    accentColor: '#0284c7',
    icon: '📷',
  },
  {
    id: 'dp-t24-t5',
    week: 24,
    dayOfWeek: 5,
    dayLabel: 'Thứ 5',
    date: '2027-01-28',
    dateDisplay: '28/01/2027',
    classGroup: 'CQP22',
    subject: 'Dựng phim',
    credits: 3,
    totalPeriods: 75,
    format: '3LT',
    room: '801A1',
    periods: '1-3',
    session: 'morning',
    sessionLabel: 'Sáng',
    periodCount: 3,
    teacher: 'Vũ Hồng Trang',
    badgeColor: '#06b6d4',
    accentColor: '#0e7490',
    icon: '🎬',
  },
  {
    id: 'na-t24-t6',
    week: 24,
    dayOfWeek: 6,
    dayLabel: 'Thứ 6',
    date: '2027-01-29',
    dateDisplay: '29/01/2027',
    classGroup: 'CQP22',
    subject: 'Nhiếp ảnh nghệ thuật',
    credits: 2,
    totalPeriods: 45,
    format: '4THNT',
    room: 'Ngoài trời',
    periods: '6-9',
    session: 'afternoon',
    sessionLabel: 'Chiều',
    periodCount: 4,
    teacher: 'Đặng Đức Thành',
    badgeColor: '#38bdf8',
    accentColor: '#0284c7',
    icon: '📷',
  },
];

export const WEEKS_LIST = [
  { week: 23, label: 'Tuần 23 (18/01 – 24/01/2027)', from: '2027-01-18', to: '2027-01-24' },
  { week: 24, label: 'Tuần 24 (25/01 – 31/01/2027)', from: '2027-01-25', to: '2027-01-31' },
];

/** Lấy lịch học theo ngày cụ thể (YYYY-MM-DD) */
export function getLessonsByDate(dateStr: string): ScheduleLesson[] {
  return SCHEDULE_DATA.filter((item) => item.date === dateStr);
}

/** Lấy lịch học của ngày hôm nay */
export function getTodayLessons(): ScheduleLesson[] {
  const today = new Date().toLocaleDateString('en-CA');
  return getLessonsByDate(today);
}

/**
 * Lấy ngày Thứ 2 đầu tuần (YYYY-MM-DD) của bất kỳ ngày nào
 */
export function getMondayOfWeek(dateStr: string): string {
  const parts = dateStr.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  const date = new Date(Date.UTC(y, m - 1, d));
  const day = date.getUTCDay(); // 0 = Chủ Nhật, 1 = Thứ 2, ...
  const diff = (day === 0 ? -6 : 1) - day;
  date.setUTCDate(date.getUTCDate() + diff);
  return date.toISOString().slice(0, 10);
}

/**
 * Bản đồ các ca học theo Thời khóa biểu chuẩn của CQP22 (Học kỳ 2)
 * Tự động tạo từ SCHEDULE_DATA
 */
export const TIMETABLE_WEEKLY_SCHEDULES: Record<string, Record<string, string[]>> = (() => {
  const map: Record<string, Record<string, string[]>> = {};
  for (const w of WEEKS_LIST) {
    map[w.from] = {
      '0': [],
      '1': [],
      '2': [],
      '3': [],
      '4': [],
      '5': [],
      '6': [],
    };
  }
  for (const lesson of SCHEDULE_DATA) {
    const monday = getMondayOfWeek(lesson.date);
    if (!map[monday]) {
      map[monday] = { '0': [], '1': [], '2': [], '3': [], '4': [], '5': [], '6': [] };
    }
    const [y, m, d] = lesson.date.split('-').map(Number);
    const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const dayKey = String(day);
    if (!map[monday][dayKey].includes(lesson.session)) {
      map[monday][dayKey].push(lesson.session);
    }
  }
  return map;
})();

/**
 * Lấy lịch học theo Thời khóa biểu của một tuần bất kỳ (theo ngày Thứ 2 của tuần)
 */
export function getTimetableScheduleForWeek(mondayStr: string): Record<string, string[]> | null {
  return TIMETABLE_WEEKLY_SCHEDULES[mondayStr] || null;
}

/**
 * Lấy các bài học của một ngày và ca học cụ thể (morning / afternoon / evening)
 */
export function getLessonsForDateAndSession(dateStr: string, session: string): ScheduleLesson[] {
  return SCHEDULE_DATA.filter((l) => l.date === dateStr && l.session === session);
}

/** Danh sách các môn học trong TKB kèm giảng viên và phòng mặc định */
export const SUBJECT_CATALOG: Array<{
  subject: string;
  teacher: string;
  room: string;
  periods: string;
}> = (() => {
  const seen = new Map<string, { subject: string; teacher: string; room: string; periods: string }>();
  for (const lesson of SCHEDULE_DATA) {
    if (!seen.has(lesson.subject)) {
      seen.set(lesson.subject, {
        subject: lesson.subject,
        teacher: lesson.teacher,
        room: lesson.room,
        periods: lesson.periods,
      });
    }
  }
  return Array.from(seen.values());
})();
