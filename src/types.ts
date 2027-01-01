/**
 * Types and interfaces for the Legacy Karate Club web application.
 */

export interface Admission {
  id: string;             // Document ID in Firestore
  studentId: string;      // Formatted ID: LKCP-YYYY-XXX
  fullName: string;
  dob: string;
  age: number;
  gender: 'male' | 'female' | 'other';
  parentName: string;
  phone: string;
  whatsApp: string;
  email: string;
  address: string;
  batch: string;          // Selected batch name
  beltLevel: string;      // Current belt color
  photoUrl: string;       // Compressed image as base64 string
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;      // Milliseconds timestamp
  updatedAt: number;      // Milliseconds timestamp
  approvedAt?: number;
  rejectedAt?: number;
  branch?: string;        // Selected Karate Training Branch
  coachName?: string;     // Automated assigned coach based on branch selection
  feesStatus?: 'Paid' | 'Unpaid'; // Track student fee status
  schoolName?: string;    // School / college / institution name
  lastCelebratedYear?: number; // The calendar year in which the student's birthday was marked celebrated
  paidMonths?: string[];   // Array of YYYY-MM formatted strings representing months paid
  lastPaymentDate?: number;
  termsAccepted?: boolean;
  dataPrivacyAccepted?: boolean;
  consentTimestamp?: number;
}

export interface BranchInfoStatic {
  id: string;
  name: string;
  coach: string;
}

export const DOJO_BRANCHES: BranchInfoStatic[] = [
  {
    id: 'manaji-nagar',
    name: 'Manaji Nagar Branch',
    coach: 'Maruti Jadhav Sir 2nd dan Black Belt'
  },
  {
    id: 'bhumkar-bridge',
    name: 'Bhumkar Bridge Branch',
    coach: 'Shivraj jejure Sir 2nd dan Black belt'
  },
  {
    id: 'jambulwadi-lakeview',
    name: 'Jambulwadi Lake View Branch',
    coach: 'Shital Samindar Mam assistant Coach'
  }
];

export interface BatchInfo {
  id: string;
  name: string;
  ageGroup: string;
  timing: string;
  days: string;
  focus: string;
  price: string;
  coaches?: string; // Comma-separated list or formatted name of assigned coaches
}

export interface CoachInfo {
  name: string;
  rank: string;
  role: string;
  experience: string;
  bio: string;
  image: string;
}

export const BELT_LEVELS = [
  { name: 'White Belt', color: 'border-slate-300 text-slate-300 bg-slate-900', bgClass: '#ffffff' },
  { name: 'Yellow', color: 'border-yellow-400 text-yellow-400 bg-slate-900', bgClass: '#facc15' },
  { name: 'Orange', color: 'border-orange-500 text-orange-500 bg-slate-900', bgClass: '#f97316' },
  { name: 'Green', color: 'border-emerald-500 text-emerald-500 bg-slate-900', bgClass: '#10b981' },
  { name: 'Blue', color: 'border-blue-500 text-blue-500 bg-slate-900', bgClass: '#3b82f6' },
  { name: 'Purple', color: 'border-purple-500 text-purple-500 bg-slate-900', bgClass: '#a855f7' },
  { name: 'Red', color: 'border-red-500 text-red-500 bg-slate-900', bgClass: '#ef4444' },
  { name: 'Brown', color: 'border-amber-700 text-amber-700 bg-slate-900', bgClass: '#b45309' },
  { name: 'Brown 1+2', color: 'border-amber-800 text-amber-800 bg-slate-900', bgClass: '#92400e' },
  { name: 'Brown 3+4', color: 'border-amber-900 text-amber-900 bg-slate-900', bgClass: '#78350f' },
  { name: 'Black 1st Dan', color: 'border-red-600 text-red-600 bg-black', bgClass: '#000000' }
] as const;

