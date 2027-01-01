import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import html2pdf from 'html2pdf.js';
import confetti from 'canvas-confetti';
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileCheck2,
  HeartHandshake,
  Lock,
  MapPin,
  MessageCircle,
  Printer,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus
} from 'lucide-react';
import { db, generateTemporaryExamId } from '../firebase';
import {
  Admission,
  BELT_LEVELS,
  DOJO_BRANCHES,
  ExamCandidate,
  ExamEvent,
  ExamStudentRecord,
  MAX_EXAM_RESULT_CHECKS,
  buildExamStudentDocId,
  findBeltIndex,
  getNextBeltName,
  isPassingGrade,
  normalizeExamBadgeQuery,
  normalizePhoneKey10
} from '../types';
import { CANONICAL_LOGO_URL, CANONICAL_PRIMARY_PHONE } from '../seoData';
import { safeLocalStorage } from '../utils/storage';
import {
  getBeltColorHex,
  renderBeltStatusPosterBlob,
  renderExamAdmitCardBlob,
  renderRegistrationStatusPosterBlob
} from '../utils/examStatusPoster';

interface BeltExamPortalProps {
  initialMode?: 'register' | 'result';
  initialExamId?: string;
}

interface CombinedStudentMatch {
  key: string;
  studentId?: string;
  studentName: string;
  parentName?: string;
  parentPhone: string;
  branch: string;
  schoolName?: string;
  currentBelt: string;
  source: 'club' | 'history';
}

const LAST_EXAM_ID_KEY = 'lkcp_last_temp_exam_id';
const LAST_EXAM_EVENT_KEY = 'lkcp_last_temp_event_id';

function expandRollIdCandidates(raw: string): string[] {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return [];
  const set = new Set<string>([cleaned]);
  const digits = cleaned.replace(/\D/g, '');
  if (digits && !cleaned.startsWith('LKCPEX') && !cleaned.startsWith('EX')) {
    const serial = parseInt(digits.slice(-4), 10);
    if (!isNaN(serial) && serial > 0 && digits.length <= 8) {
      const p3 = String(serial).padStart(3, '0');
      const p4 = String(serial).padStart(4, '0');
      const y = new Date().getFullYear();
      [y, y - 1, y - 2].forEach((yr) => {
        set.add(`LKCP-${yr}-${p3}`);
        set.add(`LKCP-${yr}-${p4}`);
        set.add(`LKCP-${yr}-${serial}`);
      });
    }
  }
  return Array.from(set);
}

