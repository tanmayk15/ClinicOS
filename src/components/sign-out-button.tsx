"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { LogoutIcon } from "@/components/workspace/icons";

export function SignOutButton() {
  const router = useRouter();
  const [error, setError] = useState(false);

  async function signOut() {
    setError(false);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError(true);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch (failure) {
      console.error("Sign-out request failed.", failure);
      setError(true);
    }
  }

  return (
    <button
      type="button"
      className="signout"
      onClick={signOut}
      aria-label={error ? "Sign out failed, try again" : "Sign out"}
    >
      <LogoutIcon />
      <span>{error ? "Retry" : "Sign out"}</span>
    </button>
  );
}
