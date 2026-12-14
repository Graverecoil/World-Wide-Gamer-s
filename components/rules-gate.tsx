"use client";

import { useEffect, useRef, useState } from "react";
import { PublicBar } from "@/components/public-bar";
import { RULES } from "@/lib/constants";
import { useForum } from "@/components/forum-provider";

export function RulesGate() {
  const { act, logout } = useForum();
  const endRef = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const node = endRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setRead(true);
      },
      { threshold: 0.8 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <PublicBar />
      <main className="public-main rules-gate">
        <div className="wrap stack">
          <header className="page-head">
            <p className="kicker">Member</p>
            <h1>Read the rules, then agree</h1>
            <p className="lede">Your account is a member. Boards, chat, voice, and everything else stay closed until you have read these rules and agreed.</p>
          </header>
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
          <div ref={endRef} className="rules-end" />
          {error ? <p className="alert">{error}</p> : null}
          <div className="rules-agree panel panel-pad stack">
            <p className="muted">{read ? "You have reached the end." : "Read through to the end. Then you can agree."}</p>
            <div className="row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!read || pending}
                onClick={() => {
                  setError("");
                  setPending(true);
                  void act("acceptRules")
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not save your agreement"))
                    .finally(() => setPending(false));
                }}
              >
                {pending ? "Saving…" : "I have read the rules and I agree"}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => void logout()}>
                Log out
              </button>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
