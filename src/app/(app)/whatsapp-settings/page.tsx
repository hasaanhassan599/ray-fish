"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { loadDb } from "@/lib/db";
import {
  paymentsByMethod,
  totalOutstandingUdhar,
  combinedStockForFish,
  loadSettings,
  saveSettings,
  defaultUdharWaParts,
  buildUdharWhatsAppMessage,
} from "@/lib/store";
import type { DemoDB } from "@/lib/store";
import type { AppSettings, UdharWaParts } from "@/lib/store";
import { formatPKR, formatKG, todayISO } from "@/lib/format";

type PartKey = keyof UdharWaParts;

const PART_FIELDS: { key: PartKey; label: string; hint: string; placeholders: string[]; multiline?: boolean }[] = [
  { key: "header", label: "Business Header Format", hint: "Top line (business name).", placeholders: ["businessName"] },
  { key: "customerLine", label: "Customer Line Format", hint: "Customer name line.", placeholders: ["customerName"] },
  { key: "balanceLine", label: "Balance Line Format", hint: "Balance line. You can remove 'Rs.' or change wording.", placeholders: ["balance", "customerName"] },
  { key: "dateLine", label: "Date Format", hint: "Date line/part (used in layout or entries).", placeholders: ["date"] },
  { key: "shopLine", label: "Shop Format", hint: "Shop line/part (used in layout or entries).", placeholders: ["shop"] },
  { key: "saleEntry", label: "Sale Entry Line Format", hint: "Format for each Udhar sale row. Edit freely (you can remove '+Udhar', change labels, reorder).", placeholders: ["date", "shop", "fish", "kg", "rate", "amount", "balance"], multiline: true },
  { key: "paymentEntry", label: "Payment Entry Line Format", hint: "Format for each payment received row. Edit freely.", placeholders: ["date", "shop", "amount", "method", "note", "balance"], multiline: true },
  { key: "closingLine", label: "Closing Line Format", hint: "Closing text.", placeholders: ["closing", "businessName"] },
  {
    key: "layout",
    label: "Overall Message Layout / Order",
    hint: "Combines parts in your chosen order. Empty parts are omitted automatically (no broken blank clutter).",
    placeholders: ["header", "customerLine", "balanceLine", "dateLine", "shopLine", "ledgerLines", "closingLine"],
    multiline: true,
  },
];

