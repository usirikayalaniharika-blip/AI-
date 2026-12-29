import type { DemoSampleResumeDocument } from '../../shared/types.ts';
import { FileText } from 'lucide-react';

interface DemoSampleResumeCardProps {
  document: DemoSampleResumeDocument;
}

export function DemoSampleResumeCard({ document }: DemoSampleResumeCardProps) {
  return (
    <section
      aria-label="Resume document preview"
      className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#6D5AE6]/10 dark:bg-[#6D5AE6]/20 text-[#6D5AE6] dark:text-[#C4BAFF] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-semibold text-[#172554] dark:text-white">
                {document.full_name}
              </h3>
            </div>
            <p className="text-sm font-medium text-[#334155] dark:text-slate-300">
              {document.headline}
            </p>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {document.contact_line}
            </p>
          </div>
        </div>
      </div>

      <p className="text-xs sm:text-sm text-[#334155] dark:text-slate-300 leading-relaxed">
        {document.summary}
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Education */}
        <div className="space-y-3">
          <h4 className="font-display text-sm font-semibold text-[#172554] dark:text-white uppercase tracking-wide">
            Education
          </h4>
          {document.education.map((edu) => (
            <div key={edu.institution} className="space-y-1.5 text-xs sm:text-sm">
              <p className="font-semibold text-[#172554] dark:text-white">{edu.degree}</p>
              <p className="text-[#334155] dark:text-slate-300">
                {edu.institution} · {edu.timeframe}
              </p>
              <ul className="list-disc list-inside space-y-1 text-xs text-[#475569] dark:text-slate-400">
                {edu.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Technical Skills */}
        <div className="space-y-3">
          <h4 className="font-display text-sm font-semibold text-[#172554] dark:text-white uppercase tracking-wide">
            Technical Skills
          </h4>
          <dl className="space-y-2 text-xs sm:text-sm">
            {document.technical_skills.map((group) => (
              <div key={group.group} className="flex flex-col sm:flex-row sm:gap-2">
                <dt className="font-semibold text-[#172554] dark:text-slate-200 shrink-0 sm:w-36">
                  {group.group}:
                </dt>
                <dd className="text-[#334155] dark:text-slate-300">{group.items.join(', ')}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Projects */}
      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        <h4 className="font-display text-sm font-semibold text-[#172554] dark:text-white uppercase tracking-wide">
          Projects
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {document.projects.map((project) => (
            <div
              key={project.title}
              className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/50 space-y-2"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#172554] dark:text-white">
                  {project.title}
                </p>
                <p className="text-xs font-mono text-[#6D5AE6] dark:text-[#C4BAFF]">
                  {project.stack} · {project.timeframe}
                </p>
              </div>
              <ul className="list-disc list-inside space-y-1 text-xs text-[#334155] dark:text-slate-300 leading-relaxed">
                {project.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Experience & Certifications */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-100 dark:border-slate-800">
        <div className="space-y-3">
          <h4 className="font-display text-sm font-semibold text-[#172554] dark:text-white uppercase tracking-wide">
            Experience
          </h4>
          {document.experience.map((exp) => (
            <div key={exp.role} className="space-y-1.5">
              <p className="text-sm font-semibold text-[#172554] dark:text-white">{exp.role}</p>
              <p className="text-xs text-[#334155] dark:text-slate-400">
                {exp.organization} · {exp.timeframe}
              </p>
              <ul className="list-disc list-inside space-y-1 text-xs text-[#334155] dark:text-slate-300 leading-relaxed">
                {exp.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="space-y-3">
          <h4 className="font-display text-sm font-semibold text-[#172554] dark:text-white uppercase tracking-wide">
            Certifications
          </h4>
          <ul className="list-disc list-inside space-y-1.5 text-xs sm:text-sm text-[#334155] dark:text-slate-300">
            {document.certifications.map((cert) => (
              <li key={cert}>{cert}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
