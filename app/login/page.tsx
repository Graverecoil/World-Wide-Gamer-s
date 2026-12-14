"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicBar } from "@/components/public-bar";
import { Loader } from "@/components/ui";
import { useForum } from "@/components/forum-provider";

export default function LoginPage() {
  const { user, loading, login } = useForum();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    document.title = "Log in · World Wide Gamers";
  }, []);

  useEffect(() => {
    if (!loading && user) router.replace("/lounge");
  }, [loading, user, router]);

  if (loading || user) return <Loader label="Checking your pass" />;

  return (
    <>
      <PublicBar />
      <main className="auth-grid">
        <img className="auth-art" src="/brand/welcome.gif" alt="Welcome to World Wide Gamers. Belong, connect, game together." />
        <form
          className="panel panel-pad stack"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            setPending(true);
            try {
              await login(username, password);
              router.push("/lounge");
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not log in");
            } finally {
              setPending(false);
            }
          }}
        >
          <p className="kicker">Members</p>
          <h1>Log in</h1>
          <p className="lede">The boards, chat, and rewards open after you are signed in.</p>
          {error ? <p className="alert">{error}</p> : null}
          <label className="field">
            Username or email
            <input className="input" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
          </label>
          <label className="field">
            Password
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? "Checking…" : "Enter the lounge"}
          </button>
          <p className="muted">
            New here? <Link href="/signup">Create an account</Link>. Read the <Link href="/rules">rules</Link> first.
          </p>
          <div className="preview-box">
            <p>Preview logins, if you want to look around before you make your own.</p>
            <div className="row">
              <button type="button" className="btn btn-ghost btn-small" onClick={() => { setUsername("Rookie"); setPassword("player123"); }}>
                Member · Rookie
              </button>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => { setUsername("NightWatch"); setPassword("staff123"); }}>
                Staff · NightWatch
              </button>
            </div>
          </div>
        </form>
      </main>
    </>
  );
}
