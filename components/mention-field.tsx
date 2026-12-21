"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { insertMention, mentionDraft } from "@/lib/mention-query";
import { hasFullAccess } from "@/lib/types";
import { useForum } from "@/components/forum-provider";

type MentionFieldProps = {
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  multiline?: boolean;
  required?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
};

export function MentionField({
  value,
  onChange,
  maxLength,
  multiline = false,
  required,
  placeholder,
  ariaLabel,
  className,
}: MentionFieldProps) {
  const { members, user } = useForum();
  const field = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [caret, setCaret] = useState(value.length);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const draft = mentionDraft(value, caret);
  const query = draft?.query.trim().toLowerCase() ?? "";
  const choices = useMemo(() => {
    if (!draft || !user) return [];
    const people = members
      .filter((member) => member.banned !== true && member.id !== user.id && member.username.toLowerCase().startsWith(query))
      .slice(0, 8)
      .map((member) => member.username);
    if (hasFullAccess(user.role) && "everyone".startsWith(query)) return ["everyone", ...people];
    return people;
  }, [draft, members, query, user]);

  useEffect(() => {
    setActive(0);
    setOpen(Boolean(draft) && choices.length > 0);
  }, [draft?.start, draft?.query, choices.length]);

  function syncCaret(target: HTMLInputElement | HTMLTextAreaElement) {
    setCaret(target.selectionStart ?? target.value.length);
  }

  function pick(name: string) {
    const next = insertMention(value, caret, name);
    onChange(next.text.slice(0, maxLength));
    setOpen(false);
    requestAnimationFrame(() => {
      const node = field.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(next.caret, next.caret);
      setCaret(next.caret);
    });
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (!open || choices.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => (current + 1) % choices.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => (current - 1 + choices.length) % choices.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      pick(choices[active] ?? choices[0]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  const shared = {
    className: className ?? (multiline ? "textarea" : "input"),
    value,
    maxLength,
    required,
    placeholder,
    "aria-label": ariaLabel,
    "aria-autocomplete": "list" as const,
    "aria-expanded": open,
    autoComplete: "off",
    onKeyDown,
    onClick: (event: React.MouseEvent<HTMLInputElement | HTMLTextAreaElement>) => syncCaret(event.currentTarget),
    onKeyUp: (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => syncCaret(event.currentTarget),
    onSelect: (event: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => syncCaret(event.currentTarget),
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onChange(event.target.value);
      syncCaret(event.target);
    },
  };

  return (
    <div className="mention-box">
      {multiline ? (
        <textarea {...shared} ref={(node) => { field.current = node; }} />
      ) : (
        <input {...shared} ref={(node) => { field.current = node; }} />
      )}
      {open ? (
        <ul className="mention-list" role="listbox" aria-label="Members to tag">
          {choices.map((name, index) => (
            <li key={name}>
              <button
                type="button"
                className={index === active ? "mention-choice active" : "mention-choice"}
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(name)}
              >
                {name === "everyone" ? "@everyone" : `@(${name})`}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
