import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  Navigation,
  Phone
} from 'lucide-react';
import {
  CANONICAL_BRANCHES,
  CANONICAL_EMAIL,
  CANONICAL_MAPS_URL,
  LOCAL_AREA_PAGES,
  LocalAreaConfig
} from '../seoData';
import DojoMapEmbed from './DojoMapEmbed';
import Testimonials from './Testimonials';
import MartialButton from './MartialButton';

interface LocalAreaPageProps {
  area: LocalAreaConfig;
  onBackHome: () => void;
  onOpenAdmission: (branchPrefill?: string) => void;
  onOpenStudentPortal: () => void;
  onNavigateArea: (path: string) => void;
}

export default function LocalAreaPage({
  area,
  onBackHome,
  onOpenAdmission,
  onOpenStudentPortal,
  onNavigateArea
}: LocalAreaPageProps) {
  const nearestBranch =
    CANONICAL_BRANCHES.find((b) => b.id === area.nearestBranchId) || CANONICAL_BRANCHES[0];

  return (
    <div className="pt-24 sm:pt-28 pb-16 space-y-14">
      {/* Top Area Hero Block */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to All Pune Programs</span>
          </button>

          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-amber-400">
            Lions Karate Club Pune · 411041
          </span>
        </div>

        <div className="bg-slate-950 border border-zinc-800 rounded-3xl p-6 sm:p-10 space-y-6">
          <div className="space-y-3 max-w-4xl">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.22em] text-[#C9A96E] font-bold">
              <MapPin className="w-4 h-4 text-red-500 shrink-0" />
              <span>{area.areaName}</span>
            </div>

            <h1 className="font-heading text-3xl sm:text-5xl font-black uppercase tracking-wide text-white leading-tight">
              {area.h1}
            </h1>

            <p className="text-sm font-medium text-amber-400/95">{area.marathiSubline}</p>

            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-3xl">
              {area.heroSummary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <MartialButton
              id={`area-admission-${area.slug}`}
              type="primary"
              onClick={() => onOpenAdmission()}
            >
              <span>BOOK FREE TRIAL / ADMISSION</span>
              <ArrowRight className="w-4 h-4" />
            </MartialButton>

            <a
              href={`tel:${nearestBranch.telephone.replace(/\s+/g, '')}`}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-heading font-black text-xs uppercase tracking-[0.18em] transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span>CALL {nearestBranch.telephone}</span>
            </a>

            <MartialButton
              id={`area-portal-${area.slug}`}
              type="secondary"
              onClick={onOpenStudentPortal}
            >
              <GraduationCap className="w-4 h-4" />
              <span>STUDENT PORTAL</span>
            </MartialButton>
          </div>
        </div>
      </section>

      {/* Nearest Branch & Local Landmarks */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-slate-950 border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-5">
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-500 font-bold block">
            RECOMMENDED NEAREST BRANCH
          </span>
          <h2 className="font-heading text-xl sm:text-2xl font-black uppercase text-white">
            {nearestBranch.name}
          </h2>

          <div className="space-y-3 text-sm text-zinc-300">
            <p className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-red-500 shrink-0 mt-1" />
              <span>{nearestBranch.fullAddress}</span>
            </p>
            <p className="flex items-center gap-2.5 font-mono text-xs text-amber-400">
              <Clock className="w-4 h-4 shrink-0" />
              <span>{nearestBranch.timing}</span>
            </p>
            <p className="text-xs text-zinc-400">
              Lead Instructor: <strong className="text-white">{nearestBranch.coach}</strong> · Official Email:{' '}
              <a href={`mailto:${CANONICAL_EMAIL}`} className="text-amber-400 hover:underline">
                {CANONICAL_EMAIL}
              </a>
            </p>
            <p className="text-xs text-emerald-400 font-medium">{area.commuteNote}</p>
          </div>

          <div className="pt-4 border-t border-zinc-900 space-y-2.5">
            <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400 block">
              Nearby Pune Landmarks Served
            </span>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-200">
              {area.landmarks.map((landmark) => (
                <li key={landmark} className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{landmark}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-2">
            <a
              href={CANONICAL_MAPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-heading font-bold uppercase text-white transition-colors"
            >
              <Navigation className="w-3.5 h-3.5 text-amber-400" />
              <span>Directions on Google Maps</span>
            </a>
          </div>
        </div>

        <div className="lg:col-span-5 bg-slate-950 border border-zinc-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-500 font-bold block">
              WHY LOCAL FAMILIES JOIN
            </span>
            <h3 className="font-heading text-xl font-black uppercase text-white">
              Batches &amp; Training Highlights
            </h3>
            <ul className="space-y-3 text-xs sm:text-sm text-zinc-300 leading-relaxed">
              {area.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-slate-900/60 border border-zinc-800 rounded-xl p-4 space-y-2 text-xs">
            <span className="font-heading font-bold uppercase text-white block">
              Evening Batches (Mon–Sat)
            </span>
            <p className="text-zinc-400">
              Little Tigers (Ages 4–7) · Young Warriors (Ages 8–14) · Elite Dojo (15+) · 5:00 PM to 9:30 PM slots &amp; Online 1-on-1 Coaching.
            </p>
          </div>
        </div>
      </section>

      {/* Neighborhood FAQs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="space-y-1">
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-500 font-bold block">
            LOCAL PARENT QUESTIONS
          </span>
          <h2 className="font-heading text-2xl sm:text-3xl font-black uppercase text-white">
            Frequently Asked Questions — {area.shortTabLabel}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {area.faqs.map((faq) => (
            <div key={faq.q} className="bg-slate-950 border border-zinc-800 rounded-2xl p-6 space-y-2">
              <h3 className="font-heading text-sm font-black uppercase text-white">{faq.q}</h3>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sibling Area Guide Switcher */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
        <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-400 font-bold block">
          OTHER SOUTH PUNE SERVICE AREAS
        </span>
        <div className="flex flex-wrap gap-2.5">
          {LOCAL_AREA_PAGES.map((other) => {
            const isCurrent = other.slug === area.slug;
            return (
              <a
                key={other.slug}
                href={other.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateArea(other.path);
                }}
                className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-heading font-bold uppercase tracking-wider border transition-colors ${
                  isCurrent
                    ? 'bg-[#9B1B20] border-[#9B1B20] text-white'
                    : 'bg-slate-950 border-zinc-800 text-zinc-300 hover:border-amber-500/50 hover:text-white'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{other.shortTabLabel}</span>
              </a>
            );
          })}
        </div>
      </section>

      {/* Trusted Parent Reviews */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-slate-950/60 border border-zinc-900 rounded-3xl p-5 sm:p-8 shadow-2xl">
          <Testimonials />
        </div>
      </section>

      {/* All 3 Branches + Google Map Embed */}
      <DojoMapEmbed />
    </div>
  );
}
