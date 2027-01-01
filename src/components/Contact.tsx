import React, { useState } from 'react';
import { Phone, Mail, Clock, ChevronDown, Send, CheckCircle2, MessageCircle } from 'lucide-react';
import { collection, addDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  CANONICAL_EMAIL,
  CANONICAL_HOME_FAQS,
  CANONICAL_PRIMARY_PHONE,
  CANONICAL_PRIMARY_TEL,
  CANONICAL_SECONDARY_PHONE
} from '../seoData';

export default function Contact() {
  const [openFaqId, setOpenFaqId] = useState<number | null>(0);
  const [parentName, setParentName] = useState('');
  const [childName, setChildName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [queryType, setQueryType] = useState('Admissions & Free Trial');
  const [message, setMessage] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleSubmitQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = parentName.trim();
    const cleanPhone = phone.trim();
    const cleanMessage = message.trim() || `Enquiry regarding ${queryType}`;

    if (cleanName.length < 2) {
      setSubmitError('Please enter parent/student name.');
      return;
    }
    if (cleanPhone.length < 5 || cleanPhone.length > 24) {
      setSubmitError('Please enter a valid mobile / WhatsApp number.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');

    try {
      const now = Date.now();
      await addDoc(collection(db, 'parent_queries'), {
        parentName: cleanName.slice(0, 120),
        childName: childName.trim().slice(0, 120),
        phone: cleanPhone.slice(0, 24),
        email: email.trim().slice(0, 160),
        queryType: queryType.slice(0, 80),
        message: cleanMessage.slice(0, 2000),
        status: 'new',
        createdAt: now,
        updatedAt: now
      });
      setSubmitSuccess(true);
      setParentName('');
      setChildName('');
      setPhone('');
      setEmail('');
      setMessage('');
    } catch (err) {
      console.error('Error submitting query:', err);
      setSubmitError('Could not submit query. Please contact us directly on WhatsApp.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div id="contact" className="space-y-6 scroll-mt-24">
      <div className="border-b border-zinc-800/80 pb-4">
        <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber-500 font-bold block">
          DOJO DESK &amp; PARENT ENQUIRY
        </span>
        <h2 className="font-heading text-2xl sm:text-3xl font-black uppercase tracking-wider text-white mt-1">
          Contact Lions Karate Club Pune &amp; FAQs
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-slate-950 border border-zinc-800 rounded-2xl divide-y divide-zinc-800/80 overflow-hidden">
            <a
              href={`tel:${CANONICAL_PRIMARY_TEL}`}
              className="flex items-center gap-3 p-4 hover:bg-slate-900/60 transition-colors"
            >
              <Phone className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <span className="text-[10px] font-mono text-zinc-400 uppercase block">
                  Manaji Nagar HQ &amp; Jambulwadi
                </span>
                <span className="text-sm font-mono font-bold text-white tabular-nums">
                  {CANONICAL_PRIMARY_PHONE}
                </span>
              </div>
            </a>

            <a
              href="tel:+919309764305"
              className="flex items-center gap-3 p-4 hover:bg-slate-900/60 transition-colors"
            >
              <Phone className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <span className="text-[10px] font-mono text-zinc-400 uppercase block">
                  Bhumkar Bridge Branch
                </span>
                <span className="text-sm font-mono font-bold text-white tabular-nums">
                  {CANONICAL_SECONDARY_PHONE}
                </span>
              </div>
            </a>

            <a
              href={`mailto:${CANONICAL_EMAIL}`}
              className="flex items-center gap-3 p-4 hover:bg-slate-900/60 transition-colors"
            >
              <Mail className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] font-mono text-zinc-400 uppercase block">Official Email</span>
                <span className="text-xs font-mono font-semibold text-white break-all">
                  {CANONICAL_EMAIL}
                </span>
              </div>
            </a>

            <div className="p-4 flex items-center gap-3">
              <Clock className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="text-xs text-zinc-300">
                <span className="font-bold block text-white">Mon – Sat · 5:00 PM – 9:30 PM</span>
                <span className="text-[11px] text-zinc-400">All 3 Pune Dojo Centers</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {CANONICAL_HOME_FAQS.map((faq, idx) => {
              const isOpen = openFaqId === idx;
              return (
                <div
                  key={faq.q}
                  className="bg-slate-900/50 border border-zinc-800 rounded-2xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-3 p-4 text-left text-xs sm:text-sm font-semibold text-white cursor-pointer hover:bg-slate-900/80 transition-colors"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-amber-400 transition-transform shrink-0 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 text-xs sm:text-sm text-zinc-400 border-t border-zinc-800/80 bg-slate-950/70 pt-3 leading-relaxed">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-slate-950 border border-zinc-800 rounded-2xl p-6">
          {submitSuccess ? (
            <div className="py-10 text-center space-y-4">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <h3 className="font-heading font-black text-xl uppercase text-white">
                Enquiry Submitted
              </h3>
              <p className="text-sm text-zinc-400">
                Our Sensei will contact you shortly regarding your Pune dojo enquiry.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <a
                  href="https://wa.me/919049688172"
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-heading font-bold uppercase tracking-wider"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Chat on WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => setSubmitSuccess(false)}
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-slate-900 border border-zinc-700 text-zinc-200 text-xs font-heading font-bold uppercase tracking-wider cursor-pointer"
                >
                  New Enquiry
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitQuery} className="space-y-4">
              <h3 className="font-heading font-black text-xl uppercase tracking-wider text-white">
                Send Parent Enquiry / Book Trial
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  required
                  placeholder="Parent / Student Name *"
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-900/70 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                />
                <input
                  type="tel"
                  required
                  placeholder="Mobile / WhatsApp Number *"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-900/70 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Child Name & Age (Optional)"
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-900/70 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                />
                <select
                  value={queryType}
                  onChange={(e) => setQueryType(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-900/70 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                >
                  <option value="Admissions & Free Trial">Admissions &amp; Free Trial</option>
                  <option value="Fees & Branch Timings">Fees &amp; Branch Timings</option>
                  <option value="Belt Exam Query">Belt Exam Query</option>
                  <option value="General Query">General Query</option>
                </select>
              </div>

              <input
                type="email"
                placeholder="Email Address (Optional)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] bg-slate-900/70 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
              />

              <textarea
                rows={3}
                required
                placeholder="Write your question or preferred Pune branch (Manaji Nagar / Bhumkar Bridge / Jambulwadi)..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full bg-slate-900/70 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none resize-none"
              />

              {submitError && (
                <p className="text-xs text-red-300 bg-red-950/60 border border-red-700/50 rounded-xl p-3">
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[46px] py-3 rounded-xl bg-[#9B1B20] hover:bg-red-700 text-white font-heading font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Submitting...' : 'Submit Enquiry'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
