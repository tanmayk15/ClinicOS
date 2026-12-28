"use client";

import { Avatar } from "@heroui/react";

export function UserAvatar({ name }: { name: string }) {
  const initial = name.trim().charAt(0).toUpperCase() || "C";
  return (
    <Avatar size="sm" variant="soft" className="h-7 w-7 border border-[#eccbb9] bg-[#fdf0e8] text-[#8c4b27]">
      <Avatar.Fallback className="bg-[#fdf0e8] text-[11px] font-bold text-[#8c4b27]">
        {initial}
      </Avatar.Fallback>
    </Avatar>
  );
}
