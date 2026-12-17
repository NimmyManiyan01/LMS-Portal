import logo from "../../assets/Logo.png"
import { Footer16 } from "../common/Footer16"

type PolicySection = {
  title: string
  paragraphs?: string[]
  items?: string[]
}

interface PolicyPageProps {
  eyebrow: string
  title: string
  summary: string
  sections: PolicySection[]
  onBack: () => void
  backLabel?: string
}

export function PolicyPage({
  eyebrow,
  title,
  summary,
  sections,
  onBack,
  backLabel = "Back to registration",
}: PolicyPageProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="cinematic-navbar sticky top-0 z-10 bg-surface/90 backdrop-blur-xl">
        <div className="relative flex h-16 w-full items-center justify-between gap-4 px-margin">
          <button
            type="button"
            onClick={onBack}
            className="flex cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left sm:gap-3"
            aria-label={backLabel}
          >
            <img src={logo} alt="Kaizentrix Global Solutions" className="h-9 w-24 object-contain" />
            <span className="hidden font-headline-sm text-headline-sm font-bold tracking-tight text-primary sm:inline">Kaizentrix Global Solutions</span>
          </button>
          <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-space-lg xl:flex">
            <a href="https://www.kaizentrixglobal.com/" className="font-label-lg text-label-lg text-on-surface-variant">About Us</a>
            <a href="/#contact" className="font-label-lg text-label-lg text-on-surface-variant">Contact Us</a>
          </nav>
          <button
            type="button"
            onClick={onBack}
            className="h-9 cursor-pointer rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
          >
            {backLabel}
          </button>
        </div>
      </header>

      <main className="mx-auto w-[calc(100%-32px)] max-w-5xl py-10 sm:py-14">
        <section className="mb-6 overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-violet-50 px-6 py-5 shadow-sm sm:px-8 sm:py-6">
          <span className="text-xs font-extrabold tracking-[0.18em] text-blue-600">{eyebrow}</span>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{title}</h1>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600 sm:text-base">{summary}</p>
          <p className="mt-3 text-xs font-semibold text-slate-500">Effective date: 28 October 2026</p>
        </section>

        <div className={title === "Placement Policy" ? "grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]" : ""}>
        {title === "Placement Policy" && (
          <nav aria-label="Placement policy contents" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-20">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">On this page</h2>
            <ol className="space-y-1">
              {sections.map((section, index) => (
                <li key={section.title}>
                  <a href={`#policy-section-${index + 1}`} className="block rounded-lg px-2 py-1.5 text-sm leading-5 text-slate-700 transition-colors hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600">
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          <div className="space-y-7">
            {sections.map((section, index) => (
              <section key={section.title} id={title === "Placement Policy" ? `policy-section-${index + 1}` : undefined} className="scroll-mt-20">
                <div className="mb-3 flex items-start gap-3">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-blue-50 text-xs font-extrabold text-blue-700">
                    {index + 1}
                  </span>
                  <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">{section.title}</h2>
                </div>
                <div className="ml-10 space-y-3 text-sm leading-7 text-slate-600">
                  {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                  {section.items && (
                    <ul className="list-disc space-y-2 pl-5 marker:text-blue-500">
                      {section.items.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  )}
                </div>
              </section>
            ))}
          </div>

        </article>
        </div>
      </main>
      <Footer16 />
    </div>
  )
}

export const privacySections: PolicySection[] = [
  {
    title: "Information we collect",
    paragraphs: ["We collect information needed to create, secure, and operate your examination account."],
    items: [
      "Identity and contact details, including your name, email address, phone number, college, branch, pass-out year, and assigned Student ID.",
      "Account and verification records, including authentication events (email OTP verification) and security logs.",
      "Examination records, including eligibility, active attempts, answers, submission times, scores, and published results.",
      "Camera and microphone signals: When participating in proctored or monitored examinations, the application requests camera and microphone access to verify candidate presence and support assessment integrity.",
      "Technical and integrity telemetry: Device information, browser/client type, IP address, session status, fullscreen state, focus loss, and window visibility events during examinations.",
    ],
  },
  {
    title: "Email authentication & account security",
    paragraphs: ["KGS Exam Portal uses secure passwordless email OTP (One-Time Password) authentication. We verify your registered email address by sending a secure 6-digit verification code to ensure authorized access to candidate accounts and examination sessions."],
  },
  {
    title: "Camera & microphone usage during examinations",
    paragraphs: ["Certain examinations require camera and microphone permissions to maintain academic integrity:"],
    items: [
      "Camera access is used for candidate identity verification, presence detection, and proctoring during active examination sessions.",
      "Microphone access is used to monitor ambient audio integrity and prevent prohibited communication during assessments.",
      "Permissions are requested only when required by a specific proctored exam, and you are notified before the session begins. You can manage system permissions in your device or browser settings.",
    ],
  },
  {
    title: "How we use information",
    items: [
      "Create and administer your student account and verify your identity via email OTP.",
      "Determine examination eligibility, deliver assessments, save responses, and publish results.",
      "Protect candidates, institutions, and the platform from misuse, fraud, and examination-integrity violations.",
      "Provide support, operational notices, security alerts, and essential examination communications.",
      "Maintain auditable records and improve platform reliability and accessibility.",
    ],
  },
  {
    title: "Data storage, sharing and disclosure",
    paragraphs: [
      "All candidate data and examination records are stored securely on cloud infrastructure (Azure) with encryption in transit and strict access controls.",
      "Information is shared only with the administering educational institution or organization conducting your examination, authorized KGS administrative personnel, and essential cloud service providers (such as secure hosting and email delivery services).",
      "We do not sell, rent, or trade student personal information to third parties.",
      "We may disclose information if required by law, legal process, or to protect the safety, rights, and security of candidates and the institution.",
    ],
  },
  {
    title: "Data retention and deletion",
    paragraphs: [
      "Candidate account data, examination attempts, responses, and monitoring telemetry are retained as long as necessary for academic administration, institutional compliance, grade verification, audit logging, and legal obligations.",
      "When records are no longer required, they are securely deleted or de-identified in accordance with institutional policies and applicable data protection standards. Candidates may request account deletion or data review by contacting their administering institution or KGS support.",
    ],
  },
  {
    title: "Your choices and rights",
    items: [
      "Request access to or correction of inaccurate account and profile information.",
      "Inquire about data retention, institutional access, or deletion rights.",
      "Manage camera and microphone permissions via device settings (note that revoking required permissions for proctored exams may impact exam eligibility).",
      "Contact your administering educational institution for academic records, scoring disputes, or eligibility inquiries.",
    ],
  },
  {
    title: "Contact information",
    paragraphs: [
      "If you have any questions, privacy inquiries, or requests regarding this Privacy Policy or your candidate data, please contact us at:",
      "Email: exams@kgs.edu",
      "Organization: KGS Exam Portal / KGS",
    ],
  },
]

export const monitoringSections: PolicySection[] = [
  {
    title: "Purpose of examination monitoring",
    paragraphs: ["Monitoring helps verify candidate identity, protect examination integrity, detect prohibited activity, support incident review, and provide defensible audit records to authorized administrators."],
  },
  {
    title: "Signals that may be collected",
    items: [
      "Camera access and related visual presence signals when the examination requires a camera.",
      "Microphone access and audio-availability signals when the examination requires a microphone.",
      "Fullscreen state, tab or window changes, focus loss, page visibility, and attempts to leave the examination interface.",
      "Device, browser, network, session, authentication, and timing information necessary to operate and secure the assessment.",
      "Examination events such as start, resume, answer changes, warnings, disconnections, and submission.",
    ],
  },
  {
    title: "Candidate responsibilities",
    items: [
      "Use your own account and complete all identity or system checks honestly.",
      "Remain visible and present when camera monitoring is required.",
      "Keep required permissions enabled and remain in fullscreen mode unless instructed otherwise.",
      "Do not use unauthorized devices, applications, communication tools, materials, or assistance.",
      "Report genuine technical problems promptly and follow administrator instructions.",
    ],
  },
  {
    title: "Warnings and integrity review",
    paragraphs: [
      "The platform may display warnings when configured thresholds are reached. A signal or warning does not by itself prove misconduct. Authorized reviewers may consider the event history, technical context, institutional rules, and other available evidence.",
      "Depending on institutional policy, confirmed violations may result in review, invalidation, disciplinary action, or another outcome determined by the administering institution.",
    ],
  },
  {
    title: "Access, retention, and safeguards",
    paragraphs: ["Monitoring records are restricted to authorized personnel and service providers with an operational need. They are retained according to institutional, audit, security, dispute, and legal requirements, then deleted or de-identified when no longer required."],
  },
  {
    title: "Technical issues and accommodations",
    paragraphs: ["If you cannot meet a monitoring requirement because of accessibility needs, device limitations, connectivity, or another legitimate constraint, contact the administering institution before the examination. Alternative arrangements are subject to institutional approval."],
  },
]

export const placementPolicySections: PolicySection[] = [
  {
    title: "Placement support",
    paragraphs: ["KGS supports eligible learners with structured preparation, employer connections, application guidance, and interview readiness activities. Placement support is designed to improve opportunity access and does not guarantee a job offer."],
  },
  {
    title: "Eligibility",
    items: [
      "Maintain an accurate and complete student profile, including academic and contact details.",
      "Complete the required learning, assessment, attendance, and profile-verification requirements for a drive.",
      "Meet the role-specific academic, technical, location, experience, and availability criteria published with each opportunity.",
      "Keep your resume, portfolio, and contact details current throughout the placement process.",
    ],
  },
  {
    title: "Applications and selection",
    paragraphs: ["Students are responsible for reviewing each opportunity and applying only when they meet the stated requirements. Employers control their own screening, interview, selection, compensation, and joining decisions. KGS may coordinate communication and scheduling but does not control an employer’s final decision."],
  },
  {
    title: "Student responsibilities",
    items: [
      "Provide truthful information and submit only your own work and credentials.",
      "Attend scheduled assessments, interviews, and preparation sessions on time.",
      "Communicate promptly about cancellations, conflicts, or changes in availability.",
      "Follow employer, institution, and KGS conduct, confidentiality, and examination-integrity requirements.",
      "Treat recruiters, mentors, staff, and other candidates respectfully.",
    ],
  },
  {
    title: "Offers and outcomes",
    paragraphs: ["Any offer, compensation, joining date, role, location, and employment terms are determined by the hiring organization and must be reviewed directly by the student. Students should confirm offer details with the employer before accepting."],
  },
  {
    title: "Questions and support",
    paragraphs: ["For questions about a specific drive, eligibility decision, or application status, use the contact channel provided in the opportunity details or contact the KGS placement team."],
  },
]
