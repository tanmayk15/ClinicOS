"use client";

import type { ReactNode } from "react";

export function formField(
  label: string,
  name: string,
  type = "text",
  required = false,
  extra?: ReactNode,
) {
  return (
    <label className="field" key={name}>
      {label}
      <input
        name={name}
        type={type}
        required={required}
        step={type === "number" ? "0.01" : undefined}
      />
      {extra}
    </label>
  );
}