export const BATCH_TIMINGS: BatchInfo[] = [
  {
    id: 'little-tigers',
    name: 'Little Tigers',
    ageGroup: 'Kids (Ages 4 - 7)',
    timing: '05:00 PM - 06:00 PM / 06:00 PM - 07:00 PM / 07:00 PM - 08:00 PM',
    days: '6 Days a week (Mon - Sat)',
    focus: 'Coordination, Discipline, Focus & Fun Karate Basics built for young champions starting from Age 4',
    price: 'Free Trial Included · Monthly Fee on Enquiry'
  },
  {
    id: 'young-warriors5-14',
    name: 'Young Warriors',
    ageGroup: 'Youth (Ages 8 - 14)',
    timing: '05:00 PM - 06:00 PM / 06:00 PM - 07:00 PM / 07:00 PM - 08:00 PM',
    days: '6 Days a week (Mon - Sat)',
    focus: 'Self-Defense drills, Kata, Sparring (Kumite) & Strength. Multi-slot evening options.',
    price: 'Free Trial Included · Monthly Fee on Enquiry'
  },
  {
    id: 'elite-dojo-15-plus',
    name: 'Elite Dojo (Adults & Teens)',
    ageGroup: 'Teens & Adults (15+)',
    timing: '05:00 PM - 06:00 PM / 06:00 PM - 07:00 PM / 07:00 PM - 08:00 PM',
    days: '6 Days a week (Mon - Sat)',
    focus: 'Advanced Kata, Defensive Combat, Olympic Sparring & Mastery. Multi-slot evening options.',
    price: 'Free Trial Included · Monthly Fee on Enquiry'
  },
  {
    id: 'online-mentor',
    name: 'Online 1-on-1 Program',
    ageGroup: 'Adults & Kids (Flexible Time)',
    timing: 'Custom Morning & Evening Slots',
    days: 'Choose or Drop Text for Custom Slots',
    focus: 'Dedicated 1-on-1 private coaching, adult self-defense, and flexible virtual Shotokan belt promotions.',
    price: 'Flexible Plans · Trial Available'
  }
];

export type ExamSessionStatus =
  | 'registration_open'
  | 'exam_day_live'
  | 'results_published'
  | 'closed';

export const PAST_EXAMS_ARCHIVE_ID = 'past-exams-archive';

