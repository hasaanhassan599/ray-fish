"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { getMode, isUuid } from "@/lib/db";

type Customer = { id: string; name: string; phone?: string | null; is_active?: boolean; is_archived?: boolean };

type Option = { id: string; label: string; sub?: string | null; isNew?: boolean; isWalkIn?: boolean };

export default function CustomerSearch({
  customers,
  value,
  onChange,
  placeholder = "Type customer name or phone...",
  allowWalkIn = true,
  allowNew = false,
  onAddNew,
  disabled,
}: {
  customers: Customer[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  allowWalkIn?: boolean;
  allowNew?: boolean;
  onAddNew?: (name: string) => void;
  disabled?: boolean;
}) {
  const selected = customers.find((c) => c.id === value);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const wrap = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listId = useId();

  const dbMode = getMode();
  const selectedLabel = selected
    ? `${selected.name}${selected.phone ? ` (${selected.phone})` : ""}`
    : allowWalkIn && (value === "c_walkin" || (dbMode === "supabase" && !value))
      ? "Walk-in Customer"
      : "";

  // Supabase customer_id is a UUID: walk-in / empty / non-UUID becomes "" (stored as null).
  // Demo mode keeps the local "c_walkin" placeholder working unchanged.
  function emit(id: string) {
    onChange(dbMode === "supabase" ? (isUuid(id) ? id.trim().toLowerCase() : "") : id);
  }

  useEffect(() => {
    if (!open) setQ(selectedLabel);
  }, [selectedLabel, open]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const options: Option[] = useMemo(() => {
    const term = q.trim().toLowerCase();
    const active = customers.filter((c) => c.is_active !== false && !c.is_archived && c.id !== "c_walkin");
    const matches = (term ? active.filter((c) => `${c.name} ${c.phone || ""}`.toLowerCase().includes(term)) : active).slice(0, 8);
    const out: Option[] = [];
    if (allowWalkIn && (!term || "walk-in customer".includes(term))) {
      out.push({ id: "c_walkin", label: "Walk-in Customer", isWalkIn: true });
    }
    for (const c of matches) out.push({ id: c.id, label: c.name, sub: c.phone });
    return out;
  }, [customers, q, allowWalkIn]);

  const exactMatch = customers.some((c) => c.name.trim().toLowerCase() === q.trim().toLowerCase() && !c.is_archived);
  const showAdd = Boolean(allowNew && onAddNew && q.trim().length > 1 && !exactMatch);
  const allOptions: Option[] = showAdd
    ? [...options, { id: "__new__", label: `+ Add new customer: "${q.trim()}"`, isNew: true }]
    : options;

  function pick(opt: Option) {
    if (opt.isNew && onAddNew) {
      onAddNew(q.trim());
      setQ(q.trim());
      setOpen(false);
      return;
    }
    emit(opt.id);
    setQ(opt.label);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter") setOpen(true);
      return;
    }
    if (e.key === "Escape") { setOpen(false); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, allOptions.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    if (e.key === "Enter" && allOptions.length > 0) { e.preventDefault(); pick(allOptions[Math.min(hi, allOptions.length - 1)]); }
  }

  return (
    <div className="relative" ref={wrap}>
      <div className="relative">
        <Search size={15} className="absolute left-3 top-3 text-slate-400 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-controls={listId}
          aria-expanded={open}
          aria-autocomplete="list"
          value={open ? q : selectedLabel}
          onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true); if (!e.target.value && allowWalkIn) emit("c_walkin"); }}
          onFocus={() => { setOpen(true); setQ(""); setHi(0); }}
          onKeyDown={onKeyDown}
          disabled={disabled}
          className="w-full border border-slate-300 rounded-lg pl-9 pr-9 py-2.5 text-sm bg-white"
          placeholder={placeholder}
          autoComplete="off"
        />
        {selectedLabel && !disabled && (
          <button
            type="button"
            aria-label="Clear customer"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { emit(""); setQ(""); setOpen(true); inputRef.current?.focus(); }}
            className="absolute right-2 top-2 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X size={15} />
          </button>
        )}
      </div>
      {open && (
        <div id={listId} role="listbox" className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-auto">
          {allOptions.map((opt, idx) => (
            <button
              type="button"
              role="option"
              aria-selected={value === opt.id || (Boolean(opt.isWalkIn) && dbMode === "supabase" && !value)}
              key={opt.id}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setHi(idx)}
              onClick={() => pick(opt)}
              className={`w-full text-left px-3 py-2.5 text-sm hover:bg-slate-50 ${idx === hi ? "bg-slate-50" : ""} ${value === opt.id ? "bg-teal-50 text-teal-800" : ""} ${opt.isNew ? "text-teal-700 border-t border-slate-100" : ""}`}
            >
              <div className="font-medium">{opt.label}</div>
              {opt.sub && <div className="text-[11px] text-slate-500">{opt.sub}</div>}
            </button>
          ))}
          {allOptions.length === 0 && <div className="px-3 py-2.5 text-sm text-slate-500">{q.trim() ? "No matching active customer." : "No active customers yet."}</div>}
        </div>
      )}
    </div>
  );
}
