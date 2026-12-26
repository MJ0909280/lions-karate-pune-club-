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
  UserPlus,
  XCircle
} from 'lucide-react';
import { db, generateTemporaryExamId } from '../firebase';
import {
  BELT_LEVELS,
  DOJO_BRANCHES,
  ExamCandidate,
  ExamEvent,
  ExamStudentRecord,
  buildExamStudentDocId,
  getNextBeltName,
  isPassingGrade,
  normalizeExamBadgeQuery,
  normalizePhoneKey10
} from '../types';
import { CANONICAL_LOGO_URL, CANONICAL_PRIMARY_PHONE } from '../seoData';
import { safeLocalStorage } from '../utils/storage';
import { getBeltColorHex, renderBeltStatusPosterBlob } from '../utils/examStatusPoster';

interface BeltExamPortalProps {
  initialMode?: 'register' | 'result';
  initialExamId?: string;
}

const LAST_EXAM_ID_KEY = 'lkcp_last_temp_exam_id';
const LAST_EXAM_EVENT_KEY = 'lkcp_last_temp_event_id';

export default function BeltExamPortal({
  initialMode = 'register',
  initialExamId = ''
}: BeltExamPortalProps) {
  const [mode, setMode] = useState<'register' | 'result'>(initialExamId ? 'result' : initialMode);

  // Events state (one-time bounded read, no onSnapshot)
  const [eventsLoading, setEventsLoading] = useState(true);
  const [events, setEvents] = useState<ExamEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');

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

  // Confirmation pass card state
  const [registeredPass, setRegisteredPass] = useState<ExamCandidate | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Returning student backend auto-suggest state
  const [matchedStudents, setMatchedStudents] = useState<ExamStudentRecord[]>([]);
  const [lookupStudentLoading, setLookupStudentLoading] = useState(false);
  const [appliedStudentId, setAppliedStudentId] = useState<string>('');
  const lastQueriedPhoneRef = useRef<string>('');

  // Result lookup & strict 1-time check state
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

  // Ceremonial wax-seal & 9:16 Status Poster state (0 extra database reads)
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

  // Auto-suggest returning student profile + saved current belt when 10-digit mobile is entered
  useEffect(() => {
    const phoneKey = normalizePhoneKey10(parentPhone);
    if (mode !== 'register' || !selectedEvent || phoneKey.length !== 10) {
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
  }, [parentPhone, mode, selectedEvent]);

  const handleApplySavedStudent = (stu: ExamStudentRecord) => {
    setStudentName(stu.studentName);
    if (stu.parentName) setParentName(stu.parentName);
    if (stu.schoolName) setSchoolName(stu.schoolName);
    if (stu.branch) setBranch(stu.branch);
    const savedBelt = stu.currentBelt || BELT_LEVELS[0].name;
    setCurrentBelt(savedBelt);
    setTargetBelt(getNextBeltName(savedBelt));
    setAppliedStudentId(stu.id);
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

    if (!selectedEvent) {
      setFormError('Exam registration is currently closed. Please contact Sensei.');
      return;
    }

    const cleanStudent = studentName.trim().slice(0, 120);
    const cleanParent = parentName.trim().slice(0, 120);
    const cleanPhone = parentPhone.trim().slice(0, 24);
    const cleanSchool = schoolName.trim().slice(0, 160);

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
      const { examId, badgeNumber, docId } = await generateTemporaryExamId(selectedEvent.id);
      const now = Date.now();

      const candidateRecord: Omit<ExamCandidate, 'id'> = {
        examId,
        badgeNumber,
        eventId: selectedEvent.id,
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

      // Persist/update backend student belt history for automatic next-exam suggestion
      const phoneKey = normalizePhoneKey10(cleanPhone);
      if (phoneKey.length >= 7) {
        const studentDocId = buildExamStudentDocId(phoneKey, cleanStudent);
        try {
          const existingSnap = await getDoc(doc(db, 'exam_students', studentDocId));
          if (!existingSnap.exists()) {
            await setDoc(doc(db, 'exam_students', studentDocId), {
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

      setRegisteredPass({ id: docId, ...candidateRecord });
      setStudentName('');
      setParentName('');
      setParentPhone('');
      setSchoolName('');
      setMatchedStudents([]);
      setAppliedStudentId('');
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

  // Enforce strict 1-time result check once results are published & graded
  const applyOneTimeResultViewCheck = async (
    cand: ExamCandidate,
    evMap: Map<string, ExamEvent>
  ) => {
    const ev = evMap.get(cand.eventId);
    const published = ev ? ev.resultsPublished === true : cand.isPublished === true;
    const graded = cand.status === 'passed' || cand.status === 'failed';
    if (!published || !graded) return;

    // Already unlocked during this exact screen session so parent can read & download PDF freely
    if (sessionUnlockedIds[cand.id]) return;

    const pendingLocalTs = Number(safeLocalStorage.getItem(`lkcp_pending_lock_${cand.id}`) || '0');
    const blockedLocally = pendingLocalTs > 0 && pendingLocalTs >= (cand.updatedAt || 0);

    if (cand.resultViewLocked === true || blockedLocally) {
      setLockedCandidateIds((prev) => ({ ...prev, [cand.id]: true }));
      return;
    }

    // First valid view! Keep visible on this current screen session and lock subsequent checks
    setSessionUnlockedIds((prev) => ({ ...prev, [cand.id]: true }));

    const now = Date.now();
    try {
      await updateDoc(doc(db, 'exam_candidates', cand.id), {
        resultViewLocked: true,
        resultViewedAt: now,
        resultViewedCount: (cand.resultViewedCount || 0) + 1,
        updatedAt: now
      });
      safeLocalStorage.removeItem(`lkcp_pending_lock_${cand.id}`);
    } catch (lockErr) {
      console.warn('Result lock offline fallback activated:', lockErr);
      safeLocalStorage.setItem(`lkcp_pending_lock_${cand.id}`, String(now));
    }
  };

  const runLookup = async (rawValue: string) => {
    if (!isAnyResultTabOpen) {
      setLookupError('Exam results are closed until Result Day.');
      return;
    }

    setLookupError('');
    setFoundCandidates([]);
    setActiveCandidateIndex(0);

    const { examId } = normalizeExamBadgeQuery(rawValue);
    if (!examId) {
      setLookupError('Enter a valid Temporary Exam ID like EX-001 or badge number like 15.');
      return;
    }

    setLookupLoading(true);
    try {
      const results: ExamCandidate[] = [];

      // Fast 1-read attempt against published or active event document key first (minimal quota use)
      const preferredEventId =
        events.find((ev) => ev.resultsPublished && ev.isActive)?.id ||
        events.find((ev) => ev.resultsPublished)?.id ||
        selectedEvent?.id ||
        safeLocalStorage.getItem(LAST_EXAM_EVENT_KEY) ||
        '';

      if (preferredEventId) {
        const safeEventKey = preferredEventId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
        const directRef = doc(db, 'exam_candidates', `${safeEventKey}__${examId}`);
        const directSnap = await getDoc(directRef);
        if (directSnap.exists()) {
          results.push({
            id: directSnap.id,
            ...(directSnap.data() as Omit<ExamCandidate, 'id'>)
          });
        }
      }

      // Bounded query across exam_candidates by normalized examId only if direct read missed
      if (results.length === 0) {
        const qSnap = await getDocs(
          query(collection(db, 'exam_candidates'), where('examId', '==', examId), limit(5))
        );
        qSnap.docs.forEach((d) => {
          results.push({
            id: d.id,
            ...(d.data() as Omit<ExamCandidate, 'id'>)
          });
        });
      }

      if (results.length === 0) {
        setLookupError(
          `No registration found for ${examId}. Double-check your badge number or contact Sensei on WhatsApp.`
        );
      } else {
        // Use cached event map first; only read Firestore if candidate's event is missing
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
              // Ignore single event lookup failure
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

        results.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setFoundCandidates(results);
        safeLocalStorage.setItem(LAST_EXAM_ID_KEY, examId);
        setSavedRecentId(examId);

        if (results[0]) {
          await applyOneTimeResultViewCheck(results[0], updatedEventMap);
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
  // Strict CET Result Day Gate: event.resultsPublished controls visibility for all candidates in that exam
  const isResultPublished = Boolean(
    activeCandidate &&
      (activeCandidateEvent
        ? activeCandidateEvent.resultsPublished === true
        : activeCandidate.isPublished === true)
  );
  const isGraded = Boolean(
    activeCandidate && (activeCandidate.status === 'passed' || activeCandidate.status === 'failed')
  );
  const isOneTimeViewBlocked = Boolean(
    activeCandidate &&
      isResultPublished &&
      isGraded &&
      lockedCandidateIds[activeCandidate.id] &&
      !sessionUnlockedIds[activeCandidate.id]
  );
  const canDownloadCertificate = Boolean(
    activeCandidate &&
      isResultPublished &&
      !isOneTimeViewBlocked &&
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

  const triggerPosterPngDownload = (blob: Blob, fileName: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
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
            // Fall back cleanly to direct PNG download if share fails
          }
        }
      }

      triggerPosterPngDownload(blob, fileName);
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

  return (
    <section className="max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <p className="text-xs font-mono uppercase tracking-[0.2em] text-amber-400">
          Lions Karate Club Pune · Belt Examination Desk
        </p>
        <h1 className="font-title text-3xl sm:text-5xl font-black text-white uppercase tracking-tight leading-tight">
          Belt Exam Registration &amp; Results
        </h1>
        <p className="text-sm text-zinc-400 leading-relaxed">
          Register for the upcoming belt exam to receive your temporary badge ID (<span className="font-mono text-zinc-200">EX-001</span>), or enter your Exam ID after the test to view your result and download a passing digital certificate.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="flex p-1.5 bg-slate-950 border border-zinc-800 rounded-xl max-w-xl mx-auto gap-1.5">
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
          <span>Register for Exam</span>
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
          <span>Check Result &amp; PDF</span>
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
            /* THANK-YOU PASS CARD */
            <div className="bg-slate-950 border border-emerald-500/40 rounded-2xl p-6 sm:p-10 space-y-6 text-center shadow-2xl">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-mono uppercase tracking-[0.2em] text-emerald-400">
                  Thank You · Registration Confirmed
                </p>
                <h2 className="font-title text-2xl sm:text-4xl font-black text-white uppercase">
                  You Are Registered, {registeredPass.studentName}!
                </h2>
                <p className="text-sm text-zinc-400 max-w-lg mx-auto">
                  Keep this temporary Exam ID safe. On exam day, Sensei will mark this badge number on your hand or chest tag, and you will use this exact ID to check your result.
                </p>
              </div>

              {/* Big Tabular Badge ID Box */}
              <div className="max-w-sm mx-auto bg-black border border-amber-500/50 rounded-2xl p-6 space-y-3">
                <span className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 block">
                  Your Temporary Exam ID
                </span>
                <div className="font-mono tabular-nums text-4xl sm:text-5xl font-black text-amber-400 tracking-wider">
                  {registeredPass.examId}
                </div>
                <p className="text-xs text-zinc-400 font-mono tabular-nums">
                  Hand / Badge Number: #{String(registeredPass.badgeNumber).padStart(3, '0')}
                </p>
                <button
                  type="button"
                  onClick={() => handleCopyExamId(registeredPass.examId)}
                  className="w-full py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-xl text-xs font-heading font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  {copiedId ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedId ? 'Exam ID Copied!' : 'Copy Exam ID'}</span>
                </button>
              </div>

              {/* Summary Metadata Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-zinc-800 text-left text-xs">
                <div>
                  <span className="text-zinc-500 block">Exam Event</span>
                  <span className="text-white font-semibold block mt-0.5">
                    {registeredPass.examTitle || 'Belt Grading Exam'} · {registeredPass.examDate}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Target Belt</span>
                  <span className="text-amber-400 font-semibold block mt-0.5">
                    {registeredPass.currentBelt} → {registeredPass.targetBelt}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Branch &amp; Venue</span>
                  <span className="text-white font-semibold block mt-0.5">
                    {registeredPass.branch}
                    {registeredPass.schoolName ? ` · ${registeredPass.schoolName}` : ''}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `🥋 *Lions Karate Club Pune — Belt Exam Pass*\n\nStudent: *${registeredPass.studentName}*\nTemporary Exam ID: *${registeredPass.examId}* (Badge #${registeredPass.badgeNumber})\nExam: ${registeredPass.examTitle || 'Belt Grading'} (${registeredPass.examDate})\nTarget Belt: ${registeredPass.targetBelt}\n\nKeep this ID to check results and download the pass certificate after the exam!`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="py-3 px-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Save on WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setLookupInput(registeredPass.examId);
                    setMode('result');
                    runLookup(registeredPass.examId);
                  }}
                  className="py-3 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>View Registration Status</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRegisteredPass(null)}
                  className="py-3 px-5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 rounded-xl text-xs font-heading font-bold uppercase tracking-wider cursor-pointer"
                >
                  Register Another Student
                </button>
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
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                  Online applications open when Sensei enables the upcoming belt grading session. If you already took an exam, switch to Result Check to view your grade or download your certificate.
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
            /* ACTIVE EXAM REGISTRATION FORM */
            <form
              onSubmit={handleRegisterSubmit}
              className="bg-slate-950 border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl"
            >
              {/* Event Header Summary */}
              <div className="pb-5 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-mono text-emerald-400 uppercase tracking-wider">
                    Registration Open · Instant Badge ID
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-300 block mb-1.5">
                    Student Full Name *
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
                    Parent / Guardian Name *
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
                  {lookupStudentLoading && (
                    <p className="text-[11px] font-mono text-zinc-400 mt-1.5 flex items-center gap-1.5">
                      <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
                      <span>Checking returning student belt record...</span>
                    </p>
                  )}
                </div>

                {matchedStudents.length > 0 && (
                  <div className="sm:col-span-2 p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-heading font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>Saved Dojo Belt Record Found — Auto-Suggest Ready</span>
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {matchedStudents.map((stu) => {
                        const suggestedNext = getNextBeltName(stu.currentBelt);
                        const isApplied = appliedStudentId === stu.id;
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
                              {stu.schoolName && (
                                <p className="text-[10px] text-zinc-500 truncate">{stu.schoolName}</p>
                              )}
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
                    School Name <span className="text-zinc-500 font-normal normal-case">(Optional, printed on certificate)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="e.g. Vasundhara / Aryan School"
                    className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-300 block mb-1.5">
                    Training Branch *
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
                    <option value="School / External Candidate">School / External Candidate</option>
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
                    Current Belt *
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
                    Target Belt (Exam For) *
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
                    <span>Generating Temporary Exam ID...</span>
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="w-4 h-4" />
                    <span>Submit Registration &amp; Get Exam ID</span>
                  </>
                )}
              </button>
            </form>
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
                <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Result lookup and digital Pass Certificates stay locked until Sensei publishes official results on Result Day. Keep your temporary Exam ID (such as <span className="font-mono text-zinc-200">EX-001</span>) ready.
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
                className="bg-slate-950 border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-4 shadow-2xl"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="temp-exam-id-lookup"
                      className="text-xs font-heading font-black uppercase tracking-wider text-amber-400 block"
                    >
                      Enter Your Temporary Exam ID or Badge Number
                    </label>
                    <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>One-Time Result Check Enabled</span>
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    Type your Exam ID (for example <span className="font-mono text-zinc-200">EX-015</span> or just <span className="font-mono text-zinc-200">15</span>). For security and fast Result Day traffic, each badge ID can be opened <strong>once</strong> — download or print your Pass PDF right after viewing.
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
                      placeholder="EX-001 or 15"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl pl-10 pr-4 py-3.5 text-sm font-mono tabular-nums tracking-widest text-white uppercase placeholder:text-zinc-600 focus:outline-none"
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
                            await applyOneTimeResultViewCheck(cand, eventById);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono cursor-pointer border ${
                            idx === activeCandidateIndex
                              ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                              : 'bg-black text-zinc-400 border-zinc-800 hover:text-white'
                          }`}
                        >
                          {cand.examTitle || cand.examDate || cand.eventId}
                        </button>
                      ))}
                    </div>
                  )}

                  {isOneTimeViewBlocked ? (
                    <div className="p-6 sm:p-8 rounded-xl bg-black border border-amber-500/35 text-center space-y-4">
                      <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
                        <Lock className="w-6 h-6 text-amber-400" />
                      </div>
                      <div className="space-y-1.5">
                        <p className="text-xs font-mono uppercase tracking-widest text-amber-400">
                          {activeCandidate.examId} · One-Time Check Limit Reached
                        </p>
                        <h3 className="font-title text-xl sm:text-2xl font-black text-white uppercase">
                          This Result Was Already Viewed Once
                        </h3>
                        <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                          Each parent gets a single official online check for{' '}
                          <strong className="text-zinc-200">{activeCandidate.studentName}</strong> ({activeCandidate.examId}). If you missed downloading your PDF certificate, ask Sensei to re-open your view lock.
                        </p>
                      </div>
                      <a
                        href={`https://wa.me/${CANONICAL_PRIMARY_PHONE.replace(/\D/g, '')}?text=${encodeURIComponent(
                          `Hello Sensei, kindly re-open the 1-time Belt Exam result check for ${activeCandidate.studentName} (Exam ID: ${activeCandidate.examId}).`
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

                        {/* Status Indicator (clean text indicator — Pass or Calm Care) */}
                        <div className="shrink-0">
                          {!isResultPublished || !isGraded ? (
                            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-heading font-bold uppercase text-zinc-300">
                              <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                              <span>{!isResultPublished ? 'Results Not Published Yet' : 'Evaluation Pending'}</span>
                            </span>
                          ) : activeCandidate.status === 'passed' && !unsealedIds[activeCandidate.id] ? (
                            <span className="text-xs font-mono uppercase tracking-wider text-amber-400">
                              Official Envelope Ready
                            </span>
                          ) : activeCandidate.status === 'passed' ? (
                            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-heading font-black uppercase text-emerald-300">
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                              <span>Promoted · Grade {activeCandidate.grade}</span>
                            </span>
                          ) : (
                            <span className="text-xs font-mono uppercase tracking-wider text-zinc-300">
                              Coach Evaluation Summary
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
                            Your temporary badge ID (<strong className="font-mono text-amber-400">{activeCandidate.examId}</strong>) is confirmed for{' '}
                            <strong className="text-zinc-200">{activeCandidate.examTitle || 'the Belt Exam'}</strong>. Official grades and passing PDF certificates will unlock right here once Sensei publishes results for this exam.
                          </p>
                        </div>
                      ) : activeCandidate.status === 'failed' ? (
                        /* CALM CARE CARD FOR NEEDS RETRY (NO CONFETTI / SUPPORTIVE GUIDANCE) */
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
                        /* CEREMONIAL WAX-SEAL ENVELOPE REVEAL (PASSED RESULTS ONLY · 0 EXTRA READS) */
                        <div className="p-6 sm:p-10 rounded-2xl bg-black border border-amber-500/40 text-center space-y-6">
                          <div className="space-y-2">
                            <p className="text-xs font-mono uppercase tracking-[0.2em] text-amber-400">
                              Lions Karate Club Pune · Grading Honours
                            </p>
                            <h3 className="font-title text-2xl sm:text-3xl font-black text-white uppercase">
                              Tap the Dojo Seal to Open Your Result
                            </h3>
                            <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                              Your one-time check is safely unlocked on screen. Open the ceremonial crest below to reveal {activeCandidate.studentName}&apos;s official grade, Pass PDF certificate, and shareable Status Poster.
                            </p>
                          </div>

                          {/* Tactile Crimson & Gold Wax Seal Medallion Button */}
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
                              One-time result active now — download your Pass Certificate PDF and WhatsApp Status Poster before closing this screen.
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

                          {/* STRICT PASS-ONLY CERTIFICATE PDF + LUXURY 9:16 WHATSAPP STATUS POSTER */}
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

      {/* PASS-ONLY DIGITAL CERTIFICATE MODAL + HIDDEN/PRINTABLE SHEET */}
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

            {/* Printable Landscape Certificate Surface */}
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
      {/* PASS-ONLY 9:16 DARK & GOLD LUXURY DOJO CREST STATUS POSTER MODAL */}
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

            {/* 9:16 Live Preview Card Matching Exported 1080x1920 PNG */}
            <div className="aspect-[9/16] max-h-[62vh] mx-auto bg-[#050508] border-2 border-amber-500/70 rounded-xl p-4 sm:p-5 flex flex-col justify-between text-center relative overflow-hidden">
              <div
                className="inset-2.5 border border-amber-500/30 rounded-lg pointer-events-none absolute"
                aria-hidden="true"
              />

              {/* Crest & Club Header */}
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

              {/* Promotion Focal Anchor */}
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

              {/* Examiner & Referral Footer */}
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

            {/* Thumb-Zone Actions (48px+ targets) */}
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