function FieldEditor({
  field,
  value,
  onChange,
  onFocus,
  inputRef,
}: {
  field: (typeof PART_FIELDS)[number];
  value: string;
  onChange: (v: string) => void;
  onFocus: () => void;
  inputRef: (el: HTMLInputElement | HTMLTextAreaElement | null) => void;
}) {
  return (
    <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <label className="block text-sm font-medium text-slate-800">{field.label}</label>
          <p className="text-xs text-slate-500 mt-0.5">{field.hint}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {field.placeholders.map((p) => (
            <button
              key={p}
              type="button"
              onMouseDown={(e) => {
                // keep focus in the field so insertion works
                e.preventDefault();
              }}
              onClick={() => {
                const token = `{${p}}`;
                const el = (inputRef as any)._el as HTMLInputElement | HTMLTextAreaElement | null;
                if (!el) {
                  onChange((value || "") + token);
                  return;
                }
                const start = el.selectionStart ?? value.length;
                const end = el.selectionEnd ?? value.length;
                const next = value.slice(0, start) + token + value.slice(end);
                onChange(next);
                requestAnimationFrame(() => {
                  el.focus();
                  const pos = start + token.length;
                  el.setSelectionRange(pos, pos);
                });
              }}
              className="px-2 py-1 rounded border border-teal-200 bg-white text-teal-800 text-[11px] font-mono hover:bg-teal-50"
              title={`Insert {${p}}`}
            >
              {`{${p}}`}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2">
        {field.multiline ? (
          <textarea
            ref={(el) => { inputRef(el); (inputRef as any)._el = el; }}
            value={value}
            onFocus={onFocus}
            onChange={(e) => onChange(e.target.value)}
            rows={field.key === "layout" ? 7 : 3}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono bg-white"
            placeholder={`Type ${field.label.toLowerCase()}... (leave empty to remove this part)`}
          />
        ) : (
          <input
            ref={(el) => { inputRef(el); (inputRef as any)._el = el; }}
            value={value}
            onFocus={onFocus}
            onChange={(e) => onChange(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono bg-white"
            placeholder={`Type ${field.label.toLowerCase()}... (leave empty to remove)`}
          />
        )}
      </div>
    </div>
  );
}

export default function WhatsAppSettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [parts, setParts] = useState<UdharWaParts>(defaultUdharWaParts());
  const [templateMsg, setTemplateMsg] = useState("");
  const [closingTime, setClosingTime] = useState("20:00");
  const [toNumber, setToNumber] = useState("92XXXXXXXXXX");
  const [msg, setMsg] = useState("");
  const [activeKey, setActiveKey] = useState<PartKey>("layout");

  const refs = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | null>>({});
  const setRef = (key: PartKey) => (el: HTMLInputElement | HTMLTextAreaElement | null) => { refs.current[key] = el; };

  useEffect(() => {
    const s = loadSettings();
    setSettings(s);
    setParts(s.udharWaParts || defaultUdharWaParts());
  }, []);

  const samplePreview = useMemo(() => {
    const businessName = settings?.businessName || "Ray International Fish Trader";
    return buildUdharWhatsAppMessage(parts, {
      businessName,
      customerName: "Ali Khan",
      balance: "12,500",
      date: todayISO(),
      shop: "Shop 97",
      closing: "Thank you.",
    }, [
      {
        type: "sale",
        date: todayISO(),
        shop: "Shop 97",
        fish: "Rohu 13KG Rs.1,200/kg",
        kg: "13",
        rate: "1,200",
        amount: "15,600",
        method: "",
        note: "",
        balance: "15,600",
      },
      {
        type: "payment",
        date: todayISO(),
        shop: "Shop 97",
        fish: "",
        kg: "",
        rate: "",
        amount: "3,100",
        method: "cash",
        note: "cash",
        balance: "12,500",
      },
    ]);
  }, [parts, settings]);

  function updatePart(key: PartKey, value: string) {
    setParts((p) => ({ ...p, [key]: value }));
    setTemplateMsg("");
  }

  function insertIntoActive(token: string) {
    const key = activeKey;
    const el = refs.current[key];
    const value = parts[key] || "";
    const insert = `{${token}}`;
    if (!el) {
      updatePart(key, value + insert);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + insert + value.slice(end);
    updatePart(key, next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + insert.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function saveTemplate() {
    const base = settings || loadSettings();
    const next = { ...base, udharWaParts: { ...parts }, udharWhatsAppTemplate: parts.layout || defaultUdharWaParts().layout };
    saveSettings(next);
    setSettings(next);
    setTemplateMsg("Template saved. Customer Udhar WhatsApp preview will use these part formats.");
  }

  function resetTemplate() {
    const def = defaultUdharWaParts();
    setParts(def);
    const base = settings || loadSettings();
    const next = { ...base, udharWaParts: def, udharWhatsAppTemplate: def.layout };
    saveSettings(next);
    setSettings(next);
    setTemplateMsg("Template reset to default and saved.");
  }

  async function buildMessage() {
    const db: DemoDB = await loadDb();
    const s = loadSettings();
    const date = todayISO();
    const shopLines = db.shops
      .map((shop) => {
        const total = db.sales
          .filter((x: any) => x.sale_date === date && x.shop_id === shop.id)
          .reduce((a: number, b: any) => a + Number(b.total_amount), 0);
        return `${shop.name}: ${formatPKR(total)}`;
      })
      .join("\n");
    const totalSales = db.sales.filter((x: any) => x.sale_date === date).reduce((a: number, b: any) => a + Number(b.total_amount || 0), 0);
    const totalExpenses = db.expenses.filter((x: any) => x.expense_date === date).reduce((a: number, b: any) => a + Number(b.amount || 0), 0);
    const pm = paymentsByMethod(db, date, date);
    const udhar = totalOutstandingUdhar(db);
    const stockLines = db.fish_types
      .map((ft: any) => `${ft.name}: ${formatKG(combinedStockForFish(db, ft.id))}`)
      .join("\n");

    const biz = (s.businessName || "Ray International Fish Trader").toUpperCase();
    return `${biz} - DAILY REPORT\n\nDate: ${date}\n\nSHOP-WISE SALES:\n${shopLines}\n\nTOTAL SALES: ${formatPKR(totalSales)}\n\nTOTAL EXPENSES: ${formatPKR(totalExpenses)}\n\nCUSTOMER UDHAR: ${formatPKR(udhar)}\n\nPAYMENTS RECEIVED:\nCash: ${formatPKR(pm.cash)}\nJazzCash: ${formatPKR(pm.jazzcash)}\nEasypaisa: ${formatPKR(pm.easypaisa)}\nBank: ${formatPKR(pm.bank_transfer)}\n\nREMAINING COMBINED STOCK:\n${stockLines}`;
  }

  async function generatePreview() {
    setMsg(await buildMessage());
  }

  async function copyMessage() {
    const m = msg || await buildMessage();
    await navigator.clipboard.writeText(m);
    setMsg(m);
    alert("Report copied to clipboard.");
  }

  const activeField = PART_FIELDS.find((f) => f.key === activeKey);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">WhatsApp Settings</h1>
        <p className="text-sm text-slate-500">
          Configure WhatsApp message templates and daily report settings. No secrets are stored in this app.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div>
          <h2 className="font-semibold text-slate-800">Customer Udhar WhatsApp Message Template</h2>
          <p className="text-sm text-slate-500 mt-1">
            Edit every part directly. You can change wording, remove labels like <span className="font-mono">+Udhar</span>, reorder parts, or delete a part completely. Empty parts are omitted automatically.
          </p>
        </div>

        <div className="rounded-lg border border-teal-100 bg-teal-50/60 p-3">
          <div className="text-xs font-medium text-teal-900 mb-2">
            Insert placeholder into selected field: <span className="font-semibold">{activeField?.label || "Field"}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(activeField?.placeholders || []).map((p) => (
              <button
                key={p}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertIntoActive(p)}
                className="px-2 py-1 rounded border border-teal-200 bg-white text-teal-800 text-[11px] font-mono hover:bg-teal-100"
              >
                {`{${p}}`}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-teal-800/80 mt-2">Tip: click inside any field, then use these chips (or the chips on each field) to insert placeholders.</p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="space-y-3">
            {PART_FIELDS.map((field) => (
              <FieldEditor
                key={field.key}
                field={field}
                value={parts[field.key] ?? ""}
                onChange={(v) => updatePart(field.key, v)}
                onFocus={() => setActiveKey(field.key)}
                inputRef={setRef(field.key)}
              />
            ))}

            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={saveTemplate} className="bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-lg text-sm font-medium">Save Template</button>
              <button type="button" onClick={resetTemplate} className="bg-white border border-slate-300 hover:bg-slate-50 px-4 py-2 rounded-lg text-sm">Reset to Default</button>
            </div>
            {templateMsg && <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded p-2">{templateMsg}</div>}
          </div>

          <div className="xl:sticky xl:top-4 self-start">
            <label className="block text-sm font-medium text-slate-700 mb-1">Live Preview (sample data)</label>
            <textarea
              value={samplePreview}
              readOnly
              rows={28}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono bg-slate-50 text-slate-800 min-h-[420px]"
            />
            <p className="text-xs text-slate-500 mt-2">
              Preview updates immediately as you edit any part. This uses sample customer/ledger data. On Customer Udhar, the same saved formats are filled with the selected customer and selected ledger rows (and you can still manually edit the final message before sending).
            </p>
            <div className="mt-3 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
              <div className="font-medium text-slate-700">Available sale entry fields</div>
              <div className="font-mono">{`{date} {shop} {fish} {kg} {rate} {amount} {balance}`}</div>
              <div className="font-medium text-slate-700 pt-1">Available payment entry fields</div>
              <div className="font-mono">{`{date} {shop} {amount} {method} {note} {balance}`}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
        <div className="font-semibold mb-1">Important (free &amp; official)</div>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            Use the <strong>official WhatsApp Business Cloud API</strong> (Meta) for automation. Do not use unofficial WhatsApp tools.
          </li>
          <li>WhatsApp Cloud API pricing/conversation rules can change. Check Meta&apos;s current pricing before enabling.</li>
          <li>
            API tokens are configured in <strong>n8n credentials / environment variables</strong>, not in this dashboard.
          </li>
          <li>
            Manual WhatsApp sending remains on-click only. No auto-send is performed by this app.
          </li>
        </ul>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <h2 className="font-semibold text-slate-800">Daily Report Configuration (for n8n)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Daily Closing / Report Time</label>
            <input
              type="time"
              value={closingTime}
              onChange={(e) => setClosingTime(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
            <p className="text-xs text-slate-500 mt-1">Set the same time in n8n Schedule Trigger (WF-08). Default example: 20:00.</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Report Recipient Number (WhatsApp)</label>
            <input
              value={toNumber}
              onChange={(e) => setToNumber(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
              placeholder="92XXXXXXXXXX"
            />
            <p className="text-xs text-slate-500 mt-1">Use international format (Pakistan: 92...). Store this as an n8n env/credential value.</p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
          <h2 className="font-semibold text-slate-800">Manual Report (from current data)</h2>
          <div className="flex gap-2">
            <button
              onClick={generatePreview}
              className="bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded-lg text-sm font-medium"
            >
              Generate Today&apos;s Report
            </button>
            <button
              onClick={copyMessage}
              className="bg-white border border-slate-300 hover:bg-slate-50 px-4 py-2 rounded-lg text-sm"
            >
              Copy Message
            </button>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          This uses the report format from your current data. In demo mode it uses local demo data; in Supabase mode it reads the synced Supabase data.
        </p>
        <textarea
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          rows={14}
          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono"
          placeholder="Click Generate Today's Report to preview the message..."
        />
      </div>
    </div>
  );
}
