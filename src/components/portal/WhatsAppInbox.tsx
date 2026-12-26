"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  Send,
  RefreshCw,
  MessageCircle,
  ExternalLink,
  Phone,
  Clock,
  CheckCircle2,
  AlertCircle,
  CalendarPlus,
  ChevronLeft,
  Hand,
} from "lucide-react";

type WaThreadMessage = {
  id: string;
  direction: "inbound" | "outbound" | "template";
  template: string;
  label?: string;
  text: string;
  status: string;
  at: string;
};

type WaThread = {
  phone: string;
  waKey: string;
  name: string;
  patientId: string | null;
  lastMessage: string;
  lastAt: string;
  lastInboundAt: string | null;
  windowOpen: boolean;
  messages: WaThreadMessage[];
};

const QUICK_REPLIES = [
  "Hello! Thank you for reaching out to Dr. Sharmistha Bhattacharyya's Clinic. How may we help you today?",
  "Our consultations are available Monday to Saturday, 10:00 AM – 10:00 PM IST (with 30-min evening slots after 8:00 PM).",
  "Please share any prior reports or photos here so Dr. Sharmistha can review them before your session.",
  "You can pick your preferred slot anytime using the button below — your Google Meet link is sent instantly.",
];

function fmtTimeShort(iso: string) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true })
    : d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
}