export interface ExamSchedule {
  id: string;
  examDate: string;
  beltLevel: string;
  venueDetails: string;
  prerequisites: string;
  sessionStatus?: ExamSessionStatus;
  isActiveSession?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type GradeValue = 'A+' | 'A' | 'B+' | 'B' | 'C' | 'F';

export interface DisciplineGrades {
  run?: GradeValue;
  jump?: GradeValue;
  sidesitups?: GradeValue;
  kicks?: GradeValue;
  conditionChecking?: GradeValue;
  kata?: GradeValue;
  kumite?: GradeValue;
}

export interface ExamRegistration {
  id: string; // Document ID in Firestore
  studentId: string;
  studentName: string;
  parentName: string;
  parentPhone: string;
  branch: string;
  coachName: string;
  currentBelt: string;
  targetBelt: string;
  status: 'pending' | 'approved' | 'passed' | 'failed';
  feesStatus: 'Paid' | 'Pending';
  examScheduleId?: string;
  examDate?: string;
  venueDetails?: string;
  grade?: string;
  remarks?: string;
  schoolName?: string;
  disciplinesGrades?: DisciplineGrades;
  examinerName?: string;
  gradedAt?: number;
  isPublished?: boolean;
  resultViewLocked?: boolean;
  resultViewedAt?: number;
  resultViewedCount?: number;
  checkedIn?: boolean;
  checkInTime?: string;
  checkInTimestamp?: number;
  createdAt: number;
  updatedAt: number;
}

export function findBeltIndex(beltName?: string | null): number {
  if (!beltName) return 0;
  const clean = beltName.split('(')[0].toLowerCase().trim();
  if (!clean) return 0;

  // Check exact match first so "Brown" doesn't match "Brown 1+2" accidentally
  const exactIdx = BELT_LEVELS.findIndex((b) => b.name.toLowerCase() === clean);
  if (exactIdx !== -1) return exactIdx;

  // Handle descriptive suffixes like "Brown 1+2 (3rd Kyu)" or "Yellow Belt (9th Kyu)"
  // Iterate from highest rank down so specific names match first
  for (let i = BELT_LEVELS.length - 1; i >= 0; i--) {
    const bName = BELT_LEVELS[i].name.toLowerCase();
    if (clean.includes(bName) || bName.includes(clean)) {
      return i;
    }
  }
  return 0;
}

export function getNextBeltName(currentBeltName?: string | null): string {
  const idx = findBeltIndex(currentBeltName);
  if (idx < BELT_LEVELS.length - 1) {
    return BELT_LEVELS[idx + 1].name;
  }
  return BELT_LEVELS[BELT_LEVELS.length - 1].name;
}

export const GRADE_POINTS: Record<GradeValue, number> = {
  'A+': 4.3,
  'A': 4.0,
  'B+': 3.3,
  'B': 3.0,
  'C': 2.0,
  'F': 0.0
};

export function calculateOverallGrade(disciplines?: DisciplineGrades): GradeValue | undefined {
  if (!disciplines) return undefined;
  const values = Object.values(disciplines).filter((v): v is GradeValue => Boolean(v));
  if (values.length === 0) return undefined;

  let totalPoints = 0;
  values.forEach((g) => {
    totalPoints += GRADE_POINTS[g] ?? 0;
  });

  const avg = totalPoints / values.length;
  if (avg >= 4.1) return 'A+';
  if (avg >= 3.6) return 'A';
  if (avg >= 3.1) return 'B+';
  if (avg >= 2.5) return 'B';
  if (avg >= 1.5) return 'C';
  return 'F';
}

export interface ReceiptItem {
  id: string;
  description: string;
  amount: number;
}

export interface Receipt {
  id?: string;
  receiptNo: string;
  date: string;
  studentId: string;
  studentName: string;
  parentName: string;
  phone: string;
  whatsApp: string;
  email: string;
  address: string;
  branch: string;
  batch: string;
  beltLevel: string;
  paymentMode: string;
  items: ReceiptItem[];
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  remarks: string;
  createdAt: number;
}

export interface ParentQuery {
  id: string; // Document ID in Firestore
  parentName: string;
  childName?: string;
  phone: string;
  email?: string;
  queryType: string;
  message: string;
  status: 'new' | 'in_progress' | 'resolved';
  followUpNotes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AttendanceRecord {
  id?: string;
  studentId: string;
  studentName: string;
  date: string; // YYYY-MM-DD
  branch: string;
  status: 'present' | 'absent';
  markedAt: number;
  markedBy?: string;
}

export function isExcludedSchool(schoolName?: string | null): boolean {
  if (!schoolName) return false;
  const normalized = schoolName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return normalized.includes('aryan') || normalized.includes('vasundhara');
}

export function getCurrentMonthKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatMonthKey(key: string): string {
  const parts = key.split('-');
  if (parts.length < 2) return key;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const date = new Date(year, month, 1);
  return date.toLocaleString('default', { month: 'long', year: 'numeric' });
}

export function getShortMonthKey(key: string): string {
  const parts = key.split('-');
  if (parts.length < 2) return key;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const date = new Date(year, month, 1);
  return date.toLocaleString('default', { month: 'short', year: 'numeric' });
}

// System starts fee tracking from November 2026 (no fake past months)
export const FEE_SYSTEM_START_MONTH = '2026-11';

export function getUnpaidMonths(student: Admission, currentKey: string = getCurrentMonthKey()): string[] {
  const paidSet = new Set(student.paidMonths || []);
  const unpaid: string[] = [];

  // Parse start year/month (November 2026) and currentKey
  const [startYear, startMonth] = FEE_SYSTEM_START_MONTH.split('-').map(Number);
  const [currYear, currMonth] = currentKey.split('-').map(Number);

  // If currentKey is prior to start month, only evaluate currentKey
  if (currYear < startYear || (currYear === startYear && currMonth < startMonth)) {
    if (!paidSet.has(currentKey)) {
      unpaid.push(currentKey);
    }
    return unpaid;
  }

  // Iterate from launch month up to currentKey
  let y = startYear;
  let m = startMonth;
  while (y < currYear || (y === currYear && m <= currMonth)) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (!paidSet.has(key)) {
      unpaid.push(key);
    }
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }

