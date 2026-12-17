import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, ApiError } from "../api/client";
import type { Qualification } from "../api/types";
import { ApplicationPass } from "../components/ApplicationPass";
import { Journey, stepsForStatus } from "../components/Journey";
import { Alert, FieldError, Spinner } from "../components/ui";
import { QUALIFICATION_LABELS, formatBytes } from "../lib/labels";

const MAX_MB = 5;

// Client-side checks give quick feedback. The server repeats every check.
export const applySchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Enter your full name.")
    .max(100, "Name is too long.")
    .regex(/^[A-Za-z][A-Za-z .'-]+$/, "Use letters, spaces, dots, apostrophes or hyphens."),
  email: z.string().trim().email("Enter a valid email address."),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s\-()]/g, ""))
    .pipe(z.string().regex(/^\+?[0-9]{10,15}$/, "Enter 10–15 digits, optionally starting with +.")),
  qualification: z.enum(["high_school", "diploma", "bachelors", "masters", "doctorate", "other"], {
    message: "Select your highest qualification.",
  }),
  skills: z
    .string()
    .trim()
    .min(1, "Add at least one skill.")
    .refine((v) => v.split(",").filter((s) => s.trim()).length <= 20, "Up to 20 skills."),
  experience_years: z.coerce
    .number({ message: "Enter a number, e.g. 2 or 1.5." })
    .min(0, "Cannot be negative.")
    .max(60, "Enter 60 or less."),
  experience_summary: z.string().max(2000, "Keep it under 2000 characters.").optional(),
  resume: z
    .custom<FileList>()
    .refine((f) => f instanceof FileList && f.length === 1, "Attach your resume as a PDF.")
    .refine((f) => !(f instanceof FileList) || !f[0] || f[0].name.toLowerCase().endsWith(".pdf"), "Only PDF files are accepted.")
    .refine((f) => !(f instanceof FileList) || !f[0] || f[0].size <= MAX_MB * 1024 * 1024, `File must be ${MAX_MB} MB or smaller.`),
});

type FormIn = z.input<typeof applySchema>;
type FormOut = z.output<typeof applySchema>;

interface Submitted {
  reference_id: string;
  submitted_at: string;
  message: string;
  name: string;
  email: string;
}

function Section({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-5 border-t border-line pt-6 first:border-t-0 first:pt-0 sm:grid-cols-2">
      <legend className="sr-only">{title}</legend>
      <div className="sm:col-span-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-ink/55">{hint}</p>
      </div>
      {children}
    </fieldset>
  );
}

