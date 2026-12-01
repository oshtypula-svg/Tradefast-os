"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cx } from "./cx";

export interface Command {
  id: string;
  label: string;
  group?: string;
  icon?: ReactNode;
  keywords?: string[];
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  commands: Command[];
  onSelect: (command: Command) => void;
  placeholder?: string;
}

/** Simple case-insensitive match on label and keywords. */
export function filterCommands(commands: Command[], query: string): Command[] {
  const q = query.trim().toLowerCase();
  if (!q) return commands;
  return commands.filter((c) =>
    [c.label, ...(c.keywords ?? [])].some((text) => text.toLowerCase().includes(q)),
  );
}

/**
 * Keyboard command palette (Ctrl/Cmd+K). Combobox pattern: focus stays in the
 * input, arrow keys move the active option, Enter selects, Escape closes.
 * Searching records (customers, jobs) is added when those modules exist.
 */
export function CommandPalette({
  open,
  onClose,
  commands,
  onSelect,
  placeholder = "Search or jump to…",
}: CommandPaletteProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const results = useMemo(() => filterCommands(commands, query), [commands, query]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      setQuery("");
      setActive(0);
      if (typeof el.showModal === "function") el.showModal();
      else el.setAttribute("open", "");
      inputRef.current?.focus();
    } else if (!open && el.open) {
      if (typeof el.close === "function") el.close();
      else el.removeAttribute("open");
    }
  }, [open]);

  useEffect(() => setActive(0), [query]);

  const choose = (c: Command | undefined) => {
    if (!c) return;
    onSelect(c);
    onClose();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(results[active]);
    }
  };

  const optionId = (i: number) => `${listId}-opt-${i}`;

  return (
    <dialog
      ref={ref}
      className="tf-dialog tf-palette"
      aria-label="Command palette"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <input
        ref={inputRef}
        className="tf-palette__input"
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-activedescendant={results.length ? optionId(active) : undefined}
        aria-autocomplete="list"
        aria-label="Search commands"
        placeholder={placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <ul id={listId} role="listbox" className="tf-palette__list" aria-label="Results">
        {results.length === 0 && <li className="tf-palette__empty">No matches</li>}
        {results.map((c, i) => (
          <li
            key={c.id}
            id={optionId(i)}
            role="option"
            aria-selected={i === active}
            className={cx("tf-palette__option", i === active && "tf-palette__option--active")}
            onMouseEnter={() => setActive(i)}
            onClick={() => choose(c)}
          >
            <span className="tf-sidebar__icon" aria-hidden>
              {c.icon}
            </span>
            <span>{c.label}</span>
            {c.group && <span className="tf-palette__group">{c.group}</span>}
          </li>
        ))}
      </ul>
    </dialog>
  );
}

/** Opens the palette on Ctrl+K / Cmd+K. */
export function useCommandPaletteShortcut(open: () => void) {
  useEffect(() => {
    const handler = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open]);
}