  return unpaid;
}

export function generateMonthlyFeeWhatsAppMessage(student: Admission, unpaidMonths: string[]): string {
  const formattedMonthNames = unpaidMonths.map(formatMonthKey).join(', ');
  const periodText = unpaidMonths.length <= 1
    ? `for *${formattedMonthNames || formatMonthKey(getCurrentMonthKey())}*`
    : `for *${formattedMonthNames}* (${unpaidMonths.length} months)`;

  return `🥋 *LIONS KARATE CLUB PUNE*

Dear Parent of *${student.fullName}*,

This is a gentle reminder regarding the monthly karate training fee ${periodText}. Fees are kindly collected between the *1st and 10th of every month*.

Please complete the payment at your earliest convenience. If already paid, kindly ignore this message.

Thank you!
*Sensei Maruti Jadhav* · 📞 +91 90496 88172`;
}

export type AchievementDiscipline = 'Karate' | 'Kickboxing' | 'Self-Defense';

export interface Achievement {
  id: string;
  studentName: string;
  photoUrl: string;
  rankMedal: string;
  tournamentName: string;
  discipline: AchievementDiscipline;
  year: string;
  isPublished: boolean;
  isFeatured: boolean;
  displayOrder?: number;
  createdAt: number;
  updatedAt: number;
}

export const ACHIEVEMENTS_UPDATED_EVENT = 'lkcp:achievements-updated';

export function notifyAchievementsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ACHIEVEMENTS_UPDATED_EVENT));
  }
}

export const DEFAULT_ACHIEVEMENTS: Achievement[] = [
  {
    id: 'vedika-jadhav-zp-2026',
    studentName: 'Vedika Jadhav',
    photoUrl: '',
    rankMedal: '1st Rank / Gold',
    tournamentName: 'ZP School Kickboxing Game',
    discipline: 'Kickboxing',
    year: '2026–27',
    isPublished: true,
    isFeatured: true,
    displayOrder: 1,
    createdAt: 1764300000000,
    updatedAt: 1764300000000
  },
  {
    id: 'hindavi-bhushan-wanve-zp-2026',
    studentName: 'Hindavi Bhushan Wanve',
    photoUrl: '',
    rankMedal: '3rd Rank / Bronze',
    tournamentName: 'ZP School Karate Game',
    discipline: 'Karate',
    year: '2026–27',
    isPublished: true,
    isFeatured: true,
    displayOrder: 2,
    createdAt: 1764300000001,
    updatedAt: 1764300000001
  }
];

export type DojoVideoCategory = 'Training' | 'Kata' | 'Tournament' | 'Self-Defense';
export type DojoVideoSourceType = 'cloudinary' | 'youtube';

export interface DojoVideo {
  id: string;
  title: string;
  videoUrl: string;
  sourceType: DojoVideoSourceType;
  thumbnailUrl?: string;
  category: DojoVideoCategory;
  description?: string;
  isPublished: boolean;
  isFeatured: boolean;
  displayOrder?: number;
  createdAt: number;
  updatedAt: number;
}

export const DOJO_VIDEOS_UPDATED_EVENT = 'lkcp:videos-updated';

export function notifyDojoVideosUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DOJO_VIDEOS_UPDATED_EVENT));
  }
}

