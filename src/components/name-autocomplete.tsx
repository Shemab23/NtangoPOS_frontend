"use client";

import { useId, useState } from "react";
import { suggestCustomerNames } from "@/lib/sales";
import type { Customer } from "@/lib/types";
import { cx, inputClass } from "./ui";

/** Name input that suggests known customers (and their marks); free text stays allowed. */
export function NameAutocomplete({
  value,
  onChange,
  customers,
  placeholder = "Customer name",
  ariaLabel,
  inputId,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  customers: Customer[];
  placeholder?: string;
  ariaLabel?: string;
  inputId?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const generatedId = useId();
  const id = inputId ?? generatedId;
  const typed = value.trim().toLowerCase();
  const suggestions = suggestCustomerNames(customers, value, 5).filter(
    (customer) => customer.name.toLowerCase() !== typed,
  );
  const show = open && suggestions.length > 0;

  return (
    <div className={cx("relative", className)}>
      <input
        id={id}
        type="text"
        value={value}
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-expanded={show}
        aria-controls={`${id}-list`}
        role="combobox"
        aria-autocomplete="list"
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className={inputClass}
      />
      {show ? (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="Known customers"
          className="fade-in absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-64 overflow-y-auto rounded-[14px] border border-line bg-fresh-coat p-1.5 shadow-[0_16px_36px_rgba(20,25,23,0.18)]"
        >
          {suggestions.map((customer) => (
            <li key={customer.id} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={false}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(customer.name);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-plaster"
              >
                <span className="truncate text-sm font-bold text-ink">{customer.name}</span>
                <span className="tnum shrink-0 rounded-full bg-ink/5 px-2 py-0.5 text-[11px] font-bold text-muted">
                  {customer.marks} {customer.marks === 1 ? "mark" : "marks"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
