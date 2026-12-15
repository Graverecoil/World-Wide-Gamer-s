"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PublicBar } from "@/components/public-bar";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    document.title = "Forgot password · World Wide Gamers";
  }, []);

  return (
    <>
      <PublicBar />
      <main className="auth-grid">
        <img className="auth-art emblem-card" src="/brand/emblem.png" alt="World Wide Gamers Community emblem" />
        <form
          className="panel panel-pad stack"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            setPending(true);
            try {
              const response = await fetch("/api/auth/forgot", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
              });
              const data = (await response.json()) as { error?: string };
              if (!response.ok) throw new Error(data.error || "Could not send the reset");
              setSent(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not send the reset");
            } finally {
              setPending(false);
            }
          }}
        >
          <p className="kicker">Members</p>
          <h1>Forgot password</h1>
          <p className="lede">
            If reset email is turned on, a link arrives when this address is on an account. The site creator or an owner can also set a new password from the roster.
          </p>
          {error ? <p className="alert">{error}</p> : null}
          {sent ? <p className="flash">If that email is on an account, the next step is on its way.</p> : null}
          <label className="field">
            Email
            <input className="input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <button className="btn btn-primary" type="submit" disabled={pending || sent}>
            {pending ? "Sending…" : "Send reset link"}
          </button>
          <p className="muted">
            <Link href="/login">Back to log in</Link>
          </p>
        </form>
      </main>
    </>
  );
}