export const DEFAULT_DOJO_VIDEOS: DojoVideo[] = [
  {
    id: 'dojo-live-practice-session',
    title: 'Evening Dojo Live Practice & Drills',
    videoUrl:
      'https://res.cloudinary.com/dlzdagymx/video/upload/q_auto/f_auto/v1781891366/WhatsApp_Video_2026-06-19_at_9.51.10_PM_pog0dc.mp4',
    sourceType: 'cloudinary',
    thumbnailUrl:
      'https://res.cloudinary.com/dlzdagymx/video/upload/so_1,q_auto,f_auto,w_800/v1781891366/WhatsApp_Video_2026-06-19_at_9.51.10_PM_pog0dc.jpg',
    category: 'Training',
    description:
      'Disciplined Shotokan stances, punch combinations, and partner conditioning at our Narhe headquarters.',
    isPublished: true,
    isFeatured: true,
    displayOrder: 1,
    createdAt: 1764305000000,
    updatedAt: 1764305000000
  },
  {
    id: 'individual-kata-speed-form',
    title: 'Individual Kata Form & Speed Drill',
    videoUrl:
      'https://res.cloudinary.com/dlzdagymx/video/upload/q_auto/f_auto/v1784001539/WhatsApp_Video_2026-07-14_at_9.23.13_AM_sve0ia.mp4',
    sourceType: 'cloudinary',
    thumbnailUrl:
      'https://res.cloudinary.com/dlzdagymx/video/upload/so_1,q_auto,f_auto,w_800/v1784001539/WhatsApp_Video_2026-07-14_at_9.23.13_AM_sve0ia.jpg',
    category: 'Kata',
    description:
      'Precision balance, timing, and kime power demonstrated in solo Shotokan Kata grading practice.',
    isPublished: true,
    isFeatured: false,
    displayOrder: 2,
    createdAt: 1764305000001,
    updatedAt: 1764305000001
  },
  {
    id: 'synchronized-team-kata',
    title: 'Synchronized Team Kata Showcase',
    videoUrl:
      'https://res.cloudinary.com/dlzdagymx/video/upload/q_auto/f_auto/v1783699434/Kata_hcvwxf.mp4',
    sourceType: 'cloudinary',
    thumbnailUrl:
      'https://res.cloudinary.com/dlzdagymx/video/upload/so_1,q_auto,f_auto,w_800/v1783699434/Kata_hcvwxf.jpg',
    category: 'Kata',
    description:
      'Group rhythm and synchronized belt-test form practiced for District and ZP School competitions.',
    isPublished: true,
    isFeatured: false,
    displayOrder: 3,
    createdAt: 1764305000002,
    updatedAt: 1764305000002
  }
];

export interface ParentReview {
  id: string;
  authorName: string;
  studentContext: string;
  branchArea: string;
  rating: number;
  reviewText: string;
  isPublished: boolean;
  isFeatured: boolean;
  displayOrder?: number;
  createdAt: number;
  updatedAt: number;
}

export const PARENT_REVIEWS_UPDATED_EVENT = 'lkcp:reviews-updated';

export function notifyParentReviewsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PARENT_REVIEWS_UPDATED_EVENT));
  }
}

export const DEFAULT_PARENT_REVIEWS: ParentReview[] = [
  {
    id: 'review-rajesh-kulkarni',
    authorName: 'Rajesh Kulkarni',
    studentContext: 'Parent of Aarav (Age 9, Orange Belt)',
    branchArea: 'Manaji Nagar HQ, Narhe',
    rating: 5,
    reviewText:
      'The discipline Aarav learned here is remarkable. His focus at school improved noticeably, and he carries himself with genuine respect.',
    isPublished: true,
    isFeatured: true,
    displayOrder: 1,
    createdAt: 1764310000000,
    updatedAt: 1764310000000
  },
  {
    id: 'review-priya-sharma',
    authorName: 'Priya Sharma',
    studentContext: 'Parent of Ananya (Age 7, Yellow Belt)',
    branchArea: 'Dhayari & Narhe',
    rating: 5,
    reviewText:
      'Coaches are supportive yet structured. Within months, Ananya built real self-defense awareness, stronger fitness, and lasting confidence.',
    isPublished: true,
    isFeatured: true,
    displayOrder: 2,
    createdAt: 1764310000001,
    updatedAt: 1764310000001
  },
  {
    id: 'review-amit-deshmukh',
    authorName: 'Amit Deshmukh',
    studentContext: 'Parent of Kabir (Age 11, Green Belt)',
    branchArea: 'Bhumkar Bridge & Jambulwadi',
    rating: 5,
    reviewText:
      'My son Kabir channels his energy productively now and won a gold medal in regional Kumite. Truly the best karate dojo in Narhe Pune.',
    isPublished: true,
    isFeatured: false,
    displayOrder: 3,
    createdAt: 1764310000002,
    updatedAt: 1764310000002
  }
];

export type ExamCandidateAttendance = 'unmarked' | 'present' | 'absent';
export type ExamCandidateStatus = 'registered' | 'passed' | 'failed';

