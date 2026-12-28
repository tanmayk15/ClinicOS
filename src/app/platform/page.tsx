import { redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/tenant";
import { StatusPill } from "@/components/workspace/status-pill";
import { BuildingIcon, CheckIcon, ClockIcon, CreditCardIcon } from "@/components/workspace/icons";

export default async function PlatformAdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { platformRole: true, name: true },
  });
  if (account?.platformRole !== "SUPER_ADMIN") {
    return (
      <main className="platform-denied">
        <p className="eyebrow">Restricted</p>
        <h1>Access denied</h1>
        <p className="muted-copy">
          Platform administrator privileges are required to view this console.
        </p>
        <p style={{ marginTop: 20 }}>
          <Link href="/dashboard" className="small-button secondary-button">
            Return to clinic dashboard
          </Link>
        </p>
      </main>
    );
  }

  const [plans, organizations] = await Promise.all([
    prisma.subscriptionPlan.findMany({ orderBy: { monthlyPrice: "asc" } }),
    prisma.organization.findMany({
      include: {
        subscription: { include: { plan: true } },
        _count: { select: { branches: true, doctors: true, staff: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  return (
    <main className="platform-main">
      <div className="page-heading">
        <div>
          <p className="eyebrow">ClinicOS SaaS Admin</p>
          <h1>Platform console</h1>
          <p>Manage subscription plans and monitor tenant organizations.</p>
        </div>
        <Link href="/dashboard" className="small-button secondary-button">
          Back to dashboard
        </Link>
      </div>
      <section className="stat-grid">
        <article className="stat-card">
          <div className="stat-card-top">
            <span className="stat-card-label">Organizations</span>
            <span className="stat-card-icon"><BuildingIcon /></span>
          </div>
          <strong>{organizations.length}</strong>
        </article>
        <article className="stat-card">
          <div className="stat-card-top">
            <span className="stat-card-label">Plans</span>
            <span className="stat-card-icon"><CreditCardIcon /></span>
          </div>
          <strong>{plans.length}</strong>
        </article>
        <article className="stat-card stat-card-accent-ok">
          <div className="stat-card-top">
            <span className="stat-card-label">Active subscriptions</span>
            <span className="stat-card-icon"><CheckIcon /></span>
          </div>
          <strong>
            {organizations.filter((org) => org.subscription?.status === "ACTIVE").length}
          </strong>
        </article>
        <article className="stat-card">
          <div className="stat-card-top">
            <span className="stat-card-label">Trialing</span>
            <span className="stat-card-icon"><ClockIcon /></span>
          </div>
          <strong>
            {organizations.filter((org) => org.subscription?.status === "TRIAL").length}
          </strong>
        </article>
      </section>
      <section className="panel">
        <h2 className="section-title">Subscription plans</h2>
        <div className="table-wrap" role="region" aria-label="Subscription plans" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>Plan</th>
                <th className="num-col">Monthly</th>
                <th className="num-col">Annual</th>
                <th>Limits (B / D / S)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((plan) => (
                <tr key={plan.id}>
                  <td><strong>{plan.name}</strong></td>
                  <td className="num-col">₹{plan.monthlyPrice.toFixed(2)}</td>
                  <td className="num-col">₹{plan.annualPrice.toFixed(2)}</td>
                  <td className="tabular-nums">{plan.maxBranches} / {plan.maxDoctors} / {plan.maxStaff}</td>
                  <td><StatusPill status={plan.active ? "ACTIVE" : "INACTIVE"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <h2 className="section-title">Tenant organizations</h2>
        <div className="table-wrap" role="region" aria-label="Tenant organizations" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>Organization</th>
                <th>Plan</th>
                <th>Status</th>
                <th>Usage (B / D / S)</th>
              </tr>
            </thead>
            <tbody>
              {organizations.map((org) => (
                <tr key={org.id}>
                  <td>
                    <strong>{org.name}</strong>
                    <small className="mono">{org.slug}</small>
                  </td>
                  <td>{org.subscription?.plan.name ?? "None"}</td>
                  <td><StatusPill status={org.subscription?.status ?? "NONE"} /></td>
                  <td className="tabular-nums">
                    {org._count.branches} / {org._count.doctors} / {org._count.staff}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
