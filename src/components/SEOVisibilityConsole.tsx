import { useState, useEffect } from 'react';
import { collection, onSnapshot, addDoc, query, orderBy, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  HelpCircle,
  RefreshCw,
  CheckCircle2,
  Clock,
  BookOpen,
  Globe,
  TrendingUp,
  Sparkles,
  ExternalLink,
  Code,
  AlertCircle
} from 'lucide-react';

interface SEOLog {
  id?: string;
  studentId: string;
  studentName: string;
  createdAt: number;
  eventType: string;
  sitemapUrl: string;
  status: 'success' | 'pending' | 'failed';
  notifiedEngines: Array<{
    name: string;
    status: string;
    detail: string;
  }>;
}

interface CrawlerAuditStatus {
  valid: boolean;
  pages: number;
  llmsOk: boolean;
  aiTxtOk: boolean;
  robotsOk: boolean;
  lastChecked: string;
  error?: string;
}

export default function SEOVisibilityConsole() {
  const [logs, setLogs] = useState<SEOLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(true);

  const [sitemapLoading, setSitemapLoading] = useState(false);
  const [auditStatus, setAuditStatus] = useState<CrawlerAuditStatus | null>(null);

  const [pinging, setPinging] = useState(false);
  const [pingSuccess, setPingSuccess] = useState(false);

  useEffect(() => {
    const q = query(
      collection(db, 'seo_indexing_logs'),
      orderBy('createdAt', 'desc'),
      limit(20)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: SEOLog[] = [];
        snap.forEach((docSnap) => {
          list.push({
            id: docSnap.id,
            ...docSnap.data()
          } as SEOLog);
        });
        setLogs(list);
        setLogsLoading(false);
      },
      (err) => {
        console.error('Failed to load SEO index logs:', err);
        setLogsLoading(false);
        handleFirestoreError(err, OperationType.GET, 'seo_indexing_logs');
      }
    );

    return () => unsubscribe();
  }, []);

  // Verify live sitemap.xml, llms.txt, ai.txt, and robots.txt endpoints
  const handleValidateCrawlerFiles = async () => {
    setSitemapLoading(true);
    setAuditStatus(null);
    try {
      const [sitemapRes, llmsRes, aiRes, robotsRes] = await Promise.all([
        fetch('/sitemap.xml'),
        fetch('/llms.txt'),
        fetch('/ai.txt'),
        fetch('/robots.txt')
      ]);

      const sitemapText = sitemapRes.ok ? await sitemapRes.text() : '';
      const llmsText = llmsRes.ok ? await llmsRes.text() : '';
      const aiText = aiRes.ok ? await aiRes.text() : '';
      const robotsText = robotsRes.ok ? await robotsRes.text() : '';

      const urlCount = (sitemapText.match(/<url>/g) || []).length;
      const llmsOk = llmsRes.ok && llmsText.includes('LIONS KARATE CLUB PUNE');
      const aiTxtOk = aiRes.ok && aiText.includes('Lions Karate Club Pune');
      const robotsOk =
        robotsRes.ok &&
        robotsText.includes('OAI-SearchBot') &&
        robotsText.includes('Google-Extended');

      setAuditStatus({
        valid: urlCount > 0 && llmsOk && robotsOk,
        pages: urlCount,
        llmsOk,
        aiTxtOk,
        robotsOk,
        lastChecked: new Date().toLocaleTimeString()
      });
    } catch (err: any) {
      console.error(err);
      setAuditStatus({
        valid: false,
        pages: 0,
        llmsOk: false,
        aiTxtOk: false,
        robotsOk: false,
        lastChecked: new Date().toLocaleTimeString(),
        error: err.message || 'Failed checking crawler endpoints'
      });
    } finally {
      setSitemapLoading(false);
    }
  };

  // Log an indexing checkpoint in Firestore SEO Logs
  const handleRecordAuditLog = async () => {
    setPinging(true);
    setPingSuccess(false);

    try {
      const currentTimestamp = Date.now();
      await addDoc(collection(db, 'seo_indexing_logs'), {
        studentId: 'AI-CRAWL-CHECK',
        studentName: 'Dojo Admin SEO Refresh',
        createdAt: currentTimestamp,
        eventType: '2026 AI Crawling & Schema Checklist Synced',
        sitemapUrl: 'https://lions-karate-club-pune.vercel.app/sitemap.xml',
        status: 'success',
        notifiedEngines: [
          {
            name: 'Google Search & Gemini',
            status: 'ready',
            detail: 'LocalBusiness + FAQPage JSON-LD and Google-Extended active.'
          },
          {
            name: 'ChatGPT Search (OAI-SearchBot)',
            status: 'ready',
            detail: 'OAI-SearchBot & GPTBot allowed with /llms.txt summary.'
          },
          {
            name: 'Perplexity & Claude',
            status: 'ready',
            detail: 'PerplexityBot, Perplexity-User & ClaudeBot allowed.'
          },
          {
            name: 'XML Sitemap & Areas',
            status: 'ready',
            detail: 'Covers Narhe, Dhayari, Ambegaon Pathar, Katraj Bypass & Jambulwadi.'
          }
        ]
      });

      setPingSuccess(true);
    } catch (err) {
      console.error(err);
      handleFirestoreError(err, OperationType.WRITE, 'seo_indexing_logs');
    } finally {
      setPinging(false);
    }
  };

  const formatTimeAgo = (ts: number) => {
    if (!ts) return '';
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return new Date(ts).toLocaleDateString();
  };

  return (
    <div className="space-y-8 animate-fade-in text-slate-100 max-w-6xl mx-auto">
      {/* Header Segment */}
      <div className="bg-slate-900/40 border border-zinc-900 rounded-2xl p-6 md:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#9B1B20] via-[#C9A96E] to-[#9B1B20]" />
        <div className="space-y-1.5 z-10">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-yellow-500/10 text-yellow-500 rounded-lg">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="font-title text-base font-extrabold uppercase tracking-widest text-white leading-none">
              SEO &amp; AI Search Discoverability Hub (2026)
            </h3>
          </div>
          <p className="text-xs text-zinc-400 text-left leading-normal max-w-2xl">
            Live crawler diagnostics for <code className="text-[#C9A96E]">/llms.txt</code>,{' '}
            <code className="text-[#C9A96E]">/robots.txt</code>,{' '}
            <code className="text-[#C9A96E]">/sitemap.xml</code>, and FAQ structured data helping Gemini, ChatGPT, and Perplexity discover LIONS KARATE CLUB PUNE.
          </p>
        </div>

        <div className="flex gap-3 z-10 shrink-0 w-full md:w-auto">
          <button
            type="button"
            onClick={handleValidateCrawlerFiles}
            disabled={sitemapLoading}
            className="flex-1 md:flex-initial min-h-[44px] inline-flex items-center justify-center space-x-1.5 text-[11px] font-mono font-extrabold text-zinc-200 hover:text-white bg-slate-950/90 border border-zinc-800 rounded-lg px-4 py-2 hover:border-[#C9A96E]/50 transition-all cursor-pointer"
          >
            {sitemapLoading ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Globe className="w-3.5 h-3.5 text-yellow-500" />
            )}
            <span>Verify Live AI Files</span>
          </button>

          <button
            type="button"
            onClick={handleRecordAuditLog}
            disabled={pinging}
            className="flex-1 md:flex-initial min-h-[44px] inline-flex items-center justify-center space-x-1.5 text-[11px] uppercase font-heading font-black bg-yellow-500 hover:bg-yellow-400 text-slate-950 rounded-lg px-4 py-2 transition-all shadow-md cursor-pointer disabled:bg-zinc-800"
          >
            {pinging ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-950" />
            ) : (
              <TrendingUp className="w-3.5 h-3.5" />
            )}
            <span>Log SEO Checkpoint</span>
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left & Middle Columns */}
        <div className="lg:col-span-2 space-y-8">
          {/* Section A: Live Audit & Indexing Activity Logs */}
          <div className="bg-slate-900/40 border border-zinc-900 rounded-2xl p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
              <div className="flex items-center space-x-2">
                <Globe className="w-4 h-4 text-yellow-500" />
                <h4 className="text-white font-title text-sm font-extrabold uppercase tracking-wider">
                  Crawler Verification &amp; Activity Logs
                </h4>
              </div>
              <div className="flex items-center space-x-1.5 bg-yellow-500/10 text-yellow-500 text-[10px] font-bold px-3 py-1 rounded font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>2026 AI Standards Ready</span>
              </div>
            </div>

            {auditStatus && (
              <div
                className={`p-4 rounded-xl border flex items-start space-x-3 text-xs ${
                  auditStatus.valid
                    ? 'bg-emerald-950/25 border-emerald-500/20 text-emerald-300'
                    : 'bg-red-950/25 border-red-500/20 text-red-300'
                }`}
              >
                {auditStatus.valid ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-400" />
                )}
                <div className="space-y-1.5">
                  <p className="font-extrabold uppercase tracking-wide">
                    {auditStatus.valid
                      ? 'All Live AI & Search Crawler Files Verified!'
                      : 'Crawler Endpoint Warning'}
                  </p>
                  <p className="text-zinc-300 text-[11px] leading-relaxed font-mono">
                    Checked at {auditStatus.lastChecked}: sitemap.xml ({auditStatus.pages} URLs) ·
                    llms.txt ({auditStatus.llmsOk ? 'OK' : 'Missing'}) · ai.txt (
                    {auditStatus.aiTxtOk ? 'OK' : 'Missing'}) · robots.txt (
                    {auditStatus.robotsOk ? 'OAI-SearchBot & Google-Extended OK' : 'Check rules'})
                  </p>
                  {auditStatus.error && (
                    <p className="text-red-400 text-[11px]">{auditStatus.error}</p>
                  )}
                </div>
              </div>
            )}

            {pingSuccess && (
              <div className="bg-emerald-950/20 border border-emerald-500/20 p-4 rounded-xl flex items-start space-x-3 text-xs text-emerald-300">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
                <div>
                  <h5 className="font-bold uppercase tracking-wider">SEO Checkpoint Recorded</h5>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-normal">
                    Checkpoint saved to Firestore history. Remember to also submit your domain inside Google Search Console and Bing Webmaster Tools for external crawl priority.
                  </p>
                </div>
              </div>
            )}

            {/* Logs List */}
            <div className="space-y-4">
              {logsLoading ? (
                <div className="py-12 text-center text-zinc-500">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                  <span className="text-[10px] font-mono uppercase tracking-widest">
                    Loading SEO checkpoint logs...
                  </span>
                </div>
              ) : logs.length === 0 ? (
                <div className="py-12 bg-slate-950/40 rounded-xl border border-dashed border-zinc-900/80 text-center text-zinc-500 space-y-2">
                  <Clock className="w-5 h-5 mx-auto text-zinc-600" />
                  <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                    No checkpoint logs recorded yet
                  </p>
                  <p className="text-[11px] text-zinc-500 leading-normal max-w-sm mx-auto">
                    Click &ldquo;Verify Live AI Files&rdquo; to inspect live endpoints or &ldquo;Log SEO Checkpoint&rdquo; to save an audit snapshot.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className="bg-slate-950/60 border border-zinc-900/85 p-4 rounded-xl space-y-3"
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center space-x-2">
                            <span className="inline-flex bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 text-[9px] font-mono rounded text-zinc-400 uppercase tracking-wide">
                              {log.studentId}
                            </span>
                            <span className="text-zinc-200 text-xs font-semibold">
                              {log.studentName}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500">{log.eventType}</p>
                        </div>
                        <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                          {formatTimeAgo(log.createdAt)}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-zinc-900/60">
                        {log.notifiedEngines?.map((eng, idx) => (
                          <div
                            key={idx}
                            className="flex items-start space-x-2 text-[10px] bg-slate-900/40 p-2 rounded-lg border border-zinc-950"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 block shrink-0 mt-1" />
                            <div className="space-y-0.5">
                              <p className="font-semibold text-zinc-300 leading-none">{eng.name}</p>
                              <p className="text-zinc-500 text-[10px] leading-tight">{eng.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Section B: How to Win AI Searches (2026 Playbook) */}
          <div className="bg-slate-900/40 border border-zinc-900 rounded-2xl p-6 space-y-6">
            <div className="flex items-center space-x-2 border-b border-zinc-900 pb-4">
              <Sparkles className="w-4 h-4 text-yellow-500" />
              <h4 className="text-white font-title text-sm font-extrabold uppercase tracking-wider">
                How to Win AI Searches (Gemini, ChatGPT &amp; Perplexity)
              </h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3 bg-slate-950/50 p-4 rounded-xl border border-zinc-900/80">
                <div className="flex items-center space-x-2 text-yellow-500">
                  <BookOpen className="w-4 h-4" />
                  <span className="font-heading font-black text-xs uppercase tracking-wider">
                    What AI Engines Look For Now
                  </span>
                </div>
                <p className="text-zinc-400 text-xs leading-relaxed">
                  When South Pune parents ask{' '}
                  <em>&ldquo;best karate class near Narhe, Dhayari, or Ambegaon Pathar&rdquo;</em>,
                  Gemini checks Google Maps + JSON-LD schema, while ChatGPT &amp; Perplexity pull
                  Bing results, <code className="text-yellow-500">/llms.txt</code>, and{' '}
                  <code className="text-yellow-500">OAI-SearchBot</code> crawlable FAQs.
                </p>
                <div className="bg-zinc-950/80 p-3 rounded text-[11px] font-mono text-zinc-400 leading-relaxed space-y-1">
                  <div>
                    - <code className="text-yellow-500">/llms.txt</code> &amp;{' '}
                    <code className="text-yellow-500">/ai.txt</code> clean knowledge files
                  </div>
                  <div>
                    - <code className="text-yellow-500">OAI-SearchBot</code> +{' '}
                    <code className="text-yellow-500">Google-Extended</code> unblocked
                  </div>
                  <div>
                    - <code className="text-yellow-500">SportsClub</code> +{' '}
                    <code className="text-yellow-500">FAQPage</code> JSON-LD schema
                  </div>
                </div>
              </div>

              <div className="space-y-3 bg-slate-950/50 p-4 rounded-xl border border-zinc-900/80">
                <div className="flex items-center space-x-2 text-yellow-500">
                  <TrendingUp className="w-4 h-4" />
                  <span className="font-heading font-black text-xs uppercase tracking-wider">
                    Live On-Site Optimizations
                  </span>
                </div>
                <div className="space-y-2 text-[11px]">
                  <div className="flex items-start space-x-2 text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>/llms.txt + /ai.txt:</strong> Lists all 3 branches, Online 1-on-1, Marathi queries, and ZP School medalists.
                    </span>
                  </div>
                  <div className="flex items-start space-x-2 text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>FAQPage + SportsClub JSON-LD:</strong> Structured answers for Narhe, Dhayari, Ambegaon Pathar &amp; Katraj Bypass.
                    </span>
                  </div>
                  <div className="flex items-start space-x-2 text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>2026 AI Crawlers Allowed:</strong> OAI-SearchBot, GPTBot, Google-Extended, Perplexity-User, ClaudeBot &amp; Applebot-Extended.
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Updated AI Search Retrieval Preview */}
            <div className="space-y-2.5">
              <span className="font-mono font-bold text-[10px] text-zinc-500 uppercase tracking-widest block">
                Target AI Answer Profile (Narhe · Dhayari · Ambegaon Pathar)
              </span>
              <div className="bg-slate-950/80 border border-zinc-900 p-5 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 font-mono border-b border-zinc-900/80 pb-2.5">
                  <span>Prompt: &ldquo;Best karate &amp; self-defense classes near Dhayari or Narhe Pune?&rdquo;</span>
                  <span className="text-[#C9A96E]">Schema + llms.txt Match</span>
                </div>
                <div className="text-xs text-zinc-300 leading-relaxed space-y-2">
                  <p>
                    <strong>LIONS KARATE CLUB PUNE</strong> (led by Sensei Maruti Jadhav, 2nd Dan)
                    serves Narhe, Manaji Nagar, Dhayari, Ambegaon Pathar, Katraj Bypass, Bhumkar
                    Bridge, and Jambulwadi with 3 physical branches plus Online 1-on-1 Coaching.
                  </p>
                  <p className="text-zinc-400">
                    · <strong>Batches:</strong> Little Tigers (4–7 yrs), Young Warriors (8–14 yrs), Elite Dojo (15+), Mon–Sat.<br />
                    · <strong>Recent Winners:</strong> Vedika Jadhav (1st Rank Gold, ZP School Kickboxing) &amp; Hindavi Bhushan Wanve (3rd Rank Bronze, ZP School Karate).<br />
                    · <strong>Contact:</strong> +91 90496 88172 (Free Trial Booking &amp; Online Admission).
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar Column */}
        <div className="space-y-8 col-span-1">
          {/* Section C: AI Crawling Files */}
          <div className="bg-slate-900/40 border border-zinc-900 rounded-2xl p-6 space-y-5">
            <div className="flex items-center space-x-2 border-b border-zinc-900 pb-4">
              <Code className="w-4 h-4 text-yellow-500" />
              <h4 className="text-white font-title text-sm font-extrabold uppercase tracking-wider">
                AI Crawling Files
              </h4>
            </div>

            <div className="space-y-4">
              {/* robots.txt */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-mono text-zinc-400 font-extrabold uppercase tracking-wider">
                    robots.txt
                  </span>
                  <span className="inline-flex bg-emerald-500/10 text-emerald-400 text-[9px] px-2 py-0.5 rounded font-bold font-mono">
                    2026 Updated
                  </span>
                </div>
                <div className="bg-slate-950 border border-zinc-900 font-mono p-3.5 rounded-lg text-[10px] leading-relaxed text-zinc-400 max-h-40 overflow-y-auto">
                  User-agent: * / Allow: / / Disallow: /admin<br />
                  User-agent: OAI-SearchBot / Allow: /<br />
                  User-agent: GPTBot / Allow: /<br />
                  User-agent: Google-Extended / Allow: /<br />
                  User-agent: ClaudeBot / Allow: /<br />
                  User-agent: Perplexity-User / Allow: /<br />
                  User-agent: Applebot-Extended / Allow: /<br />
                  Sitemap: .../sitemap.xml<br />
                  LLMs-Txt: .../llms.txt
                </div>
              </div>

              {/* llms.txt */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-mono text-zinc-400 font-extrabold uppercase tracking-wider">
                    llms.txt + ai.txt
                  </span>
                  <span className="inline-flex bg-emerald-500/10 text-emerald-400 text-[9px] px-2 py-0.5 rounded font-bold font-mono">
                    Active
                  </span>
                </div>
                <div className="bg-slate-950 border border-zinc-900 font-mono p-3.5 rounded-lg text-[10px] leading-relaxed text-zinc-400 max-h-40 overflow-y-auto">
                  # LIONS KARATE CLUB PUNE<br />
                  - 3 Pune Branches: Manaji Nagar HQ, Bhumkar Bridge, Jambulwadi<br />
                  - Areas: Narhe, Dhayari, Ambegaon Pathar, Katraj Bypass<br />
                  - Marathi Keywords + Online 1-on-1 Coaching<br />
                  - Hall of Champions 2026–27 Winners
                </div>
              </div>
            </div>
          </div>

          {/* Section D: External Actions That Push You to #1 */}
          <div className="bg-slate-900/40 border border-zinc-900 rounded-2xl p-6 space-y-4">
            <div className="flex items-center space-x-2 border-b border-zinc-900 pb-3">
              <HelpCircle className="w-4 h-4 text-yellow-500" />
              <h4 className="text-white font-title text-xs font-extrabold uppercase tracking-wider">
                Actions That Push You to #1
              </h4>
            </div>
            <div className="space-y-3.5 text-xs text-zinc-400 leading-relaxed">
              <div className="space-y-1">
                <span className="font-bold text-zinc-200 block text-[11px] uppercase tracking-wide">
                  1. Google Business Profile Reviews
                </span>
                <p className="text-[11px]">
                  Ask parents to mention <strong>&ldquo;Narhe / Dhayari&rdquo;</strong>,{' '}
                  <strong>&ldquo;kids karate&rdquo;</strong>, and{' '}
                  <strong>&ldquo;Sensei Maruti Jadhav&rdquo;</strong> in Google Maps reviews with phone{' '}
                  <code className="text-zinc-300">+919049688172</code>. Gemini weights Maps reviews heavily.
                </p>
              </div>

              <div className="space-y-1">
                <span className="font-bold text-zinc-200 block text-[11px] uppercase tracking-wide">
                  2. Submit Sitemap to Google &amp; Bing
                </span>
                <p className="text-[11px]">
                  ChatGPT Search pulls heavily from Bing. Submit{' '}
                  <code className="text-zinc-300 font-mono text-[10px]">
                    lions-karate-club-pune.vercel.app
                  </code>{' '}
                  in both Google Search Console and Bing Webmaster Tools.
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <a
                  href="https://search.google.com/search-console"
                  target="_blank"
                  rel="noreferrer"
                  className="font-heading font-black text-[10px] uppercase tracking-wider text-yellow-500 hover:underline inline-flex items-center space-x-1.5"
                >
                  <span>Open Google Search Console</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href="https://www.bing.com/webmasters"
                  target="_blank"
                  rel="noreferrer"
                  className="font-heading font-black text-[10px] uppercase tracking-wider text-[#C9A96E] hover:underline inline-flex items-center space-x-1.5"
                >
                  <span>Open Bing Webmaster Tools (ChatGPT Index)</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
