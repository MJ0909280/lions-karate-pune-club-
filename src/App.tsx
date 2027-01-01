import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { Admission } from './types';

import Navbar from './components/Navbar';
import Hero from './components/Hero';
import DojoExplorer from './components/DojoExplorer';
import Coaches from './components/Coaches';
import DojoVideos from './components/DojoVideos';
import HallOfChampions from './components/HallOfChampions';
import DojoMapEmbed from './components/DojoMapEmbed';
import AdmissionForm from './components/AdmissionForm';
import IDCard from './components/IDCard';
import AdminPanel from './components/AdminPanel';
import StudentPortal from './components/StudentPortal';
import BeltExamPortal from './components/BeltExamPortal';
import ExamCheckIn from './components/ExamCheckIn';
import CoachPortal from './components/CoachPortal';
import TrailerOverlay from './components/TrailerOverlay';
import SEOConfig from './components/SEOConfig';
import WhatsAppFAB from './components/WhatsAppFAB';

import LocalAreaPage from './components/LocalAreaPage';
import {
  CANONICAL_BRANCHES,
  CANONICAL_EMAIL,
  CANONICAL_LOGO_URL,
  LOCAL_AREA_PAGES,
  LocalAreaConfig,
  findLocalAreaByPath
} from './seoData';

import { ShieldAlert, ArrowLeft, RefreshCw, Instagram, Youtube, MessageCircle } from 'lucide-react';

type ViewType =
  | 'home'
  | 'area'
  | 'admission'
  | 'success'
  | 'admin'
  | 'student-portal'
  | 'belt-exam'
  | 'checkin'
  | 'examiner-scoring'
  | 'coach';

