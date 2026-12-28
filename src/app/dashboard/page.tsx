import Link from "next/link";
import { redirect } from "next/navigation";
import { BranchSwitcher } from "@/components/branch-switcher";
import { ClinicWorkspace } from "@/components/clinic-workspace";
import { OnboardingForm } from "@/components/onboarding-form";
import { SignOutButton } from "@/components/sign-out-button";
import { BuildingIcon, NavIcon, PlusIcon } from "@/components/workspace/icons";
import { UserAvatar } from "@/components/workspace/user-avatar";
import { canAccessBranch } from "@/lib/rbac";
import { getCurrentUser, getOrganizationMemberships } from "@/lib/tenant";

const navigation = [
  ["Overview", "overview"],
  ["Patients", "patients"],
  ["Appointments", "appointments"],
  ["Consultations", "consultations"],
  ["Billing", "billing"],
  ["Documents", "documents"],
  ["Attendance & leave", "attendance"],
  ["Subscription", "subscription"],
  ["Team", "team"],
] as const;

const sectionRoles: Record<string, string[]> = {
  overview: ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER", "DOCTOR", "RECEPTIONIST", "ACCOUNTANT"],
  patients: ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER", "DOCTOR", "RECEPTIONIST"],
  appointments: ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER", "DOCTOR", "RECEPTIONIST"],
  consultations: ["OWNER", "ORG_ADMIN", "DOCTOR"],
  billing: ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER", "RECEPTIONIST", "ACCOUNTANT"],
  documents: ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER", "DOCTOR"],
  attendance: ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER", "DOCTOR", "RECEPTIONIST"],
  subscription: ["OWNER", "ORG_ADMIN"],
  team: ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER"],
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string; branchId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const params = await searchParams;
  const memberships = await getOrganizationMemberships(user.id);
  const membership = memberships[0];

  if (!membership) {
    return (
      <main className="onboarding-wrap">
        <p className="eyebrow">ClinicOS setup</p>
        <h1>Set up your clinic</h1>
        <p>
          Create your organization and first branch. Your account will be assigned
          the organization owner role.
        </p>
        <OnboardingForm />
      </main>
    );
  }

  const visibleNavigation = navigation.filter(([, key]) => sectionRoles[key]?.includes(membership.role));
  const section = visibleNavigation.find(([, key]) => key === params.section)?.[1] ?? "overview";
  const assignedBranchIds = membership.branchAccess.map((entry) => entry.branchId);
  const accessibleBranches = membership.organization.branches.filter((candidate) =>
    canAccessBranch(membership.role, candidate.id, assignedBranchIds),
  );
  const branch =
    accessibleBranches.find((candidate) => candidate.id === params.branchId) ??
    accessibleBranches[0];
  const branchQuery = branch ? `&branchId=${encodeURIComponent(branch.id)}` : "";

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="sidebar-header">
          <Link
            href={branch ? `/dashboard?branchId=${encodeURIComponent(branch.id)}` : "/dashboard"}
            className="brand"
          >
            <span className="brand-mark">
              <PlusIcon />
            </span>
            <span>ClinicOS</span>
          </Link>
        </div>
        <p className="nav-label">Workspace</p>
        <nav className="nav-list" aria-label="Main navigation">
          {visibleNavigation.map(([label, key]) => {
            const isActive = key === section;
            return (
              <Link
                className={`nav-item${isActive ? " active" : ""}`}
                href={`/dashboard?section=${key}${branchQuery}`}
                aria-current={isActive ? "page" : undefined}
                key={key}
              >
                <span className="nav-icon">
                  <NavIcon name={key} />
                </span>
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-org-card">
            <span className="sidebar-org-badge" aria-hidden="true">
              <BuildingIcon />
            </span>
            <div className="sidebar-org-meta">
              <strong title={membership.organization.name}>{membership.organization.name}</strong>
              <small>{membership.role.replaceAll("_", " ").toLowerCase()}</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <BranchSwitcher
            branches={accessibleBranches.map((candidate) => ({
              id: candidate.id,
              name: candidate.name,
            }))}
            selectedBranchId={branch?.id ?? ""}
            section={section}
          />
          <div className="topbar-right">
            <div className="topbar-user">
              <UserAvatar name={user.name} />
              <span className="topbar-user-name">{user.name}</span>
            </div>
            <SignOutButton />
          </div>
        </header>
        <main>
          <ClinicWorkspace
            organizationId={membership.organizationId}
            branchId={branch?.id ?? ""}
            branchName={branch?.name ?? "No branch"}
            timezone={branch?.timezone ?? "Asia/Kolkata"}
            userName={user.name}
            role={membership.role}
            section={section}
          />
        </main>
      </div>
    </div>
  );
}
