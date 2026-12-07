import type { PortfolioData } from '../types/portfolio';
import {
  formatContactLabel,
  getNormalizedCustomFields,
  getNormalizedEmails,
  getNormalizedPhones,
} from '../utils/contacts';

interface PrintResumeProps {
  data: PortfolioData;
}

export default function PrintResume({ data }: PrintResumeProps) {
  const { profile, experience, projects, skills, education } = data;
  const emails = getNormalizedEmails(profile).filter((e) => e.value.trim() !== '');
  const phones = getNormalizedPhones(profile).filter((p) => p.value.trim() !== '');
  const customFields = getNormalizedCustomFields(profile).filter(
    (f) => f.label.trim() !== '' && f.value.trim() !== ''
  );
  const socialLinks = [
    profile.socials?.linkedin,
    profile.socials?.github,
    profile.socials?.website,
    profile.socials?.twitter,
  ]
    .map((u) => (u || '').trim())
    .filter(Boolean);

  return (
    <div className="hidden print:block bg-white text-slate-900 p-6 font-sans text-sm leading-relaxed">
      <header className="border-b border-slate-300 pb-4 mb-5">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{profile.name}</h1>
        <p className="text-sm font-semibold text-indigo-700 mt-0.5">{profile.title}</p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 font-mono">
          {profile.location?.trim() && <span>{profile.location.trim()}</span>}
          {emails.map((item, idx) => (
            <span key={item.id || idx}>
              · {formatContactLabel(item.label, idx)}: {item.value.trim()}
            </span>
          ))}
          {phones.map((item, idx) => (
            <span key={item.id || idx}>
              · {formatContactLabel(item.label, idx)}: {item.value.trim()}
            </span>
          ))}
          {customFields.map((field, idx) => (
            <span key={field.id || idx}>
              · {field.label.trim()}: {field.value.trim()}
            </span>
          ))}
          {socialLinks.map((url) => (
            <span key={url}>· {url}</span>
          ))}
        </div>
      </header>

      {profile.bio?.trim() && (
        <section className="mb-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1 mb-2">
            Executive Summary
          </h2>
          <p className="whitespace-pre-line text-xs text-slate-700">{profile.bio}</p>
        </section>
      )}

      {experience.length > 0 && (
        <section className="mb-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1 mb-2">
            Experience
          </h2>
          <div className="space-y-3">
            {experience.map((exp) => (
              <div key={exp.id}>
                <div className="flex justify-between items-baseline">
                  <h3 className="font-bold text-slate-900">
                    {exp.role} — {exp.company}
                  </h3>
                  <span className="text-xs font-mono text-slate-600">{exp.duration}</span>
                </div>
                <p className="text-xs text-slate-700 mt-1">{exp.description}</p>
                {exp.skills.length > 0 && (
                  <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                    Stack: {exp.skills.join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {projects.length > 0 && (
        <section className="mb-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1 mb-2">
            Selected Projects
          </h2>
          <div className="space-y-2.5">
            {projects.map((proj) => (
              <div key={proj.id}>
                <h3 className="font-bold text-slate-900">{proj.title}</h3>
                <p className="text-xs text-slate-700">{proj.description}</p>
                {proj.technologies.length > 0 && (
                  <p className="text-[11px] font-mono text-slate-500">
                    {proj.technologies.join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {skills.length > 0 && (
        <section className="mb-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1 mb-2">
            Technical Skills
          </h2>
          <p className="text-xs text-slate-700">
            {skills.map((s) => `${s.name} (${s.level}%)`).join(' · ')}
          </p>
        </section>
      )}

      {education.length > 0 && (
        <section>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1 mb-2">
            Education
          </h2>
          <div className="space-y-2">
            {education.map((edu) => (
              <div key={edu.id}>
                <div className="flex justify-between items-baseline">
                  <h3 className="font-bold text-slate-900">{edu.degree}</h3>
                  <span className="text-xs font-mono text-slate-600">{edu.duration}</span>
                </div>
                <p className="text-xs text-slate-700">{edu.institution}</p>
                {edu.description && (
                  <p className="text-xs text-slate-600 mt-0.5">{edu.description}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
