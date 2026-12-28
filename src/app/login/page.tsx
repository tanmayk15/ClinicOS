import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/tenant";
import { LoginForm } from "@/components/login-form";
import { CheckIcon, PlusIcon } from "@/components/workspace/icons";

const highlights = [
  "Unified scheduling, consultations, and billing in one ledger",
  "Branch-scoped permissions across doctors, front desk, and finance",
  "Encrypted medical documents and audited clinical records",
];

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <main className="auth-page">
      <section className="auth-story">
        <Link href="/" className="brand brand-inverse" aria-label="ClinicOS home">
          <span className="brand-mark">
            <PlusIcon />
          </span>
          <span>ClinicOS</span>
        </Link>
        <div className="story-copy">
          <p className="eyebrow">Multi-branch clinic platform</p>
          <h1>Care runs better when everything works together.</h1>
          <p>
            Appointments, clinical notes, billing, and staff operations in one
            clinic workspace.
          </p>
          <div className="story-points">
            {highlights.map((text) => (
              <div className="story-point" key={text}>
                <span className="story-point-icon" aria-hidden="true">
                  <CheckIcon />
                </span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="auth-footnote">
          <span>ClinicOS · Operations workspace for modern clinics</span>
          <span className="auth-footnote-pill">Multi-tenant & RBAC</span>
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
