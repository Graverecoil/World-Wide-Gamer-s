"use client";

import { useEffect, useState } from "react";
import { ANIMATE_COLOURS, POINTS, REWARDS, SOLID_COLOURS, TONE_COLOURS, badgeLabel, shownBadges } from "@/lib/constants";
import { useForum } from "@/components/forum-provider";
import { PageHead, RankTags, nameColorAttrs } from "@/components/ui";

const earnings = [
  ["Join the forum", POINTS.signup],
  ["Post a thread", POINTS.thread],
  ["Reply on a board", POINTS.reply],
  [`Chat message, up to ${POINTS.chatDailyCap} a day`, POINTS.chat],
  ["Post artwork", POINTS.art],
  ["Post a clip", POINTS.clip],
  ["Thank a supporter", POINTS.appreciation],
  ["Post a stream you supported", POINTS.support],
  ["First live ping of the day", POINTS.live],
] as const;

const losses = [
  ["Swearing in something you post", POINTS.swear],
  ["Receiving a warning", POINTS.warning],
] as const;

export default function RewardsPage() {
  const { user, act } = useForum();
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [color, setColor] = useState("");
  const [toneA, setToneA] = useState("");
  const [toneB, setToneB] = useState("");
  const [animA, setAnimA] = useState("");
  const [animB, setAnimB] = useState("");
  useEffect(() => {
    const animated = !!user?.nameAnimate;
    const toned = !animated && !!user?.nameColor2;
    setColor(!animated && !user?.nameColor2 ? user?.nameColor || "" : "");
    setToneA(toned ? user?.nameColor || "" : "");
    setToneB(toned ? user?.nameColor2 || "" : "");
    setAnimA(animated ? user?.nameColor || "" : "");
    setAnimB(animated ? user?.nameColor2 || "" : "");
  }, [user?.nameColor, user?.nameColor2, user?.nameAnimate]);
  if (!user) return null;

  return (
    <div className="wrap stack">
      <PageHead kicker="Member rewards" title="Points stay in the building" lede="A name colour, a two-tone name, and an animated name show beside your name. More rewards are on the way. They are not cash, and they are not worth anything outside this forum." />
      <section className="balance panel panel-pad">
        <p className="kicker">Your balance</p>
        <p className="points">{user.points}</p>
        <p className="muted">{user.title ? `Title equipped: ${user.title}` : "No title equipped yet."}</p>
        <div className="row">
          <RankTags person={user} />
          {shownBadges(user.badges).map((badge) => (
            <span key={badge} className="badge">
              {badgeLabel(badge)}
            </span>
          ))}
        </div>
      </section>
      <section className="panel panel-pad">
        <h2>How points are earned and lost</h2>
        <ul className="earn-list">
          {earnings.map(([label, points]) => (
            <li key={label}>
              <span>{label}</span>
              <b>+{points}</b>
            </li>
          ))}
          {losses.map(([label, points]) => (
            <li key={label}>
              <span>{label}</span>
              <b className="loss">-{points}</b>
            </li>
          ))}
        </ul>
      </section>
      {error ? <p className="alert">{error}</p> : null}
      <div className="reward-grid">
        {REWARDS.map((reward) => {
          const owned = user.badges.includes(reward.id);
          const picksColor = "nameColor" in reward;
          const picksTone = "twoTone" in reward;
          const picksAnimate = "nameAnimate" in reward;
          const pairReady = !!toneA && !!toneB && toneA !== toneB;
          const animPairReady = !!animA && !!animB && animA !== animB;
          const toneSaved = picksTone && owned && !user.nameAnimate && toneA === user.nameColor && toneB === user.nameColor2 && !!user.nameColor2;
          const colorSaved = picksColor && owned && !!color && !user.nameColor2 && !user.nameAnimate && color === user.nameColor;
          const animSaved = picksAnimate && owned && user.nameAnimate && animA === user.nameColor && animB === user.nameColor2 && !!user.nameColor2;
          const short = !owned && user.points < reward.cost;
          const needsColor = !owned && picksColor && !color;
          const needsTone = !owned && picksTone && !pairReady;
          const needsAnim = !owned && picksAnimate && !animPairReady;
          return (
            <article key={reward.id} className="reward-card panel panel-pad stack">
              <p className="kicker">{reward.cost} pts</p>
              <h3>{reward.name}</h3>
              {picksColor ? (
                <>
                  <div className="swatches">
                    {SOLID_COLOURS.map((swatch) => (
                      <button
                        key={swatch.id}
                        type="button"
                        className="swatch"
                        style={{ backgroundColor: swatch.hex }}
                        aria-label={swatch.label}
                        aria-pressed={color === swatch.hex}
                        onClick={() => setColor(swatch.hex)}
                      />
                    ))}
                  </div>
                  <p className="muted">
                    Preview <strong {...nameColorAttrs(color)}>{user.username}</strong>
                  </p>
                </>
              ) : null}
              {picksTone ? (
                <>
                  <div className="tone-pick">
                    <p className="muted">Start</p>
                    <div className="swatches">
                      {TONE_COLOURS.map((swatch) => (
                        <button
                          key={swatch.id}
                          type="button"
                          className="swatch"
                          style={{ backgroundColor: swatch.hex }}
                          aria-label={`Start ${swatch.label}`}
                          aria-pressed={toneA === swatch.hex}
                          onClick={() => setToneA(swatch.hex)}
                        />
                      ))}
                    </div>
                    <p className="muted">End</p>
                    <div className="swatches">
                      {TONE_COLOURS.map((swatch) => (
                        <button
                          key={swatch.id}
                          type="button"
                          className="swatch"
                          style={{ backgroundColor: swatch.hex }}
                          aria-label={`End ${swatch.label}`}
                          aria-pressed={toneB === swatch.hex}
                          onClick={() => setToneB(swatch.hex)}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="muted">
                    Preview <strong {...nameColorAttrs(toneA, "", toneB)}>{user.username}</strong>
                    {toneA && toneB && toneA === toneB ? " Pick two different colours." : ""}
                  </p>
                </>
              ) : null}
              {picksAnimate ? (
                <>
                  <div className="tone-pick">
                    <p className="muted">Start</p>
                    <div className="swatches">
                      {ANIMATE_COLOURS.map((swatch) => (
                        <button
                          key={swatch.id}
                          type="button"
                          className="swatch"
                          style={{ backgroundColor: swatch.hex }}
                          aria-label={`Start ${swatch.label}`}
                          aria-pressed={animA === swatch.hex}
                          onClick={() => setAnimA(swatch.hex)}
                        />
                      ))}
                    </div>
                    <p className="muted">End</p>
                    <div className="swatches">
                      {ANIMATE_COLOURS.map((swatch) => (
                        <button
                          key={swatch.id}
                          type="button"
                          className="swatch"
                          style={{ backgroundColor: swatch.hex }}
                          aria-label={`End ${swatch.label}`}
                          aria-pressed={animB === swatch.hex}
                          onClick={() => setAnimB(swatch.hex)}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="muted">
                    Preview <strong {...nameColorAttrs(animA, "", animB, true)}>{user.username}</strong>
                    {animA && animB && animA === animB ? " Pick two different colours." : ""}
                  </p>
                </>
              ) : null}
              <p>{reward.description}</p>
              <button
                type="button"
                className={`btn btn-primary${pending === reward.id ? " is-busy" : ""}`}
                disabled={pending === reward.id || short || (picksColor ? owned && (!color || colorSaved) : picksTone ? owned && (!pairReady || toneSaved) : picksAnimate ? owned && (!animPairReady || animSaved) : owned)}
                onClick={async () => {
                  if (needsColor) {
                    setError("Pick a colour for your name, then redeem.");
                    return;
                  }
                  if (needsTone) {
                    setError(toneA && toneB && toneA === toneB ? "Pick two different colours." : "Pick a start colour and an end colour, then redeem.");
                    return;
                  }
                  if (needsAnim) {
                    setError(animA && animB && animA === animB ? "Pick two different colours." : "Pick a start colour and an end colour, then redeem.");
                    return;
                  }
                  const changing = owned && (picksColor || picksTone || picksAnimate);
                  const confirmText = picksAnimate
                    ? `Spend ${reward.cost} points on an animated name?`
                    : picksTone
                      ? `Spend ${reward.cost} points on a two-tone name?`
                      : picksColor
                        ? `Spend ${reward.cost} points to colour your name?`
                        : `Spend ${reward.cost} points on ${reward.name}?`;
                  if (!changing && !window.confirm(confirmText)) return;
                  setError("");
                  setPending(reward.id);
                  try {
                    if (picksAnimate && owned) await act("setNameAnimate", { color: animA, color2: animB });
                    else if (picksTone && owned) await act("setTwoTone", { color: toneA, color2: toneB });
                    else if (picksColor && owned) await act("setNameColor", { color });
                    else await act("redeem", picksAnimate ? { id: reward.id, color: animA, color2: animB } : picksTone ? { id: reward.id, color: toneA, color2: toneB } : picksColor ? { id: reward.id, color } : { id: reward.id });
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not redeem");
                  } finally {
                    setPending("");
                  }
                }}
              >
                {pending === reward.id
                  ? "Saving…"
                  : picksAnimate && owned
                    ? animSaved
                      ? "Saved"
                      : "Save colours"
                    : picksTone && owned
                    ? toneSaved
                      ? "Saved"
                      : "Save colours"
                    : picksColor && owned
                      ? colorSaved
                        ? "Saved"
                        : "Save colour"
                      : owned
                        ? "Owned"
                        : short
                          ? "Need more points"
                          : needsColor
                            ? "Pick a colour"
                            : needsTone || needsAnim
                              ? "Pick two colours"
                              : "Redeem"}
              </button>
            </article>
          );
        })}
        <article className="reward-card panel panel-pad stack">
          <p className="kicker">Next</p>
          <h3>More rewards coming soon!</h3>
          <p>Name colour, two-tone, and animated names stay in the shop. The next rewards are on the way.</p>
        </article>
      </div>
    </div>
  );
}
