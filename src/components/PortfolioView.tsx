import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Briefcase,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  FolderGit2,
  Github,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Linkedin,
  Lock,
  Mail,
  MapPin,
  Maximize2,
  Phone,
  Printer,
  Send,
  Share2,
  Twitter,
  User,
  X,
} from 'lucide-react';
import { DEFAULT_AVATAR_URL, DEFAULT_CV_URL } from '../data/defaultPortfolio';
import type {
  ActiveTab,
  GalleryItem,
  PortfolioData,
  ProjectItem,
  UploadedFileItem,
} from '../types/portfolio';
import {
  formatContactLabel,
  getNormalizedCustomFields,
  getNormalizedEmails,
  getNormalizedPhones,
} from '../utils/contacts';
import { triggerFileDownload } from '../utils/media';
import { isJsonResponse, saveSubmissionLocally } from '../utils/storage';
import ShareModal from './ShareModal';

function safeHref(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
}

function buildWhatsAppHref(phone?: string, recipientName?: string, customMessage?: string): string {
  const digits = (phone || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const text =
    customMessage ||
    `Hello ${recipientName || 'Savitha'}, I viewed your portfolio and would like to connect with you.`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

function buildTelHref(phone?: string): string {
  const cleaned = (phone || '').replace(/[^\d+]/g, '');
  if (!cleaned) return '#';
  return `tel:${cleaned.startsWith('+') ? cleaned : `+${cleaned}`}`;
}

function WhatsAppIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.96L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42Zm-8.46 18.3h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.86 9.86 0 0 1-1.51-5.24c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.9 6.99c0 5.45-4.44 9.88-9.88 9.88Zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.14-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
    </svg>
  );
}

interface PortfolioViewProps {
  data: PortfolioData;
  uploadedFiles: UploadedFileItem[];
  onTriggerPrint: () => void;
  onNavigateToAdmin: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof User }> = [
  { id: 'about', label: 'About', icon: User },
  { id: 'cv', label: 'CV & Timelines', icon: Briefcase },
  { id: 'projects', label: 'Projects', icon: Code2 },
  { id: 'gallery', label: 'Album Gallery', icon: ImageIcon },
  { id: 'contact', label: 'Get In Touch', icon: Mail },
];