export function WhatsAppInbox({ initialPhone = "" }: { initialPhone?: string }) {
  const [threads, setThreads] = useState<WaThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string>("");
  const [query, setQuery] = useState("");
  const [text, setText] = useState("");
  const [includeBookBtn, setIncludeBookBtn] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendingHello, setSendingHello] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [newPhone, setNewPhone] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const r = await fetch("/api/staff/messages", { cache: "no-store" });
      const data = await r.json();
      if (data.ok && Array.isArray(data.threads)) {
        setThreads(data.threads);
        if (initialPhone) {
          const digits = initialPhone.replace(/\D+/g, "");
          const hit = (data.threads as WaThread[]).find((t) => t.waKey.endsWith(digits.slice(-10)));
          if (hit) setSelectedKey((cur) => cur || hit.waKey);
          else setNewPhone((cur) => cur || initialPhone);
        } else {
          setSelectedKey((cur) => cur || data.threads[0]?.waKey || "");
        }
      }
    } catch {
      /* ignore transient poll error */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [initialPhone]);

  useEffect(() => {
    void loadThreads(false);
    const id = setInterval(() => void loadThreads(true), 12_000);
    return () => clearInterval(id);
  }, [loadThreads]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q) ||
        t.lastMessage.toLowerCase().includes(q),
    );
  }, [threads, query]);

  const active = threads.find((t) => t.waKey === selectedKey) ?? null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [active?.messages.length]);

  async function sendHelloTemplate() {
    const targetPhone = active?.phone || newPhone.trim();
    if (!targetPhone || sendingHello) return;
    setSendingHello(true);
    setStatusMsg(null);
    try {
      const r = await fetch("/api/staff/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start_conversation",
          to: targetPhone,
          name: active?.name,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.ok) {
        setStatusMsg({ ok: false, text: data.error || "Could not send Hello template." });
        return;
      }
      setStatusMsg({
        ok: true,
        text: "Hello template sent! Once the patient taps Hello, this chat opens for 24h free-form replies.",
      });
      await loadThreads(true);
      const digits = targetPhone.replace(/\D+/g, "");
      if (digits) setSelectedKey(digits.length === 10 ? `91${digits}` : digits);
    } catch {
      setStatusMsg({ ok: false, text: "Network error while sending Hello template." });
    } finally {
      setSendingHello(false);
    }
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    const targetPhone = active?.phone || newPhone.trim();
    if (!targetPhone || !text.trim() || sending) return;
    setSending(true);
    setStatusMsg(null);
    try {
      const r = await fetch("/api/staff/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reply", to: targetPhone, text: text.trim(), includeBookButton: includeBookBtn }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.ok) {
        setStatusMsg({ ok: false, text: data.error || "Could not send message." });
        return;
      }
      setText("");
      setIncludeBookBtn(false);
      setStatusMsg({ ok: true, text: "Sent via WhatsApp Cloud API." });
      await loadThreads(true);
      const digits = targetPhone.replace(/\D+/g, "");
      if (digits) setSelectedKey(digits.length === 10 ? `91${digits}` : digits);
    } catch {
      setStatusMsg({ ok: false, text: "Network error while sending." });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_1fr] xl:grid-cols-[22rem_1fr] min-h-[68vh]">
      {/* Left: Conversation Threads */}
      <aside className={`solid flex flex-col overflow-hidden ${selectedKey ? "hidden lg:flex" : "flex"}`}>
        <div className="border-b border-p-border p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-p-primary">Conversations ({threads.length})</h2>
            <button
              type="button"
              onClick={() => void loadThreads(false)}
              className="grid size-9 place-items-center rounded-xl border border-p-border bg-white text-p-muted hover:text-p-primary"
              aria-label="Refresh inbox"
            >
              <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-p-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone, message…"
              className="p-input !min-h-10 !pl-9 text-xs"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-p-border/70">
          {loading ? (
            <p className="p-6 text-center text-xs text-p-muted">Loading WhatsApp threads…</p>
          ) : filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-p-muted">No WhatsApp messages yet.</p>
          ) : (
            filtered.map((t) => {
              const isAct = t.waKey === selectedKey;
              return (
                <button
                  key={t.waKey}
                  type="button"
                  onClick={() => {
                    setSelectedKey(t.waKey);
                    setStatusMsg(null);
                  }}
                  className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                    isAct ? "bg-p-mint/90 border-l-4 border-p-primary" : "hover:bg-p-bg"
                  }`}
                >
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-p-primary text-xs font-semibold text-white">
                    {t.name.replace(/[^a-zA-Z]/g, "").slice(0, 1).toUpperCase() || "P"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-p-text">{t.name}</span>
                      <span className="shrink-0 text-[10px] text-p-muted">{fmtTimeShort(t.lastAt)}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-p-muted">{t.lastMessage}</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          t.windowOpen
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                        }`}
                      >
                        <span className={`size-1.5 rounded-full ${t.windowOpen ? "bg-emerald-500" : "bg-amber-500"}`} />
                        {t.windowOpen ? "24h reply open" : "Template window"}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right: Live Chat Window */}
      <section className={`solid flex flex-col overflow-hidden ${selectedKey || newPhone ? "flex" : "hidden lg:flex"}`}>
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-p-border bg-white px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedKey("")}
              className="grid size-9 place-items-center rounded-xl border border-p-border lg:hidden"
              aria-label="Back to conversations"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-p-primary">
                {active ? active.name : "New WhatsApp Message"}
              </h2>
              <p className="text-xs text-p-muted truncate">
                {active ? active.phone : "Enter a patient number with country code below"}
              </p>
            </div>
          </div>

          {active && (
            <div className="flex flex-wrap items-center gap-2">
              <a href={`tel:${active.phone}`} className="p-btn p-btn-ghost !min-h-9 px-3 text-xs">
                <Phone size={13} aria-hidden /> Call
              </a>
              <a
                href={`https://wa.me/${active.waKey}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-btn p-btn-ghost !min-h-9 px-3 text-xs"
              >
                <ExternalLink size={13} aria-hidden /> Open in WhatsApp
              </a>
              {active.patientId && (
                <Link href={`/staff/patients/${active.patientId}`} className="p-btn !min-h-9 px-3 text-xs">
                  Patient File
                </Link>
              )}
            </div>
          )}
        </header>

        {/* Window Status Banner with 1-Click Hello Opener Template */}
        {active && !active.windowOpen && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <Clock size={14} className="mt-0.5 shrink-0 text-amber-700" aria-hidden />
              <span>
                24h reply window is closed. Send the <strong>&ldquo;Hello&rdquo; opener template</strong> so the patient taps <strong>Hello</strong> to unlock live chat here — or use <strong>Open in WhatsApp</strong>.
              </span>
            </div>
            <button
              type="button"
              disabled={sendingHello}
              onClick={() => void sendHelloTemplate()}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-p-primary px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-p-primary/90 disabled:opacity-50"
            >
              <Hand size={13} aria-hidden />
              {sendingHello ? "Sending…" : "Send Hello Template"}
            </button>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 space-y-2.5 overflow-y-auto bg-p-bg/70 p-4 max-h-[54vh]">
          {active ? (
            active.messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.direction === "inbound" ? "items-start" : "items-end"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm whitespace-pre-wrap ${
                    m.direction === "inbound"
                      ? "rounded-bl-sm border border-p-border bg-white text-p-text"
                      : m.direction === "template"
                        ? "rounded-br-sm border border-p-primary/20 bg-p-mint text-p-text"
                        : "rounded-br-sm bg-p-primary text-white"
                  }`}
                >
                  {m.direction === "template" && m.label && (
                    <p className="mb-1 inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-p-primary border border-p-primary/15">
                      {m.label}
                    </p>
                  )}
                  <p className="leading-relaxed">{m.text}</p>
                  <p
                    className={`mt-1 text-[10px] ${
                      m.direction === "outbound" ? "text-white/70" : "text-p-muted"
                    }`}
                  >
                    {fmtTimeShort(m.at)}
                    {m.status === "failed" ? " · Failed" : m.direction === "template" ? " · Sent via Meta template" : ""}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center text-p-muted">
              <MessageCircle size={32} className="mb-2 opacity-40" aria-hidden />
              <p className="text-sm font-medium">Select a conversation or enter a phone number below.</p>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Quick Reply Snippets */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-p-border bg-white px-3 py-2 scrollbar-none">
          {QUICK_REPLIES.map((qr, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setText(qr);
                if (i === 3) setIncludeBookBtn(true);
              }}
              className="shrink-0 rounded-full border border-p-border bg-p-bg px-3 py-1 text-[11px] font-medium text-p-primary hover:border-p-primary hover:bg-p-mint transition-colors"
            >
              {["Greeting", "10 PM Hours", "Ask Reports", "Booking Link"][i]}
            </button>
          ))}
        </div>

        {/* Composer */}
        <form onSubmit={sendReply} className="border-t border-p-border bg-white p-3 space-y-2">
          {!active && (
            <div className="flex flex-wrap gap-2">
              <input
                required
                placeholder="Patient phone (e.g. +91 82870 34496)"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="p-input flex-1 !min-h-10 text-xs"
              />
              <button
                type="button"
                disabled={sendingHello || !newPhone.trim()}
                onClick={() => void sendHelloTemplate()}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                <Hand size={13} aria-hidden />
                {sendingHello ? "Sending…" : "Send Hello Template"}
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendReply(e);
                }
              }}
              placeholder="Type your WhatsApp reply… (Enter to send, Shift+Enter for new line)"
              className="p-input flex-1 text-sm resize-none"
              maxLength={1000}
            />
            <button
              type="submit"
              disabled={sending || !text.trim() || (!active && !newPhone.trim())}
              className="p-btn !min-h-11 px-4 shrink-0"
            >
              <Send size={15} aria-hidden />
              <span className="hidden sm:inline">{sending ? "Sending…" : "Send"}</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-p-muted">
              <input
                type="checkbox"
                checked={includeBookBtn}
                onChange={(e) => setIncludeBookBtn(e.target.checked)}
                className="rounded accent-p-primary"
              />
              <CalendarPlus size={13} aria-hidden /> Attach &ldquo;Book Consultation&rdquo; button
            </label>
            {statusMsg && (
              <span className={`inline-flex items-center gap-1 font-medium ${statusMsg.ok ? "text-emerald-700" : "text-rose-700"}`}>
                {statusMsg.ok ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                {statusMsg.text}
              </span>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
