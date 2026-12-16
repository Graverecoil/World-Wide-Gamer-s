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
    void fetch("/api/setup")
      .then((response) => response.json())
      .then((data: { needed?: boolean }) => {
        if (data.needed) router.replace("/setup");
      })
      .catch(() => undefined);
  }, [router]);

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
          <p className="muted">
            <Link href="/forgot">Forgot your password?</Link>
          </p>
        </form>
      </main>
    </>
  );
}
