import { useEffect } from 'react';
import { Calendar, Shield, Play, Star, Image as ImageIcon, Phone, Flame, MapPin, ArrowRight } from 'lucide-react';
import Batches from './Batches';
import About from './About';
import KataShowcase from './KataShowcase';
import MindfulPractice from './MindfulPractice';
import Testimonials from './Testimonials';
import Gallery from './Gallery';
import Contact from './Contact';
import { LOCAL_AREA_PAGES } from '../seoData';

interface DojoExplorerProps {
  onSelectBatch: (batchName: string) => void;
  onNavigateArea?: (path: string) => void;
}

const SECTION_LINKS = [
  { id: 'batches', label: 'Batches & Timings', icon: Calendar },
  { id: 'about', label: 'About Dojo', icon: Shield },
  { id: 'kata', label: 'Kata Forms', icon: Play },
  { id: 'practice', label: '5-Min Practice', icon: Flame },
  { id: 'testimonials', label: 'Parent Reviews', icon: Star },
  { id: 'gallery', label: 'Gallery & News', icon: ImageIcon },
  { id: 'contact', label: 'Contact & FAQ', icon: Phone }
] as const;

export default function DojoExplorer({ onSelectBatch, onNavigateArea }: DojoExplorerProps) {
  useEffect(() => {
    const scrollHashTarget = () => {
      const hash = window.location.hash;
      const validIds = ['batches', 'about', 'kata', 'practice', 'testimonials', 'gallery', 'contact'];
      const targetId = hash.replace(/^#/, '');
      if (validIds.includes(targetId)) {
        window.setTimeout(() => {
          document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      }
    };

    window.addEventListener('hashchange', scrollHashTarget);
    scrollHashTarget();
    return () => window.removeEventListener('hashchange', scrollHashTarget);
  }, []);

  const jumpToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="experience-center"
      className="py-12 sm:py-16 px-4 sm:px-6 lg:px-8 bg-[#0a0909] border-t border-zinc-900 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto space-y-12 sm:space-y-16">
        {/* Quick-Jump Section Bar (Navigation Aid Only — All Sections Stay Visible in DOM) */}
        <nav
          aria-label="Homepage section shortcuts"
          className="flex flex-wrap items-center justify-center gap-2 bg-slate-950/90 border border-zinc-900 p-2 rounded-2xl"
        >
          {SECTION_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  jumpToSection(item.id);
                }}
                className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-[11px] font-heading font-black uppercase tracking-wider text-zinc-300 hover:text-white hover:bg-[#9B1B20] transition-colors"
              >
                <Icon className="w-3.5 h-3.5 text-amber-400" />
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* All Core Sections Rendered Directly in DOM for Parents & Search Engines */}
        <div className="bg-slate-950/60 border border-zinc-900 rounded-3xl p-5 sm:p-8 shadow-2xl">
          <Batches onSelectBatch={onSelectBatch} />
        </div>

        <div className="bg-slate-950/60 border border-zinc-900 rounded-3xl p-5 sm:p-8 shadow-2xl">
          <About />
        </div>

        <div className="bg-slate-950/60 border border-zinc-900 rounded-3xl p-5 sm:p-8 shadow-2xl">
          <KataShowcase onOpenPractice={() => jumpToSection('practice')} />
        </div>

        <div className="bg-slate-950/60 border border-zinc-900 rounded-3xl p-5 sm:p-8 shadow-2xl">
          <MindfulPractice />
        </div>

        <div className="bg-slate-950/60 border border-zinc-900 rounded-3xl p-5 sm:p-8 shadow-2xl">
          <Testimonials />
        </div>

        <div className="bg-slate-950/60 border border-zinc-900 rounded-3xl p-5 sm:p-8 shadow-2xl">
          <Gallery />
        </div>

        {/* Dedicated Local Neighborhood Discovery Strip */}
        <div className="bg-slate-950/80 border border-zinc-800 rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber-500 font-bold block">
                SOUTH PUNE NEIGHBORHOOD GUIDES
              </span>
              <h2 className="font-heading text-2xl sm:text-3xl font-black uppercase tracking-wider text-white">
                Karate &amp; Self-Defense Near Your Area
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400">
                Explore branch timings, nearby landmarks, and trial details tailored for your locality in Pune 411041.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {LOCAL_AREA_PAGES.map((area) => (
              <a
                key={area.slug}
                href={area.path}
                onClick={(e) => {
                  if (onNavigateArea) {
                    e.preventDefault();
                    onNavigateArea(area.path);
                  }
                }}
                className="group bg-slate-900/60 hover:bg-slate-900 border border-zinc-800 hover:border-amber-500/50 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-mono text-amber-400 uppercase tracking-wider">
                    <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    <span>{area.shortTabLabel}</span>
                  </div>
                  <h3 className="font-heading text-sm font-black uppercase text-white leading-snug">
                    {area.h1}
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">{area.commuteNote}</p>
                </div>

                <span className="inline-flex items-center gap-1.5 font-heading font-bold text-[11px] uppercase tracking-wider text-[#C9A96E] group-hover:text-white transition-colors">
                  <span>View Area Details</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </a>
            ))}
          </div>
        </div>

        <div className="bg-slate-950/60 border border-zinc-900 rounded-3xl p-5 sm:p-8 shadow-2xl">
          <Contact />
        </div>
      </div>
    </section>
  );
}
