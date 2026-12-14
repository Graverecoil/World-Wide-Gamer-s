"use client";

import { RulesGate } from "@/components/rules-gate";
import { Shell } from "@/components/shell";
import { PublicBar } from "@/components/public-bar";
import { PageHead } from "@/components/ui";
import { RULES } from "@/lib/constants";
import { useForum } from "@/components/forum-provider";

export function RulesScreen() {
  const { user, loading } = useForum();
  const body = (
    <div className="wrap">
      <PageHead
        kicker="Read this before you drop in"
        title="Community rules"
        lede="These rules cover the boards, the chat rooms, voice channels, creators, artwork, clips, and rewards. Membership starts after you agree to them."
      />
      <ol className="rules-list">
        {RULES.map((rule, index) => (
          <li key={rule.title} className="panel panel-pad rule">
            <span className="short">{String(index + 1).padStart(2, "0")}</span>
            <h2>{rule.title}</h2>
            {rule.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </li>
        ))}
      </ol>
    </div>
  );

  if (!loading && user && !user.rulesAccepted) return <RulesGate />;
  if (!loading && user) return <Shell>{body}</Shell>;

  return (
    <>
      <PublicBar />
      <main className="public-main">{body}</main>
    </>
  );
}
