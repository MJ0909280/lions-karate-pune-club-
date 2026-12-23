import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import MartialButton from './MartialButton';
import { Award, MapPin, Shield, ArrowRight, GraduationCap, Phone, Play } from 'lucide-react';
import { CANONICAL_OG_IMAGE_URL, CANONICAL_PRIMARY_TEL } from '../seoData';

interface HeroProps {
  onNavigate: (view: string) => void;
  onOpenTrailer: () => void;
}

const DEFAULT_HERO_VIDEO_URL =
  'https://res.cloudinary.com/dlzdagymx/video/upload/v1786454954/0810_sfhphm.mp4';

let cachedHeroVideoUrl: string | null = null;

export default function Hero({ onNavigate, onOpenTrailer }: HeroProps) {
  const [heroVideoUrl, setHeroVideoUrl] = useState<string>(
    () => cachedHeroVideoUrl || DEFAULT_HERO_VIDEO_URL
  );
  const [mountVideo, setMountVideo] = useState(false);

  useEffect(() => {
    let active = true;

    const loadVideoUrl = async () => {
      if (cachedHeroVideoUrl) return;
      try {
        const snap = await getDoc(doc(db, 'settings', 'video'));
        if (active && snap.exists() && snap.data().heroVideoUrl) {
          cachedHeroVideoUrl = snap.data().heroVideoUrl;
          setHeroVideoUrl(snap.data().heroVideoUrl);
        }
      } catch {
        // Silently fall back to default Cloudinary stream
      }
    };

    loadVideoUrl();

    // Defer heavy background video element slightly so initial paint & headline are instant on mobile
    const timer = window.setTimeout(() => {
      if (active) setMountVideo(true);
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const scrollToExplorer = () => {
    const el = document.getElementById('experience-center');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="hero"
      className="relative min-h-[88vh] sm:min-h-screen flex flex-col justify-center items-center overflow-hidden bg-black pt-24 pb-16 px-4 sm:px-6 lg:px-8 border-b border-zinc-900"
    >
      {/* Full-Bleed Dojo Background Video with Lightweight Instant Poster */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <img
          src={CANONICAL_OG_IMAGE_URL}
          alt="Lions Karate Club Pune Shotokan training session"
          className="w-full h-full object-cover opacity-30"
          referrerPolicy="no-referrer"
        />
        {mountVideo && (
          <video
            src={heroVideoUrl}
            poster={CANONICAL_OG_IMAGE_URL}
            autoPlay
            loop
            muted
            playsInline
            preload="none"
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/45 to-[#0a0909]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(155,27,32,0.12)_0%,#0a0909_85%)]" />
      </div>

      {/* Live Dojo Training Eyebrow */}
      <div className="relative z-20 mb-5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-amber-400 font-bold">
        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
        <span>MON–SAT 5:00 PM – 9:30 PM · NARHE, BHUMKAR BRIDGE &amp; JAMBULWADI</span>
      </div>

      {/* Hero Centerpiece */}
      <div className="relative z-20 max-w-5xl mx-auto text-center space-y-6">
        <motion.div
          initial={{ scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.45 }}
          className="font-kanji font-black text-5xl sm:text-7xl tracking-[0.15em] text-transparent bg-clip-text bg-gradient-to-b from-[#e0c78a] via-[#9B1B20] to-[#6a0000] select-none leading-none filter drop-shadow-[0_0_30px_rgba(155,27,32,0.45)]"
        >
          武道
        </motion.div>

        <h1 className="font-heading text-3xl sm:text-5xl md:text-6xl font-black uppercase tracking-[0.1em] text-white leading-tight">
          LIONS KARATE CLUB{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-500 via-[#C9A96E] to-red-500">
            PUNE
          </span>
        </h1>

        <p className="text-sm sm:text-base text-zinc-200 max-w-2xl mx-auto leading-relaxed font-sans">
          Shotokan Karate, Self-Defense &amp; Kickboxing Academy in Narhe, Pune — serving Manaji Nagar, Dhayari, Ambegaon Pathar, Katraj Bypass, Bhumkar Bridge &amp; Jambulwadi for kids (Age 4+), teens, and adults.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 pt-3">
          <MartialButton
            id="hero-btn-admission"
            type="primary"
            onClick={() => onNavigate('admission')}
          >
            <span>BOOK FREE TRIAL / ADMISSION</span>
            <ArrowRight className="w-4 h-4" />
          </MartialButton>

          <a
            id="hero-btn-call"
            href={`tel:${CANONICAL_PRIMARY_TEL}`}
            aria-label="Call Sensei at +91 90496 88172"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-heading font-black text-xs uppercase tracking-[0.18em] border border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.3)] transition-colors whitespace-nowrap shrink-0"
          >
            <Phone className="w-4 h-4" />
            <span>CALL SENSEI</span>
          </a>

          <button
            id="hero-btn-trailer"
            type="button"
            onClick={onOpenTrailer}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 bg-slate-950/90 hover:bg-slate-900 text-[#C9A96E] hover:text-white font-heading font-black text-xs uppercase tracking-[0.18em] border border-[#C9A96E]/50 hover:border-[#C9A96E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current text-red-500" />
            <span>WATCH PRACTICE TRAILER</span>
          </button>

          <MartialButton
            id="hero-btn-portal"
            type="secondary"
            onClick={() => onNavigate('student-portal')}
          >
            <GraduationCap className="w-4 h-4" />
            <span>STUDENT PORTAL</span>
          </MartialButton>

          <MartialButton
            id="hero-btn-explore"
            type="accent"
            onClick={scrollToExplorer}
          >
            <span>EXPLORE BATCHES</span>
          </MartialButton>
        </div>

        {/* Metrics Strip */}
        <div className="pt-8 grid grid-cols-2 lg:grid-cols-4 gap-4 max-w-4xl mx-auto">
          <div className="bg-slate-950/85 border border-zinc-800/80 p-4 rounded-xl backdrop-blur-sm">
            <Award className="w-5 h-5 text-amber-500 mx-auto mb-1.5" />
            <p className="font-heading font-black text-lg text-white">KAI &amp; WKF</p>
            <p className="font-mono text-[10px] text-zinc-400 uppercase tracking-wider">Certified Syllabus</p>
          </div>
          <div className="bg-slate-950/85 border border-zinc-800/80 p-4 rounded-xl backdrop-blur-sm">
            <MapPin className="w-5 h-5 text-red-500 mx-auto mb-1.5" />
            <p className="font-heading font-black text-lg text-white">3 PUNE DOJOS</p>
            <p className="font-mono text-[10px] text-zinc-400 uppercase tracking-wider">Manaji · Bhumkar · Jambulwadi</p>
          </div>
          <div className="bg-slate-950/85 border border-zinc-800/80 p-4 rounded-xl backdrop-blur-sm">
            <Shield className="w-5 h-5 text-amber-500 mx-auto mb-1.5" />
            <p className="font-heading font-black text-lg text-white">AGES 4 TO ADULT</p>
            <p className="font-mono text-[10px] text-zinc-400 uppercase tracking-wider">Kids &amp; Self-Defense</p>
          </div>
          <div className="bg-slate-950/85 border border-zinc-800/80 p-4 rounded-xl backdrop-blur-sm">
            <GraduationCap className="w-5 h-5 text-red-500 mx-auto mb-1.5" />
            <p className="font-heading font-black text-lg text-white">MON – SAT</p>
            <p className="font-mono text-[10px] text-zinc-400 uppercase tracking-wider">5:00 PM – 9:30 PM Batches</p>
          </div>
        </div>
      </div>
    </section>
  );
}