export default function App() {
  const [view, setView] = useState<ViewType>('home');
  const [activeArea, setActiveArea] = useState<LocalAreaConfig | null>(null);
  const [showTrailer, setShowTrailer] = useState<boolean>(false);
  const [selectedBatchText, setSelectedBatchText] = useState('');
  const [studentPortalTab, setStudentPortalTab] = useState<'progress' | 'exam' | 'attendance'>('progress');
  const [beltExamMode, setBeltExamMode] = useState<'register' | 'result'>('register');
  const [urlExamId, setUrlExamId] = useState<string>('');

  const [successDocId, setSuccessDocId] = useState('');
  const [successAdmission, setSuccessAdmission] = useState<Admission | null>(null);
  const [successLoading, setSuccessLoading] = useState(false);
  const [urlStudentId, setUrlStudentId] = useState<string | null>(null);

  useEffect(() => {
    const parseLocationAndHash = () => {
      const hash = window.location.hash;
      const pathname = window.location.pathname;
      const urlParams = new URLSearchParams(window.location.search);

      let hashParams = new URLSearchParams();
      if (hash.includes('?')) {
        const queryString = hash.substring(hash.indexOf('?'));
        hashParams = new URLSearchParams(queryString);
      }

      const targetStudentId =
        hashParams.get('studentId') ||
        urlParams.get('studentId') ||
        hashParams.get('id') ||
        urlParams.get('id');
      if (targetStudentId) {
        setUrlStudentId(targetStudentId);
      }

      if (hash.startsWith('#coach')) {
        setShowTrailer(false);
        setActiveArea(null);
        setView('coach');
      } else if (hash.startsWith('#admin')) {
        setShowTrailer(false);
        setActiveArea(null);
        setView('admin');
      } else if (
        hash.startsWith('#student-portal') ||
        hash.startsWith('#check-results') ||
        hash.startsWith('#results')
      ) {
        setShowTrailer(false);
        setActiveArea(null);
        setView('student-portal');
        setStudentPortalTab('progress');
      } else if (hash.startsWith('#belt-exam')) {
        setShowTrailer(false);
        setActiveArea(null);
        const targetExamId = (hashParams.get('examId') || urlParams.get('examId') || '').trim();
        const requestedMode = hashParams.get('mode') || urlParams.get('mode') || '';
        setUrlExamId(targetExamId);
        setBeltExamMode(targetExamId || requestedMode === 'result' ? 'result' : 'register');
        setView('belt-exam');
      } else if (hash.startsWith('#attendance')) {
        setShowTrailer(false);
        setActiveArea(null);
        setView('student-portal');
        setStudentPortalTab('attendance');
      } else if (hash.startsWith('#checkin')) {
        setShowTrailer(false);
        setActiveArea(null);
        setView('checkin');
      } else if (hash.startsWith('#examiner-scoring') || hash.startsWith('#scoring')) {
        setShowTrailer(false);
        setActiveArea(null);
        setView('examiner-scoring');
      } else if (hash.startsWith('#admission')) {
        setShowTrailer(false);
        setActiveArea(null);
        setView('admission');
      } else if (hash.startsWith('#success')) {
        setShowTrailer(false);
        setActiveArea(null);
        setView('success');
        const match = hash.match(/\?id=([a-zA-Z0-9_\-]+)/);
        if (match && match[1]) {
          setSuccessDocId(match[1]);
        }
      } else {
        const matchedArea = findLocalAreaByPath(pathname);
        if (matchedArea && !hash) {
          setShowTrailer(false);
          setActiveArea(matchedArea);
          setView('area');
        } else if (hash.startsWith('#coaches')) {
          setShowTrailer(false);
          setActiveArea(null);
          setView('home');
          setTimeout(() => {
            document.getElementById('coaches')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 120);
        } else {
          setActiveArea(null);
          setView('home');
        }
      }
    };

    window.addEventListener('hashchange', parseLocationAndHash);
    window.addEventListener('popstate', parseLocationAndHash);
    parseLocationAndHash();

    return () => {
      window.removeEventListener('hashchange', parseLocationAndHash);
      window.removeEventListener('popstate', parseLocationAndHash);
    };
  }, []);

  useEffect(() => {
    if (view !== 'success' || !successDocId) {
      setSuccessAdmission(null);
      return;
    }

    const fetchSuccessRecord = async () => {
      setSuccessLoading(true);
      try {
        const docRef = doc(db, 'admissions', successDocId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setSuccessAdmission({
            id: docSnap.id,
            ...docSnap.data()
          } as Admission);
        }
      } catch (err) {
        console.error('Failed to load registration: ', err);
      } finally {
        setSuccessLoading(false);
      }
    };

    fetchSuccessRecord();
  }, [view, successDocId]);

  const navigateToArea = (path: string) => {
    const matched = findLocalAreaByPath(path);
    if (!matched) {
      navigateTo('home');
      return;
    }
    setShowTrailer(false);
    setActiveArea(matched);
    setView('area');
    if (window.location.pathname !== matched.path || window.location.hash) {
      window.history.pushState({}, '', matched.path);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateTo = (
    nextView: ViewType | 'belt-exam' | 'attendance',
    options?: { batchName?: string; docId?: string }
  ) => {
    setShowTrailer(false);
    if (options?.batchName) {
      setSelectedBatchText(options.batchName);
    }

    if (nextView === 'home') {
      setActiveArea(null);
      const currentHash = window.location.hash;
      const sectionHashes = ['#about', '#kata', '#practice', '#batches', '#coaches', '#gallery', '#testimonials', '#contact'];
      if (window.location.pathname !== '/') {
        const targetHash = sectionHashes.includes(currentHash) ? currentHash : '';
        window.history.pushState({}, '', `/${targetHash}`);
      } else if (!sectionHashes.includes(currentHash)) {
        window.location.hash = '';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      setView('home');
    } else if (nextView === 'admission') {
      setActiveArea(null);
      window.location.hash = 'admission';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nextView === 'admin') {
      setActiveArea(null);
      window.location.hash = 'admin';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nextView === 'student-portal') {
      setActiveArea(null);
      setStudentPortalTab('progress');
      window.location.hash = 'student-portal';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nextView === 'belt-exam') {
      setActiveArea(null);
      setUrlExamId('');
      setBeltExamMode('register');
      window.location.hash = 'belt-exam';
      setView('belt-exam');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nextView === 'coach') {
      setActiveArea(null);
      window.location.hash = 'coach';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setView('coach');
    } else if (nextView === 'checkin') {
      setActiveArea(null);
      window.location.hash = 'checkin';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nextView === 'examiner-scoring') {
      setActiveArea(null);
      window.location.hash = 'examiner-scoring';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nextView === 'attendance') {
      setActiveArea(null);
      setStudentPortalTab('attendance');
      window.location.hash = 'attendance';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nextView === 'success' && options?.docId) {
      setActiveArea(null);
      setSuccessDocId(options.docId);
      window.location.hash = `success?id=${options.docId}`;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0909] flex flex-col justify-between selection:bg-[#9B1B20] selection:text-white text-zinc-100">
      {/* Dynamic SEO Headers */}
      {view === 'home' && (
        <SEOConfig
          title="Karate & Kickboxing Classes in Narhe, Dhayari & Ambegaon Pune | Lions Karate Club Pune"
          description="Join Lions Karate Club Pune across Manaji Nagar (HQ), Bhumkar Bridge & Jambulwadi for Shotokan Karate (Ages 4+), Kids Self-Defense & Kickboxing. Mon–Sat 5:00–9:30 PM. Book a Free Trial!"
          pagePath="/"
        />
      )}
      {view === 'area' && activeArea && (
        <SEOConfig
          title={activeArea.seoTitle}
          description={activeArea.seoDescription}
          pagePath={activeArea.path}
          faqs={activeArea.faqs}
        />
      )}
      {view === 'admission' && (
        <SEOConfig
          title="Online Student Admission | Lions Karate Club Pune"
          description="Register at Lions Karate Club Pune (Manaji Nagar, Bhumkar Bridge & Jambulwadi) and receive your official Student Roll ID."
          pagePath="/#admission"
        />
      )}
      {view === 'success' && (
        <SEOConfig
          title="Registration Confirmed | Student ID | Lions Karate Club Pune"
          description="Your admission with Lions Karate Club Pune is recorded. View your official student ID pass."
          pagePath="/#success"
        />
      )}
      {view === 'admin' && (
        <SEOConfig
          title="Admin Console | Lions Karate Club Pune"
          description="Lions Karate Club Pune administration directory, belt exam grading, and parent reviews console."
          pagePath="/#admin"
        />
      )}
      {view === 'student-portal' && (
        <SEOConfig
          title="Student Progress & Belt Exam Portal | Lions Karate Club Pune"
          description="Check belt progress, register for upcoming belt exams, and view official examination results."
          pagePath="/#student-portal"
        />
      )}
      {view === 'belt-exam' && (
        <SEOConfig
          title="Belt Exam Registration & Results | Lions Karate Club Pune"
          description="Register for the upcoming Karate Belt Exam to get your temporary badge ID (EX-001) or look up your result and pass certificate PDF."
          pagePath="/#belt-exam"
        />
      )}
      {view === 'examiner-scoring' && (
        <SEOConfig
          title="Examiner Exam-Day Desk | Lions Karate Club Pune"
          description="Exam-day attendance check-in and badge grading desk for authorized Lions Karate Club Pune examiners."
          pagePath="/#examiner-scoring"
        />
      )}

      {/* On-Demand Practice Trailer Modal */}
      {view === 'home' && showTrailer && (
        <TrailerOverlay onEnter={() => setShowTrailer(false)} />
      )}

      {/* Global Navigation Bar */}
      <Navbar
        currentView={view}
        studentPortalTab={studentPortalTab}
        onNavigate={(v) => navigateTo(v as any)}
      />

      {/* VIEW 1: LANDING PAGE */}
      {view === 'home' && (
        <main className="flex-grow">
          <Hero
            onNavigate={(v) => navigateTo(v as ViewType)}
            onOpenTrailer={() => setShowTrailer(true)}
          />
          <DojoExplorer
            onSelectBatch={(bName) => navigateTo('admission', { batchName: bName })}
            onNavigateArea={navigateToArea}
          />
          <Coaches />
          <DojoVideos />
          <HallOfChampions />
          <DojoMapEmbed />
          <WhatsAppFAB />
        </main>
      )}

      {/* VIEW 1B: LOCAL SOUTH PUNE NEIGHBORHOOD LANDING PAGE */}
      {view === 'area' && activeArea && (
        <main className="flex-grow">
          <LocalAreaPage
            area={activeArea}
            onBackHome={() => navigateTo('home')}
            onOpenAdmission={(branchPrefill) => navigateTo('admission', { batchName: branchPrefill })}
            onOpenStudentPortal={() => navigateTo('student-portal')}
            onNavigateArea={navigateToArea}
          />
          <WhatsAppFAB />
        </main>
      )}

      {/* VIEW 2: OFFICIAL ADMISSION FORM */}
      {view === 'admission' && (
        <main className="flex-grow pt-28 pb-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl mx-auto space-y-6">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="inline-flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </button>

            <AdmissionForm
              preselectedBatch={selectedBatchText}
              onSuccess={(docId) => navigateTo('success', { docId })}
            />
          </div>
        </main>
      )}

      {/* VIEW 3: REGISTRATION SUCCESS & ID CARD */}
      {view === 'success' && (
        <main className="flex-grow pt-28 pb-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mx-auto space-y-6">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="inline-flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors cursor-pointer no-print"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </button>

            {successLoading && (
              <div className="py-20 text-center text-zinc-400">
                <RefreshCw className="w-7 h-7 animate-spin mx-auto mb-3 text-yellow-500" />
                <span className="text-xs font-mono uppercase tracking-widest">Loading ID Card...</span>
              </div>
            )}

            {!successLoading && successAdmission && (
              <IDCard
                admission={successAdmission}
                showSuccessBanner={true}
                hideDownloadActions={true}
              />
            )}

            {!successLoading && !successAdmission && (
              <div className="bg-slate-950 border border-zinc-800 p-10 text-center rounded-xl text-xs text-zinc-400">
                <ShieldAlert className="w-8 h-8 text-red-500 mx-auto mb-3" />
                <span>Registration record not found. Please check your reference link.</span>
              </div>
            )}
          </div>
        </main>
      )}

      {/* VIEW 4: ADMIN CONSOLE */}
      {view === 'admin' && (
        <main className="flex-grow">
          <AdminPanel />
        </main>
      )}

      {/* VIEW 5: STUDENT PORTAL */}
      {view === 'student-portal' && (
        <main className="flex-grow pt-28 pb-20">
          <div className="max-w-4xl mx-auto px-4 space-y-6">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="inline-flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </button>
            <StudentPortal
              initialTab={studentPortalTab}
              initialStudentId={urlStudentId || undefined}
              onNavigate={(v) => navigateTo(v)}
            />
          </div>
        </main>
      )}

      {/* VIEW 5B: STANDALONE BELT EXAM REGISTRATION & RESULTS */}
      {view === 'belt-exam' && (
        <main className="flex-grow pt-28 pb-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl mx-auto space-y-6">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="inline-flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </button>
            <BeltExamPortal
              initialMode={beltExamMode}
              initialExamId={urlExamId}
            />
          </div>
        </main>
      )}

      {/* VIEW 6: EXAM CHECK-IN */}
      {view === 'checkin' && (
        <main className="flex-grow pt-28 pb-20">
          <ExamCheckIn onBackToHome={() => navigateTo('home')} initialTab="checkin" />
        </main>
      )}

      {/* VIEW 7: EXAMINER SCORING */}
      {view === 'examiner-scoring' && (
        <main className="flex-grow pt-28 pb-20">
          <ExamCheckIn onBackToHome={() => navigateTo('home')} initialTab="grading" />
        </main>
      )}

      {/* VIEW 8: COACH MAT PORTAL */}
      {view === 'coach' && (
        <main className="flex-grow">
          <CoachPortal onBackToHome={() => navigateTo('home')} />
        </main>
      )}

      {/* FOOTER */}
      <footer className="bg-black border-t border-zinc-900 py-12 px-4 sm:px-6 lg:px-8 no-print">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-4 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={CANONICAL_LOGO_URL}
                alt="Lions Karate Club Pune Logo"
                className="w-10 h-10 object-cover rounded-full border border-amber-500/40"
                referrerPolicy="no-referrer"
              />
              <span className="font-heading text-base font-black uppercase tracking-widest text-white">
                LIONS KARATE CLUB PUNE
              </span>
            </div>
            <p className="text-zinc-400 text-xs leading-relaxed max-w-md">
              Traditional Shotokan Karate, Self-Defense, and Kickboxing Academy serving Narhe, Manaji Nagar, Dhayari, Ambegaon, Katraj Bypass, Bhumkar Bridge &amp; Jambulwadi, Pune.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <a
                href="https://www.instagram.com/lions_karate_club_pune?igsh=MTdpeHVjeTFkeTd6aw=="
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                className="w-9 h-9 rounded-lg bg-slate-950 border border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
              >
                <Instagram className="w-4 h-4" />
              </a>
              <a
                href="https://www.youtube.com/@LionsKarateClub"
                target="_blank"
                rel="noreferrer"
                aria-label="YouTube"
                className="w-9 h-9 rounded-lg bg-slate-950 border border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
              >
                <Youtube className="w-4 h-4" />
              </a>
              <a
                href="https://wa.me/919049688172"
                target="_blank"
                rel="noreferrer"
                aria-label="WhatsApp"
                className="w-9 h-9 rounded-lg bg-slate-950 border border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
              </a>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <span className="text-xs font-heading font-black uppercase tracking-wider text-amber-500 block">
              Club Portals
            </span>
            <div className="flex flex-col space-y-2 text-xs text-zinc-400">
              <button type="button" onClick={() => navigateTo('home')} className="hover:text-white text-left cursor-pointer">
                Home
              </button>
              <button type="button" onClick={() => navigateTo('admission')} className="hover:text-white text-left cursor-pointer">
                Online Admission
              </button>
              <button type="button" onClick={() => navigateTo('student-portal')} className="hover:text-white text-left cursor-pointer">
                Student Portal &amp; Results
              </button>
              <button type="button" onClick={() => navigateTo('belt-exam')} className="hover:text-white text-left cursor-pointer">
                Belt Exam Registration
              </button>
              <button type="button" onClick={() => navigateTo('examiner-scoring')} className="hover:text-white text-left cursor-pointer">
                Examiner Portal
              </button>
              <button type="button" onClick={() => navigateTo('admin')} className="hover:text-white text-left cursor-pointer">
                Admin Console
              </button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <span className="text-xs font-heading font-black uppercase tracking-wider text-amber-500 block">
              South Pune Areas
            </span>
            <div className="flex flex-col space-y-2 text-xs text-zinc-400">
              {LOCAL_AREA_PAGES.map((area) => (
                <a
                  key={area.path}
                  href={area.path}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToArea(area.path);
                  }}
                  className="hover:text-white text-left transition-colors"
                >
                  {area.shortTabLabel}
                </a>
              ))}
            </div>
          </div>

          <div className="md:col-span-4 space-y-3">
            <span className="text-xs font-heading font-black uppercase tracking-wider text-amber-500 block">
              Dojo Branches (Mon–Sat · 5:00 PM – 9:30 PM)
            </span>
            <div className="text-xs text-zinc-300 leading-relaxed space-y-3">
              {CANONICAL_BRANCHES.map((branch) => (
                <p key={branch.id}>
                  <strong className="text-white block">{branch.shortName}:</strong>
                  {branch.fullAddress} |{' '}
                  <a
                    href={`tel:${branch.telephone.replace(/\s+/g, '')}`}
                    className="text-amber-400 hover:underline font-mono"
                  >
                    {branch.telephone}
                  </a>{' '}
                  | {branch.timing}
                </p>
              ))}
              <p className="pt-1 text-zinc-400">
                Email:{' '}
                <a href={`mailto:${CANONICAL_EMAIL}`} className="text-amber-400 hover:underline break-all">
                  {CANONICAL_EMAIL}
                </a>
              </p>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto border-t border-zinc-900 mt-10 pt-6 flex flex-col sm:flex-row justify-between items-center gap-3 text-[11px] font-mono text-zinc-500">
          <span>&copy; {new Date().getFullYear()} LIONS KARATE CLUB PUNE. ALL RIGHTS RESERVED.</span>
          <span>精神一到 • COURAGE &amp; HONOR</span>
        </div>
      </footer>
    </div>
  );
}