export default function BeltExamPortal({
  initialMode = 'register',
  initialExamId = ''
}: BeltExamPortalProps) {
  const [mode, setMode] = useState<'register' | 'result'>(initialExamId ? 'result' : initialMode);
  const [regTab, setRegTab] = useState<'existing' | 'new'>('existing');

  // Events state (one-time bounded read, no onSnapshot)
  const [eventsLoading, setEventsLoading] = useState(true);
  const [events, setEvents] = useState<ExamEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');

  // Tab 1 Existing Club Student Search state
  const [existingQueryInput, setExistingQueryInput] = useState('');
  const [existingMatches, setExistingMatches] = useState<CombinedStudentMatch[]>([]);
  const [existingLookupLoading, setExistingLookupLoading] = useState(false);
  const [existingSearched, setExistingSearched] = useState(false);
  const [linkedStudentId, setLinkedStudentId] = useState('');
  const [appliedProfileKey, setAppliedProfileKey] = useState('');

  // Registration form fields
  const [studentName, setStudentName] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [branch, setBranch] = useState(DOJO_BRANCHES[0].name);
  const [schoolName, setSchoolName] = useState('');
  const [currentBelt, setCurrentBelt] = useState<string>(BELT_LEVELS[0].name);
  const [targetBelt, setTargetBelt] = useState<string>(getNextBeltName(BELT_LEVELS[0].name));
  const [feesStatus, setFeesStatus] = useState<'Pay at Dojo' | 'Paid'>('Pay at Dojo');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Confirmation Official Admit Card + Status Poster state
  const [registeredPass, setRegisteredPass] = useState<ExamCandidate | null>(null);
  const [wasDuplicateRegistration, setWasDuplicateRegistration] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [admitActionBusy, setAdmitActionBusy] = useState<'idle' | 'admit' | 'poster'>('idle');
  const [admitFeedback, setAdmitFeedback] = useState('');

  // Tab 2 returning student backend auto-suggest state
  const [matchedStudents, setMatchedStudents] = useState<ExamStudentRecord[]>([]);
  const [lookupStudentLoading, setLookupStudentLoading] = useState(false);
  const lastQueriedPhoneRef = useRef<string>('');

  // Result lookup & 5-check counter state
  const [savedRecentId, setSavedRecentId] = useState<string>(
    () => safeLocalStorage.getItem(LAST_EXAM_ID_KEY) || ''
  );
  const [lookupInput, setLookupInput] = useState<string>(initialExamId || '');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [foundCandidates, setFoundCandidates] = useState<ExamCandidate[]>([]);
  const [activeCandidateIndex, setActiveCandidateIndex] = useState(0);
  const [sessionUnlockedIds, setSessionUnlockedIds] = useState<Record<string, boolean>>({});
  const [lockedCandidateIds, setLockedCandidateIds] = useState<Record<string, boolean>>({});

  // Certificate modal & PDF download state
  const [showCertModal, setShowCertModal] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Ceremonial wax-seal & 9:16 Result Status Poster state
  const [unsealedIds, setUnsealedIds] = useState<Record<string, boolean>>({});
  const [unsealingId, setUnsealingId] = useState<string | null>(null);
  const [showPosterModal, setShowPosterModal] = useState(false);
  const [posterBusyAction, setPosterBusyAction] = useState<'idle' | 'sharing' | 'downloading'>('idle');
  const [posterFeedback, setPosterFeedback] = useState('');
  const [posterLogoFailed, setPosterLogoFailed] = useState(false);

  useEffect(() => {
    setMode(initialExamId ? 'result' : initialMode);
    if (initialExamId) {
      setLookupInput(initialExamId);
    }
  }, [initialMode, initialExamId]);

  const fetchExamEvents = async () => {
    setEventsLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'exam_events'), limit(20)));
      const loaded: ExamEvent[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamEvent, 'id'>) }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setEvents(loaded);
      const openList = loaded.filter((e) => e.registrationOpen);
      const preferred =
        openList.find((e) => e.isActive) ||
        openList[0] ||
        loaded.find((e) => e.isActive) ||
        loaded[0];
      if (preferred) {
        setSelectedEventId((prev) => prev || preferred.id);
      }
    } catch (err) {
      console.error('Error loading exam events:', err);
    } finally {
      setEventsLoading(false);
    }
  };

  useEffect(() => {
    fetchExamEvents();
  }, []);

  const openEvents = useMemo(() => events.filter((e) => e.registrationOpen), [events]);

  // Global Result Tab Gate: stays CLOSED until Admin clicks Publish Results on at least 1 event
  const isAnyResultTabOpen = useMemo(
    () => events.some((ev) => ev.resultsPublished === true),
    [events]
  );

  const selectedEvent = useMemo(
    () => openEvents.find((e) => e.id === selectedEventId) || openEvents[0] || null,
    [openEvents, selectedEventId]
  );

  const eventById = useMemo(() => {
    const map = new Map<string, ExamEvent>();
    events.forEach((ev) => map.set(ev.id, ev));
    return map;
  }, [events]);

  const applyCombinedMatch = (match: CombinedStudentMatch) => {
    setStudentName(match.studentName);
    if (match.parentName) setParentName(match.parentName);
    if (match.parentPhone) setParentPhone(match.parentPhone);
    if (match.branch) setBranch(match.branch);
    if (match.schoolName) setSchoolName(match.schoolName);
    const savedBelt = match.currentBelt || BELT_LEVELS[0].name;
    setCurrentBelt(savedBelt);
    setTargetBelt(getNextBeltName(savedBelt));
    setLinkedStudentId(match.studentId || '');
    setAppliedProfileKey(match.key);
    setFormError('');
  };

  const handleSwitchRegTab = (tab: 'existing' | 'new') => {
    setRegTab(tab);
    setFormError('');
    if (tab === 'new') {
      setLinkedStudentId('');
      setAppliedProfileKey('');
      setExistingMatches([]);
      setExistingSearched(false);
    }
  };

  // Search saved Club Admissions + Exam Student History by LKCP Roll ID or Mobile Number
  const handleFindExistingStudent = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const raw = existingQueryInput.trim();
    if (!raw) return;

    setExistingLookupLoading(true);
    setExistingSearched(true);
    setFormError('');

    try {
      const mergedMap = new Map<string, CombinedStudentMatch>();
      const phoneKey = normalizePhoneKey10(raw);
      const rollCandidates = expandRollIdCandidates(raw);

      const upsertMatch = (entry: CombinedStudentMatch) => {
        const key = `${entry.studentName.trim().toLowerCase()}__${normalizePhoneKey10(entry.parentPhone)}`;
        const prev = mergedMap.get(key);
        if (!prev) {
          mergedMap.set(key, { ...entry, key });
        } else {
          const prevBeltIdx = findBeltIndex(prev.currentBelt);
          const nextBeltIdx = findBeltIndex(entry.currentBelt);
          mergedMap.set(key, {
            ...prev,
            key,
            studentId: entry.studentId || prev.studentId,
            parentName: prev.parentName || entry.parentName,
            schoolName: prev.schoolName || entry.schoolName,
            branch: prev.branch || entry.branch,
            currentBelt: nextBeltIdx >= prevBeltIdx ? entry.currentBelt : prev.currentBelt,
            source: entry.studentId || prev.studentId ? 'club' : 'history'
          });
        }
      };

      const ingestAdmission = (adm: Admission) => {
        upsertMatch({
          key: '',
          studentId: adm.studentId || '',
          studentName: adm.fullName || 'Student',
          parentName: adm.parentName || '',
          parentPhone: adm.phone || adm.whatsApp || '',
          branch: adm.branch || DOJO_BRANCHES[0].name,
          schoolName: adm.schoolName || '',
          currentBelt: adm.beltLevel || BELT_LEVELS[0].name,
          source: 'club'
        });
      };

      // 1. Search club admissions by Roll ID
      if (rollCandidates.length > 0) {
        try {
          const rollSnap = await getDocs(
            query(collection(db, 'admissions'), where('studentId', 'in', rollCandidates.slice(0, 10)), limit(10))
          );
          rollSnap.docs.forEach((d) => ingestAdmission({ id: d.id, ...(d.data() as Omit<Admission, 'id'>) }));
        } catch {
          // fallback below
        }
      }

      // 2. Search club admissions & exam_students by 10-digit mobile
      if (phoneKey.length >= 7) {
        const phoneVariants = Array.from(new Set([raw.trim(), phoneKey, `+91${phoneKey}`, `91${phoneKey}`]));
        try {
          const admPhoneSnap = await getDocs(
            query(collection(db, 'admissions'), where('phone', 'in', phoneVariants.slice(0, 10)), limit(10))
          );
          admPhoneSnap.docs.forEach((d) => ingestAdmission({ id: d.id, ...(d.data() as Omit<Admission, 'id'>) }));
        } catch {
          // ignore
        }

        try {
          const admWaSnap = await getDocs(
            query(collection(db, 'admissions'), where('whatsApp', 'in', phoneVariants.slice(0, 10)), limit(10))
          );
          admWaSnap.docs.forEach((d) => ingestAdmission({ id: d.id, ...(d.data() as Omit<Admission, 'id'>) }));
        } catch {
          // ignore
        }

        try {
          const stuSnap = await getDocs(
            query(collection(db, 'exam_students'), where('phoneKey', '==', phoneKey), limit(10))
          );
          stuSnap.docs.forEach((d) => {
            const stu = { id: d.id, ...(d.data() as Omit<ExamStudentRecord, 'id'>) };
            upsertMatch({
              key: '',
              studentId: stu.studentId || '',
              studentName: stu.studentName,
              parentName: stu.parentName || '',
              parentPhone: stu.parentPhone,
              branch: stu.branch || DOJO_BRANCHES[0].name,
              schoolName: stu.schoolName || '',
              currentBelt: stu.currentBelt || BELT_LEVELS[0].name,
              source: stu.studentId ? 'club' : 'history'
            });
          });
        } catch {
          // ignore
        }
      }

      // 3. Bounded fallback scan on admissions if formatted mobile/roll ID varied
      if (mergedMap.size === 0) {
        const fallbackSnap = await getDocs(query(collection(db, 'admissions'), limit(80)));
        const qUpper = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
        fallbackSnap.docs.forEach((d) => {
          const adm = { id: d.id, ...(d.data() as Omit<Admission, 'id'>) };
          const idClean = (adm.studentId || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          const p10 = normalizePhoneKey10(adm.phone);
          const w10 = normalizePhoneKey10(adm.whatsApp);
          const rollMatch = rollCandidates.some((rc) => rc.replace(/[^A-Z0-9]/g, '') === idClean);
          const phoneMatch = phoneKey.length >= 7 && (p10 === phoneKey || w10 === phoneKey);
          const subMatch = qUpper.length >= 4 && idClean.endsWith(qUpper);
          if (rollMatch || phoneMatch || subMatch) {
            ingestAdmission(adm);
          }
        });
      }

      const list = Array.from(mergedMap.values());
      setExistingMatches(list);
      if (list.length === 1) {
        applyCombinedMatch(list[0]);
      } else if (list.length === 0) {
        setLinkedStudentId('');
        setAppliedProfileKey('');
      }
    } catch (err) {
      console.error('Existing student lookup error:', err);
      setExistingMatches([]);
    } finally {
      setExistingLookupLoading(false);
    }
  };

  // Tab 2 returning student backend auto-suggest when 10-digit mobile is entered
  useEffect(() => {
    const phoneKey = normalizePhoneKey10(parentPhone);
    if (mode !== 'register' || regTab !== 'new' || !selectedEvent || phoneKey.length !== 10) {
      if (phoneKey.length < 10) {
        setMatchedStudents([]);
        lastQueriedPhoneRef.current = '';
      }
      return;
    }

    if (lastQueriedPhoneRef.current === phoneKey) return;
    lastQueriedPhoneRef.current = phoneKey;

    let cancelled = false;
    setLookupStudentLoading(true);
    getDocs(query(collection(db, 'exam_students'), where('phoneKey', '==', phoneKey), limit(5)))
      .then((snap) => {
        if (cancelled) return;
        const rows: ExamStudentRecord[] = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamStudentRecord, 'id'>) }))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        setMatchedStudents(rows);
      })
      .catch(() => {
        if (!cancelled) setMatchedStudents([]);
      })
      .finally(() => {
        if (!cancelled) setLookupStudentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [parentPhone, mode, regTab, selectedEvent]);

  const handleApplySavedStudent = (stu: ExamStudentRecord) => {
    setStudentName(stu.studentName);
    if (stu.parentName) setParentName(stu.parentName);
    if (stu.schoolName) setSchoolName(stu.schoolName);
    if (stu.branch) setBranch(stu.branch);
    const savedBelt = stu.currentBelt || BELT_LEVELS[0].name;
    setCurrentBelt(savedBelt);
    setTargetBelt(getNextBeltName(savedBelt));
    if (stu.studentId) setLinkedStudentId(stu.studentId);
    setAppliedProfileKey(stu.id);
  };

  // Trigger automatic search ONLY if Result Tab is unlocked and initialExamId was supplied
  useEffect(() => {
    if (initialExamId && !eventsLoading && isAnyResultTabOpen) {
      runLookup(initialExamId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialExamId, eventsLoading, isAnyResultTabOpen]);

  const handleCurrentBeltChange = (val: string) => {
    setCurrentBelt(val);
    setTargetBelt(getNextBeltName(val));
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setAdmitFeedback('');

    if (!selectedEvent) {
      setFormError('Exam registration is currently closed. Please contact Sensei.');
      return;
    }

    const cleanStudent = studentName.trim().slice(0, 120);
    const cleanParent = parentName.trim().slice(0, 120);
    const cleanPhone = parentPhone.trim().slice(0, 24);
    const cleanSchool = schoolName.trim().slice(0, 160);
    const cleanRollId = linkedStudentId.trim().slice(0, 40);
    const phoneKey = normalizePhoneKey10(cleanPhone);

    if (!cleanStudent) {
      setFormError('Please enter the student full name.');
      return;
    }
    if (!cleanParent) {
      setFormError('Please enter parent or guardian name.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 7) {
      setFormError('Please enter a valid phone / WhatsApp number.');
      return;
    }

    setSubmitting(true);
    try {
      // Duplicate Registration Prevention for this Exam Event
      try {
        const evCandSnap = await getDocs(
          query(collection(db, 'exam_candidates'), where('eventId', '==', selectedEvent.id), limit(250))
        );
        const normName = cleanStudent.toLowerCase();
        const existingDoc = evCandSnap.docs.find((d) => {
          const data = d.data() as Omit<ExamCandidate, 'id'>;
          if (cleanRollId && data.studentId && data.studentId.toUpperCase() === cleanRollId.toUpperCase()) {
            return true;
          }
          const candPhoneKey = normalizePhoneKey10(data.parentPhone);
          const candName = (data.studentName || '').trim().toLowerCase();
          return Boolean(phoneKey && candPhoneKey === phoneKey && candName === normName);
        });

        if (existingDoc) {
          const existingPass: ExamCandidate = {
            id: existingDoc.id,
            ...(existingDoc.data() as Omit<ExamCandidate, 'id'>)
          };
          safeLocalStorage.setItem(LAST_EXAM_ID_KEY, existingPass.examId);
          safeLocalStorage.setItem(LAST_EXAM_EVENT_KEY, selectedEvent.id);
          setSavedRecentId(existingPass.examId);
          setWasDuplicateRegistration(true);
          setRegisteredPass(existingPass);
          return;
        }
      } catch (dupErr) {
        console.warn('Duplicate check skipped cleanly:', dupErr);
      }

      const { examId, badgeNumber, docId } = await generateTemporaryExamId(selectedEvent.id);
      const now = Date.now();

      const candidateRecord: Omit<ExamCandidate, 'id'> = {
        examId,
        badgeNumber,
        eventId: selectedEvent.id,
        ...(cleanRollId ? { studentId: cleanRollId } : {}),
        registrationType: regTab,
        examTitle: selectedEvent.title.slice(0, 140),
        examDate: selectedEvent.examDate.slice(0, 64),
        venueDetails: selectedEvent.venueDetails.slice(0, 300),
        studentName: cleanStudent,
        parentName: cleanParent,
        parentPhone: cleanPhone,
        branch: branch.slice(0, 120),
        schoolName: cleanSchool,
        currentBelt: currentBelt.slice(0, 80),
        targetBelt: targetBelt.slice(0, 80),
        feesStatus,
        attendance: 'unmarked',
        grade: '',
        status: 'registered',
        remarks: '',
        examinerName: '',
        isPublished: false,
        createdAt: now,
        updatedAt: now
      };

      await setDoc(doc(db, 'exam_candidates', docId), candidateRecord);

      // Persist/update backend student belt history for ALL future belt exams
      if (phoneKey.length >= 7) {
        const studentDocId = buildExamStudentDocId(phoneKey, cleanStudent);
        try {
          const existingSnap = await getDoc(doc(db, 'exam_students', studentDocId));
          if (!existingSnap.exists()) {
            await setDoc(doc(db, 'exam_students', studentDocId), {
              ...(cleanRollId ? { studentId: cleanRollId } : {}),
              phoneKey,
              studentName: cleanStudent,
              parentName: cleanParent,
              parentPhone: cleanPhone,
              branch: branch.slice(0, 120),
              ...(cleanSchool ? { schoolName: cleanSchool } : {}),
              currentBelt: currentBelt.slice(0, 80),
              lastTargetBelt: targetBelt.slice(0, 80),
              lastExamId: examId,
              lastEventId: selectedEvent.id,
              totalExams: 1,
              createdAt: now,
              updatedAt: now
            });
          } else {
            const prevData = existingSnap.data() as Omit<ExamStudentRecord, 'id'>;
            await updateDoc(doc(db, 'exam_students', studentDocId), {
              ...(cleanRollId ? { studentId: cleanRollId } : {}),
              parentName: cleanParent,
              parentPhone: cleanPhone,
              branch: branch.slice(0, 120),
              ...(cleanSchool ? { schoolName: cleanSchool } : {}),
              lastTargetBelt: targetBelt.slice(0, 80),
              lastExamId: examId,
              lastEventId: selectedEvent.id,
              totalExams: (prevData.totalExams || 1) + 1,
              updatedAt: now
            });
          }
        } catch (stuErr) {
          console.warn('Non-blocking student belt history sync note:', stuErr);
        }
      }

      safeLocalStorage.setItem(LAST_EXAM_ID_KEY, examId);
      safeLocalStorage.setItem(LAST_EXAM_EVENT_KEY, selectedEvent.id);
      setSavedRecentId(examId);

      setWasDuplicateRegistration(false);
      setRegisteredPass({ id: docId, ...candidateRecord });
      setStudentName('');
      setParentName('');
      setParentPhone('');
      setSchoolName('');
      setMatchedStudents([]);
      setExistingMatches([]);
      setExistingQueryInput('');
      setExistingSearched(false);
      setLinkedStudentId('');
      setAppliedProfileKey('');
      lastQueriedPhoneRef.current = '';

      try {
        confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 }, zIndex: 10000 });
      } catch {
        // Ignore confetti errors
      }
    } catch (err: any) {
      console.error('Exam registration failed:', err);
      setFormError('Unable to complete exam registration right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Enforce up to 5 result checks once results are published & graded
  const applyResultViewCheck = async (
    cand: ExamCandidate,
    evMap: Map<string, ExamEvent>
  ) => {
    const ev = evMap.get(cand.eventId);
    const published = ev ? ev.resultsPublished === true : cand.isPublished === true;
    const graded = cand.status === 'passed' || cand.status === 'failed';
    if (!published || !graded) return;

    // Already unlocked during this screen session so parent can read, download PDF & save poster freely
    if (sessionUnlockedIds[cand.id]) return;

    const currentDbCount = cand.resultViewedCount || 0;
    const localCountKey = `lkcp_result_views_${cand.id}_${cand.gradedAt || 0}`;
    const localCount = Number(safeLocalStorage.getItem(localCountKey) || '0');

    if (
      cand.resultViewLocked === true ||
      currentDbCount >= MAX_EXAM_RESULT_CHECKS ||
      localCount >= MAX_EXAM_RESULT_CHECKS
    ) {
      setLockedCandidateIds((prev) => ({ ...prev, [cand.id]: true }));
      return;
    }

    const nextCount = currentDbCount + 1;
    const shouldLockAfterThis = nextCount >= MAX_EXAM_RESULT_CHECKS;
    const now = Date.now();

    setSessionUnlockedIds((prev) => ({ ...prev, [cand.id]: true }));
    setFoundCandidates((prev) =>
      prev.map((item) =>
        item.id === cand.id
          ? {
              ...item,
              resultViewedCount: nextCount,
              resultViewLocked: shouldLockAfterThis,
              resultViewedAt: now
            }
          : item
      )
    );

    try {
      await updateDoc(doc(db, 'exam_candidates', cand.id), {
        resultViewLocked: shouldLockAfterThis,
        resultViewedAt: now,
        resultViewedCount: nextCount,
        updatedAt: now
      });
      safeLocalStorage.setItem(localCountKey, String(nextCount));
    } catch (lockErr) {
      console.warn('Result check counter offline fallback activated:', lockErr);
      safeLocalStorage.setItem(localCountKey, String(Math.max(localCount + 1, nextCount)));
    }
  };

  // Unified Result Day lookup accepting LKCP-EX-001, EX-001, badge 15, Roll ID (LKCP-2026-101), or Mobile Number
  const runLookup = async (rawValue: string) => {
    if (!isAnyResultTabOpen) {
      setLookupError('Exam results are closed until Result Day.');
      return;
    }

    const trimmed = rawValue.trim();
    if (!trimmed) {
      setLookupError('Enter your Exam ID (LKCP-EX-001), Club Roll ID, or 10-digit Mobile Number.');
      return;
    }

    setLookupError('');
    setFoundCandidates([]);
    setActiveCandidateIndex(0);
    setLookupLoading(true);

    try {
      const resultsMap = new Map<string, ExamCandidate>();
      const addDocCand = (id: string, data: Omit<ExamCandidate, 'id'>) => {
        resultsMap.set(id, { id, ...data });
      };

      const { examId, legacyExamId } = normalizeExamBadgeQuery(trimmed);
      const phoneKey = normalizePhoneKey10(trimmed);
      const rollCandidates = expandRollIdCandidates(trimmed);

      const preferredEventId =
        events.find((ev) => ev.resultsPublished && ev.isActive)?.id ||
        events.find((ev) => ev.resultsPublished)?.id ||
        selectedEvent?.id ||
        safeLocalStorage.getItem(LAST_EXAM_EVENT_KEY) ||
        '';

      // Path A: Badge / Exam ID query (supports LKCP-EX-001, EX-001, or numeric badge)
      if (examId) {
        if (preferredEventId) {
          const safeEventKey = preferredEventId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
          for (const candidateKey of [examId, legacyExamId].filter(Boolean) as string[]) {
            try {
              const directSnap = await getDoc(doc(db, 'exam_candidates', `${safeEventKey}__${candidateKey}`));
              if (directSnap.exists()) {
                addDocCand(directSnap.id, directSnap.data() as Omit<ExamCandidate, 'id'>);
              }
            } catch {
              // continue
            }
          }
        }

        if (resultsMap.size === 0) {
          const idChoices = [examId, legacyExamId].filter(Boolean) as string[];
          const qSnap = await getDocs(
            query(collection(db, 'exam_candidates'), where('examId', 'in', idChoices), limit(10))
          );
          qSnap.docs.forEach((d) => addDocCand(d.id, d.data() as Omit<ExamCandidate, 'id'>));
        }
      } else if (phoneKey.length >= 10 && !trimmed.toUpperCase().includes('LKCP')) {
        // Path B: 10-Digit Parent Mobile lookup (works for both Existing & New students!)
        const phoneVariants = Array.from(new Set([trimmed, phoneKey, `+91${phoneKey}`, `91${phoneKey}`]));
        try {
          const phoneSnap = await getDocs(
            query(collection(db, 'exam_candidates'), where('parentPhone', 'in', phoneVariants.slice(0, 10)), limit(15))
          );
          phoneSnap.docs.forEach((d) => addDocCand(d.id, d.data() as Omit<ExamCandidate, 'id'>));
        } catch {
          // fallback below
        }

        // Fallback bounded query against published events in case phone was saved with spaces/hyphens
        if (resultsMap.size === 0) {
          const pubEvents = events.filter((ev) => ev.resultsPublished).slice(0, 3);
          for (const pev of pubEvents) {
            const evSnap = await getDocs(
              query(collection(db, 'exam_candidates'), where('eventId', '==', pev.id), limit(250))
            );
            evSnap.docs.forEach((d) => {
              const data = d.data() as Omit<ExamCandidate, 'id'>;
              if (normalizePhoneKey10(data.parentPhone) === phoneKey) {
                addDocCand(d.id, data);
              }
            });
          }
        }
      } else if (rollCandidates.length > 0) {
        // Path C: Permanent Club Roll ID lookup (e.g. LKCP-2026-101)
        const rollSnap = await getDocs(
          query(collection(db, 'exam_candidates'), where('studentId', 'in', rollCandidates.slice(0, 10)), limit(15))
        );
        rollSnap.docs.forEach((d) => addDocCand(d.id, d.data() as Omit<ExamCandidate, 'id'>));
      }

      const results = Array.from(resultsMap.values());

      if (results.length === 0) {
        setLookupError(
          `No belt exam record found for "${trimmed}". Try your Exam ID (LKCP-EX-001), Club Roll ID, or 10-digit Mobile Number.`
        );
      } else {
        const updatedEventMap = new Map<string, ExamEvent>(eventById);
        const missingEventIds = Array.from(
          new Set(results.map((r) => r.eventId).filter((id) => Boolean(id) && !updatedEventMap.has(id)))
        );

        if (missingEventIds.length > 0) {
          const freshEvents: ExamEvent[] = [];
          for (const evId of missingEventIds) {
            try {
              const evSnap = await getDoc(doc(db, 'exam_events', evId));
              if (evSnap.exists()) {
                const evObj = { id: evSnap.id, ...(evSnap.data() as Omit<ExamEvent, 'id'>) };
                updatedEventMap.set(evObj.id, evObj);
                freshEvents.push(evObj);
              }
            } catch {
              // ignore
            }
          }
          if (freshEvents.length > 0) {
            setEvents((prev) => {
              const map = new Map<string, ExamEvent>(prev.map((e) => [e.id, e]));
              freshEvents.forEach((fe) => map.set(fe.id, fe));
              return Array.from(map.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            });
          }
        }

        // Prioritize published exam events first, then newest registration
        results.sort((a, b) => {
          const aPub = updatedEventMap.get(a.eventId)?.resultsPublished ? 1 : 0;
          const bPub = updatedEventMap.get(b.eventId)?.resultsPublished ? 1 : 0;
          if (bPub !== aPub) return bPub - aPub;
          return (b.createdAt || 0) - (a.createdAt || 0);
        });

        setFoundCandidates(results);
        if (results[0]?.examId) {
          safeLocalStorage.setItem(LAST_EXAM_ID_KEY, results[0].examId);
          setSavedRecentId(results[0].examId);
        }

        if (results[0]) {
          await applyResultViewCheck(results[0], updatedEventMap);
        }
      }
    } catch (err) {
      console.error('Exam lookup error:', err);
      setLookupError('Could not fetch exam record. Please check your connection and try again.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runLookup(lookupInput);
  };

  const activeCandidate = foundCandidates[activeCandidateIndex] || null;
  const activeCandidateEvent = activeCandidate ? eventById.get(activeCandidate.eventId) : undefined;
  // Strict Result Day Gate: event.resultsPublished controls visibility for all candidates in that exam
  const isResultPublished = Boolean(
    activeCandidate &&
      (activeCandidateEvent
        ? activeCandidateEvent.resultsPublished === true
        : activeCandidate.isPublished === true)
  );
  const isGraded = Boolean(
    activeCandidate && (activeCandidate.status === 'passed' || activeCandidate.status === 'failed')
  );
  const isResultViewBlocked = Boolean(
    activeCandidate &&
      isResultPublished &&
      isGraded &&
      lockedCandidateIds[activeCandidate.id] &&
      !sessionUnlockedIds[activeCandidate.id]
  );
  const canDownloadCertificate = Boolean(
    activeCandidate &&
      isResultPublished &&
      !isResultViewBlocked &&
      activeCandidate.status === 'passed' &&
      isPassingGrade(activeCandidate.grade)
  );

  const handleCopyExamId = (idText: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(idText).catch(() => {});
    }
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2500);
  };

  const triggerPngDownload = (blob: Blob, fileName: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  };

  const handleDownloadAdmitCard = async () => {
    if (!registeredPass || admitActionBusy !== 'idle') return;
    setAdmitFeedback('');
    setAdmitActionBusy('admit');
    try {
      const blob = await renderExamAdmitCardBlob(registeredPass);
      const safeName = registeredPass.studentName.replace(/[^a-zA-Z0-9]+/g, '_');
      triggerPngDownload(blob, `LKCP_Admit_Card_${registeredPass.examId}_${safeName}.png`);
      setAdmitFeedback('Saved Official Admit Card PNG to your device!');
    } catch (err) {
      console.error('Admit Card download failed:', err);
      setAdmitFeedback('Could not export Admit Card image right now. You can use Print Pass.');
    } finally {
      setAdmitActionBusy('idle');
    }
  };

  const handleShareRegistrationPoster = async () => {
    if (!registeredPass || admitActionBusy !== 'idle') return;
    setAdmitFeedback('');
    setAdmitActionBusy('poster');
    try {
      const blob = await renderRegistrationStatusPosterBlob(registeredPass);
      const safeName = registeredPass.studentName.replace(/[^a-zA-Z0-9]+/g, '_');
      const fileName = `LKCP_Exam_Status_${registeredPass.examId}_${safeName}.png`;

      if (typeof navigator !== 'undefined' && typeof File !== 'undefined') {
        const posterFile = new File([blob], fileName, { type: 'image/png' });
        const shareData = {
          files: [posterFile],
          title: `${registeredPass.studentName} — Ready for ${registeredPass.targetBelt} Exam!`,
          text: `Excited! ${registeredPass.studentName} is registered for the ${registeredPass.targetBelt} Belt Exam at Lions Karate Club Pune (${registeredPass.examDate}). Register online: https://lionskarateclubpune.in/#belt-exam`
        };

        if (navigator.canShare && navigator.canShare({ files: [posterFile] })) {
          try {
            await navigator.share(shareData);
            setAdmitFeedback('Shared your 9:16 Status Poster! Post it on WhatsApp Status to inspire others.');
            return;
          } catch (shareErr: any) {
            if (shareErr?.name === 'AbortError') return;
          }
        }
      }

      triggerPngDownload(blob, fileName);
      setAdmitFeedback(
        'Saved 9:16 WhatsApp Status Poster PNG! Open WhatsApp Status and select this image from your Gallery.'
      );
    } catch (err) {
      console.error('Registration poster export failed:', err);
      setAdmitFeedback('Unable to create Status Poster image right now.');
    } finally {
      setAdmitActionBusy('idle');
    }
  };

  const handleDownloadCertificatePDF = async () => {
    if (!activeCandidate || !canDownloadCertificate) return;
    const element = document.getElementById('exam-pass-certificate-sheet');
    if (!element) return;

    setDownloadingPdf(true);
    try {
      const safeName = activeCandidate.studentName.replace(/[^a-zA-Z0-9]+/g, '_');
      const opt = {
        margin: [6, 6, 6, 6] as [number, number, number, number],
        filename: `LKCP_Pass_Certificate_${activeCandidate.examId}_${safeName}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#fffbeb' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' as const }
      };
      await html2pdf().set(opt).from(element).save();
    } catch (err) {
      console.error('Certificate PDF export error:', err);
      window.print();
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleOpenCeremonialSeal = (candidate: ExamCandidate) => {
    if (unsealedIds[candidate.id] || unsealingId === candidate.id) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const completeUnseal = () => {
      setUnsealedIds((prev) => ({ ...prev, [candidate.id]: true }));
      setUnsealingId(null);
      if (candidate.status === 'passed' && !prefersReducedMotion) {
        try {
          confetti({
            particleCount: 75,
            spread: 65,
            origin: { y: 0.58 },
            colors: ['#D4AF37', '#F2D06B', '#FFFFFF', '#9B1B20'],
            zIndex: 10000
          });
        } catch {
          // Ignore confetti errors
        }
      }
    };

    if (prefersReducedMotion) {
      completeUnseal();
      return;
    }

    setUnsealingId(candidate.id);
    window.setTimeout(completeUnseal, 360);
  };

  const handleSaveOrShareStatusPoster = async (action: 'share' | 'download') => {
    if (!activeCandidate || !canDownloadCertificate || posterBusyAction !== 'idle') return;
    setPosterFeedback('');
    setPosterBusyAction(action === 'share' ? 'sharing' : 'downloading');

    try {
      const blob = await renderBeltStatusPosterBlob(activeCandidate);
      const safeName = activeCandidate.studentName.replace(/[^a-zA-Z0-9]+/g, '_');
      const fileName = `LKCP_Belt_Promotion_${activeCandidate.examId}_${safeName}.png`;

      if (action === 'share' && typeof navigator !== 'undefined' && typeof File !== 'undefined') {
        const posterFile = new File([blob], fileName, { type: 'image/png' });
        const shareData = {
          files: [posterFile],
          title: `${activeCandidate.studentName} — ${activeCandidate.targetBelt}`,
          text: `Proud moment! ${activeCandidate.studentName} promoted to ${activeCandidate.targetBelt} (Grade ${activeCandidate.grade}) at Lions Karate Club Pune!`
        };

        if (navigator.canShare && navigator.canShare({ files: [posterFile] })) {
          try {
            await navigator.share(shareData);
            setPosterFeedback('Opened share sheet with your Status Poster.');
            return;
          } catch (shareErr: any) {
            if (shareErr?.name === 'AbortError') {
              return;
            }
          }
        }
      }

      triggerPngDownload(blob, fileName);
      setPosterFeedback(
        action === 'share'
          ? 'Saved PNG poster to device — select it from Gallery to post on WhatsApp Status!'
          : 'Saved PNG Status Poster to your device.'
      );
    } catch (err) {
      console.error('Poster generation failed:', err);
      setPosterFeedback('Unable to create poster image right now. Please try Pass PDF.');
    } finally {
      setPosterBusyAction('idle');
    }
  };

  const checksUsed = activeCandidate?.resultViewedCount || 0;
  const checksRemaining = Math.max(0, MAX_EXAM_RESULT_CHECKS - checksUsed);

  return (
    <section className="max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div className="text-center space-y-3 max-w-2xl mx-auto no-print">
        <p className="text-xs font-mono uppercase tracking-[0.2em] text-amber-400">
          Lions Karate Club Pune · Belt Examination Desk
        </p>
        <h1 className="font-title text-3xl sm:text-5xl font-black text-white uppercase tracking-tight leading-tight">
          Belt Exam Registration &amp; Results
        </h1>
        <p className="text-xs sm:text-sm font-medium text-amber-300/90">
          बेल्ट परीक्षा नोंदणी व निकाल पोर्टल
        </p>
        <p className="text-sm text-zinc-400 leading-relaxed">
          Register as an existing club member or new student to receive your official Admit Card &amp; Exam ID (<span className="font-mono text-zinc-200">LKCP-EX-001</span>), and check your official result &amp; PDF certificate on Result Day.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-col sm:flex-row p-1.5 bg-slate-950 border border-zinc-800 rounded-xl max-w-2xl mx-auto gap-1.5 no-print">
        <button
          type="button"
          onClick={() => setMode('register')}
          className={`flex-1 py-3 px-4 rounded-lg text-xs font-heading font-black uppercase tracking-wider transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
            mode === 'register'
              ? 'bg-[#9B1B20] text-white'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <UserPlus className="w-4 h-4 shrink-0" />
          <span>Register / परीक्षा नोंदणी</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('result')}
          className={`flex-1 py-3 px-4 rounded-lg text-xs font-heading font-black uppercase tracking-wider transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
            mode === 'result'
              ? isAnyResultTabOpen
                ? 'bg-amber-500 text-slate-950'
                : 'bg-zinc-800 text-zinc-200 border border-zinc-700'
              : !eventsLoading && !isAnyResultTabOpen
                ? 'text-zinc-500 hover:text-zinc-300'
                : 'text-zinc-400 hover:text-white'
          }`}
        >
          {!eventsLoading && !isAnyResultTabOpen ? (
            <Lock className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
          ) : (
            <Award className="w-4 h-4 shrink-0" />
          )}
          <span>Check Result &amp; PDF / निकाल पहा</span>
          {!eventsLoading && !isAnyResultTabOpen && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/60 border border-zinc-700 text-zinc-400">
              Closed
            </span>
          )}
        </button>
      </div>

      {/* MODE 1: REGISTER FOR EXAM */}
      {mode === 'register' && (
        <div className="space-y-6">
          {registeredPass ? (
            /* OFFICIAL LKCP EXAM ADMIT CARD PASS */
            <div className="space-y-5">
              {wasDuplicateRegistration && (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs text-amber-200 text-center no-print">
                  <strong>Already Registered / तुमची नोंदणी आधीच झालेली आहे:</strong> Showing your existing Admit Card for{' '}
                  <strong className="font-mono text-amber-300">{registeredPass.examId}</strong> without creating a duplicate ID.
                </div>
              )}

              <div
                id="official-lkcp-admit-card"
                className="bg-slate-950 border-2 border-amber-500/60 rounded-2xl overflow-hidden shadow-2xl"
              >
                {/* Top Crimson & Gold Brand Ribbon */}
                <div className="bg-gradient-to-r from-[#23090B] via-[#150A0C] to-slate-950 border-b border-amber-500/30 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={CANONICAL_LOGO_URL}
                      alt="Lions Karate Club Pune Logo"
                      className="w-14 h-14 rounded-full object-cover border-2 border-amber-400 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <div className="text-left">
                      <p className="font-title text-lg sm:text-xl font-black text-amber-300 uppercase tracking-wide">
                        Lions Karate Club Pune
                      </p>
                      <p className="text-xs text-zinc-300 font-medium">
                        Official Exam Admit Card · अधिकृत परीक्षा प्रवेशपत्र
                      </p>
                    </div>
                  </div>

                  {/* Tabular Exam ID Block */}
                  <div className="bg-black border border-amber-500/50 rounded-xl px-4 py-2.5 text-center sm:text-right shrink-0">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 block">
                      Official Exam ID
                    </span>
                    <div className="font-mono tabular-nums text-2xl sm:text-3xl font-black text-amber-400 tracking-wider">
                      {registeredPass.examId}
                    </div>
                    <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                      Badge #{String(registeredPass.badgeNumber).padStart(3, '0')}
                    </span>
                  </div>
                </div>

                {/* Admit Card Body */}
                <div className="p-6 sm:p-8 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-800">
                    <div className="space-y-1 text-left">
                      <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 uppercase tracking-wider">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Registration Confirmed · नोंदणी पूर्ण</span>
                      </div>
                      <h2 className="font-title text-2xl sm:text-3xl font-black text-white uppercase">
                        {registeredPass.studentName}
                      </h2>
                      <p className="text-xs text-zinc-400">
                        {registeredPass.studentId ? (
                          <span className="font-mono text-amber-300">Club Roll ID: {registeredPass.studentId} · </span>
                        ) : null}
                        <span>Parent: {registeredPass.parentName || 'Registered Parent'}</span>
                      </p>
                    </div>

                    {/* Target Belt Color Badge */}
                    <div className="bg-black border border-zinc-800 rounded-xl px-4 py-3 text-left sm:text-right shrink-0 space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 block">
                        Appearing For Target Belt
                      </span>
                      <div className="flex items-center sm:justify-end gap-2">
                        <span
                          className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: getBeltColorHex(registeredPass.targetBelt) }}
                          aria-hidden="true"
                        />
                        <span className="font-title text-lg font-black text-amber-300 uppercase">
                          {registeredPass.targetBelt}
                        </span>
                      </div>
                      <span className="text-[11px] text-zinc-400 block">
                        Current: {registeredPass.currentBelt}
                      </span>
                    </div>
                  </div>

                  {/* Clean Unboxed Metadata Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left text-xs">
                    <div className="p-3.5 rounded-xl bg-black border border-zinc-800/80">
                      <span className="text-zinc-500 block">Exam Event &amp; Date</span>
                      <span className="text-white font-semibold block mt-1">
                        {registeredPass.examTitle || 'Belt Grading Exam'} · {registeredPass.examDate}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-black border border-zinc-800/80">
                      <span className="text-zinc-500 block">Branch &amp; Venue</span>
                      <span className="text-white font-semibold block mt-1">
                        {registeredPass.branch}
                        {registeredPass.venueDetails ? ` · ${registeredPass.venueDetails}` : ''}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-black border border-zinc-800/80">
                      <span className="text-zinc-500 block">Fee &amp; Reporting</span>
                      <span className="text-white font-semibold block mt-1">
                        {registeredPass.feesStatus || 'Pay at Dojo'} · Show {registeredPass.examId} at Exam Gate
                      </span>
                    </div>
                  </div>

                  {admitFeedback && (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-300 text-center no-print">
                      {admitFeedback}
                    </div>
                  )}

                  {/* Copy ID + 1-Tap Download / Print / WhatsApp Status Poster Actions */}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2 no-print">
                    <button
                      type="button"
                      disabled={admitActionBusy !== 'idle'}
                      onClick={handleDownloadAdmitCard}
                      className="min-h-[44px] py-2.5 px-5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>{admitActionBusy === 'admit' ? 'Saving Card...' : 'Download Admit Card'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={admitActionBusy !== 'idle'}
                      onClick={handleShareRegistrationPoster}
                      className="min-h-[44px] py-2.5 px-5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>
                        {admitActionBusy === 'poster' ? 'Creating Poster...' : 'Share to WhatsApp Status'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="min-h-[44px] py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-xl text-xs font-heading font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-4 h-4 shrink-0" />
                      <span>Print Pass</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyExamId(registeredPass.examId)}
                      className="min-h-[44px] py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-xl text-xs font-heading font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      {copiedId ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
                      <span>{copiedId ? 'Copied ID!' : `Copy ${registeredPass.examId}`}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1 no-print">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `🥋 *Lions Karate Club Pune — Belt Exam Pass*\n\n${registeredPass.studentName} is ready for the *${registeredPass.targetBelt}* Belt Exam!\nExam ID: *${registeredPass.examId}*\nExam: ${registeredPass.examTitle || 'Belt Grading'} (${registeredPass.examDate})\n\nRegister online: https://lionskarateclubpune.in/#belt-exam`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-mono text-emerald-400 hover:underline inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Send Text Pass on WhatsApp</span>
                    </a>
                    <span className="text-zinc-600" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setRegisteredPass(null);
                        setWasDuplicateRegistration(false);
                        setAdmitFeedback('');
                      }}
                      className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Register Another Student
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : eventsLoading ? (
            <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-12 text-center space-y-3">
              <RefreshCw className="w-7 h-7 animate-spin text-amber-500 mx-auto" />
              <p className="text-xs font-mono text-zinc-400 uppercase tracking-widest">
                Checking active exam schedule...
              </p>
            </div>
          ) : !selectedEvent ? (
            /* REGISTRATION CLOSED */
            <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-8 sm:p-10 text-center space-y-5">
              <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6 text-zinc-400" />
              </div>
              <div className="space-y-2">
                <h2 className="font-title text-2xl font-black text-white uppercase">
                  Belt Exam Registration is Closed
                </h2>
                <p className="text-xs text-amber-300/90 font-medium">
                  बेल्ट परीक्षा नोंदणी सध्या बंद आहे
                </p>
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                  Online applications open when Sensei enables the upcoming belt grading session. If results are published, switch to Result Check to view your grade and certificate.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {isAnyResultTabOpen && (
                  <button
                    type="button"
                    onClick={() => setMode('result')}
                    className="py-3 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    <span>Check Result &amp; Certificate</span>
                  </button>
                )}
                <a
                  href={`https://wa.me/${CANONICAL_PRIMARY_PHONE.replace(/\D/g, '')}?text=${encodeURIComponent(
                    'Hello Sensei, when does the next Karate Belt Exam registration open?'
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="py-3 px-5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 rounded-xl text-xs font-heading font-bold uppercase tracking-wider inline-flex items-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-400" />
                  <span>Ask Sensei on WhatsApp</span>
                </a>
              </div>
            </div>
          ) : (
            /* ACTIVE EXAM REGISTRATION FORM WITH 2 BILINGUAL TABS */
            <div className="space-y-4">
              {/* Two Registration Student Tabs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1.5 bg-slate-950 border border-zinc-800 rounded-2xl">
                <button
                  type="button"
                  onClick={() => handleSwitchRegTab('existing')}
                  className={`py-3 px-4 rounded-xl text-left transition-colors cursor-pointer flex items-center gap-3 ${
                    regTab === 'existing'
                      ? 'bg-[#9B1B20] text-white'
                      : 'bg-black/40 text-zinc-400 hover:text-white'
                  }`}
                >
                  <UserCheck className="w-5 h-5 shrink-0" />
                  <div className="min-w-0">
                    <span className="font-heading font-black text-xs uppercase tracking-wider block">
                      Existing Club Students
                    </span>
                    <span className="text-[11px] opacity-90 block truncate">
                      जुन्या विद्यार्थ्यांसाठी (क्लब आयडी असलेले)
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSwitchRegTab('new')}
                  className={`py-3 px-4 rounded-xl text-left transition-colors cursor-pointer flex items-center gap-3 ${
                    regTab === 'new'
                      ? 'bg-[#9B1B20] text-white'
                      : 'bg-black/40 text-zinc-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="w-5 h-5 shrink-0" />
                  <div className="min-w-0">
                    <span className="font-heading font-black text-xs uppercase tracking-wider block">
                      New Students
                    </span>
                    <span className="text-[11px] opacity-90 block truncate">
                      नवीन विद्यार्थ्यांसाठी
                    </span>
                  </div>
                </button>
              </div>

              {/* TAB 1 PROFILE FINDER (EXISTING CLUB STUDENTS) */}
              {regTab === 'existing' && (
                <form
                  onSubmit={handleFindExistingStudent}
                  className="bg-slate-950 border border-amber-500/35 rounded-2xl p-5 sm:p-6 space-y-4"
                >
                  <div className="space-y-1">
                    <label
                      htmlFor="existing-club-lookup"
                      className="text-xs font-heading font-black uppercase tracking-wider text-amber-300 block"
                    >
                      Find Your Saved Club Profile · तुमची क्लब माहिती शोधा
                    </label>
                    <p className="text-xs text-zinc-400">
                      Enter your <strong className="text-zinc-200">LKCP Roll ID</strong> (e.g. <span className="font-mono">LKCP-2026-101</span>) or <strong className="text-zinc-200">10-digit Mobile Number</strong> to auto-fill student name, branch, and next target belt.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-grow">
                      <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="existing-club-lookup"
                        type="text"
                        value={existingQueryInput}
                        onChange={(e) => setExistingQueryInput(e.target.value)}
                        placeholder="LKCP-2026-101 or 9049688172"
                        className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl pl-10 pr-4 py-3 text-sm font-mono text-white placeholder:text-zinc-600 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={existingLookupLoading || !existingQueryInput.trim()}
                      className="min-h-[44px] py-3 px-5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                    >
                      {existingLookupLoading ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Search className="w-4 h-4" />
                      )}
                      <span>{existingLookupLoading ? 'Searching...' : 'Find Profile'}</span>
                    </button>
                  </div>

                  {existingMatches.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                        Saved Profile Found ({existingMatches.length}) — Tap to Auto-Fill
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {existingMatches.map((m) => {
                          const isApplied = appliedProfileKey === m.key;
                          return (
                            <div
                              key={m.key}
                              className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                                isApplied
                                  ? 'bg-emerald-500/10 border-emerald-500/45'
                                  : 'bg-black border-zinc-800'
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5 text-left">
                                <p className="text-xs font-heading font-black text-white uppercase truncate">
                                  {m.studentName}
                                </p>
                                <p className="text-[11px] text-zinc-400 truncate">
                                  {m.studentId ? <span className="font-mono text-amber-300">{m.studentId} · </span> : null}
                                  {m.currentBelt} → <strong className="text-amber-300">{getNextBeltName(m.currentBelt)}</strong>
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => applyCombinedMatch(m)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-heading font-black uppercase shrink-0 cursor-pointer ${
                                  isApplied
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                }`}
                              >
                                {isApplied ? 'Loaded ✓' : 'Auto-Fill'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {existingSearched && !existingLookupLoading && existingMatches.length === 0 && (
                    <div className="p-3.5 rounded-xl bg-black border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <span className="text-zinc-300">
                        No saved record matched <strong>{existingQueryInput}</strong>. Register directly under the <strong>New Students</strong> tab!
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSwitchRegTab('new')}
                        className="px-3.5 py-2 bg-[#9B1B20] hover:bg-red-600 text-white rounded-lg font-heading font-bold uppercase text-[11px] shrink-0 cursor-pointer"
                      >
                        Switch to New Students
                      </button>
                    </div>
                  )}
                </form>
              )}

              {/* REGISTRATION FORM */}
              <form
                onSubmit={handleRegisterSubmit}
                className="bg-slate-950 border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl"
              >
                {/* Event Header Summary */}
                <div className="pb-5 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-mono text-emerald-400 uppercase tracking-wider">
                      {regTab === 'existing'
                        ? 'Existing Club Student Registration · क्लब विद्यार्थी नोंदणी'
                        : 'New Student Registration · नवीन विद्यार्थी नोंदणी'}
                    </p>
                    <h2 className="font-title text-xl sm:text-2xl font-black text-white uppercase">
                      {selectedEvent.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-amber-400" />
                        {selectedEvent.examDate}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-amber-400" />
                        {selectedEvent.venueDetails}
                      </span>
                    </div>
                    {selectedEvent.notes && (
                      <p className="text-xs text-zinc-400 pt-1">{selectedEvent.notes}</p>
                    )}
                  </div>

                  {openEvents.length > 1 && (
                    <div className="shrink-0">
                      <label className="text-[11px] font-mono text-zinc-400 block mb-1">
                        Exam Session
                      </label>
                      <select
                        value={selectedEvent.id}
                        onChange={(e) => setSelectedEventId(e.target.value)}
                        className="bg-black border border-zinc-700 text-xs text-white px-3 py-2 rounded-lg"
                      >
                        {openEvents.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.title} ({ev.examDate})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {linkedStudentId && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200 flex items-center justify-between gap-2">
                    <span>
                      Linked Permanent Club ID: <strong className="font-mono text-amber-300">{linkedStudentId}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setLinkedStudentId('');
                        setAppliedProfileKey('');
                      }}
                      className="text-[11px] font-mono text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Unlink
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-300 block mb-1.5">
                      Student Full Name / विद्यार्थ्याचे नाव *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="e.g. Aarav Rajesh Kulkarni"
                      className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-300 block mb-1.5">
                      Parent / Guardian Name / पालकांचे नाव *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={parentName}
                      onChange={(e) => setParentName(e.target.value)}
                      placeholder="e.g. Rajesh Kulkarni"
                      className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-300 block mb-1.5">
                      WhatsApp / Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={24}
                      value={parentPhone}
                      onChange={(e) => setParentPhone(e.target.value)}
                      placeholder="e.g. 9049688172"
                      className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl px-4 py-3 text-sm font-mono text-white placeholder:text-zinc-600 focus:outline-none"
                    />
                    {regTab === 'new' && lookupStudentLoading && (
                      <p className="text-[11px] font-mono text-zinc-400 mt-1.5 flex items-center gap-1.5">
                        <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
                        <span>Checking saved exam student history...</span>
                      </p>
                    )}
                  </div>

                  {regTab === 'new' && matchedStudents.length > 0 && (
                    <div className="sm:col-span-2 p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-heading font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>Previous Belt Exam Record Found — Auto-Suggest Ready</span>
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {matchedStudents.map((stu) => {
                          const suggestedNext = getNextBeltName(stu.currentBelt);
                          const isApplied = appliedProfileKey === stu.id;
                          return (
                            <div
                              key={stu.id}
                              className="p-3 rounded-xl bg-black/80 border border-zinc-800 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-xs font-heading font-black text-white uppercase truncate">
                                  {stu.studentName}
                                </p>
                                <p className="text-[11px] text-zinc-400">
                                  Current: <strong className="text-zinc-200">{stu.currentBelt}</strong> → Next:{' '}
                                  <strong className="text-amber-400">{suggestedNext}</strong>
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleApplySavedStudent(stu)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-heading font-black uppercase shrink-0 cursor-pointer transition-colors ${
                                  isApplied
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                }`}
                              >
                                {isApplied ? 'Applied ✓' : 'Auto-Fill'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-300 block mb-1.5">
                      School Name <span className="text-zinc-500 font-normal normal-case">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="e.g. Student School Name"
                      className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-300 block mb-1.5">
                      Training Branch / शाखा *
                    </label>
                    <select
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl px-4 py-3 text-sm text-white focus:outline-none"
                    >
                      {DOJO_BRANCHES.map((b) => (
                        <option key={b.id} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                      <option value="New Student / Direct Candidate">New Student / Direct Candidate</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-300 block mb-1.5">
                      Exam Fee Status
                    </label>
                    <select
                      value={feesStatus}
                      onChange={(e) => setFeesStatus(e.target.value as 'Pay at Dojo' | 'Paid')}
                      className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl px-4 py-3 text-sm text-white focus:outline-none"
                    >
                      <option value="Pay at Dojo">Pay at Dojo on Exam Day</option>
                      <option value="Paid">Already Paid to Sensei</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-300 block mb-1.5">
                      Current Belt / सध्याचा बेल्ट *
                    </label>
                    <select
                      value={currentBelt}
                      onChange={(e) => handleCurrentBeltChange(e.target.value)}
                      className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl px-4 py-3 text-sm text-white focus:outline-none"
                    >
                      {BELT_LEVELS.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-300 block mb-1.5">
                      Target Belt / परीक्षेचा बेल्ट *
                    </label>
                    <select
                      value={targetBelt}
                      onChange={(e) => setTargetBelt(e.target.value)}
                      className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl px-4 py-3 text-sm text-amber-400 font-semibold focus:outline-none"
                    >
                      {BELT_LEVELS.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {formError && (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-4 px-6 bg-[#9B1B20] hover:bg-red-600 disabled:opacity-50 text-white font-heading font-black text-xs uppercase tracking-[0.2em] rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Generating Official Admit Card...</span>
                    </>
                  ) : (
                    <>
                      <ClipboardCheck className="w-4 h-4" />
                      <span>Submit &amp; Get LKCP Admit Card</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: CHECK RESULT & PASS-ONLY PDF CERTIFICATE (CLOSED UNTIL RESULT DAY) */}
      {mode === 'result' && (
        <div className="space-y-6">
          {eventsLoading ? (
            <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-12 text-center space-y-3">
              <RefreshCw className="w-7 h-7 animate-spin text-amber-500 mx-auto" />
              <p className="text-xs font-mono text-zinc-400 uppercase tracking-widest">
                Checking Result Day publish status...
              </p>
            </div>
          ) : !isAnyResultTabOpen ? (
            <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-8 sm:p-10 text-center space-y-5 shadow-2xl">
              <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto">
                <Lock className="w-7 h-7 text-red-400" />
              </div>
              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-amber-400">
                  Result Portal Closed Until Result Day
                </p>
                <h2 className="font-title text-2xl sm:text-3xl font-black text-white uppercase">
                  Belt Exam Results Are Not Published Yet
                </h2>
                <p className="text-xs sm:text-sm text-amber-300/90 font-medium">
                  निकाल अद्याप जाहीर झालेला नाही · निकाल जाहीर झाल्यावर येथे पहाता येईल
                </p>
                <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Result lookup and digital Pass Certificates stay locked until Sensei publishes official results on Result Day. Keep your Exam ID (<span className="font-mono text-zinc-200">LKCP-EX-001</span>), Club Roll ID, or registered Mobile Number ready.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={fetchExamEvents}
                  className="py-3 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Check Publish Status</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="py-3 px-5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 rounded-xl text-xs font-heading font-bold uppercase tracking-wider cursor-pointer"
                >
                  Back to Exam Registration
                </button>
              </div>
            </div>
          ) : (
            <>
              <form
                onSubmit={handleLookupSubmit}
                className="bg-slate-950 border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-4 shadow-2xl no-print"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="temp-exam-id-lookup"
                      className="text-xs font-heading font-black uppercase tracking-wider text-amber-400 block"
                    >
                      Check Result &amp; Certificate · निकाल व सर्टिफिकेट पहा
                    </label>
                    <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Up to {MAX_EXAM_RESULT_CHECKS} Checks Per Student</span>
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    Works for both Existing Club &amp; New Students. Enter your <span className="font-mono text-zinc-200">LKCP-EX-001</span> ID, Club Roll ID (<span className="font-mono text-zinc-200">LKCP-2026-101</span>), or <strong className="text-zinc-200">10-digit Mobile Number</strong>.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-grow">
                    <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="temp-exam-id-lookup"
                      type="text"
                      required
                      value={lookupInput}
                      onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
                      placeholder="LKCP-EX-001, LKCP-2026-101, or Mobile #"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl pl-10 pr-4 py-3.5 text-sm font-mono tabular-nums tracking-wider text-white uppercase placeholder:text-zinc-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={lookupLoading || !lookupInput.trim()}
                    className="py-3.5 px-6 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-heading font-black text-xs uppercase tracking-widest rounded-xl flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    {lookupLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Checking...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        <span>Check Result</span>
                      </>
                    )}
                  </button>
                </div>

                {savedRecentId && lookupInput !== savedRecentId && (
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span>Last registered on this device:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLookupInput(savedRecentId);
                        runLookup(savedRecentId);
                      }}
                      className="font-mono font-bold text-amber-400 hover:underline cursor-pointer"
                    >
                      Use {savedRecentId}
                    </button>
                  </div>
                )}

                {lookupError && (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
                    {lookupError}
                  </div>
                )}
              </form>

              {/* Found Candidate Result Card */}
              {activeCandidate && (
                <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl">
                  {foundCandidates.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-zinc-800">
                      <span className="text-xs text-zinc-400">Multiple exam records found:</span>
                      {foundCandidates.map((cand, idx) => (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={async () => {
                            setActiveCandidateIndex(idx);
                            await applyResultViewCheck(cand, eventById);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono cursor-pointer border ${
                            idx === activeCandidateIndex
                              ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                              : 'bg-black text-zinc-400 border-zinc-800 hover:text-white'
                          }`}
                        >
                          {cand.studentName} · {cand.examId}
                        </button>
                      ))}
                    </div>
                  )}

                  {isResultViewBlocked ? (
                    <div className="p-6 sm:p-8 rounded-xl bg-black border border-amber-500/35 text-center space-y-4">
                      <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
                        <Lock className="w-6 h-6 text-amber-400" />
                      </div>
                      <div className="space-y-1.5">
                        <p className="text-xs font-mono uppercase tracking-widest text-amber-400">
                          {activeCandidate.examId} · {MAX_EXAM_RESULT_CHECKS} / {MAX_EXAM_RESULT_CHECKS} Checks Limit Reached
                        </p>
                        <h3 className="font-title text-xl sm:text-2xl font-black text-white uppercase">
                          Result Check Limit Reached
                        </h3>
                        <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                          All {MAX_EXAM_RESULT_CHECKS} online result checks have been used for{' '}
                          <strong className="text-zinc-200">{activeCandidate.studentName}</strong> ({activeCandidate.examId}). Need another PDF download? Message Sensei to re-open your view counter.
                        </p>
                      </div>
                      <a
                        href={`https://wa.me/${CANONICAL_PRIMARY_PHONE.replace(/\D/g, '')}?text=${encodeURIComponent(
                          `Hello Sensei, kindly reset the 5-check result counter for ${activeCandidate.studentName} (Exam ID: ${activeCandidate.examId}).`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="py-3 px-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-2"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Request Unlock from Sensei</span>
                      </a>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-800">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400 tabular-nums">
                            <span className="text-amber-400 font-bold">{activeCandidate.examId}</span>
                            {activeCandidate.studentId && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-zinc-300">{activeCandidate.studentId}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>Badge #{String(activeCandidate.badgeNumber).padStart(3, '0')}</span>
                            <span aria-hidden="true">·</span>
                            <span>{activeCandidate.examDate || 'Scheduled Exam'}</span>
                          </div>
                          <h2 className="font-title text-2xl sm:text-3xl font-black text-white uppercase">
                            {activeCandidate.studentName}
                          </h2>
                          <p className="text-xs text-zinc-400">
                            {activeCandidate.branch}
                            {activeCandidate.schoolName ? ` · ${activeCandidate.schoolName}` : ''}
                            {' · '}
                            <span>
                              {activeCandidate.currentBelt} → <strong className="text-zinc-200">{activeCandidate.targetBelt}</strong>
                            </span>
                          </p>
                        </div>

                        {/* Status & Remaining Checks */}
                        <div className="shrink-0 space-y-1 sm:text-right">
                          {!isResultPublished || !isGraded ? (
                            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-heading font-bold uppercase text-zinc-300">
                              <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                              <span>{!isResultPublished ? 'Results Not Published Yet' : 'Evaluation Pending'}</span>
                            </span>
                          ) : activeCandidate.status === 'passed' && !unsealedIds[activeCandidate.id] ? (
                            <span className="text-xs font-mono uppercase tracking-wider text-amber-400 block">
                              Official Envelope Ready
                            </span>
                          ) : activeCandidate.status === 'passed' ? (
                            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-heading font-black uppercase text-emerald-300">
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                              <span>Promoted · Grade {activeCandidate.grade}</span>
                            </span>
                          ) : (
                            <span className="text-xs font-mono uppercase tracking-wider text-zinc-300 block">
                              Coach Evaluation Summary
                            </span>
                          )}

                          {isResultPublished && isGraded && (
                            <span className="text-[11px] font-mono tabular-nums text-zinc-400 block">
                              Check {Math.max(1, checksUsed)} of {MAX_EXAM_RESULT_CHECKS} · {checksRemaining} left
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Result Details Body */}
                      {!isResultPublished || !isGraded ? (
                        <div className="p-5 rounded-xl bg-black border border-zinc-800 space-y-2 text-sm text-zinc-300">
                          <p className="font-semibold text-white">
                            {!isResultPublished ? 'Results Not Published Yet' : 'Registration Active'}
                          </p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Your Exam ID (<strong className="font-mono text-amber-400">{activeCandidate.examId}</strong>) is confirmed for{' '}
                            <strong className="text-zinc-200">{activeCandidate.examTitle || 'the Belt Exam'}</strong>. Official grades and passing PDF certificates will unlock right here once Sensei publishes results for this exam.
                          </p>
                        </div>
                      ) : activeCandidate.status === 'failed' ? (
                        /* CALM CARE CARD FOR NEEDS RETRY */
                        <div className="space-y-5">
                          <div className="p-6 sm:p-7 rounded-2xl bg-black border border-zinc-800 space-y-5">
                            <div className="flex items-start gap-3.5">
                              <div className="w-11 h-11 rounded-xl bg-zinc-900 border border-zinc-700 flex items-center justify-center shrink-0">
                                <HeartHandshake className="w-5 h-5 text-amber-400" />
                              </div>
                              <div className="space-y-1.5">
                                <h3 className="font-title text-lg sm:text-xl font-bold text-white">
                                  Keep Training Strong, {activeCandidate.studentName.split(' ')[0]}
                                </h3>
                                <p className="text-sm text-zinc-300 leading-relaxed max-w-2xl">
                                  Every black belt begins with patience and steady practice. Your grading score is recorded, and Sensei recommends one quick technique polish before re-appearing at the next belt evaluation.
                                </p>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-zinc-900">
                              <div className="p-3 rounded-xl bg-slate-950 border border-zinc-800/80">
                                <span className="text-zinc-500 block">Attendance</span>
                                <span className="text-white font-semibold uppercase block mt-1">
                                  {activeCandidate.attendance === 'present'
                                    ? 'Present'
                                    : activeCandidate.attendance === 'absent'
                                      ? 'Absent'
                                      : 'Recorded'}
                                </span>
                              </div>
                              <div className="p-3 rounded-xl bg-slate-950 border border-zinc-800/80">
                                <span className="text-zinc-500 block">Recorded Grade</span>
                                <span className="text-zinc-200 font-mono tabular-nums text-base font-bold block mt-0.5">
                                  {activeCandidate.grade || 'Review'}
                                </span>
                              </div>
                              <div className="p-3 rounded-xl bg-slate-950 border border-zinc-800/80">
                                <span className="text-zinc-500 block">Current Belt</span>
                                <span className="text-white font-semibold block mt-1">
                                  {activeCandidate.currentBelt}
                                </span>
                              </div>
                              <div className="p-3 rounded-xl bg-slate-950 border border-zinc-800/80">
                                <span className="text-zinc-500 block">Examiner</span>
                                <span className="text-white font-semibold block mt-1">
                                  {activeCandidate.examinerName || 'Sensei Maruti Jadhav'}
                                </span>
                              </div>
                            </div>

                            {activeCandidate.remarks && (
                              <div className="p-4 rounded-xl bg-slate-950 border border-zinc-800/80 space-y-1">
                                <span className="text-[11px] font-mono uppercase tracking-wider text-amber-400 block">
                                  Coach Guidance Note
                                </span>
                                <p className="text-sm text-zinc-200 italic">&ldquo;{activeCandidate.remarks}&rdquo;</p>
                              </div>
                            )}

                            <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                              <p className="text-xs text-zinc-400">
                                Complimentary 15-minute dojo technique review included before the next exam.
                              </p>
                              <a
                                href={`https://wa.me/${CANONICAL_PRIMARY_PHONE.replace(/\D/g, '')}?text=${encodeURIComponent(
                                  `Namaste Sensei, I checked the exam result for ${activeCandidate.studentName} (${activeCandidate.examId}). We would like to book the 15-minute technique review session before the next belt test.`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className="min-h-[44px] py-3 px-5 bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 text-amber-300 font-heading font-bold text-xs uppercase tracking-wider rounded-xl inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                              >
                                <MessageCircle className="w-4 h-4 shrink-0" />
                                <span>Book 15-Min Coach Review</span>
                              </a>
                            </div>
                          </div>
                        </div>
                      ) : !unsealedIds[activeCandidate.id] ? (
                        /* CEREMONIAL WAX-SEAL ENVELOPE REVEAL */
                        <div className="p-6 sm:p-10 rounded-2xl bg-black border border-amber-500/40 text-center space-y-6">
                          <div className="space-y-2">
                            <p className="text-xs font-mono uppercase tracking-[0.2em] text-amber-400">
                              Lions Karate Club Pune · Grading Honours
                            </p>
                            <h3 className="font-title text-2xl sm:text-3xl font-black text-white uppercase">
                              Tap the Dojo Seal to Open Your Result
                            </h3>
                            <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                              Check {Math.max(1, checksUsed)} of {MAX_EXAM_RESULT_CHECKS} active now. Open the ceremonial crest below to reveal {activeCandidate.studentName}&apos;s official grade, Pass PDF certificate, and shareable Status Poster.
                            </p>
                          </div>

                          <div className="flex justify-center py-2">
                            <button
                              type="button"
                              onClick={() => handleOpenCeremonialSeal(activeCandidate)}
                              aria-label="Open Official Result"
                              className={`group relative w-32 h-32 rounded-full flex items-center justify-center transition-all duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                                unsealingId === activeCandidate.id
                                  ? 'scale-110 opacity-0'
                                  : 'hover:scale-105 active:scale-95 opacity-100'
                              }`}
                            >
                              <span
                                className="absolute inset-0 rounded-full border-2 border-amber-400/70 bg-gradient-to-br from-[#9B1B20] via-[#6E1115] to-[#3A080A] shadow-2xl"
                                aria-hidden="true"
                              />
                              <span
                                className="absolute inset-2.5 rounded-full border border-amber-300/60"
                                aria-hidden="true"
                              />
                              <div className="relative z-10 flex flex-col items-center text-amber-100">
                                <Award className="w-9 h-9 text-amber-300" />
                                <span className="font-mono text-[10px] font-bold tracking-[0.2em] uppercase mt-1 text-amber-200">
                                  LKCP SEAL
                                </span>
                              </div>
                            </button>
                          </div>

                          <div>
                            <button
                              type="button"
                              onClick={() => handleOpenCeremonialSeal(activeCandidate)}
                              className="min-h-[48px] py-3.5 px-7 bg-amber-500 hover:bg-amber-400 text-slate-950 font-heading font-black text-xs uppercase tracking-[0.15em] rounded-xl inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                            >
                              <Sparkles className="w-4 h-4 shrink-0" />
                              <span>
                                {unsealingId === activeCandidate.id ? 'Unsealing...' : 'Open Official Result'}
                              </span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        /* UNSEALED PROMOTION VIEW + PASS PDF + 9:16 WHATSAPP STATUS POSTER */
                        <div className="space-y-5">
                          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2.5">
                            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                            <span>
                              View {Math.max(1, checksUsed)} of {MAX_EXAM_RESULT_CHECKS} used ({checksRemaining} check{checksRemaining === 1 ? '' : 's'} left) — download your Pass Certificate PDF and WhatsApp Status Poster now.
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
                              <span className="text-zinc-500 block">Attendance</span>
                              <span className="text-white font-bold uppercase block mt-1">
                                {activeCandidate.attendance === 'present'
                                  ? 'Present'
                                  : activeCandidate.attendance === 'absent'
                                    ? 'Absent'
                                    : 'Recorded'}
                              </span>
                            </div>
                            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
                              <span className="text-zinc-500 block">Exam Grade</span>
                              <span className="text-amber-400 font-mono tabular-nums text-base font-black block mt-0.5">
                                {activeCandidate.grade || '—'}
                              </span>
                            </div>
                            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
                              <span className="text-zinc-500 block">Promoted Belt</span>
                              <span className="text-white font-bold flex items-center gap-2 mt-1">
                                <span
                                  className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                                  style={{ backgroundColor: getBeltColorHex(activeCandidate.targetBelt) }}
                                  aria-hidden="true"
                                />
                                <span>{activeCandidate.targetBelt}</span>
                              </span>
                            </div>
                            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
                              <span className="text-zinc-500 block">Examiner</span>
                              <span className="text-white font-bold block mt-1">
                                {activeCandidate.examinerName || 'Sensei Maruti Jadhav'}
                              </span>
                            </div>
                          </div>

                          {activeCandidate.remarks && (
                            <div className="p-4 rounded-xl bg-black border border-zinc-800 space-y-1">
                              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-400 block">
                                Sensei Remarks
                              </span>
                              <p className="text-sm text-zinc-200 italic">&ldquo;{activeCandidate.remarks}&rdquo;</p>
                            </div>
                          )}

                          {canDownloadCertificate && (
                            <div className="pt-2 flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setShowCertModal(true)}
                                className="min-h-[48px] py-3 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-heading font-black text-xs uppercase tracking-wider rounded-xl inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                              >
                                <FileCheck2 className="w-4 h-4 shrink-0" />
                                <span>Pass Certificate (PDF)</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setPosterFeedback('');
                                  setShowPosterModal(true);
                                }}
                                className="min-h-[48px] py-3 px-5 bg-black hover:bg-zinc-900 border border-amber-500/50 text-amber-300 font-heading font-black text-xs uppercase tracking-wider rounded-xl inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                              >
                                <Share2 className="w-4 h-4 shrink-0" />
                                <span>WhatsApp Status Poster</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* PASS-ONLY DIGITAL CERTIFICATE MODAL */}
      {showCertModal && activeCandidate && canDownloadCertificate && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm overflow-y-auto p-4 flex items-center justify-center">
          <div className="bg-slate-950 border border-zinc-800 rounded-2xl max-w-4xl w-full p-5 sm:p-6 space-y-5 shadow-2xl my-6">
            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <div>
                <h3 className="font-title text-lg font-black text-white uppercase">
                  Official Pass Certificate · {activeCandidate.examId}
                </h3>
                <p className="text-xs text-zinc-400">
                  Passing Grade {activeCandidate.grade} · {activeCandidate.targetBelt}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCertificatePDF}
                  disabled={downloadingPdf}
                  className="py-2.5 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{downloadingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-xl text-xs font-heading font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCertModal(false)}
                  className="py-2.5 px-3.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400 hover:text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div
              id="exam-pass-certificate-sheet"
              className="bg-amber-50 text-zinc-950 p-6 sm:p-10 rounded-xl border-8 border-amber-700 text-center space-y-5 relative overflow-hidden font-serif"
              style={{ borderStyle: 'double', borderWidth: '10px' }}
            >
              <div className="flex items-center justify-between text-xs font-mono text-zinc-600">
                <span>EXAM ID: {activeCandidate.examId}</span>
                <span>PASSING GRADE: {activeCandidate.grade}</span>
              </div>

              <div className="space-y-2">
                <img
                  src={CANONICAL_LOGO_URL}
                  alt="Lions Karate Club Pune Seal"
                  className="w-16 h-16 rounded-full mx-auto object-cover border-2 border-amber-700"
                  referrerPolicy="no-referrer"
                />
                <h4 className="font-heading text-xl sm:text-2xl font-black tracking-[0.18em] text-[#9B1B20] uppercase">
                  Lions Karate Club Pune
                </h4>
                <p className="text-xs font-sans uppercase tracking-[0.2em] text-zinc-600">
                  Shotokan Karate-Do &amp; Martial Arts Academy · Pune
                </p>
              </div>

              <div className="py-2 border-y border-amber-700/30 space-y-1">
                <p className="text-xs font-sans uppercase tracking-[0.25em] text-amber-800 font-bold">
                  Certificate of Belt Promotion
                </p>
                <p className="text-sm text-zinc-700 italic">This is proudly presented to</p>
                <p className="text-2xl sm:text-4xl font-black uppercase tracking-wide text-zinc-950 pt-1">
                  {activeCandidate.studentName}
                </p>
                {activeCandidate.schoolName && (
                  <p className="text-xs font-sans text-zinc-600">
                    School / Institution: <strong>{activeCandidate.schoolName}</strong>
                  </p>
                )}
              </div>

              <p className="text-sm sm:text-base text-zinc-800 max-w-2xl mx-auto leading-relaxed font-sans">
                For successfully completing the official Karate Belt Grading Examination held on{' '}
                <strong>{activeCandidate.examDate || 'Scheduled Exam Date'}</strong> and achieving promotion from{' '}
                <strong>{activeCandidate.currentBelt}</strong> to{' '}
                <strong className="text-[#9B1B20]">{activeCandidate.targetBelt}</strong> with Passing Grade{' '}
                <strong className="text-amber-800">{activeCandidate.grade}</strong>.
              </p>

              <div className="grid grid-cols-3 gap-4 pt-6 text-xs font-sans items-end">
                <div className="text-left space-y-1">
                  <p className="font-mono text-zinc-600">{activeCandidate.branch}</p>
                  <p className="text-[11px] text-zinc-500">Issued by LKCP Grading Board</p>
                </div>
                <div className="flex flex-col items-center">
                  <Trophy className="w-7 h-7 text-amber-700" />
                  <span className="text-[10px] font-mono uppercase tracking-widest text-amber-800 mt-1">
                    Verified Pass Record
                  </span>
                </div>
                <div className="text-right space-y-1">
                  <p className="font-bold text-zinc-900 border-t border-zinc-400 pt-1 inline-block px-3">
                    {activeCandidate.examinerName || 'Sensei Maruti Jadhav'}
                  </p>
                  <p className="text-[11px] text-zinc-500">Chief Examiner · 2nd Dan Black Belt</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PASS-ONLY 9:16 WHATSAPP STATUS POSTER MODAL */}
      {showPosterModal && activeCandidate && canDownloadCertificate && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm overflow-y-auto p-4 flex items-center justify-center">
          <div className="bg-slate-950 border border-amber-500/35 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl my-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-title text-base font-black text-white uppercase">
                  WhatsApp Status Poster
                </h3>
                <p className="text-xs text-zinc-400">
                  9:16 Dark &amp; Gold Keepsake · {activeCandidate.examId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPosterModal(false)}
                className="min-h-[44px] px-3.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="aspect-[9/16] max-h-[62vh] mx-auto bg-[#050508] border-2 border-amber-500/70 rounded-xl p-4 sm:p-5 flex flex-col justify-between text-center relative overflow-hidden">
              <div
                className="inset-2.5 border border-amber-500/30 rounded-lg pointer-events-none absolute"
                aria-hidden="true"
              />

              <div className="space-y-2 pt-2 relative z-10">
                <div className="w-16 h-16 rounded-full mx-auto border-2 border-amber-400 overflow-hidden bg-zinc-950 flex items-center justify-center">
                  {!posterLogoFailed ? (
                    <img
                      src={CANONICAL_LOGO_URL}
                      alt="Lions Karate Club Pune Crest"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={() => setPosterLogoFailed(true)}
                    />
                  ) : (
                    <span className="font-serif font-bold text-amber-400 text-base">LKCP</span>
                  )}
                </div>
                <div>
                  <p className="font-serif text-sm sm:text-base font-bold tracking-wider text-amber-300 uppercase">
                    Lions Karate Club Pune
                  </p>
                  <p className="text-[10px] tracking-[0.16em] text-zinc-400 uppercase mt-0.5">
                    Shotokan Karate-Do Academy
                  </p>
                </div>
              </div>

              <div className="space-y-3 relative z-10 px-1">
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-amber-400">
                  Official Belt Promotion
                </p>
                <div className="space-y-1">
                  <p className="font-title text-xl sm:text-2xl font-black text-white uppercase leading-tight">
                    {activeCandidate.studentName}
                  </p>
                  {activeCandidate.schoolName && (
                    <p className="text-[11px] text-zinc-300 truncate">{activeCandidate.schoolName}</p>
                  )}
                </div>

                <div className="bg-[#0E1015] border border-amber-500/45 rounded-xl p-3.5 space-y-2">
                  <div
                    className="w-24 h-2.5 rounded-full mx-auto border border-white/25"
                    style={{ backgroundColor: getBeltColorHex(activeCandidate.targetBelt) }}
                    aria-hidden="true"
                  />
                  <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-400">Promoted To</p>
                  <p className="font-serif text-lg sm:text-xl font-bold text-amber-300 uppercase">
                    {activeCandidate.targetBelt}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-zinc-300">
                    Grade {activeCandidate.grade} · {activeCandidate.examId}
                  </p>
                </div>
              </div>

              <div className="space-y-2 pb-1 relative z-10">
                <div>
                  <p className="text-xs font-semibold text-amber-300">
                    {activeCandidate.examinerName || 'Sensei Maruti Jadhav'}
                  </p>
                  <p className="text-[10px] text-zinc-400">Chief Examiner · 2nd Dan Black Belt</p>
                </div>
                <div className="pt-2 border-t border-amber-500/20 space-y-0.5 text-[10px]">
                  <p className="text-zinc-300 truncate">{activeCandidate.branch}</p>
                  <p className="font-mono text-amber-400">
                    lionskarateclubpune.in · {CANONICAL_PRIMARY_PHONE}
                  </p>
                </div>
              </div>
            </div>

            {posterFeedback && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200 text-center">
                {posterFeedback}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={posterBusyAction !== 'idle'}
                onClick={() => handleSaveOrShareStatusPoster('share')}
                className="min-h-[48px] py-3 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-heading font-black text-xs uppercase tracking-wider rounded-xl inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                {posterBusyAction === 'sharing' ? (
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Share2 className="w-4 h-4 shrink-0" />
                )}
                <span>{posterBusyAction === 'sharing' ? 'Preparing...' : 'Share Status Poster'}</span>
              </button>

              <button
                type="button"
                disabled={posterBusyAction !== 'idle'}
                onClick={() => handleSaveOrShareStatusPoster('download')}
                className="min-h-[48px] py-3 px-4 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 border border-zinc-700 text-white font-heading font-bold text-xs uppercase tracking-wider rounded-xl inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                {posterBusyAction === 'downloading' ? (
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>{posterBusyAction === 'downloading' ? 'Saving...' : 'Save PNG Image'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
