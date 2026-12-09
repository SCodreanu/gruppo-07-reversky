"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import styles from "./dropdown-select.module.css";

export type DropdownOption = { value: string; label: string; disabled?: boolean };

export function DropdownSelect({
  options,
  value,
  defaultValue,
  onChange,
  name,
  required = false,
  disabled = false,
  wrapLabels = false,
}: {
  options: DropdownOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  wrapLabels?: boolean;
}) {
  const generatedId = useId();
  const triggerId = `dropdown-trigger-${generatedId}`;
  const listboxId = `dropdown-listbox-${generatedId}`;
  const errorId = `dropdown-error-${generatedId}`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const typeaheadRef = useRef({ text: "", time: 0 });
  const initialValue = defaultValue ?? options[0]?.value ?? "";
  const controlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState(initialValue);
  const selectedValue: string = value ?? uncontrolledValue;
  const selectedOption = options.find((option) => option.value === selectedValue);
  const selectedIndex = options.findIndex((option) => option.value === selectedValue);
  const [open, setOpen] = useState(false);
  const [openAbove, setOpenAbove] = useState(false);
  const [activeIndex, setActiveIndex] = useState(Math.max(selectedIndex, 0));
  const [invalid, setInvalid] = useState(false);
  const activeOption = options[activeIndex];

  function choose(nextValue: string) {
    if (!controlled) setUncontrolledValue(nextValue);
    onChange?.(nextValue);
    setInvalid(false);
    setOpen(false);
    const nextIndex = options.findIndex((option) => option.value === nextValue);
    setActiveIndex(Math.max(nextIndex, 0));
  }

  function openAt(index: number) {
    const enabled = options.map((option, optionIndex) => option.disabled ? -1 : optionIndex).filter((optionIndex) => optionIndex >= 0);
    if (!enabled.length) return;
    const nextIndex = enabled.includes(index) ? index : enabled[0];
    setActiveIndex(nextIndex);
    setOpen(true);
  }

  function moveActive(direction: 1 | -1) {
    const enabled = options.map((option, optionIndex) => option.disabled ? -1 : optionIndex).filter((optionIndex) => optionIndex >= 0);
    if (!enabled.length) return;
    const currentPosition = enabled.indexOf(activeIndex);
    const nextPosition = currentPosition < 0
      ? 0
      : (currentPosition + direction + enabled.length) % enabled.length;
    setActiveIndex(enabled[nextPosition]);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        const start = selectedIndex >= 0 ? selectedIndex : (event.key === "ArrowDown" ? 0 : options.length - 1);
        openAt(start);
        if (selectedIndex >= 0) {
          const enabled = options.map((option, optionIndex) => option.disabled ? -1 : optionIndex).filter((optionIndex) => optionIndex >= 0);
          const selectedPosition = enabled.indexOf(selectedIndex);
          if (selectedPosition >= 0 && enabled.length) {
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActiveIndex(enabled[(selectedPosition + step + enabled.length) % enabled.length]);
          }
        }
      } else {
        moveActive(event.key === "ArrowDown" ? 1 : -1);
      }
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const enabled = options.map((option, optionIndex) => option.disabled ? -1 : optionIndex).filter((optionIndex) => optionIndex >= 0);
      if (enabled.length) {
        setActiveIndex(event.key === "Home" ? enabled[0] : enabled[enabled.length - 1]);
        setOpen(true);
      }
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) openAt(selectedIndex >= 0 ? selectedIndex : 0);
      else if (activeOption && !activeOption.disabled) choose(activeOption.value);
      return;
    }

    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      return;
    }

    if (event.key === "Tab") {
      setOpen(false);
      return;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const now = Date.now();
      const prefix = now - typeaheadRef.current.time > 800 ? event.key : typeaheadRef.current.text + event.key;
      typeaheadRef.current = { text: prefix, time: now };
      const start = Math.max(selectedIndex, 0);
      const match = [...options.slice(start + 1), ...options.slice(0, start + 1)]
        .find((option) => !option.disabled && option.label.toLocaleLowerCase().startsWith(prefix.toLocaleLowerCase()));
      if (match) {
        event.preventDefault();
        const index = options.indexOf(match);
        setActiveIndex(index);
        if (!open) setOpen(true);
        else choose(match.value);
      }
    }
  }

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const root = rootRef.current;
    if (root) {
      const rect = root.getBoundingClientRect();
      const estimatedMenuHeight = Math.min(options.length * 36 + 14, 280);
      const below = window.innerHeight - rect.bottom;
      setOpenAbove(below < estimatedMenuHeight && rect.top > below);
    }
    document.getElementById(`${listboxId}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, listboxId, options.length]);

  useEffect(() => {
    if (!required || disabled) return;
    const form = rootRef.current?.closest("form");
    if (!form) return;
    function validateSelection(event: Event) {
      if (event.defaultPrevented || selectedValue !== "" || triggerRef.current?.matches(":disabled")) return;
      event.preventDefault();
      event.stopPropagation();
      setInvalid(true);
      setOpen(true);
      triggerRef.current?.focus();
    }
    function restoreDefault() {
      if (!controlled) setUncontrolledValue(initialValue);
      setInvalid(false);
    }
    form.addEventListener("submit", validateSelection);
    form.addEventListener("reset", restoreDefault);
    return () => {
      form.removeEventListener("submit", validateSelection);
      form.removeEventListener("reset", restoreDefault);
    };
  }, [controlled, disabled, initialValue, required, selectedValue]);

  return (
    <div className={`${styles.root} ${open ? styles.rootOpen : ""}`} data-wrap-labels={wrapLabels || undefined} ref={rootRef}>
      <button
        ref={triggerRef}
        id={triggerId}
        className={styles.trigger}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && activeOption ? `${listboxId}-option-${activeIndex}` : undefined}
        aria-required={required || undefined}
        aria-invalid={invalid && selectedValue === "" ? true : undefined}
        aria-describedby={invalid && selectedValue === "" ? errorId : undefined}
        disabled={disabled}
        onKeyDown={handleKeyDown}
        onClick={() => open ? setOpen(false) : openAt(selectedIndex >= 0 ? selectedIndex : 0)}
      >
        <span className={styles.value}>{selectedOption?.label ?? "Choose an option"}</span>
        <svg className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} aria-hidden="true" viewBox="0 0 16 16" fill="none">
          <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {name && <input type="hidden" name={name} value={selectedValue} disabled={disabled} />}
      {invalid && selectedValue === "" && <span className={styles.error} id={errorId}>Choose an option.</span>}
      {open && (
        <div
          className={`${styles.menu} ${openAbove ? styles.menuAbove : ""}`}
          id={listboxId}
          role="listbox"
          aria-labelledby={triggerId}
          aria-activedescendant={activeOption ? `${listboxId}-option-${activeIndex}` : undefined}
        >
          {options.map((option, index) => (
            <div
              key={`${option.value}-${index}`}
              id={`${listboxId}-option-${index}`}
              className={styles.option}
              role="option"
              aria-selected={option.value === selectedValue}
              aria-disabled={option.disabled || undefined}
              data-active={index === activeIndex || undefined}
              onMouseEnter={() => !option.disabled && setActiveIndex(index)}
              onClick={() => !option.disabled && choose(option.value)}
            >
              <span>{option.label}</span>
              {option.value === selectedValue && <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="m3 8 3.2 3.2L13 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
