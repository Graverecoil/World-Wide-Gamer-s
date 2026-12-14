"use client";

import Link from "next/link";
import { useForum } from "@/components/forum-provider";

export function PublicBar() {
  const { user } = useForum();
  return (
    <header className="public-bar">
      <Link href="/" className="brand">
        <img src="/brand/emblem.png" alt="" />
        <span>
          <strong>World Wide Gamers</strong>
          <small>Community</small>
        </span>
      </Link>
      <nav>
        <Link href="/rules">Rules</Link>
        {user ? (
          <Link href="/lounge" className="btn btn-primary btn-small">
            Enter lounge
          </Link>
        ) : (
          <>
            <Link href="/login">Log in</Link>
            <Link href="/signup" className="btn btn-primary btn-small">
              Join
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}

export function HeroActions() {
  const { user } = useForum();
  if (user) {
    return (
      <div className="row">
        <Link href="/lounge" className="btn btn-primary">
          Enter the lounge
        </Link>
        <Link href="/rules" className="btn btn-ghost">
          Rules
        </Link>
      </div>
    );
  }
  return (
    <div className="row">
      <Link href="/signup" className="btn btn-primary">
        Join the crew
      </Link>
      <Link href="/login" className="btn btn-ghost">
        Member login
      </Link>
      <Link href="/rules" className="btn btn-ghost">
        Read the rules
      </Link>
    </div>
  );
}