export default function ApplyPage() {
  const [done, setDone] = useState<Submitted | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormIn, unknown, FormOut>({ resolver: zodResolver(applySchema) });

  const skills = (watch("skills") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const file = (watch("resume") as FileList | undefined)?.[0];

  const onSubmit = async (values: FormOut) => {
    setServerError(null);
    const fd = new FormData();
    fd.append("full_name", values.full_name);
    fd.append("email", values.email);
    fd.append("phone", values.phone);
    fd.append("qualification", values.qualification);
    fd.append("skills", values.skills);
    fd.append("experience_years", String(values.experience_years));
    if (values.experience_summary) fd.append("experience_summary", values.experience_summary);
    fd.append("resume", values.resume[0]);
    try {
      const r = await api.post<Omit<Submitted, "name" | "email">>("/applications", fd);
      setDone({ ...r.data, name: values.full_name, email: values.email });
      reset();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      const err = e as ApiError;
      Object.entries(err.fieldErrors ?? {}).forEach(([field, message]) =>
        setError(field as keyof FormIn, { type: "server", message }),
      );
      setServerError(err.message);
    }
  };

  if (done) {
    return (
      <ApplicationPass
        referenceId={done.reference_id}
        name={done.name}
        email={done.email}
        submittedAt={done.submitted_at}
        onAnother={() => setDone(null)}
      />
    );
  }

  const cls = (f: keyof FormIn) => `input ${errors[f] ? "input-error" : ""}`;

  return (
    <div className="grid gap-6 pt-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
      {/* Intro panel */}
      <aside className="relative overflow-hidden rounded-[28px] bg-pine-900 p-7 text-white sm:p-9 lg:sticky lg:top-6 lg:self-start">
        <svg className="pointer-events-none absolute -right-16 -bottom-20 h-72 w-72 text-pine-800" viewBox="0 0 200 200" fill="none" aria-hidden>
          <path d="M10 170c45 0 50-130 105-130 32 0 46 22 55 45" stroke="currentColor" strokeWidth="26" strokeLinecap="round" />
        </svg>
        <div className="relative">
          <h1 className="text-[34px] font-bold leading-[1.08] text-white sm:text-[44px]">
            Apply once. Follow every step.
          </h1>
          <p className="mt-4 max-w-sm text-white/70">
            Tell us about yourself and attach your resume. You'll get a reference ID to track your application until there's a decision.
          </p>
          <div className="mt-9">
            <Journey steps={stepsForStatus(null)} />
          </div>
          <p className="mt-9 text-sm text-white/50">Takes about five minutes. PDF resume, up to {MAX_MB} MB.</p>
        </div>
      </aside>

      {/* Form */}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="card space-y-6 p-6 sm:p-9">
        {serverError && <Alert>{serverError}</Alert>}

        <Section title="About you" hint="How the hiring team will contact you.">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="full_name">Full name</label>
            <input id="full_name" className={cls("full_name")} autoComplete="name" aria-invalid={!!errors.full_name} {...register("full_name")} />
            <FieldError message={errors.full_name?.message} />
          </div>
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" className={cls("email")} autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
            <FieldError message={errors.email?.message} />
          </div>
          <div>
            <label className="label" htmlFor="phone">Phone</label>
            <input id="phone" type="tel" className={cls("phone")} placeholder="+91 98765 43210" autoComplete="tel" aria-invalid={!!errors.phone} {...register("phone")} />
            <FieldError message={errors.phone?.message} />
          </div>
        </Section>

        <Section title="Your experience" hint="Your highest qualification and the skills you use most.">
          <div>
            <label className="label" htmlFor="qualification">Highest qualification</label>
            <select id="qualification" className={cls("qualification")} defaultValue="" aria-invalid={!!errors.qualification} {...register("qualification")}>
              <option value="" disabled>Choose one</option>
              {(Object.keys(QUALIFICATION_LABELS) as Qualification[]).map((q) => (
                <option key={q} value={q}>{QUALIFICATION_LABELS[q]}</option>
              ))}
            </select>
            <FieldError message={errors.qualification?.message} />
          </div>
          <div>
            <label className="label" htmlFor="experience_years">Years of experience</label>
            <input id="experience_years" type="number" step="0.5" min="0" max="60" inputMode="decimal" placeholder="0 if you're a fresher" className={cls("experience_years")} aria-invalid={!!errors.experience_years} {...register("experience_years")} />
            <FieldError message={errors.experience_years?.message} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="skills">Skills</label>
            <input id="skills" className={cls("skills")} placeholder="Python, React, SQL" aria-describedby="skills-hint" aria-invalid={!!errors.skills} {...register("skills")} />
            {skills.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Skills you entered">
                {skills.slice(0, 20).map((s, i) => (
                  <span key={`${s}-${i}`} className="rounded-full bg-pine-50 px-2.5 py-0.5 text-[13px] font-medium text-pine-800">{s}</span>
                ))}
              </div>
            ) : (
              <p id="skills-hint" className="mt-1.5 text-[13px] text-ink/50">Separate skills with commas.</p>
            )}
            <FieldError message={errors.skills?.message} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="experience_summary">
              Experience summary <span className="font-normal text-ink/45">(optional)</span>
            </label>
            <textarea id="experience_summary" rows={4} className={cls("experience_summary")} placeholder="A few lines about recent work or projects." {...register("experience_summary")} />
            <FieldError message={errors.experience_summary?.message} />
          </div>
        </Section>

        <Section title="Resume" hint={`PDF only, up to ${MAX_MB} MB. Only authorised HR staff can open it.`}>
          <div className="sm:col-span-2">
            <label
              htmlFor="resume"
              className={`group flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed p-5 transition-colors focus-within:border-pine-600 hover:border-pine-500 hover:bg-pine-50 ${
                errors.resume ? "border-brick-600/60 bg-brick-50/40" : file ? "border-pine-500 bg-pine-50" : "border-line"
              }`}
            >
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${file ? "bg-pine-900 text-marigold-400" : "bg-mist text-pine-700"}`}>
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {file ? <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 14l2 2 4-4" /> : <path d="M12 16V4m0 0-4 4m4-4 4 4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />}
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{file ? file.name : "Choose your resume"}</span>
                <span className="block text-sm text-ink/55">{file ? `${formatBytes(file.size)}. Click to replace.` : "Click to browse your files"}</span>
              </span>
              <input id="resume" type="file" accept="application/pdf,.pdf" className="sr-only" {...register("resume")} />
            </label>
            <FieldError message={errors.resume?.message as string | undefined} />
          </div>
        </Section>

        <div className="flex flex-col-reverse gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-ink/50">This is a demo system. Use made-up details.</p>
          <button type="submit" className="btn-primary px-7 py-3 text-[15px]" disabled={isSubmitting}>
            {isSubmitting && <Spinner className="h-4 w-4" />}
            {isSubmitting ? "Submitting…" : "Submit application"}
          </button>
        </div>
      </form>
    </div>
  );
}
