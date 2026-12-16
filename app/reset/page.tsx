"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PublicBar } from "@/components/public-bar";

export default function ResetPage() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    document.title = "New password · World Wide Gamers";
    const tokenFromHash = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token") ?? "";
    setToken(tokenFromHash);
    if (tokenFromHash) window.history.replaceState(null, "", "/reset");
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
            if (password !== confirm) {
              setError("Those passwords do not match.");
              return;
            }
            setPending(true);
            try {
              const response = await fetch("/api/auth/reset", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, password }),
              });
              const data = (await response.json()) as { error?: string };
              if (!response.ok) throw new Error(data.error || "Could not update the password");
              setDone(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not update the password");
            } finally {
              setPending(false);
            }
          }}
        >
          <p className="kicker">Members</p>
          <h1>Choose a new password</h1>
          {error ? <p className="alert">{error}</p> : null}
          {done ? (
            <p className="flash">
              Password updated. <Link href="/login">Log in</Link>
            </p>
          ) : (
            <>
              <label className="field">
                New password
                <input className="input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required />
              </label>
              <label className="field">
                Confirm password
                <input className="input" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
              </label>
              <button className="btn btn-primary" type="submit" disabled={pending || !token}>
                {pending ? "Saving…" : "Update password"}
              </button>
            </>
          )}
        </form>
      </main>
    </>
  );
}
