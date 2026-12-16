"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicBar } from "@/components/public-bar";
import { Loader } from "@/components/ui";
import { useForum } from "@/components/forum-provider";

export default function SetupPage() {
  const { user, loading, refresh } = useForum();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [needed, setNeeded] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [setupKey, setSetupKey] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    document.title = "Site setup · World Wide Gamers";
    void fetch("/api/setup")
      .then((response) => response.json())
      .then((data: { needed?: boolean }) => {
        setNeeded(data.needed === true);
        setReady(true);
      })
      .catch(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready && !needed) router.replace(user ? "/lounge" : "/");
  }, [ready, needed, user, router]);

  if (!ready || loading || !needed) return <Loader label="Checking the forum" />;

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
              const response = await fetch("/api/setup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username, email, password, key: setupKey }),
              });
              const data = (await response.json()) as { error?: string };
              if (!response.ok) throw new Error(data.error || "Could not create the site creator");
              await refresh();
              router.push("/lounge");
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not create the site creator");
            } finally {
              setPending(false);
            }
          }}
        >
          <p className="kicker">First start</p>
          <h1>Create the site creator</h1>
          <p className="lede">
            This account is the Site Creator, not the Owner. You have full permissions. After members join, open Staff ops and choose who gets the Owner rank. Owner has full permissions too. The setup key is the value saved in the site settings before go-live.
          </p>
          {error ? <p className="alert">{error}</p> : null}
          <label className="field">
            Setup key
            <input className="input" type="password" autoComplete="off" value={setupKey} onChange={(event) => setSetupKey(event.target.value)} />
          </label>
          <label className="field">
            Username
            <input className="input" autoComplete="username" minLength={3} maxLength={16} value={username} onChange={(event) => setUsername(event.target.value)} required />
          </label>
          <label className="field">
            Email
            <input className="input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="field">
            Password
            <input className="input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          <label className="field">
            Confirm password
            <input className="input" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
          </label>
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? "Creating…" : "Create site creator"}
          </button>
        </form>
      </main>
    </>
  );
}