export interface ExamEvent {
  id: string;
  title: string;
  examDate: string;
  venueDetails: string;
  registrationOpen: boolean;
  examDayOpen?: boolean;
  resultsPublished: boolean;
  isActive: boolean;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export const MAX_EXAM_RESULT_CHECKS = 5;

export interface ExamCandidate {
  id: string; // Firestore document ID: <eventKey>__LKCP-EX-001
  examId: string; // Temporary badge ID: LKCP-EX-001 (or legacy EX-001)
  badgeNumber: number; // Numeric hand/badge serial: 1, 2, 15...
  eventId: string;
  studentId?: string; // Optional permanent club Roll ID: LKCP-YYYY-XXX
  registrationType?: 'existing' | 'new';
  examTitle?: string;
  examDate?: string;
  venueDetails?: string;
  studentName: string;
  parentName?: string;
  parentPhone?: string;
  branch: string;
  schoolName?: string;
  currentBelt: string;
  targetBelt: string;
  feesStatus?: string;
  attendance: ExamCandidateAttendance;
  grade?: GradeValue | '';
  status: ExamCandidateStatus;
  remarks?: string;
  examinerName?: string;
  isPublished: boolean;
  resultViewLocked?: boolean;
  resultViewedAt?: number;
  resultViewedCount?: number;
  gradedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ExamStudentRecord {
  id: string; // stu_<phoneKey>_<nameSlug>
  studentId?: string; // Optional permanent club Roll ID: LKCP-YYYY-XXX
  phoneKey: string; // normalized last 10 digits
  studentName: string;
  parentName?: string;
  parentPhone: string;
  branch: string;
  schoolName?: string;
  currentBelt: string;
  lastTargetBelt?: string;
  lastExamId?: string;
  lastEventId?: string;
  lastGrade?: string;
  lastStatus?: ExamCandidateStatus;
  totalExams?: number;
  createdAt: number;
  updatedAt: number;
}

export function normalizePhoneKey10(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function buildExamStudentDocId(phoneKey: string, studentName: string): string {
  const safePhone = (phoneKey || '0000000000').replace(/[^a-zA-Z0-9]/g, '').slice(-12) || '0';
  const nameSlug =
    studentName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'student';
  return `stu_${safePhone}_${nameSlug}`.slice(0, 120);
}

export const PASSING_GRADES: GradeValue[] = ['A+', 'A', 'B+', 'B', 'C'];

export function isPassingGrade(grade?: string | null): boolean {
  if (!grade) return false;
  return PASSING_GRADES.includes(grade.trim().toUpperCase() as GradeValue);
}

export function formatBadgeExamId(badgeNumber: number): string {
  const safeNum = Math.max(1, Math.floor(badgeNumber));
  return `LKCP-EX-${String(safeNum).padStart(3, '0')}`;
}

export function formatLegacyBadgeExamId(badgeNumber: number): string {
  const safeNum = Math.max(1, Math.floor(badgeNumber));
  return `EX-${String(safeNum).padStart(3, '0')}`;
}

export function normalizeExamBadgeQuery(rawInput: string): {
  examId: string | null;
  legacyExamId: string | null;
  badgeNumber: number | null;
} {
  const cleaned = rawInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleaned) return { examId: null, legacyExamId: null, badgeNumber: null };

  // Match LKCP-EX-001, EX-001, or pure numeric serial 1..99999 (does NOT steal 10-digit phones or LKCP-2026-101 Roll IDs)
  const badgeMatch = cleaned.match(/^(?:(?:LKCP)?EX(\d{1,5})|(\d{1,5}))$/);
  if (!badgeMatch) return { examId: null, legacyExamId: null, badgeNumber: null };

  const digitsOnly = badgeMatch[1] || badgeMatch[2];
  if (!digitsOnly) return { examId: null, legacyExamId: null, badgeNumber: null };

  const parsed = parseInt(digitsOnly, 10);
  if (isNaN(parsed) || parsed < 1 || parsed > 99999) {
    return { examId: null, legacyExamId: null, badgeNumber: null };
  }

  return {
    examId: formatBadgeExamId(parsed),
    legacyExamId: formatLegacyBadgeExamId(parsed),
    badgeNumber: parsed
  };
}
