"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicBar } from "@/components/public-bar";
import { Loader } from "@/components/ui";
import { useForum } from "@/components/forum-provider";

export default function SignupPage() {
  const { user, loading, signup } = useForum();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [twitch, setTwitch] = useState("");
  const [kick, setKick] = useState("");
  const [youtube, setYoutube] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    document.title = "Join · World Wide Gamers";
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
              await signup({
                username,
                email,
                password,
                channels: { twitch, kick, youtube, tiktok },
              });
              router.push("/lounge");
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not create the account");
            } finally {
              setPending(false);
            }
          }}
        >
          <p className="kicker">Join the family</p>
          <h1>Create your account</h1>
          <p className="lede">You join with the Member tag. The rules come next. Boards, chat, and voice stay closed until you have read them and agreed.</p>
          {error ? <p className="alert">{error}</p> : null}
          <div className="form-grid two">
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
            <p className="muted span-all">
              Streaming channels are optional. After staff give you the streamer tag, a live stream on Twitch, Kick, YouTube, or TikTok is posted on the streamers floor for you.
            </p>
            <label className="field">
              Twitch
              <input className="input" value={twitch} onChange={(event) => setTwitch(event.target.value)} placeholder="twitch.tv/yourname" autoComplete="off" />
            </label>
            <label className="field">
              Kick
              <input className="input" value={kick} onChange={(event) => setKick(event.target.value)} placeholder="kick.com/yourname" autoComplete="off" />
            </label>
            <label className="field">
              YouTube
              <input className="input" value={youtube} onChange={(event) => setYoutube(event.target.value)} placeholder="youtube.com/@yourname" autoComplete="off" />
            </label>
            <label className="field">
              TikTok
              <input className="input" value={tiktok} onChange={(event) => setTiktok(event.target.value)} placeholder="tiktok.com/@yourname" autoComplete="off" />
            </label>
          </div>
          <p className="muted">
            You can look at the <Link href="/rules">rules</Link> now. Agreeing happens after the account exists, once you have read them through.
          </p>
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? "Creating…" : "Join World Wide Gamers"}
          </button>
          <p className="muted">
            Already in? <Link href="/login">Log in</Link>.
          </p>
        </form>
      </main>
    </>
  );
}
