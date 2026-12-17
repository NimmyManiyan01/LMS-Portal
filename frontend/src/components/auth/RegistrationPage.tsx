import { useState } from "react"
import { API_BASE_URL, getCsrfHeaders } from "../../api"
import logo from "../../assets/Logo.png"

interface Props {
  onBackToLogin: () => void
  onRegistered: (email: string) => void
}
type Form = {
  fullName: string
  email: string
  phone: string
  college: string
  branch: string
  passOutYear: string
  privacyAccepted: boolean
  monitoringAccepted: boolean
}
type Errors = Partial<Record<keyof Form, string>>

export function RegistrationPage({ onBackToLogin, onRegistered }: Props) {
  const [form, setForm] = useState<Form>({
    fullName: "",
    email: "",
    phone: "",
    college: "",
    branch: "",
    passOutYear: "",
    privacyAccepted: false,
    monitoringAccepted: false,
  })
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const update = (key: keyof Form, value: string | boolean) =>
    setForm((previous) => ({ ...previous, [key]: value }))

  const validate = () => {
    const next: Errors = {}
    const year = Number(form.passOutYear)
    const current = new Date().getFullYear()
    if (form.fullName.trim().length < 2 || form.fullName.trim().length > 100)
      next.fullName = "Enter a name between 2 and 100 characters."
    if (
      !/^[\w.!#$%&'*+/=?^`{|}~-]+@[\w-]+(?:\.[\w-]+)+$/.test(form.email.trim())
    )
      next.email = "Enter a valid email address."
    if (!/^[6-9]\d{9}$/.test(form.phone.trim()))
      next.phone = "Enter a valid 10-digit Indian mobile number."
    if (form.college.trim().length < 2 || form.college.trim().length > 150)
      next.college = "Enter a college name between 2 and 150 characters."
    if (form.branch.trim().length < 2 || form.branch.trim().length > 100)
      next.branch = "Enter a branch between 2 and 100 characters."
    if (!form.passOutYear || !Number.isInteger(year) || year < current - 10 || year > current + 10)
      next.passOutYear = "Select a valid pass-out year."
    if (!form.privacyAccepted)
      next.privacyAccepted = "Privacy acknowledgement is required."
    if (!form.monitoringAccepted)
      next.monitoringAccepted = "Monitoring acknowledgement is required."
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setServerError("")
    if (!validate() || submitting) return
    setSubmitting(true)
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getCsrfHeaders() },
        credentials: "include",
        body: JSON.stringify({
          ...form,
          passOutYear: form.passOutYear ? Number(form.passOutYear) : undefined,
        }),
      })
      const data = await response.json()
      if (!response.ok)
        throw new Error(data.error || "Registration could not be completed.")
      const otpResponse = await fetch(`${API_BASE_URL}/api/auth/request-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getCsrfHeaders() },
        credentials: "include",
        body: JSON.stringify({ email: form.email.trim().toLowerCase() }),
      })
      if (!otpResponse.ok) {
        const otpData = await otpResponse.json().catch(() => null)
        throw new Error(otpData?.error || "Account created, but the verification code could not be sent. Try signing in again.")
      }
      onRegistered(form.email.trim().toLowerCase())
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "Registration could not be completed.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#f8fafc] bg-[linear-gradient(135deg,#fcfdff_0%,#f5f8fc_55%,#edf2fa_100%)] font-sans text-[#172044] transition-colors duration-300">
      {/* Header */}
      <header className="cinematic-navbar z-50 bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
        <div className="relative flex h-16 w-full items-center justify-between gap-space-md px-margin">
        <button
          className="group flex items-center gap-2 border-none bg-transparent cursor-pointer text-left focus:outline-none sm:gap-3"
          onClick={onBackToLogin}
        >
          <img src={logo} alt="Kaizentrix Global Solutions" className="h-9 w-24 object-contain transition-transform group-hover:scale-105" />
          <span className="hidden font-headline-sm text-headline-sm text-primary font-bold tracking-tight sm:inline">Kaizentrix Global Solutions</span>
        </button>
          <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-space-lg xl:flex">
          <a href="https://www.kaizentrixglobal.com/" className="font-label-lg text-label-lg text-on-surface-variant">About Us</a>
          <a href="/#contact" className="font-label-lg text-label-lg text-on-surface-variant">Contact Us</a>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <a href="https://www.linkedin.com/company/kaizentrix-global-solutions-pvt-ltd/posts/" target="_blank" rel="noreferrer" className="hidden items-center justify-center rounded-xl border border-surface-container-high bg-surface-container-lowest px-space-md py-1.5 font-label-md text-label-md text-primary shadow-sm md:inline-flex">LinkedIn</a>
          <button type="button" onClick={onBackToLogin} className="hidden rounded-xl border border-surface-container-high bg-surface-container-lowest px-space-md py-1.5 font-label-md text-label-md text-primary shadow-sm transition-colors hover:bg-primary hover:text-white md:inline-flex">Back to login</button>
          <button className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm xl:hidden" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Toggle navigation"><span className="text-[22px]">{mobileMenuOpen ? "×" : "☰"}</span></button>
        </div>
        </div>
        {mobileMenuOpen && <div className="border-t border-slate-100 bg-white px-5 py-4 shadow-xl xl:hidden"><nav className="flex flex-col gap-1">{[['About Us', '/'], ['Batches', '/batches'], ['Placement Track', '/#lms-preview'], ['Achievers', '/#achievers'], ['LMS Gateway', '/#lms-preview']].map(([name, href]) => <a key={name} href={href} onClick={() => setMobileMenuOpen(false)} className="border-b border-slate-100 py-3 text-sm font-semibold text-slate-600 no-underline">{name}</a>)}</nav></div>}
      </header>

      {/* Main Container */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 content-center items-start gap-8 px-4 py-4 sm:px-6 lg:grid-cols-[1fr_1.35fr] lg:items-center lg:gap-12 lg:py-1">
        {/* Left Section: Intro */}
        <section className="flex flex-col gap-3">
          <span className="text-[11px] font-extrabold uppercase tracking-widest text-blue-600">
            STUDENT REGISTRATION
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
            Create Student Account
          </h1>
          <p className="text-sm sm:text-base text-slate-600 font-medium leading-relaxed">
            Register independently to access eligible KGS examinations and your
            published marks.
          </p>
          <div className="mt-4 p-4 rounded-xl bg-blue-50/80 border border-blue-200/80 flex flex-col gap-1 text-xs sm:text-sm">
            <strong className="font-bold text-blue-950">What happens next?</strong>
            <span className="text-blue-800 font-medium leading-relaxed">
              We’ll generate your permanent Student ID and continue to secure
              email OTP verification.
            </span>
          </div>
        </section>

        {/* Right Section: Form Card */}
        <form
          className="flex flex-col gap-4 rounded-[20px] border border-white bg-white/90 p-5 shadow-[0_16px_48px_rgba(15,23,42,.08)] backdrop-blur-2xl lg:gap-3"
          onSubmit={submit}
          noValidate
        >
          <div>
            <h2 className="text-xl font-bold text-slate-900">Your details</h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
              Fields marked <b className="text-red-500">*</b> are required.
            </p>
          </div>

          {serverError && (
            <div
              className="p-3.5 px-4 text-xs sm:text-sm font-semibold rounded-xl border border-red-200/80 bg-red-50 text-red-800"
              role="alert"
            >
              {serverError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
              <span>Full Name <b className="text-red-500">*</b></span>
              <input
                value={form.fullName}
                onChange={(e) => update("fullName", e.target.value)}
                placeholder="e.g. Rahul Kumar"
                autoComplete="name"
                aria-invalid={Boolean(errors.fullName)}
                className={`h-10 px-3 text-xs sm:text-sm bg-white border rounded-lg text-slate-900 placeholder:font-normal placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-all shadow-sm ${
                  errors.fullName
                    ? "border-red-300 focus:border-red-500 focus:ring-red-500/20"
                    : "border-slate-200 focus:border-blue-500 focus:ring-blue-500/20"
                }`}
              />
              {errors.fullName && (
                <small className="text-xs font-medium text-red-600 mt-0.5">
                  {errors.fullName}
                </small>
              )}
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
              <span>Email Address <b className="text-red-500">*</b></span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
                placeholder="e.g. rahul@gmail.com"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                className={`h-10 px-3 text-xs sm:text-sm bg-white border rounded-lg text-slate-900 placeholder:font-normal placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-all shadow-sm ${
                  errors.email
                    ? "border-red-300 focus:border-red-500 focus:ring-red-500/20"
                    : "border-slate-200 focus:border-blue-500 focus:ring-blue-500/20"
                }`}
              />
              {errors.email && (
                <small className="text-xs font-medium text-red-600 mt-0.5">
                  {errors.email}
                </small>
              )}
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
              <span>Phone Number <b className="text-red-500">*</b></span>
              <input
                type="tel"
                inputMode="numeric"
                value={form.phone}
                onChange={(e) =>
                  update(
                    "phone",
                    e.target.value.replace(/\D/g, "").slice(0, 10),
                  )
                }
                placeholder="10-digit mobile number"
                autoComplete="tel"
                aria-invalid={Boolean(errors.phone)}
                className={`h-10 px-3 text-xs sm:text-sm bg-white border rounded-lg text-slate-900 placeholder:font-normal placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-all shadow-sm ${
                  errors.phone
                    ? "border-red-300 focus:border-red-500 focus:ring-red-500/20"
                    : "border-slate-200 focus:border-blue-500 focus:ring-blue-500/20"
                }`}
              />
              {errors.phone && (
                <small className="text-xs font-medium text-red-600 mt-0.5">
                  {errors.phone}
                </small>
              )}
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
              <span>Institution <span className="font-normal text-slate-500">(optional)</span></span>
              <input
                value={form.college}
                onChange={(e) => update("college", e.target.value)}
                placeholder="e.g. ABC Engineering College"
                autoComplete="organization"
                aria-invalid={Boolean(errors.college)}
                className={`h-10 px-3 text-xs sm:text-sm bg-white border rounded-lg text-slate-900 placeholder:font-normal placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-all shadow-sm ${
                  errors.college
                    ? "border-red-300 focus:border-red-500 focus:ring-red-500/20"
                    : "border-slate-200 focus:border-blue-500 focus:ring-blue-500/20"
                }`}
              />
              {errors.college && (
                <small className="text-xs font-medium text-red-600 mt-0.5">
                  {errors.college}
                </small>
              )}
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
              <span>Branch <b className="text-red-500">*</b></span>
              <input
                value={form.branch}
                onChange={(e) => update("branch", e.target.value)}
                placeholder="e.g. Computer Science"
                aria-invalid={Boolean(errors.branch)}
                className={`h-10 px-3 text-xs sm:text-sm bg-white border rounded-lg text-slate-900 placeholder:font-normal placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-all shadow-sm ${
                  errors.branch
                    ? "border-red-300 focus:border-red-500 focus:ring-red-500/20"
                    : "border-slate-200 focus:border-blue-500 focus:ring-blue-500/20"
                }`}
              />
              {errors.branch && (
                <small className="text-xs font-medium text-red-600 mt-0.5">
                  {errors.branch}
                </small>
              )}
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
              <span>Pass-out Year <b className="text-red-500">*</b></span>
              <select
                value={form.passOutYear}
                onChange={(e) => update("passOutYear", e.target.value)}
                aria-invalid={Boolean(errors.passOutYear)}
                className={`h-10 px-3 text-xs sm:text-sm bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 transition-all shadow-sm cursor-pointer ${
                  errors.passOutYear
                    ? "border-red-300 focus:border-red-500 focus:ring-red-500/20"
                    : "border-slate-200 focus:border-blue-500 focus:ring-blue-500/20"
                }`}
              >
                <option value="">Select year</option>
                {Array.from(
                  { length: 21 },
                  (_, i) => new Date().getFullYear() - 10 + i,
                ).map((year) => (
                  <option key={year}>{year}</option>
                ))}
              </select>
              {errors.passOutYear && (
                <small className="text-xs font-medium text-red-600 mt-0.5">
                  {errors.passOutYear}
                </small>
              )}
            </label>
          </div>

          <div className="flex flex-col gap-3 pt-2 border-t border-slate-100 text-xs sm:text-sm text-slate-700 font-medium">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.privacyAccepted}
                onChange={(e) => update("privacyAccepted", e.target.checked)}
                className="mt-0.5 h-4 w-4 flex-shrink-0 cursor-pointer rounded accent-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              />
              <span className="flex-1">
                I acknowledge the{" "}
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 hover:underline font-semibold"
                >
                  Privacy Policy
                </a>
                . <b className="text-red-500">*</b>
                {errors.privacyAccepted && (
                  <small className="block text-xs font-medium text-red-600 mt-0.5">
                    {errors.privacyAccepted}
                  </small>
                )}
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.monitoringAccepted}
                onChange={(e) =>
                  update("monitoringAccepted", e.target.checked)
                }
                className="mt-0.5 h-4 w-4 flex-shrink-0 cursor-pointer rounded accent-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              />
              <span className="flex-1">
                I acknowledge the{" "}
                <a
                  href="/monitoring-policy"
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 hover:underline font-semibold"
                >
                  Examination Monitoring Policy
                </a>
                . <b className="text-red-500">*</b>
                {errors.monitoringAccepted && (
                  <small className="block text-xs font-medium text-red-600 mt-0.5">
                    {errors.monitoringAccepted}
                  </small>
                )}
              </span>
            </label>
          </div>

          <button
            className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-none bg-gradient-to-br from-blue-600 to-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/10 transition-all hover:-translate-y-0.5 hover:shadow-indigo-600/15 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Creating account..." : "Create Student Account"}
          </button>

          <p className="text-xs text-center text-slate-500 font-medium">
            Your information is used to create and secure your examination
            account.
          </p>
        </form>
      </main>
      <footer className="border-t border-slate-900/10 py-3 text-center text-xs text-slate-600">
        © {new Date().getFullYear()} Kaizentrix Global Solutions. Secure examination infrastructure.
      </footer>
    </div>
  )
}