export default function PortfolioView({
  data,
  uploadedFiles,
  onTriggerPrint,
  onNavigateToAdmin,
}: PortfolioViewProps) {
  const { profile, experience, projects, skills, education, stats } = data;
  const gallery = data.gallery || [];

  const [activeTab, setActiveTab] = useState<ActiveTab>('about');
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactError, setContactError] = useState('');
  const [submittingContact, setSubmittingContact] = useState(false);
  const [contactSentModal, setContactSentModal] = useState(false);
  const [lastInquiry, setLastInquiry] = useState<{
    name: string;
    email: string;
    subject: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!lightboxItem && !selectedProject && !contactSentModal) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxItem(null);
        setSelectedProject(null);
        setContactSentModal(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxItem, selectedProject, contactSentModal]);

  const activePhones = getNormalizedPhones(profile).filter((p) => p.value.trim() !== '');
  const activeEmails = getNormalizedEmails(profile).filter((e) => e.value.trim() !== '');
  const activeCustomFields = getNormalizedCustomFields(profile).filter(
    (f) => f.label.trim() !== '' && f.value.trim() !== ''
  );
  const primaryPhoneValue = activePhones[0]?.value.trim() || (profile.phone || '').trim();
  const primaryEmailValue = activeEmails[0]?.value.trim() || (profile.email || '').trim();
  const whatsappHref = primaryPhoneValue
    ? buildWhatsAppHref(primaryPhoneValue, profile.name)
    : '';

  const activeCvFile = uploadedFiles.find((file) =>
    file.filename.toLowerCase().endsWith('.pdf')
  );

  const handleDownloadCv = () => {
    if (activeCvFile?.url) {
      triggerFileDownload(activeCvFile.url, activeCvFile.filename);
      return;
    }
    triggerFileDownload(DEFAULT_CV_URL, 'Resume_Savitha_S.pdf');
  };

  const handleContactSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) {
      setContactError('Please fill in your name, email address, and message.');
      return;
    }

    setContactError('');
    setSubmittingContact(true);
    const localEntry = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: contactName.trim(),
      email: contactEmail.trim(),
      subject: contactSubject.trim() || 'Portfolio Inquiry',
      message: contactMessage.trim(),
      createdAt: new Date().toISOString(),
    };

    try {
      await saveSubmissionLocally(localEntry);

      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(localEntry),
        });
        if (res.status >= 400 && isJsonResponse(res)) {
          // Server validation error
          const errJson = (await res.json()) as { error?: string };
          throw new Error(errJson.error || 'Failed to send message.');
        }
      } catch (networkErr) {
        // On static Vercel deployment without backend API, local IndexedDB persistence succeeds cleanly
        if (networkErr instanceof Error && networkErr.message.includes('required')) {
          throw networkErr;
        }
      }

      setLastInquiry({
        name: localEntry.name,
        email: localEntry.email,
        subject: localEntry.subject,
        message: localEntry.message,
      });
      setContactSentModal(true);
      setContactName('');
      setContactEmail('');
      setContactSubject('');
      setContactMessage('');
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to submit inquiry.');
    } finally {
      setSubmittingContact(false);
    }
  };

  const skillCategories = Array.from(
    new Set(['Frontend', 'Backend', 'Tools', 'Soft Skills', ...skills.map((s) => s.category || 'General')])
  );

  const resolvedStats = Array.isArray(stats)
    ? stats.filter((s) => s.label.trim() !== '' || s.val.trim() !== '')
    : [
        { label: 'Experience', val: '8+ Years' },
        { label: 'Completed Projects', val: `${projects.length}+ Assets` },
        {
          label: 'Core Tech Stack',
          val: `${skills.filter((s) => s.category !== 'Soft Skills').length} Tools`,
        },
        { label: 'Interview Response', val: '< 24 Hours' },
      ];

  return (
    <div className="relative z-10 min-h-screen w-full overflow-x-hidden px-3 pt-4 pb-24 sm:px-6 sm:pt-6 md:px-8 md:pt-8">
      <div className="mx-auto w-full max-w-6xl space-y-6 sm:space-y-8">
        {/* Top Bar Contract: [Brand wordmark] — [5 single-line nav tabs] — [Actions] */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0c0c0e]/70 px-4 py-3.5 backdrop-blur-md sm:px-5 sm:py-4 lg:flex-nowrap lg:gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('about');
            }}
            className="text-lg font-extrabold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-400 rounded sm:text-xl"
          >
            {profile.name}
          </a>

          <nav
            aria-label="Primary sections"
            className="order-3 flex w-full items-center gap-1.5 overflow-x-auto scrollbar-none pt-1 lg:order-2 lg:w-auto lg:pt-0"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer sm:px-3.5 ${
                    isActive
                      ? 'bg-indigo-500/15 border border-indigo-500/40 text-indigo-300 font-semibold'
                      : 'border border-transparent bg-white/[0.03] text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="order-2 flex items-center gap-2 shrink-0 lg:order-3">
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-teal-500/40 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:px-3.5"
            >
              <Share2 className="h-3.5 w-3.5 text-teal-400" />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={onNavigateToAdmin}
              title="Open Admin Console"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-lg shadow-indigo-500/20 sm:px-3.5"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Admin</span>
            </button>
          </div>
        </header>

        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0e]/70 p-5 sm:p-6 md:p-8 backdrop-blur-md">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl"
          />
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between md:gap-8">
            <div className="min-w-0 max-w-xl space-y-3">
              {(() => {
                const avail = (profile.availabilityText ?? 'Actively Seeking Opportunities').trim();
                const loc = (profile.location || '').trim();
                const eyebrow = [avail, loc].filter(Boolean).join(' · ');
                return eyebrow ? (
                  <p className="text-xs font-mono font-medium text-indigo-400 tracking-wide">
                    {eyebrow}
                  </p>
                ) : null;
              })()}
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-100 leading-tight sm:text-3xl md:text-4xl [text-wrap:balance]">
                {profile.heroHeadline ?? 'Designing Scalable Architectures for Web Ecosystems.'}
              </h1>
              {(
                profile.heroSubtitle ??
                'I structure high-performance web products, interactive layouts, and solid APIs. Check out my timeline resume or reach out to arrange an interview.'
              ).trim() && (
                <p className="text-sm text-slate-400 leading-relaxed">
                  {profile.heroSubtitle ??
                    'I structure high-performance web products, interactive layouts, and solid APIs. Check out my timeline resume or reach out to arrange an interview.'}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs font-mono text-slate-300">
                {activePhones[0] && (
                  <a
                    href={buildTelHref(activePhones[0].value)}
                    title={formatContactLabel(activePhones[0].label, 0)}
                    className="inline-flex items-center gap-1.5 tabular-nums font-semibold text-slate-100 hover:text-indigo-200 hover:underline"
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    <span className="text-indigo-300">
                      {formatContactLabel(activePhones[0].label, 0)}:
                    </span>
                    <span>{activePhones[0].value.trim()}</span>
                  </a>
                )}
                {activeEmails[0] && (
                  <a
                    href={`mailto:${activeEmails[0].value.trim()}`}
                    title={formatContactLabel(activeEmails[0].label, 0)}
                    className="inline-flex items-center gap-1.5 break-all font-semibold text-slate-100 hover:text-indigo-200 hover:underline"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    <span className="text-indigo-300">
                      {formatContactLabel(activeEmails[0].label, 0)}:
                    </span>
                    <span>{activeEmails[0].value.trim()}</span>
                  </a>
                )}
                {activePhones.slice(1).map((item, idx) => {
                  const label = formatContactLabel(item.label, idx + 1);
                  return (
                    <a
                      key={item.id || idx}
                      href={buildTelHref(item.value)}
                      title={label}
                      className="inline-flex items-center gap-1.5 tabular-nums text-slate-300 hover:text-teal-200 hover:underline"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0 text-teal-400" />
                      <span className="text-teal-300">{label}:</span>
                      <span>{item.value.trim()}</span>
                    </a>
                  );
                })}
                {activeEmails.slice(1).map((item, idx) => {
                  const label = formatContactLabel(item.label, idx + 1);
                  return (
                    <a
                      key={item.id || idx}
                      href={`mailto:${item.value.trim()}`}
                      title={label}
                      className="inline-flex items-center gap-1.5 break-all text-slate-300 hover:text-teal-200 hover:underline"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0 text-teal-400" />
                      <span className="text-teal-300">{label}:</span>
                      <span>{item.value.trim()}</span>
                    </a>
                  );
                })}
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 hover:underline"
                  >
                    <WhatsAppIcon className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>WhatsApp Direct</span>
                  </a>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-stretch gap-2.5 sm:items-end">
              <button
                type="button"
                onClick={handleDownloadCv}
                title={
                  activeCvFile
                    ? `Download CV PDF (${activeCvFile.filename})`
                    : 'Download CV PDF'
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 hover:from-blue-500 hover:to-indigo-500 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" />
                <span>Download CV</span>
              </button>
              {activeCvFile && (
                <p className="text-center text-xs font-mono text-slate-500 sm:text-right tabular-nums">
                  Active CV: {activeCvFile.filename} ({Math.max(1, Math.round(activeCvFile.size / 1024))} KB)
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Active Tab Viewport */}
        <main className="min-h-[420px]">
          <AnimatePresence mode="wait">
            {activeTab === 'about' && (
              <motion.div
                key="about"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
                className="space-y-8"
              >
                {/* Profile Card */}
                <div className="grid grid-cols-1 items-center gap-8 rounded-2xl border border-white/10 bg-white/[0.02] p-6 backdrop-blur-md md:grid-cols-12 md:p-8">
                  <div className="flex flex-col items-center space-y-3.5 md:col-span-4">
                    <div className="relative h-64 w-52 sm:h-72 sm:w-60 overflow-hidden rounded-2xl border border-indigo-500/25 shadow-2xl shadow-indigo-500/10">
                      <img
                        src={profile.avatarUrl || DEFAULT_AVATAR_URL}
                        alt={profile.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          if (e.currentTarget.src !== DEFAULT_AVATAR_URL) {
                            e.currentTarget.src = DEFAULT_AVATAR_URL;
                          }
                        }}
                        className="h-full w-full object-cover object-top"
                      />
                    </div>

                    <div className="text-center space-y-0.5">
                      <h2 className="text-xl font-bold text-slate-100">{profile.name}</h2>
                      <p className="text-xs font-mono text-indigo-400">{profile.title}</p>
                    </div>
                  </div>

                  <div className="flex flex-col justify-center space-y-5 md:col-span-8">
                    <h2 className="text-2xl font-bold tracking-tight text-slate-100">About Me</h2>
                    <p className="whitespace-pre-line text-sm text-slate-400 leading-relaxed">
                      {profile.bio}
                    </p>

                    <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 text-xs font-mono text-slate-300 sm:grid-cols-2">
                      {activePhones[0] && (
                        <div className="flex min-w-0 items-center gap-2">
                          <Phone className="h-4 w-4 shrink-0 text-indigo-400" />
                          <a
                            href={buildTelHref(activePhones[0].value)}
                            className="break-all font-semibold text-slate-100 tabular-nums hover:text-indigo-300 hover:underline"
                            title={formatContactLabel(activePhones[0].label, 0)}
                          >
                            {formatContactLabel(activePhones[0].label, 0)}:{' '}
                            {activePhones[0].value.trim()}
                          </a>
                        </div>
                      )}

                      {activeEmails[0] && (
                        <div className="flex min-w-0 items-center gap-2">
                          <Mail className="h-4 w-4 shrink-0 text-indigo-400" />
                          <a
                            href={`mailto:${activeEmails[0].value.trim()}`}
                            className="break-all font-semibold text-slate-100 hover:text-indigo-300 hover:underline"
                            title={formatContactLabel(activeEmails[0].label, 0)}
                          >
                            {formatContactLabel(activeEmails[0].label, 0)}:{' '}
                            {activeEmails[0].value.trim()}
                          </a>
                        </div>
                      )}

                      {activePhones.slice(1).map((item, idx) => {
                        const label = formatContactLabel(item.label, idx + 1);
                        return (
                          <div key={item.id || idx} className="flex min-w-0 items-center gap-2">
                            <Phone className="h-4 w-4 shrink-0 text-teal-400" />
                            <a
                              href={buildTelHref(item.value)}
                              className="break-all tabular-nums hover:text-teal-300 hover:underline"
                              title={label}
                            >
                              {label}: {item.value.trim()}
                            </a>
                          </div>
                        );
                      })}

                      {activeEmails.slice(1).map((item, idx) => {
                        const label = formatContactLabel(item.label, idx + 1);
                        return (
                          <div key={item.id || idx} className="flex min-w-0 items-center gap-2">
                            <Mail className="h-4 w-4 shrink-0 text-teal-400" />
                            <a
                              href={`mailto:${item.value.trim()}`}
                              className="break-all hover:text-teal-300 hover:underline"
                              title={label}
                            >
                              {label}: {item.value.trim()}
                            </a>
                          </div>
                        );
                      })}

                      {whatsappHref && (
                        <div className="flex min-w-0 items-center gap-2">
                          <WhatsAppIcon className="h-4 w-4 shrink-0 text-emerald-400" />
                          <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-300 hover:text-emerald-200 hover:underline tabular-nums"
                            title={`Message ${primaryPhoneValue} on WhatsApp`}
                          >
                            WhatsApp: {primaryPhoneValue}
                          </a>
                        </div>
                      )}

                      {profile.location?.trim() && (
                        <div className="flex min-w-0 items-center gap-2">
                          <MapPin className="h-4 w-4 shrink-0 text-indigo-400" />
                          <span className="break-words">{profile.location}</span>
                        </div>
                      )}

                      {activeCustomFields.map((field, idx) => (
                        <div key={field.id || idx} className="flex min-w-0 items-center gap-2">
                          <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-400" />
                          <span className="break-words text-slate-300">
                            <span className="text-indigo-300">{field.label}:</span> {field.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 4-Column KPI Strip */}
                {resolvedStats.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
                    {resolvedStats.map((stat, idx) => (
                      <div
                        key={`${stat.label}-${idx}`}
                        className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3.5 text-center backdrop-blur-sm hover:border-white/20 transition-colors sm:p-4"
                      >
                        <div className="break-words font-mono text-base font-bold text-indigo-300 sm:text-lg md:text-xl tabular-nums">
                          {stat.val}
                        </div>
                        <div className="mt-1 break-words text-xs text-slate-400">{stat.label}</div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Expertise Matrix */}
                <div className="space-y-4">
                  <h3 className="text-base font-bold tracking-tight text-slate-200 font-mono">
                    Expertise Matrix
                  </h3>
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    {skillCategories.map((category) => {
                      const items = skills.filter(
                        (s) => (s.category || 'General').toLowerCase() === category.toLowerCase()
                      );
                      if (items.length === 0) return null;
                      return (
                        <div
                          key={category}
                          className="space-y-4 rounded-xl border border-white/10 bg-white/[0.02] p-5 hover:border-white/20 transition-colors"
                        >
                          <h4 className="flex items-center gap-2 border-b border-white/10 pb-2 text-sm font-bold text-indigo-400">
                            <Code2 className="h-4 w-4" />
                            <span>{category}</span>
                          </h4>
                          <div className="space-y-3">
                            {items.map((skill) => (
                              <div key={skill.id || skill.name} className="space-y-1.5">
                                <div className="flex justify-between text-xs">
                                  <span className="font-medium text-slate-200">{skill.name}</span>
                                  <span className="font-mono text-slate-400 tabular-nums">
                                    {skill.level}%
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-900">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-500"
                                    style={{ width: `${skill.level}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'cv' && (
              <motion.div
                key="cv"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
                className="space-y-8"
              >
                <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-indigo-500/20 bg-gradient-to-r from-indigo-950/40 via-slate-900/60 to-slate-900/40 p-5 backdrop-blur-md sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-5 w-5 text-indigo-400" />
                      <h2 className="text-lg font-bold text-slate-100">
                        Curriculum Vitae &amp; Career History
                      </h2>
                    </div>
                    <p className="text-xs text-slate-400">
                      Official professional resume and work history of {profile.name}.
                    </p>
                  </div>

                  <div className="flex w-full items-center gap-2.5 sm:w-auto">
                    <button
                      type="button"
                      onClick={onTriggerPrint}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap sm:flex-initial"
                    >
                      <Printer className="h-4 w-4" />
                      <span>Print Resume</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCv}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-indigo-500 transition-all cursor-pointer whitespace-nowrap sm:flex-initial"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download CV (PDF)</span>
                    </button>
                  </div>
                </div>

                {/* Work History */}
                <div className="space-y-5">
                  <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                    <Briefcase className="h-5 w-5 text-indigo-400" />
                    <h2 className="text-lg font-bold text-slate-100 font-mono">Work History</h2>
                  </div>

                  <div className="ml-1.5 space-y-5 border-l border-white/10 pl-4 sm:ml-3 sm:space-y-6 sm:pl-6">
                    {experience.map((exp) => (
                      <div key={exp.id} className="group relative">
                        <span
                          aria-hidden="true"
                          className="absolute -left-[23px] top-5 h-3.5 w-3.5 rounded-full border-2 border-indigo-500 bg-[#050506] group-hover:bg-indigo-500 transition-colors sm:-left-[31px]"
                        />
                        <div className="rounded-2xl border border-white/10 bg-[#0c0c0e]/70 p-4 hover:border-white/20 transition-colors sm:p-5">
                          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <h3 className="text-base font-bold text-slate-100 group-hover:text-indigo-300 transition-colors">
                                {exp.role}
                              </h3>
                              <p className="mt-0.5 text-sm font-semibold text-indigo-400">
                                {exp.company}
                              </p>
                            </div>
                            <span className="text-xs font-mono text-slate-400 tabular-nums">
                              {exp.duration}
                            </span>
                          </div>
                          <p className="mt-3 text-sm text-slate-400 leading-relaxed">
                            {exp.description}
                          </p>
                          {exp.skills && exp.skills.length > 0 && (
                            <p className="mt-3 text-xs font-mono text-indigo-300/90">
                              {exp.skills.join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Education */}
                <div className="space-y-5">
                  <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                    <GraduationCap className="h-5 w-5 text-indigo-400" />
                    <h2 className="text-lg font-bold text-slate-100 font-mono">
                      Academic Background
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    {education.map((edu) => (
                      <div
                        key={edu.id}
                        className="rounded-xl border border-white/10 bg-[#0c0c0e]/60 p-5 hover:border-white/20 transition-colors"
                      >
                        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <h3 className="text-sm font-bold text-slate-100">{edu.degree}</h3>
                            <p className="mt-0.5 text-xs font-semibold text-indigo-400">
                              {edu.institution}
                            </p>
                          </div>
                          <span className="text-xs font-mono text-slate-400 tabular-nums">
                            {edu.duration}
                          </span>
                        </div>
                        {edu.description && (
                          <p className="mt-2.5 text-xs text-slate-400 leading-relaxed">
                            {edu.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'projects' && (
              <motion.div
                key="projects"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h2 className="text-lg font-bold text-slate-100 font-mono">Completed Assets</h2>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {projects.length} Featured Builds
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {projects.map((proj) => (
                    <article
                      key={proj.id}
                      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0e]/70 hover:border-white/20 transition-colors"
                    >
                      <div className="relative h-44 overflow-hidden border-b border-white/10 bg-[#050506]">
                        {proj.imageUrl ? (
                          <img
                            src={proj.imageUrl}
                            alt={proj.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover opacity-90 transition-transform duration-500 group-hover:scale-105 group-hover:opacity-100"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-950/60 to-slate-900 text-xs font-mono text-slate-400">
                            {proj.title}
                          </div>
                        )}
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#0c0c0e] via-transparent to-transparent opacity-70"
                        />
                      </div>

                      <div className="flex flex-1 flex-col space-y-3 p-5">
                        <h3 className="text-base font-bold text-slate-100 group-hover:text-indigo-300 transition-colors">
                          {proj.title}
                        </h3>
                        <p className="flex-1 text-xs text-slate-400 leading-relaxed">
                          {proj.description}
                        </p>

                        {proj.technologies && proj.technologies.length > 0 && (
                          <p className="pt-1 text-xs font-mono text-slate-400">
                            {proj.technologies.join(' · ')}
                          </p>
                        )}

                        <div className="flex items-center gap-4 border-t border-white/10 pt-3 text-xs font-mono">
                          <button
                            type="button"
                            onClick={() => setSelectedProject(proj)}
                            className="inline-flex items-center gap-1.5 text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Inspect Demo</span>
                          </button>
                          {safeHref(proj.githubUrl) && (
                            <a
                              href={safeHref(proj.githubUrl)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors"
                            >
                              <FolderGit2 className="h-3.5 w-3.5" />
                              <span>Source</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </motion.div>
            )}

            {activeTab === 'gallery' && (
              <motion.div
                key="gallery"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.02] p-6 backdrop-blur-md sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <ImageIcon className="h-5 w-5 text-teal-400" />
                      <h2 className="text-xl font-bold tracking-tight text-slate-100">
                        Album Gallery
                      </h2>
                      <span className="text-xs font-mono text-teal-400 tabular-nums">
                        · {gallery.length} {gallery.length === 1 ? 'Photo' : 'Photos'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Curated photo collection and engineering snapshots.
                    </p>
                  </div>
                </div>

                {gallery.length === 0 ? (
                  <div className="space-y-3 rounded-2xl border border-dashed border-white/15 bg-[#0c0c0e]/50 px-4 py-16 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-teal-500/20 bg-teal-500/10 text-teal-400">
                      <ImageIcon className="h-6 w-6" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-slate-200">Album Gallery is Empty</h3>
                      <p className="mx-auto max-w-sm text-xs text-slate-400">
                        No photos have been published to the album yet.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                    {gallery.map((photo) => (
                      <div
                        key={photo.id}
                        className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0e]/80 text-left hover:border-teal-500/40 transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxItem(photo)}
                          className="flex flex-1 flex-col text-left cursor-pointer"
                        >
                          <div className="relative aspect-square w-full overflow-hidden bg-neutral-950">
                            <img
                              src={photo.url}
                              alt={photo.title || 'Gallery photo'}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/80 via-black/20 to-transparent p-3 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-teal-300">
                                <Maximize2 className="h-3.5 w-3.5" />
                                <span>View Fullscreen</span>
                              </span>
                            </div>
                          </div>
                          {photo.title && (
                            <div className="space-y-0.5 p-3">
                              <h4 className="truncate text-xs font-semibold text-slate-200">
                                {photo.title}
                              </h4>
                              {photo.caption && (
                                <p className="truncate text-xs text-slate-400">{photo.caption}</p>
                              )}
                            </div>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === 'contact' && (
              <motion.div
                key="contact"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
                className="grid grid-cols-1 gap-8 lg:grid-cols-5"
              >
                <div className="space-y-4 lg:col-span-2">
                  <div className="space-y-1">
                    <h2 className="text-xl font-bold text-slate-100">Get In Touch</h2>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Available for senior engineering roles, architecture consulting, and technical
                      collaborations.
                    </p>
                  </div>

                  <div className="space-y-3 text-xs font-mono">
                    {activePhones[0] && (
                      <div className="flex items-center gap-3 rounded-xl border border-indigo-500/35 bg-indigo-500/10 p-4">
                        <Phone className="h-4 w-4 shrink-0 text-indigo-400" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-indigo-300">
                            {formatContactLabel(activePhones[0].label, 0)}
                          </div>
                          <a
                            href={buildTelHref(activePhones[0].value)}
                            className="mt-0.5 block break-all tabular-nums font-semibold text-white hover:underline"
                          >
                            {activePhones[0].value.trim()}
                          </a>
                        </div>
                      </div>
                    )}

                    {activeEmails[0] && (
                      <div className="flex items-center gap-3 rounded-xl border border-indigo-500/35 bg-indigo-500/10 p-4">
                        <Mail className="h-4 w-4 shrink-0 text-indigo-400" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-indigo-300">
                            {formatContactLabel(activeEmails[0].label, 0)}
                          </div>
                          <a
                            href={`mailto:${activeEmails[0].value.trim()}`}
                            className="mt-0.5 block break-all font-semibold text-white hover:underline"
                          >
                            {activeEmails[0].value.trim()}
                          </a>
                        </div>
                      </div>
                    )}

                    {activePhones.slice(1).map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="flex items-center gap-3 rounded-xl border border-teal-500/20 bg-[#0c0c0e]/60 p-4"
                      >
                        <Phone className="h-4 w-4 shrink-0 text-teal-400" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-teal-400">
                            {formatContactLabel(item.label, idx + 1)}
                          </div>
                          <a
                            href={buildTelHref(item.value)}
                            className="mt-0.5 block break-all tabular-nums text-slate-200 hover:text-white hover:underline"
                          >
                            {item.value.trim()}
                          </a>
                        </div>
                      </div>
                    ))}

                    {activeEmails.slice(1).map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="flex items-center gap-3 rounded-xl border border-teal-500/20 bg-[#0c0c0e]/60 p-4"
                      >
                        <Mail className="h-4 w-4 shrink-0 text-teal-400" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-teal-400">
                            {formatContactLabel(item.label, idx + 1)}
                          </div>
                          <a
                            href={`mailto:${item.value.trim()}`}
                            className="mt-0.5 block break-all text-slate-200 hover:text-white hover:underline"
                          >
                            {item.value.trim()}
                          </a>
                        </div>
                      </div>
                    ))}

                    {whatsappHref && (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 hover:border-emerald-400/60 hover:bg-emerald-500/15 transition-colors"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#25D366] text-white shadow-md shadow-emerald-500/25">
                            <WhatsAppIcon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-emerald-300">
                              WhatsApp
                            </div>
                            <div className="mt-0.5 truncate text-slate-100 group-hover:text-white tabular-nums">
                              Message me directly · {primaryPhoneValue}
                            </div>
                          </div>
                        </div>
                        <ExternalLink className="h-4 w-4 shrink-0 text-emerald-300 group-hover:translate-x-0.5 transition-transform" />
                      </a>
                    )}

                    {activeCustomFields.map((field, idx) => (
                      <div
                        key={field.id || idx}
                        className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0c0c0e]/60 p-4"
                      >
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-400" />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-indigo-300">
                            {field.label}
                          </div>
                          <div className="mt-0.5 break-words text-slate-200">{field.value}</div>
                        </div>
                      </div>
                    ))}

                    {profile.location?.trim() && (
                      <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0c0c0e]/60 p-4">
                        <MapPin className="h-4 w-4 shrink-0 text-indigo-400" />
                        <div>
                          <div className="text-[11px] font-semibold text-slate-400">
                            Base Location
                          </div>
                          <div className="mt-0.5 text-slate-200">{profile.location}</div>
                        </div>
                      </div>
                    )}

                    {(safeHref(profile.socials.linkedin) ||
                      safeHref(profile.socials.github) ||
                      safeHref(profile.socials.twitter) ||
                      safeHref(profile.socials.website)) && (
                      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#0c0c0e]/60 p-4">
                        {safeHref(profile.socials.linkedin) && (
                          <a
                            href={safeHref(profile.socials.linkedin)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-indigo-300 hover:text-indigo-200 hover:underline"
                          >
                            <Linkedin className="h-3.5 w-3.5" />
                            <span>LinkedIn</span>
                          </a>
                        )}
                        {safeHref(profile.socials.github) && (
                          <a
                            href={safeHref(profile.socials.github)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white hover:underline"
                          >
                            <Github className="h-3.5 w-3.5" />
                            <span>GitHub</span>
                          </a>
                        )}
                        {safeHref(profile.socials.twitter) && (
                          <a
                            href={safeHref(profile.socials.twitter)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white hover:underline"
                          >
                            <Twitter className="h-3.5 w-3.5" />
                            <span>Twitter</span>
                          </a>
                        )}
                        {safeHref(profile.socials.website) && (
                          <a
                            href={safeHref(profile.socials.website)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-teal-300 hover:text-teal-200 hover:underline"
                          >
                            <Globe className="h-3.5 w-3.5" />
                            <span>Website</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-3">
                  <form
                    onSubmit={handleContactSubmit}
                    className="space-y-4 rounded-2xl border border-white/10 bg-[#0c0c0e]/70 p-6 backdrop-blur-md"
                  >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="contact-name"
                          className="block text-xs font-mono text-slate-400"
                        >
                          Full Name *
                        </label>
                        <input
                          id="contact-name"
                          type="text"
                          required
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full rounded-xl border border-white/10 bg-[#050506] px-4 py-2.5 text-sm text-slate-200 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="contact-email"
                          className="block text-xs font-mono text-slate-400"
                        >
                          Email Address *
                        </label>
                        <input
                          id="contact-email"
                          type="email"
                          required
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="you@domain.com"
                          className="w-full rounded-xl border border-white/10 bg-[#050506] px-4 py-2.5 text-sm text-slate-200 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="contact-subject"
                        className="block text-xs font-mono text-slate-400"
                      >
                        Subject
                      </label>
                      <input
                        id="contact-subject"
                        type="text"
                        value={contactSubject}
                        onChange={(e) => setContactSubject(e.target.value)}
                        placeholder="Project consultation or interview request"
                        className="w-full rounded-xl border border-white/10 bg-[#050506] px-4 py-2.5 text-sm text-slate-200 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="contact-message"
                        className="block text-xs font-mono text-slate-400"
                      >
                        Message *
                      </label>
                      <textarea
                        id="contact-message"
                        rows={4}
                        required
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        placeholder="Share your role, architecture challenge, or timeline..."
                        className="w-full rounded-xl border border-white/10 bg-[#050506] p-3 text-sm text-slate-200 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>

                    {contactError && (
                      <p className="rounded-lg border border-red-900/40 bg-red-950/30 p-2.5 text-xs text-red-400">
                        {contactError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submittingContact}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/15 hover:from-blue-500 hover:to-indigo-500 transition-all cursor-pointer disabled:opacity-60"
                    >
                      <Send className="h-4 w-4" />
                      <span>{submittingContact ? 'Sending...' : 'Send Submission'}</span>
                    </button>

                    {(whatsappHref || primaryEmailValue) && (
                      <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                        {whatsappHref && (
                          <a
                            href={buildWhatsAppHref(
                              primaryPhoneValue,
                              profile.name,
                              contactMessage.trim()
                                ? `Hi ${profile.name}, I'm ${contactName.trim() || 'reaching out'} (${contactEmail.trim() || 'via portfolio'}).\nSubject: ${contactSubject.trim() || 'Opportunity'}\n\n${contactMessage.trim()}`
                                : undefined
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                          >
                            <WhatsAppIcon className="h-4 w-4" />
                            <span>Send via WhatsApp</span>
                          </a>
                        )}
                        {primaryEmailValue && (
                          <a
                            href={`mailto:${primaryEmailValue}?subject=${encodeURIComponent(
                              contactSubject.trim() || 'Portfolio Inquiry'
                            )}&body=${encodeURIComponent(
                              contactMessage.trim()
                                ? `From: ${contactName.trim()} (${contactEmail.trim()})\n\n${contactMessage.trim()}`
                                : `Hi ${profile.name},`
                            )}`}
                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors"
                          >
                            <Mail className="h-4 w-4 text-indigo-400" />
                            <span>Send Direct Email</span>
                          </a>
                        )}
                      </div>
                    )}
                  </form>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Footer */}
        <footer className="flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 pb-4 text-xs font-mono text-slate-400 sm:flex-row">
          <p>
            &copy; {new Date().getFullYear()} {profile.name}. All rights reserved.
          </p>

          <div className="flex items-center gap-4">
            {safeHref(profile.socials.github) && (
              <a
                href={safeHref(profile.socials.github)}
                target="_blank"
                rel="noreferrer"
                aria-label="GitHub"
                className="hover:text-slate-300 transition-colors"
              >
                <Github className="h-4 w-4" />
              </a>
            )}
            {safeHref(profile.socials.linkedin) && (
              <a
                href={safeHref(profile.socials.linkedin)}
                target="_blank"
                rel="noreferrer"
                aria-label="LinkedIn"
                className="hover:text-slate-300 transition-colors"
              >
                <Linkedin className="h-4 w-4" />
              </a>
            )}
            {safeHref(profile.socials.twitter) && (
              <a
                href={safeHref(profile.socials.twitter)}
                target="_blank"
                rel="noreferrer"
                aria-label="Twitter"
                className="hover:text-slate-300 transition-colors"
              >
                <Twitter className="h-4 w-4" />
              </a>
            )}
            {safeHref(profile.socials.website) && (
              <a
                href={safeHref(profile.socials.website)}
                target="_blank"
                rel="noreferrer"
                aria-label="Website"
                className="hover:text-slate-300 transition-colors"
              >
                <Globe className="h-4 w-4" />
              </a>
            )}
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Message on WhatsApp"
                title="Message directly on WhatsApp"
                className="text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                <WhatsAppIcon className="h-4 w-4" />
              </a>
            )}
            <span aria-hidden="true" className="h-3 w-px bg-white/15" />
            <button
              type="button"
              onClick={onNavigateToAdmin}
              title="Administrative Control Center (Passcode Protected)"
              className="inline-flex items-center gap-1.5 text-slate-400 hover:text-teal-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5 text-indigo-400" />
              <span>Admin Console</span>
            </button>
          </div>
        </footer>
      </div>

      {/* Share Modal */}
      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        profileName={profile.name}
        profileTitle={profile.title}
      />

      {/* Project Detail Preview Modal */}
      <AnimatePresence>
        {selectedProject && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0e] shadow-2xl"
            >
              {selectedProject.imageUrl && (
                <div className="relative h-64 w-full bg-[#050506]">
                  <img
                    src={selectedProject.imageUrl}
                    alt={selectedProject.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedProject(null)}
                    aria-label="Close project preview"
                    className="absolute top-3 right-3 rounded-full bg-black/70 p-2 text-white hover:bg-black transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              <div className="space-y-4 p-6">
                <div className="flex items-start justify-between gap-4">
                  <h3 id="project-modal-title" className="text-xl font-bold text-slate-100">
                    {selectedProject.title}
                  </h3>
                  {!selectedProject.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setSelectedProject(null)}
                      aria-label="Close project preview"
                      className="rounded-lg p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {selectedProject.description}
                </p>
                {selectedProject.technologies.length > 0 && (
                  <p className="text-xs font-mono text-indigo-300">
                    Stack: {selectedProject.technologies.join(' · ')}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 pt-4">
                  {safeHref(selectedProject.liveUrl) && (
                    <a
                      href={safeHref(selectedProject.liveUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-teal-500/30 bg-teal-500/10 px-4 py-2 text-xs font-semibold text-teal-300 hover:bg-teal-500/20 transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open Live Demo</span>
                    </a>
                  )}
                  {safeHref(selectedProject.githubUrl) && (
                    <a
                      href={safeHref(selectedProject.githubUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors"
                    >
                      <Github className="h-3.5 w-3.5" />
                      <span>View Repository</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedProject(null)}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors cursor-pointer"
                  >
                    Close Preview
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Gallery Lightbox Modal */}
      <AnimatePresence>
        {lightboxItem && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-xl"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="relative flex max-h-[90vh] w-full max-w-4xl flex-col items-center justify-center"
            >
              <div className="mb-3 flex items-center gap-2 self-end">
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  aria-label="Close fullscreen image"
                  className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <img
                src={lightboxItem.url}
                alt={lightboxItem.title || 'Photo detail'}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] max-w-full rounded-xl border border-white/10 object-contain shadow-2xl"
              />
              {lightboxItem.title && (
                <div className="mt-3 text-center space-y-1">
                  <h3 className="text-sm font-mono font-bold text-slate-100">
                    {lightboxItem.title}
                  </h3>
                  {lightboxItem.caption && (
                    <p className="text-xs text-slate-400">{lightboxItem.caption}</p>
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Contact Confirmation Modal */}
      <AnimatePresence>
        {contactSentModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#0c0c0e] p-6 text-center shadow-2xl"
            >
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-100">Submission Received</h3>
                <p className="text-sm text-slate-400">
                  Your message has been saved to {profile.name}&apos;s inbox. You can also send it
                  directly to her WhatsApp or Email now for an immediate reply.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
                {whatsappHref && (
                  <a
                    href={buildWhatsAppHref(
                      primaryPhoneValue,
                      profile.name,
                      lastInquiry
                        ? `Hi ${profile.name}, I'm ${lastInquiry.name} (${lastInquiry.email}).\nSubject: ${lastInquiry.subject}\n\n${lastInquiry.message}`
                        : undefined
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-xs font-semibold text-white hover:brightness-110 transition-all"
                  >
                    <WhatsAppIcon className="h-4 w-4" />
                    <span>Send on WhatsApp</span>
                  </a>
                )}
                {primaryEmailValue && (
                  <a
                    href={`mailto:${primaryEmailValue}?subject=${encodeURIComponent(
                      lastInquiry?.subject || 'Portfolio Inquiry'
                    )}&body=${encodeURIComponent(
                      lastInquiry
                        ? `From: ${lastInquiry.name} (${lastInquiry.email})\n\n${lastInquiry.message}`
                        : ''
                    )}`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-all"
                  >
                    <Mail className="h-4 w-4 text-indigo-400" />
                    <span>Email Direct</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setContactSentModal(false)}
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-indigo-500 transition-all cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Floating Bottom-Left WhatsApp Button */}
      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Message me on WhatsApp"
          title="Message on WhatsApp"
          className="group fixed bottom-3 left-3 z-40 inline-flex items-center gap-2.5 rounded-2xl border border-emerald-400/40 bg-[#080f0c]/90 px-3 py-2.5 text-xs font-semibold text-white shadow-[0_14px_38px_rgba(37,211,102,0.28)] backdrop-blur-xl transition-all hover:scale-[1.03] hover:border-emerald-300/70 hover:bg-[#0d1a14] sm:bottom-5 sm:left-5 sm:px-3.5 print:hidden"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#25D366] text-white shadow-[0_0_16px_rgba(37,211,102,0.55)] transition-transform group-hover:scale-105">
            <WhatsAppIcon className="h-4 w-4" />
          </span>
          <span className="hidden sm:inline pr-0.5 text-xs font-bold text-slate-100">
            WhatsApp
          </span>
        </a>
      )}
    </div>
  );
}
