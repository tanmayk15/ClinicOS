"use client";

import { useRouter } from "next/navigation";
import { BuildingIcon, ChevronDownIcon } from "@/components/workspace/icons";

export function BranchSwitcher({
  branches,
  selectedBranchId,
  section,
}: {
  branches: { id: string; name: string }[];
  selectedBranchId: string;
  section: string;
}) {
  const router = useRouter();

  if (branches.length <= 1) {
    return (
      <span className="branch-picker">
        <BuildingIcon />
        <span>{branches[0]?.name ?? "Select a branch"}</span>
      </span>
    );
  }

  return (
    <label className="branch-picker" aria-label="Active branch">
      <BuildingIcon />
      <select
        className="branch-select"
        value={selectedBranchId}
        onChange={(event) => {
          const nextBranchId = event.target.value;
          router.push(
            `/dashboard?section=${encodeURIComponent(section)}&branchId=${encodeURIComponent(nextBranchId)}`,
          );
        }}
      >
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="branch-chevron" />
    </label>
  );
}
