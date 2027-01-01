import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  Admission,
  BELT_LEVELS,
  DOJO_BRANCHES,
  ExamCandidate,
  ExamCandidateAttendance,
  ExamCandidateStatus,
  ExamEvent,
  ExamStudentRecord,
  GradeValue,
  MAX_EXAM_RESULT_CHECKS,
  buildExamStudentDocId,
  findBeltIndex,
  getNextBeltName,
  isPassingGrade,
  normalizeExamBadgeQuery,
  normalizePhoneKey10
} from '../types';
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  XCircle
} from 'lucide-react';

const GRADE_OPTIONS: GradeValue[] = ['A+', 'A', 'B+', 'B', 'C', 'F'];

type FilterKey = 'all' | 'present' | 'absent' | 'passed' | 'failed' | 'ungraded';

export default function AdminExamDeskTab() {
  const [eventsLoading, setEventsLoading] = useState(true);
  const [events, setEvents] = useState<ExamEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');

  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidates, setCandidates] = useState<ExamCandidate[]>([]);

  // Create new exam event form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newVenue, setNewVenue] = useState(DOJO_BRANCHES[0].name + ', Narhe, Pune');
  const [newNotes, setNewNotes] = useState('');
  const [newRegOpen, setNewRegOpen] = useState(true);
  const [creatingEvent, setCreatingEvent] = useState(false);

  // Event edit / feedback
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<string | null>(null);
  const [confirmDeleteCandId, setConfirmDeleteCandId] = useState<string | null>(null);

  // Desk sub-view: 'grading' | 'students'
  const [deskView, setDeskView] = useState<'grading' | 'students'>('grading');

  // Roster filters & grading helpers
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [defaultExaminer, setDefaultExaminer] = useState('Sensei Maruti Jadhav');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [bulkPublishing, setBulkPublishing] = useState(false);
  const [syncingBelts, setSyncingBelts] = useState(false);
  const [importingAdmissions, setImportingAdmissions] = useState(false);
  const [remarkDrafts, setRemarkDrafts] = useState<Record<string, string>>({});

  // Persistent Student Belt Records state
  const [studentRecordsLoading, setStudentRecordsLoading] = useState(false);
  const [studentRecords, setStudentRecords] = useState<ExamStudentRecord[]>([]);
  const [studentSearchTerm, setStudentSearchTerm] = useState('');
  const [beltDrafts, setBeltDrafts] = useState<Record<string, string>>({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [newStuName, setNewStuName] = useState('');
  const [newStuPhone, setNewStuPhone] = useState('');
  const [newStuBranch, setNewStuBranch] = useState(DOJO_BRANCHES[0].name);
  const [newStuBelt, setNewStuBelt] = useState<string>(BELT_LEVELS[0].name);
  const [creatingStudent, setCreatingStudent] = useState(false);

  const flashStatus = (msg: string) => {
    setErrorMessage('');
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(''), 3500);
  };

  const flashError = (msg: string) => {
    setStatusMessage('');
    setErrorMessage(msg);
  };

  const fetchEvents = async (preferredId?: string) => {
    setEventsLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'exam_events'), limit(30)));
      const loaded: ExamEvent[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamEvent, 'id'>) }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setEvents(loaded);

      const target =
        (preferredId && loaded.find((e) => e.id === preferredId)) ||
        loaded.find((e) => e.isActive) ||
        loaded[0];
      if (target) {
        setSelectedEventId(target.id);
      } else {
        setSelectedEventId('');
        setCandidates([]);
      }
    } catch (err) {
      console.error('Failed to load exam events:', err);
      flashError('Could not load exam events from Firestore.');
    } finally {
      setEventsLoading(false);
    }
  };

  const fetchCandidates = async (eventId: string) => {
    if (!eventId) {
      setCandidates([]);
      return;
    }
    setCandidatesLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'exam_candidates'), where('eventId', '==', eventId), limit(250))
      );
      const loaded: ExamCandidate[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamCandidate, 'id'>) }))
        .sort((a, b) => (a.badgeNumber || 0) - (b.badgeNumber || 0));
      setCandidates(loaded);
      const drafts: Record<string, string> = {};
      loaded.forEach((c) => {
        drafts[c.id] = c.remarks || '';
      });
      setRemarkDrafts(drafts);
    } catch (err) {
      console.error('Failed to load exam candidates:', err);
      flashError('Could not load registered exam students.');
    } finally {
      setCandidatesLoading(false);
    }
  };

  const fetchStudentRecords = async () => {
    setStudentRecordsLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'exam_students'), limit(200)));
      const loaded: ExamStudentRecord[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamStudentRecord, 'id'>) }))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      setStudentRecords(loaded);
      const drafts: Record<string, string> = {};
      loaded.forEach((s) => {
        drafts[s.id] = s.currentBelt || BELT_LEVELS[0].name;
      });
      setBeltDrafts(drafts);
    } catch (err) {
      console.error('Failed to load exam student belt records:', err);
      flashError('Could not load Student Belt Records.');
    } finally {
      setStudentRecordsLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      fetchCandidates(selectedEventId);
    }
  }, [selectedEventId]);

  useEffect(() => {
    if (deskView === 'students' && studentRecords.length === 0) {
      fetchStudentRecords();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deskView]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim().slice(0, 140);
    const examDate = newDate.trim().slice(0, 64);
    const venueDetails = newVenue.trim().slice(0, 300);
    const notes = newNotes.trim().slice(0, 500);

    if (!title || !examDate || !venueDetails) {
      flashError('Please fill in Exam Title, Date, and Venue Details.');
      return;
    }

    setCreatingEvent(true);
    try {
      const now = Date.now();
      const payload: Omit<ExamEvent, 'id'> = {
        title,
        examDate,
        venueDetails,
        registrationOpen: newRegOpen,
        examDayOpen: false,
        resultsPublished: false,
        isActive: true,
        ...(notes ? { notes } : {}),
        createdAt: now,
        updatedAt: now
      };

      const docRef = await addDoc(collection(db, 'exam_events'), payload);

      // Deactivate previous active events locally & in Firestore so new event becomes active cleanly
      const prevActives = events.filter((ev) => ev.isActive && ev.id !== docRef.id);
      for (const prev of prevActives) {
        await updateDoc(doc(db, 'exam_events', prev.id), {
          isActive: false,
          updatedAt: now
        });
      }

      setNewTitle('');
      setNewDate('');
      setNewNotes('');
      setShowCreateForm(false);
      await fetchEvents(docRef.id);
      flashStatus(`Created "${title}" and set as active exam session.`);
    } catch (err) {
      console.error('Error creating exam event:', err);
      flashError('Failed to create exam event. Check admin sign-in and retry.');
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleToggleEventField = async (
    event: ExamEvent,
    field: 'registrationOpen' | 'examDayOpen' | 'resultsPublished' | 'isActive',
    nextVal: boolean
  ) => {
    try {
      const now = Date.now();
      await updateDoc(doc(db, 'exam_events', event.id), {
        [field]: nextVal,
        updatedAt: now
      });

      if (field === 'isActive' && nextVal) {
        const others = events.filter((ev) => ev.id !== event.id && ev.isActive);
        for (const other of others) {
          await updateDoc(doc(db, 'exam_events', other.id), {
            isActive: false,
            updatedAt: now
          });
        }
      }

      setEvents((prev) =>
        prev.map((ev) => {
          if (ev.id === event.id) return { ...ev, [field]: nextVal, updatedAt: now };
          if (field === 'isActive' && nextVal) return { ...ev, isActive: false };
          return ev;
        })
      );

      if (field === 'examDayOpen') {
        flashStatus(
          nextVal
            ? 'Exam Day LIVE turned ON — Authorized Examiners can now sign in to mark Present and grade.'
            : 'Exam Day turned OFF — Examiner portal is locked again.'
        );
      } else if (field === 'resultsPublished') {
        flashStatus(
          nextVal
            ? 'Results PUBLISHED (CET Live) — Students can now check grades and download pass PDFs!'
            : 'Results UNPUBLISHED — All grades and PDFs are hidden again until you republish.'
        );
      } else {
        flashStatus('Exam session updated.');
      }
    } catch (err) {
      console.error('Event update failed:', err);
      flashError('Could not update exam session.');
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    try {
      await deleteDoc(doc(db, 'exam_events', eventId));
      setConfirmDeleteEventId(null);
      await fetchEvents();
      flashStatus('Exam event deleted.');
    } catch (err) {
      console.error('Delete event error:', err);
      flashError('Failed to delete exam event.');
    }
  };

  const updateCandidateRecord = async (
    candidate: ExamCandidate,
    patch: Partial<
      Pick<
        ExamCandidate,
        | 'attendance'
        | 'grade'
        | 'status'
        | 'remarks'
        | 'examinerName'
        | 'gradedAt'
        | 'isPublished'
        | 'feesStatus'
        | 'resultViewLocked'
        | 'resultViewedCount'
      >
    >,
    successText?: string
  ) => {
    setSavingId(candidate.id);
    try {
      const now = Date.now();
      const payload: Record<string, any> = {
        ...patch,
        updatedAt: now
      };
      await updateDoc(doc(db, 'exam_candidates', candidate.id), payload);
      setCandidates((prev) =>
        prev.map((c) => (c.id === candidate.id ? { ...c, ...payload } : c))
      );
      if (successText) flashStatus(successText);
    } catch (err) {
      console.error('Candidate update error:', err);
      flashError(`Failed to update ${candidate.examId}. Please retry.`);
    } finally {
      setSavingId(null);
    }
  };

  const handleQuickAttendance = (candidate: ExamCandidate, attendance: ExamCandidateAttendance) => {
    updateCandidateRecord(
      candidate,
      { attendance },
      `${candidate.examId} marked ${attendance.toUpperCase()}.`
    );
  };

  const handleQuickGrade = (candidate: ExamCandidate, grade: GradeValue) => {
    const status: ExamCandidateStatus = isPassingGrade(grade) ? 'passed' : 'failed';
    const now = Date.now();
    updateCandidateRecord(
      candidate,
      {
        grade,
        status,
        attendance: candidate.attendance === 'unmarked' ? 'present' : candidate.attendance,
        examinerName: (defaultExaminer.trim() || 'Sensei Maruti Jadhav').slice(0, 120),
        gradedAt: now
      },
      `${candidate.examId} graded ${grade} (${status.toUpperCase()}).`
    );
  };

  const handleTogglePassFail = (candidate: ExamCandidate, status: 'passed' | 'failed') => {
    const now = Date.now();
    const fallbackGrade: GradeValue =
      status === 'failed'
        ? 'F'
        : candidate.grade && isPassingGrade(candidate.grade)
          ? (candidate.grade as GradeValue)
          : 'A';

    updateCandidateRecord(
      candidate,
      {
        status,
        grade: fallbackGrade,
        examinerName: (defaultExaminer.trim() || 'Sensei Maruti Jadhav').slice(0, 120),
        gradedAt: now
      },
      `${candidate.examId} marked ${status.toUpperCase()}.`
    );
  };

  const handleSaveRemarks = (candidate: ExamCandidate) => {
    const trimmed = (remarkDrafts[candidate.id] || '').trim().slice(0, 500);
    if (trimmed === (candidate.remarks || '')) return;
    updateCandidateRecord(candidate, { remarks: trimmed }, `Saved remarks for ${candidate.examId}.`);
  };

  const handleToggleCetPublish = async (publish: boolean) => {
    if (!selectedEvent) return;
    setBulkPublishing(true);
    try {
      const now = Date.now();
      await updateDoc(doc(db, 'exam_events', selectedEvent.id), {
        resultsPublished: publish,
        updatedAt: now
      });

      if (publish) {
        const targets = candidates.filter(
          (c) => (c.status === 'passed' || c.status === 'failed') && !c.isPublished
        );
        for (const c of targets) {
          await updateDoc(doc(db, 'exam_candidates', c.id), {
            isPublished: true,
            updatedAt: now
          });
        }
        setCandidates((prev) =>
          prev.map((c) =>
            c.status === 'passed' || c.status === 'failed'
              ? { ...c, isPublished: true, updatedAt: now }
              : c
          )
        );
      }

      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === selectedEvent.id ? { ...ev, resultsPublished: publish, updatedAt: now } : ev
        )
      );

      flashStatus(
        publish
          ? 'CET Result Published! All graded students can now check results and pass PDFs.'
          : 'Results Unpublished! All grades and PDFs are now hidden from parents.'
      );
    } catch (err) {
      console.error('Publish toggle failed:', err);
      flashError('Could not update result publish state. Please retry.');
    } finally {
      setBulkPublishing(false);
    }
  };

  const handleSyncPassedBeltsToRecords = async () => {
    const passedList = candidates.filter(
      (c) => c.status === 'passed' && normalizePhoneKey10(c.parentPhone).length >= 7
    );
    if (passedList.length === 0) {
      flashError('No Passed candidates with a phone number found in this event yet.');
      return;
    }

    setSyncingBelts(true);
    try {
      const now = Date.now();

      // Load approved admissions (bounded) so club Roll IDs get permanently promoted too
      const admSnap = await getDocs(query(collection(db, 'admissions'), limit(250)));
      const admissionsList: Admission[] = admSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Admission, 'id'>) }))
        .filter((a) => a.status !== 'rejected');

      let updatedExamStudents = 0;
      let updatedAdmissions = 0;

      for (const c of passedList) {
        const phoneKey = normalizePhoneKey10(c.parentPhone);
        const docId = buildExamStudentDocId(phoneKey, c.studentName);
        const ref = doc(db, 'exam_students', docId);
        const existingSnap = await getDoc(ref);
        const targetBelt = c.targetBelt.slice(0, 80);
        const targetIdx = findBeltIndex(targetBelt);

        // Match club admission by Roll ID first, fallback to 10-digit phone + student name
        const candRollUpper = (c.studentId || '').trim().toUpperCase();
        const candNameLower = c.studentName.trim().toLowerCase();
        const matchedAdm = admissionsList.find((adm) => {
          if (candRollUpper && (adm.studentId || '').trim().toUpperCase() === candRollUpper) {
            return true;
          }
          const admPhone = normalizePhoneKey10(adm.phone || adm.whatsApp || '');
          const admName = (adm.fullName || '').trim().toLowerCase();
          return Boolean(
            admPhone &&
              admPhone === phoneKey &&
              (admName === candNameLower || admName.includes(candNameLower) || candNameLower.includes(admName))
          );
        });

        const resolvedStudentId = (c.studentId || matchedAdm?.studentId || '').trim().slice(0, 40);

        if (existingSnap.exists()) {
          const prevData = existingSnap.data() as ExamStudentRecord;
          const prevIdx = findBeltIndex(prevData.currentBelt);
          const nextCurrentBelt = targetIdx >= prevIdx ? targetBelt : prevData.currentBelt;

          await updateDoc(ref, {
            ...(resolvedStudentId ? { studentId: resolvedStudentId } : {}),
            currentBelt: nextCurrentBelt,
            lastTargetBelt: targetBelt,
            lastExamId: c.examId,
            lastEventId: c.eventId,
            lastGrade: c.grade || '',
            lastStatus: 'passed',
            updatedAt: now
          });
        } else {
          await setDoc(ref, {
            ...(resolvedStudentId ? { studentId: resolvedStudentId } : {}),
            phoneKey,
            studentName: c.studentName.slice(0, 120),
            parentName: (c.parentName || '').slice(0, 120),
            parentPhone: (c.parentPhone || '').slice(0, 24),
            branch: c.branch.slice(0, 120),
            ...(c.schoolName ? { schoolName: c.schoolName.slice(0, 160) } : {}),
            currentBelt: targetBelt,
            lastTargetBelt: targetBelt,
            lastExamId: c.examId,
            lastEventId: c.eventId,
            lastGrade: c.grade || '',
            lastStatus: 'passed',
            totalExams: 1,
            createdAt: now,
            updatedAt: now
          });
        }
        updatedExamStudents++;

        if (matchedAdm?.id) {
          const admIdx = findBeltIndex(matchedAdm.beltLevel);
          if (targetIdx > admIdx) {
            await updateDoc(doc(db, 'admissions', matchedAdm.id), {
              beltLevel: targetBelt,
              updatedAt: now
            });
            updatedAdmissions++;
          }
        }
      }

      flashStatus(
        `Synced ${updatedExamStudents} student belt record${updatedExamStudents === 1 ? '' : 's'} and promoted ${updatedAdmissions} club admission profile${updatedAdmissions === 1 ? '' : 's'}.`
      );
      if (deskView === 'students') {
        await fetchStudentRecords();
      }
    } catch (err) {
      console.error('Belt sync error:', err);
      flashError('Could not sync promoted belts right now.');
    } finally {
      setSyncingBelts(false);
    }
  };

  const handleImportAdmissionsToExamRecords = async () => {
    setImportingAdmissions(true);
    try {
      const now = Date.now();
      const [admSnap, stuSnap] = await Promise.all([
        getDocs(query(collection(db, 'admissions'), where('status', '==', 'approved'), limit(250))),
        getDocs(query(collection(db, 'exam_students'), limit(250)))
      ]);

      const existingById = new Map<string, ExamStudentRecord>();
      stuSnap.docs.forEach((d) => {
        existingById.set(d.id, { id: d.id, ...(d.data() as Omit<ExamStudentRecord, 'id'>) });
      });

      let importedCount = 0;
      let updatedCount = 0;

      for (const d of admSnap.docs) {
        const adm = d.data() as Omit<Admission, 'id'>;
        const phoneKey = normalizePhoneKey10(adm.phone || adm.whatsApp || '');
        const cleanName = (adm.fullName || '').trim().slice(0, 120);
        if (!cleanName || phoneKey.length < 7) continue;

        const docId = buildExamStudentDocId(phoneKey, cleanName);
        const existing = existingById.get(docId);
        const admBelt = (adm.beltLevel || BELT_LEVELS[0].name).slice(0, 80);
        const admIdx = findBeltIndex(admBelt);
        const rollId = (adm.studentId || '').trim().slice(0, 40);

        if (existing) {
          const existingIdx = findBeltIndex(existing.currentBelt);
          const bestBelt = admIdx > existingIdx ? admBelt : existing.currentBelt;
          const needsRollUpdate = Boolean(rollId && rollId !== existing.studentId);
          const needsBeltUpdate = bestBelt !== existing.currentBelt;

          if (needsRollUpdate || needsBeltUpdate) {
            await updateDoc(doc(db, 'exam_students', docId), {
              ...(rollId ? { studentId: rollId } : {}),
              currentBelt: bestBelt,
              updatedAt: now
            });
            updatedCount++;
          }
        } else {
          await setDoc(doc(db, 'exam_students', docId), {
            ...(rollId ? { studentId: rollId } : {}),
            phoneKey,
            studentName: cleanName,
            parentName: (adm.parentName || '').trim().slice(0, 120),
            parentPhone: (adm.phone || adm.whatsApp || '').trim().slice(0, 24),
            branch: (adm.branch || DOJO_BRANCHES[0].name).trim().slice(0, 120),
            ...(adm.schoolName ? { schoolName: adm.schoolName.trim().slice(0, 160) } : {}),
            currentBelt: admBelt,
            totalExams: 0,
            createdAt: now,
            updatedAt: now
          });
          importedCount++;
        }
      }

      await fetchStudentRecords();
      flashStatus(
        `Club Admissions synced: ${importedCount} added, ${updatedCount} updated (never downgraded higher belts).`
      );
    } catch (err) {
      console.error('Import club admissions error:', err);
      flashError('Could not sync Club Admissions right now.');
    } finally {
      setImportingAdmissions(false);
    }
  };

  const handleSaveStudentBelt = async (stu: ExamStudentRecord) => {
    const nextBelt = (beltDrafts[stu.id] || stu.currentBelt).slice(0, 80);
    setSavingStudentId(stu.id);
    try {
      const now = Date.now();
      await updateDoc(doc(db, 'exam_students', stu.id), {
        currentBelt: nextBelt,
        updatedAt: now
      });
      setStudentRecords((prev) =>
        prev.map((item) =>
          item.id === stu.id ? { ...item, currentBelt: nextBelt, updatedAt: now } : item
        )
      );
      flashStatus(
        `Updated ${stu.studentName} current belt to ${nextBelt}. Next exam auto-suggests ${getNextBeltName(nextBelt)}.`
      );
    } catch (err) {
      console.error('Save student belt failed:', err);
      flashError(`Failed to update ${stu.studentName}'s belt.`);
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleCreateStudentRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newStuName.trim().slice(0, 120);
    const cleanPhone = newStuPhone.trim().slice(0, 24);
    const phoneKey = normalizePhoneKey10(cleanPhone);

    if (!cleanName || phoneKey.length < 7) {
      flashError('Enter Student Name and a valid 10-digit Mobile Number.');
      return;
    }

    setCreatingStudent(true);
    try {
      const now = Date.now();
      const docId = buildExamStudentDocId(phoneKey, cleanName);
      await setDoc(doc(db, 'exam_students', docId), {
        phoneKey,
        studentName: cleanName,
        parentPhone: cleanPhone,
        branch: newStuBranch.slice(0, 120),
        currentBelt: newStuBelt.slice(0, 80),
        totalExams: 0,
        createdAt: now,
        updatedAt: now
      });
      setNewStuName('');
      setNewStuPhone('');
      await fetchStudentRecords();
      flashStatus(`Saved ${cleanName} (${newStuBelt}) to Student Belt Records.`);
    } catch (err) {
      console.error('Create student record failed:', err);
      flashError('Could not save student belt record.');
    } finally {
      setCreatingStudent(false);
    }
  };

  const handleDeleteCandidate = async (candidateId: string) => {
    try {
      await deleteDoc(doc(db, 'exam_candidates', candidateId));
      setCandidates((prev) => prev.filter((c) => c.id !== candidateId));
      setConfirmDeleteCandId(null);
      flashStatus('Candidate registration removed.');
    } catch (err) {
      console.error('Delete candidate failed:', err);
      flashError('Failed to remove candidate.');
    }
  };

  const filteredStudentRecords = useMemo(() => {
    const q = studentSearchTerm.trim().toLowerCase();
    if (!q) return studentRecords;
    return studentRecords.filter(
      (s) =>
        s.studentName.toLowerCase().includes(q) ||
        (s.studentId || '').toLowerCase().includes(q) ||
        s.phoneKey.includes(q) ||
        (s.parentPhone || '').toLowerCase().includes(q) ||
        (s.schoolName || '').toLowerCase().includes(q) ||
        s.currentBelt.toLowerCase().includes(q)
    );
  }, [studentRecords, studentSearchTerm]);

  const stats = useMemo(() => {
    const total = candidates.length;
    const present = candidates.filter((c) => c.attendance === 'present').length;
    const passed = candidates.filter((c) => c.status === 'passed').length;
    const failed = candidates.filter((c) => c.status === 'failed').length;
    return { total, present, passed, failed };
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const raw = searchTerm.trim();
    const { examId: normalizedQueryId, legacyExamId: legacyQueryId } = raw
      ? normalizeExamBadgeQuery(raw)
      : { examId: null, legacyExamId: null };
    const qLower = raw.toLowerCase();

    return candidates.filter((c) => {
      if (activeFilter === 'present' && c.attendance !== 'present') return false;
      if (activeFilter === 'absent' && c.attendance !== 'absent') return false;
      if (activeFilter === 'passed' && c.status !== 'passed') return false;
      if (activeFilter === 'failed' && c.status !== 'failed') return false;
      if (activeFilter === 'ungraded' && c.status !== 'registered') return false;

      if (!raw) return true;
      if (normalizedQueryId && c.examId.toUpperCase() === normalizedQueryId) return true;
      if (legacyQueryId && c.examId.toUpperCase() === legacyQueryId) return true;
      return (
        c.examId.toLowerCase().includes(qLower) ||
        (c.studentId || '').toLowerCase().includes(qLower) ||
        String(c.badgeNumber).includes(qLower) ||
        c.studentName.toLowerCase().includes(qLower) ||
        (c.parentName || '').toLowerCase().includes(qLower) ||
        (c.schoolName || '').toLowerCase().includes(qLower) ||
        c.branch.toLowerCase().includes(qLower)
      );
    });
  }, [candidates, activeFilter, searchTerm]);

  const beltExamPublicUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/#belt-exam` : 'https://lionskarateclubpune.in/#belt-exam';

  const handleCopyRegistrationLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(beltExamPublicUrl).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-amber-400">
            <ClipboardCheck className="w-4 h-4" />
            <span>Unified Belt Exam Desk (Existing &amp; New Students)</span>
          </div>
          <h2 className="font-title text-xl sm:text-2xl font-black text-white uppercase">
            Exam Events &amp; Badge Grading (<span className="font-mono text-amber-400">LKCP-EX-001</span>)
          </h2>
          <p className="text-xs text-zinc-400 max-w-2xl">
            Manage upcoming belt exams, Official LKCP-EX-001 Admit Cards, fast 1-tap mat grading, 5-check result publishing, and permanent belt promotion sync across Club Admissions and Exam Records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="bg-black border border-zinc-800 p-1 rounded-xl inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDeskView('grading')}
              className={`px-3 py-2 rounded-lg text-xs font-heading font-black uppercase tracking-wider cursor-pointer transition-colors ${
                deskView === 'grading' ? 'bg-amber-500 text-slate-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Exam Events
            </button>
            <button
              type="button"
              onClick={() => setDeskView('students')}
              className={`px-3 py-2 rounded-lg text-xs font-heading font-black uppercase tracking-wider cursor-pointer transition-colors ${
                deskView === 'students' ? 'bg-amber-500 text-slate-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Student Belt Records
            </button>
          </div>
          <button
            type="button"
            onClick={handleCopyRegistrationLink}
            className="px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-heading font-bold uppercase text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Exam Link Copied' : 'Copy #belt-exam Link'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDeskView('grading');
              setShowCreateForm((v) => !v);
            }}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreateForm ? 'Close Form' : 'New Exam Event'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-300 font-medium flex items-center gap-2">
          <XCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* STUDENT BELT RECORDS EDITOR VIEW */}
      {deskView === 'students' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateStudentRecord}
            className="bg-slate-950 border border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-heading font-black text-sm uppercase tracking-wider text-amber-400">
                  Add or Pre-Save Student Current Belt
                </h3>
                <p className="text-xs text-zinc-400">
                  When a parent types this mobile number in #belt-exam, their saved current belt auto-fills and suggests the next belt automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={importingAdmissions}
                  onClick={handleImportAdmissionsToExamRecords}
                  className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-heading font-bold uppercase text-amber-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${importingAdmissions ? 'animate-spin' : ''}`} />
                  <span>{importingAdmissions ? 'Syncing Admissions...' : 'Sync Club Admissions'}</span>
                </button>
                <button
                  type="button"
                  onClick={fetchStudentRecords}
                  className="px-3 py-2 rounded-xl bg-black border border-zinc-800 hover:border-zinc-700 text-xs text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${studentRecordsLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh Records</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                  Student Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={newStuName}
                  onChange={(e) => setNewStuName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                  Parent Mobile *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={24}
                  value={newStuPhone}
                  onChange={(e) => setNewStuPhone(e.target.value)}
                  placeholder="10-digit number"
                  className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                  Branch
                </label>
                <select
                  value={newStuBranch}
                  onChange={(e) => setNewStuBranch(e.target.value)}
                  className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white"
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
                <label className="text-[10px] font-mono uppercase text-zinc-400 block mb-1">
                  Verified Current Belt
                </label>
                <select
                  value={newStuBelt}
                  onChange={(e) => setNewStuBelt(e.target.value)}
                  className="w-full bg-black border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-amber-300 font-semibold"
                >
                  {BELT_LEVELS.map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={creatingStudent}
                className="py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-heading font-black text-xs uppercase tracking-wider cursor-pointer"
              >
                {creatingStudent ? 'Saving...' : 'Save Student Belt'}
              </button>
            </div>
          </form>

          <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentSearchTerm}
                  onChange={(e) => setStudentSearchTerm(e.target.value)}
                  placeholder="Search saved students by Name, Mobile #, School, or Belt..."
                  className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white focus:outline-none"
                />
              </div>
              <span className="text-xs font-mono text-zinc-400">
                {filteredStudentRecords.length} student record{filteredStudentRecords.length === 1 ? '' : 's'}
              </span>
            </div>

            {studentRecordsLoading ? (
              <div className="py-10 text-center text-xs font-mono text-zinc-400">
                <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto mb-2" />
                <span>Loading saved student belt records...</span>
              </div>
            ) : filteredStudentRecords.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-zinc-800 rounded-xl text-xs text-zinc-400">
                No saved student belt records yet. Students are saved automatically when they register on #belt-exam, or when you add them above.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredStudentRecords.map((stu) => {
                  const draftBelt = beltDrafts[stu.id] || stu.currentBelt;
                  const dirty = draftBelt !== stu.currentBelt;
                  const isSaving = savingStudentId === stu.id;
                  return (
                    <div
                      key={stu.id}
                      className="p-4 rounded-xl bg-black border border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-heading font-black text-sm text-white uppercase">
                            {stu.studentName}
                          </h4>
                          {stu.studentId && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                              {stu.studentId}
                            </span>
                          )}
                          <span className="text-[11px] font-mono text-zinc-400">
                            {stu.parentPhone}
                          </span>
                          {stu.lastExamId && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-amber-300">
                              Last: {stu.lastExamId}{stu.lastGrade ? ` (${stu.lastGrade})` : ''}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400">
                          {stu.branch}
                          {stu.schoolName ? ` · ${stu.schoolName}` : ''}
                          {' · '}
                          Next auto-suggest: <strong className="text-emerald-400">{getNextBeltName(draftBelt)}</strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono text-zinc-500 uppercase">Current Belt:</span>
                        <select
                          value={draftBelt}
                          onChange={(e) =>
                            setBeltDrafts((prev) => ({ ...prev, [stu.id]: e.target.value }))
                          }
                          className="bg-slate-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-amber-300 font-semibold"
                        >
                          {BELT_LEVELS.map((b) => (
                            <option key={b.name} value={b.name}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={isSaving || !dirty}
                          onClick={() => handleSaveStudentBelt(stu)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-heading font-black uppercase inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            dirty
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              : 'bg-zinc-900 text-zinc-500 border border-zinc-800 cursor-not-allowed'
                          }`}
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSaving ? 'Saving...' : dirty ? 'Save Belt' : 'Saved'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create New Exam Event Form */}
      {deskView === 'grading' && showCreateForm && (
        <form
          onSubmit={handleCreateEvent}
          className="bg-slate-950 border border-amber-500/40 rounded-2xl p-6 space-y-4 shadow-xl"
        >
          <h3 className="font-heading font-black text-sm uppercase tracking-wider text-amber-400">
            Create Upcoming Belt Exam Session
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                Exam Title *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Monthly Belt Grading Exam - May 2027"
                className="w-full bg-black border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                Exam Date &amp; Reporting Time *
              </label>
              <input
                type="text"
                required
                maxLength={64}
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                placeholder="e.g. Sunday, 18 May 2027 · 8:30 AM"
                className="w-full bg-black border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                Venue / Branch *
              </label>
              <input
                type="text"
                required
                maxLength={300}
                value={newVenue}
                onChange={(e) => setNewVenue(e.target.value)}
                placeholder="e.g. Manaji Nagar HQ Dojo, Narhe, Pune"
                className="w-full bg-black border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                Parent Instructions (Optional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="e.g. Wear clean Karate Gi, bring water bottle."
                className="w-full bg-black border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newRegOpen}
                onChange={(e) => setNewRegOpen(e.target.checked)}
                className="w-4 h-4 accent-amber-500"
              />
              <span>Open online registration immediately on #belt-exam</span>
            </label>
            <button
              type="submit"
              disabled={creatingEvent}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-heading font-black text-xs uppercase tracking-wider cursor-pointer"
            >
              {creatingEvent ? 'Creating...' : 'Save & Activate Event'}
            </button>
          </div>
        </form>
      )}

      {/* Active Event Selector & Quick Switches */}
      {deskView === 'grading' && (eventsLoading ? (
        <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-10 text-center space-y-2">
          <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
          <p className="text-xs font-mono text-zinc-400 uppercase">Loading exam events...</p>
        </div>
      ) : events.length === 0 ? (
        <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
          <Calendar className="w-8 h-8 text-zinc-500 mx-auto" />
          <p className="text-sm font-bold text-white">No standalone exam event created yet.</p>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Click &ldquo;New Exam Event&rdquo; above to create next month&apos;s grading exam. Once enabled, parents can register and receive LKCP-EX-001 Admit Cards right away.
          </p>
        </div>
      ) : (
        <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 flex-1 min-w-0">
              <label className="text-[11px] font-mono uppercase text-zinc-400 block">
                Select Exam Event
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="bg-black border border-zinc-700 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white min-w-[260px] max-w-full"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.examDate}){ev.isActive ? ' ★ Active' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => selectedEventId && fetchCandidates(selectedEventId)}
                  className="p-2.5 rounded-xl bg-black border border-zinc-800 hover:border-zinc-700 text-zinc-300 cursor-pointer"
                  title="Refresh candidate roster"
                >
                  <RefreshCw className={`w-4 h-4 ${candidatesLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
              {selectedEvent && (
                <p className="text-xs text-zinc-400 flex items-center gap-1.5 pt-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{selectedEvent.venueDetails}</span>
                </p>
              )}
            </div>

            {selectedEvent && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handleToggleEventField(selectedEvent, 'registrationOpen', !selectedEvent.registrationOpen)
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-heading font-black uppercase border inline-flex items-center gap-1.5 cursor-pointer ${
                    selectedEvent.registrationOpen
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                  }`}
                >
                  {selectedEvent.registrationOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{selectedEvent.registrationOpen ? 'Reg Open' : 'Reg Closed'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleToggleEventField(selectedEvent, 'examDayOpen', !selectedEvent.examDayOpen)
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-heading font-black uppercase border inline-flex items-center gap-1.5 cursor-pointer ${
                    selectedEvent.examDayOpen
                      ? 'bg-red-600 text-white border-red-400 shadow-md shadow-red-600/20'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-white'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{selectedEvent.examDayOpen ? 'Exam Day LIVE' : 'Exam Day OFF'}</span>
                </button>

                <button
                  type="button"
                  disabled={bulkPublishing}
                  onClick={() => handleToggleCetPublish(!selectedEvent.resultsPublished)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-heading font-black uppercase border inline-flex items-center gap-1.5 cursor-pointer ${
                    selectedEvent.resultsPublished
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-amber-500/50'
                  }`}
                >
                  {selectedEvent.resultsPublished ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{selectedEvent.resultsPublished ? 'Result Published' : 'Result Unpublished'}</span>
                </button>

                {!selectedEvent.isActive && (
                  <button
                    type="button"
                    onClick={() => handleToggleEventField(selectedEvent, 'isActive', true)}
                    className="px-3.5 py-2 rounded-xl text-xs font-heading font-black uppercase bg-zinc-900 hover:bg-zinc-800 text-amber-400 border border-amber-500/30 cursor-pointer"
                  >
                    Set Active
                  </button>
                )}

                {confirmDeleteEventId === selectedEvent.id ? (
                  <div className="inline-flex items-center gap-1.5 bg-red-950/60 border border-red-500/40 px-2.5 py-1.5 rounded-xl">
                    <span className="text-[11px] text-red-300 font-bold">Delete event?</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(selectedEvent.id)}
                      className="text-[11px] font-black text-white bg-red-600 px-2 py-0.5 rounded cursor-pointer"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteEventId(null)}
                      className="text-[11px] text-zinc-300 px-1.5 cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteEventId(selectedEvent.id)}
                    className="p-2 rounded-xl bg-black border border-zinc-800 text-zinc-500 hover:text-red-400 cursor-pointer"
                    title="Delete exam event"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-zinc-800">
            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
              <span className="text-[11px] font-mono uppercase text-zinc-500 block">Registered</span>
              <span className="font-mono tabular-nums text-2xl font-black text-white">{stats.total}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
              <span className="text-[11px] font-mono uppercase text-zinc-500 block">Present</span>
              <span className="font-mono tabular-nums text-2xl font-black text-emerald-400">{stats.present}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
              <span className="text-[11px] font-mono uppercase text-zinc-500 block">Passed</span>
              <span className="font-mono tabular-nums text-2xl font-black text-amber-400">{stats.passed}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
              <span className="text-[11px] font-mono uppercase text-zinc-500 block">Needs Retry</span>
              <span className="font-mono tabular-nums text-2xl font-black text-red-400">{stats.failed}</span>
            </div>
          </div>
        </div>
      ))}

      {/* Candidate Badge Grading Desk */}
      {deskView === 'grading' && selectedEvent && (
        <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-5 space-y-4">
          {/* Controls Toolbar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row gap-3 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search LKCP-EX-001, Roll ID, Name, School..."
                  className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-zinc-500 uppercase whitespace-nowrap">Examiner:</span>
                <input
                  type="text"
                  maxLength={120}
                  value={defaultExaminer}
                  onChange={(e) => setDefaultExaminer(e.target.value)}
                  className="bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white w-48"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSyncPassedBeltsToRecords}
                disabled={syncingBelts || stats.passed === 0}
                className="px-3.5 py-2.5 rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 text-amber-300 disabled:opacity-40"
                title="Promote all Passed students current belt in Student Belt Records"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingBelts ? 'animate-spin' : ''}`} />
                <span>{syncingBelts ? 'Syncing...' : `Sync Passed Belts (${stats.passed})`}</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleCetPublish(!selectedEvent.resultsPublished)}
                disabled={bulkPublishing}
                className={`px-4 py-2.5 rounded-xl text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer shrink-0 disabled:opacity-50 ${
                  selectedEvent.resultsPublished
                    ? 'bg-zinc-900 hover:bg-red-950/60 text-amber-300 border border-amber-500/40'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {selectedEvent.resultsPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                <span>
                  {bulkPublishing
                    ? 'Updating...'
                    : selectedEvent.resultsPublished
                      ? 'Unpublish Results (Hide)'
                      : 'Publish Results (CET Go Live)'}
                </span>
              </button>
            </div>
          </div>

          {/* Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `All (${stats.total})`],
                ['present', `Present (${stats.present})`],
                ['absent', 'Absent'],
                ['passed', `Passed (${stats.passed})`],
                ['failed', `Failed (${stats.failed})`],
                ['ungraded', 'Ungraded']
              ] as [FilterKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-heading font-bold uppercase border cursor-pointer transition-colors ${
                  activeFilter === key
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-black text-zinc-400 border-zinc-800 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Candidates List */}
          {candidatesLoading ? (
            <div className="py-12 text-center text-xs font-mono text-zinc-400">
              <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto mb-2" />
              <span>Loading badge roster...</span>
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-zinc-800 rounded-xl space-y-2">
              <Users className="w-7 h-7 text-zinc-600 mx-auto" />
              <p className="text-sm font-semibold text-zinc-300">No exam candidates match this view.</p>
              <p className="text-xs text-zinc-500">
                Share the #belt-exam page with students so their LKCP-EX-001 registrations appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCandidates.map((cand) => {
                const isSaving = savingId === cand.id;
                const resultShareUrl =
                  typeof window !== 'undefined'
                    ? `${window.location.origin}/#belt-exam?examId=${cand.examId}`
                    : `https://lionskarateclubpune.in/#belt-exam?examId=${cand.examId}`;
                const cleanWaDigits = (cand.parentPhone || '').replace(/\D/g, '');
                const waTarget = cleanWaDigits.length === 10 ? `91${cleanWaDigits}` : cleanWaDigits;

                return (
                  <div
                    key={cand.id}
                    className={`bg-black border rounded-2xl p-4 sm:p-5 space-y-4 transition-colors ${
                      cand.status === 'passed'
                        ? 'border-emerald-500/35'
                        : cand.status === 'failed'
                          ? 'border-red-500/35'
                          : 'border-zinc-800'
                    }`}
                  >
                    {/* Header Row: Badge ID + Student Bio + Attendance + Fee */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-center shrink-0">
                          <span className="font-mono tabular-nums text-lg sm:text-xl font-black text-amber-400 block leading-none">
                            {cand.examId}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-400 block mt-1">
                            Badge #{String(cand.badgeNumber).padStart(3, '0')}
                          </span>
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-heading font-black text-base text-white uppercase truncate">
                              {cand.studentName}
                            </h4>
                            {cand.studentId ? (
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                Club ID: {cand.studentId}
                              </span>
                            ) : (
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-700">
                                New Student
                              </span>
                            )}
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800">
                              Checks: {Math.min(MAX_EXAM_RESULT_CHECKS, cand.resultViewedCount || (cand.resultViewLocked ? MAX_EXAM_RESULT_CHECKS : 0))}/{MAX_EXAM_RESULT_CHECKS}
                            </span>
                            {cand.status === 'passed' && (
                              <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                Passed · {cand.grade}
                              </span>
                            )}
                            {cand.status === 'failed' && (
                              <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30">
                                Failed · {cand.grade || 'F'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-400">
                            {cand.currentBelt} → <strong className="text-amber-300">{cand.targetBelt}</strong>
                            {' · '}
                            {cand.branch}
                            {cand.schoolName ? ` · School: ${cand.schoolName}` : ''}
                          </p>
                          <p className="text-[11px] font-mono text-zinc-500">
                            Parent: {cand.parentName || '—'} · {cand.parentPhone || '—'}
                          </p>
                        </div>
                      </div>

                      {/* Quick Attendance + Fee + WhatsApp + Delete */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleQuickAttendance(cand, 'present')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-heading font-bold uppercase border cursor-pointer inline-flex items-center gap-1 ${
                            cand.attendance === 'present'
                              ? 'bg-emerald-600 text-white border-emerald-500'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-emerald-300'
                          }`}
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Present</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleQuickAttendance(cand, 'absent')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-heading font-bold uppercase border cursor-pointer ${
                            cand.attendance === 'absent'
                              ? 'bg-red-600 text-white border-red-500'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-red-300'
                          }`}
                        >
                          Absent
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            updateCandidateRecord(cand, {
                              feesStatus: cand.feesStatus === 'Paid' ? 'Pay at Dojo' : 'Paid'
                            })
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono border cursor-pointer ${
                            cand.feesStatus === 'Paid'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-zinc-900 text-amber-300 border-zinc-800'
                          }`}
                        >
                          {cand.feesStatus === 'Paid' ? 'Fee Paid' : 'Fee Due'}
                        </button>

                        {waTarget && (
                          <a
                            href={`https://wa.me/${waTarget}?text=${encodeURIComponent(
                              cand.status === 'passed' || cand.status === 'failed'
                                ? `🥋 *Lions Karate Club Pune — Belt Exam Result*\n\nStudent: *${cand.studentName}*\nExam ID: *${cand.examId}*\nOutcome: *${cand.status.toUpperCase()}*${cand.grade ? ` (Grade ${cand.grade})` : ''}\n\nCheck result${cand.status === 'passed' ? ' & download PDF pass certificate' : ''}: ${resultShareUrl}`
                                : `🥋 *Lions Karate Club Pune — Exam Reminder*\n\nStudent: *${cand.studentName}*\nTemporary Badge ID: *${cand.examId}* (#${cand.badgeNumber})\nExam: ${cand.examTitle || 'Belt Grading'} (${cand.examDate || ''})`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 rounded-lg bg-emerald-600/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-600 hover:text-white"
                            title="Message parent on WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}

                        {confirmDeleteCandId === cand.id ? (
                          <div className="inline-flex items-center gap-1 bg-red-950/60 border border-red-500/40 px-2 py-1 rounded-lg">
                            <button
                              type="button"
                              onClick={() => handleDeleteCandidate(cand.id)}
                              className="text-[11px] font-bold text-white bg-red-600 px-2 py-0.5 rounded cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCandId(null)}
                              className="text-[11px] text-zinc-300 px-1 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCandId(cand.id)}
                            className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-500 hover:text-red-400 cursor-pointer"
                            title="Remove candidate"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 1-Tap Grading + Pass/Fail + Remarks + Publish */}
                    <div className="pt-3 border-t border-zinc-900 grid grid-cols-1 xl:grid-cols-12 gap-3 items-center">
                      <div className="xl:col-span-5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-mono uppercase text-zinc-500 mr-1">Grade:</span>
                        {GRADE_OPTIONS.map((g) => {
                          const selected = cand.grade === g;
                          return (
                            <button
                              key={g}
                              type="button"
                              disabled={isSaving}
                              onClick={() => handleQuickGrade(cand, g)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-black border cursor-pointer transition-colors ${
                                selected
                                  ? g === 'F'
                                    ? 'bg-red-600 text-white border-red-400'
                                    : 'bg-amber-500 text-slate-950 border-amber-300'
                                  : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-amber-500/50'
                              }`}
                            >
                              {g}
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleTogglePassFail(cand, 'passed')}
                          className={`ml-1 px-2.5 py-1.5 rounded-lg text-[11px] font-heading font-black uppercase border cursor-pointer ${
                            cand.status === 'passed'
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-zinc-900 text-emerald-400 border-zinc-800'
                          }`}
                        >
                          Pass
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleTogglePassFail(cand, 'failed')}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-heading font-black uppercase border cursor-pointer ${
                            cand.status === 'failed'
                              ? 'bg-red-600 text-white border-red-400'
                              : 'bg-zinc-900 text-red-400 border-zinc-800'
                          }`}
                        >
                          Fail
                        </button>
                      </div>

                      <div className="xl:col-span-5 flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={500}
                          value={remarkDrafts[cand.id] ?? ''}
                          onChange={(e) =>
                            setRemarkDrafts((prev) => ({ ...prev, [cand.id]: e.target.value }))
                          }
                          onBlur={() => handleSaveRemarks(cand)}
                          placeholder="Optional remarks (e.g. Sharp Kata & Kihon)..."
                          className="flex-1 bg-slate-950 border border-zinc-800 focus:border-amber-500 rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveRemarks(cand)}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] font-bold text-zinc-200 cursor-pointer shrink-0"
                        >
                          Save
                        </button>
                      </div>

                      <div className="xl:col-span-2 flex flex-wrap items-center justify-end gap-1.5">
                        {(cand.resultViewLocked || (cand.resultViewedCount || 0) >= MAX_EXAM_RESULT_CHECKS) && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() =>
                              updateCandidateRecord(
                                cand,
                                { resultViewLocked: false, resultViewedCount: 0 },
                                `Reset 5-check result counter for ${cand.examId}.`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-heading font-black uppercase border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 inline-flex items-center gap-1 cursor-pointer"
                            title="Parent reached the 5-check limit — click to reset checks to 0/5"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset 5 Checks</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            updateCandidateRecord(
                              cand,
                              { isPublished: !cand.isPublished },
                              `${cand.examId} ${!cand.isPublished ? 'published' : 'hidden'} on Result page.`
                            )
                          }
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-heading font-black uppercase border inline-flex items-center gap-1.5 cursor-pointer ${
                            cand.isPublished
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                          }`}
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>{cand.isPublished ? 'Published' : 'Draft'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
