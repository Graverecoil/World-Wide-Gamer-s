"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { RulesGate } from "@/components/rules-gate";
import { Shell } from "@/components/shell";
import { Loader } from "@/components/ui";
import { useForum } from "@/components/forum-provider";

export default function MembersLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useForum();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return <Loader label="Checking your pass" />;
  if (!user.rulesAccepted) return <RulesGate />;
  return <Shell>{children}</Shell>;
}
