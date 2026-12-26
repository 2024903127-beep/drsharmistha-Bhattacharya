"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  MessageCircle,
  X,
  Send,
  RotateCcw,
  Phone,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";

type ChatAction = {
  label: string;
  href?: string;
  external?: boolean;
  kind?: "primary" | "secondary" | "whatsapp" | "callback";
  prompt?: string;
};

type ChatMessage = {
  id: string;
  role: "bot" | "user";
  text: string;
  highlights?: string[];
  actions?: ChatAction[];
  suggestions?: string[];
  showCallbackForm?: boolean;
  urgent?: boolean;
};

const TEASER_DISMISS_KEY = "dsb_chat_teaser_dismissed";

const INITIAL_CHIPS = [
  "Explore Treatments",
  "Where can I book a consultation?",
  "How do I know which treatment is suitable for me?",
];

const WELCOME_MSG: ChatMessage = {
  id: "welcome",
  role: "bot",
  text: "Welcome! I'm Dr. Sharmistha's Clinical Concierge.\n\nI can help you explore procedures, understand recovery and hospital safety, check consultation hours (Mon–Sat, 10 AM – 10 PM IST), or guide you to book a private 1:1 consultation.",
  suggestions: INITIAL_CHIPS,
};

function makeId() {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function CallbackMiniForm({ onSubmitted }: { onSubmitted: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          message: note.trim() || "Requested callback via website concierge chat",
          service: "General consultation",
          website_hp: "",
          attribution: {
            utm_source: "chatbot",
            landing_page: typeof window !== "undefined" ? window.location.href : "",
            referrer: typeof document !== "undefined" ? document.referrer : "",
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setErr(data.error || "Please check your name and phone number.");
        return;
      }
      setDone(true);
      onSubmitted();
    } catch {
      setErr("Network error. Please try again or use WhatsApp.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
        <span>Thank you! Dr. Sharmistha&rsquo;s coordination team will contact you shortly.</span>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-2.5 space-y-2 rounded-xl border border-forest/15 bg-white p-3">
      <input
        required
        minLength={2}
        placeholder="Your full name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-full rounded-lg border border-forest/20 bg-ivory/40 px-3 py-2 text-xs text-ink placeholder:text-stone/70 focus:border-forest focus:outline-none"
      />
      <input
        required
        inputMode="tel"
        placeholder="+91 98765 43210 or country code"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        className="w-full rounded-lg border border-forest/20 bg-ivory/40 px-3 py-2 text-xs text-ink placeholder:text-stone/70 focus:border-forest focus:outline-none"
      />
      <input
        placeholder="Procedure or preferred time (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="w-full rounded-lg border border-forest/20 bg-ivory/40 px-3 py-2 text-xs text-ink placeholder:text-stone/70 focus:border-forest focus:outline-none"
      />
      {err && <p className="text-[11px] font-medium text-rose-700">{err}</p>}
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-lg bg-forest px-3 py-2 text-xs font-semibold text-ivory transition-colors hover:bg-forest-deep disabled:opacity-60"
      >
        {busy ? "Sending..." : "Request callback"}
      </button>
    </form>
  );
}

export function ClinicChatbot() {
  const [open, setOpen] = useState(false);
  const [showTeaser, setShowTeaser] = useState(false);
  const [unread, setUnread] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MSG]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reveal editorial teaser bubble cleanly on desktop after a short pause (respects dismiss)
  useEffect(() => {
    try {
      if (sessionStorage.getItem(TEASER_DISMISS_KEY) === "1") {
        setUnread(false);
        return;
      }
    } catch {}
    const timer = window.setTimeout(() => {
      if (window.innerWidth >= 1024) {
        setShowTeaser(true);
      }
    }, 1400);
    return () => window.clearTimeout(timer);
  }, []);

  // Scroll smoothly to latest message
  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [open, messages, typing]);

  // Escape closes open drawer
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const dismissTeaser = useCallback(() => {
    setShowTeaser(false);
    setUnread(false);
    try {
      sessionStorage.setItem(TEASER_DISMISS_KEY, "1");
    } catch {}
  }, []);

  const sendMessage = useCallback(async (raw: string) => {
    const text = raw.trim();
    if (!text) return;

    setOpen(true);
    setShowTeaser(false);
    setUnread(false);
    setInput("");
    try {
      sessionStorage.setItem(TEASER_DISMISS_KEY, "1");
    } catch {}

    setMessages((prev) => [...prev, { id: makeId(), role: "user", text }]);
    setTyping(true);

    try {
      const [res] = await Promise.all([
        fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text }),
        }),
        new Promise((r) => setTimeout(r, 380)),
      ]);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: makeId(),
            role: "bot",
            text: data.error || "I couldn't fetch a reply right now. Please try again or reach our desk directly on WhatsApp.",
            suggestions: ["Request a callback", "Clinic locations"],
          },
        ]);
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: makeId(),
          role: "bot",
          ...data.reply,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: makeId(),
          role: "bot",
          text: "It looks like there's a connection issue. Please try again or connect directly with our clinic desk on WhatsApp.",
          actions: [
            {
              label: "Message on WhatsApp",
              href: "https://wa.me/917838756141",
              external: true,
              kind: "whatsapp",
            },
          ],
          suggestions: INITIAL_CHIPS,
        },
      ]);
    } finally {
      setTyping(false);
    }
  }, []);

  const openChat = useCallback(() => {
    setOpen((v) => !v);
    setShowTeaser(false);
    setUnread(false);
    try {
      sessionStorage.setItem(TEASER_DISMISS_KEY, "1");
    } catch {}
    window.setTimeout(() => inputRef.current?.focus(), 180);
  }, []);

  const resetChat = useCallback(() => {
    setMessages([WELCOME_MSG]);
    setInput("");
    setTyping(false);
  }, []);

  const latestBot = [...messages].reverse().find((m) => m.role === "bot");

  return (
    <div className="pointer-events-none fixed bottom-20 right-4 z-40 flex flex-col items-end gap-3 md:bottom-6 md:right-6">
      {/* Desktop Welcome Teaser Bubble + Quick Chips (matching editorial concierge style) */}
      {!open && showTeaser && (
        <div
          className="pointer-events-auto hidden w-[19.5rem] flex-col items-end gap-2.5 lg:flex"
          role="region"
          aria-label="Clinical concierge quick start"
        >
          <button
            type="button"
            onClick={dismissTeaser}
            aria-label="Dismiss welcome message"
            className="grid size-7 place-items-center rounded-full border border-forest/15 bg-white text-stone shadow-md transition-colors hover:border-forest hover:text-forest"
          >
            <X className="size-3.5" aria-hidden />
          </button>

          <button
            type="button"
            onClick={openChat}
            className="w-full rounded-2xl border border-forest/10 bg-white/95 p-4 text-left shadow-[0_14px_40px_rgba(15,43,35,0.14)] backdrop-blur-md transition-transform hover:-translate-y-0.5"
          >
            <p className="text-[13px] leading-relaxed text-ink">
              Welcome! I&rsquo;m here to help you learn about Dr. Sharmistha&rsquo;s specialist procedures, consultation process, and clinic locations across Delhi NCR.
            </p>
            <p className="mt-2.5 text-[13px] font-medium text-forest">How can I assist you today?</p>
          </button>

          <div className="flex flex-col items-end gap-2">
            {INITIAL_CHIPS.map((chip, idx) => (
              <button
                key={chip}
                type="button"
                onClick={() => void sendMessage(chip)}
                className={`max-w-[17rem] rounded-xl px-4 py-2.5 text-right text-xs font-medium shadow-[0_8px_24px_rgba(15,43,35,0.12)] transition-all hover:-translate-y-0.5 ${
                  idx === INITIAL_CHIPS.length - 1
                    ? "bg-forest text-ivory hover:bg-forest-deep"
                    : "border border-forest/20 bg-white text-forest hover:border-forest"
                }`}
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Full Interactive Chat Window */}
      {open && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="Dr. Sharmistha Clinical Concierge"
          className="pointer-events-auto flex h-[min(34rem,calc(100dvh-7.5rem))] w-[min(24.5rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-forest/15 bg-ivory shadow-[0_24px_70px_rgba(15,43,35,0.24)]"
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-3 bg-forest px-4 py-3.5 text-ivory">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative size-10 shrink-0 overflow-hidden rounded-full border border-gold/40 bg-ivory">
                <img
                  src="/assets/doctor-cutout.webp"
                  alt=""
                  className="size-full object-cover object-top"
                />
                <span className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-forest bg-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-base leading-tight text-ivory">Clinical Concierge</p>
                <p className="flex items-center gap-1 text-[11px] text-ivory/75">
                  <Sparkles className="size-3 text-gold" aria-hidden />
                  Instant answers · Dr. Sharmistha
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={resetChat}
                title="Start new conversation"
                aria-label="Start new conversation"
                className="grid size-8 place-items-center rounded-full text-ivory/75 transition-colors hover:bg-white/10 hover:text-ivory"
              >
                <RotateCcw className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="grid size-8 place-items-center rounded-full text-ivory/75 transition-colors hover:bg-white/10 hover:text-ivory"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </header>

          {/* Messages */}
          <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-sm ${
                    m.role === "user"
                      ? "rounded-br-sm bg-forest text-ivory"
                      : m.urgent
                        ? "rounded-bl-sm border border-rose-300 bg-rose-50 text-rose-950"
                        : "rounded-bl-sm border border-forest/10 bg-white text-ink"
                  }`}
                >
                  {m.urgent && (
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-rose-800">
                      <AlertTriangle className="size-3.5" aria-hidden /> Urgent Safety Advice
                    </p>
                  )}
                  <p className="whitespace-pre-line">{m.text}</p>

                  {m.highlights && m.highlights.length > 0 && (
                    <ul className="mt-2.5 space-y-1.5 border-t border-forest/10 pt-2 text-[12px] text-stone">
                      {m.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-gold" aria-hidden />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {m.showCallbackForm && (
                    <CallbackMiniForm onSubmitted={() => {}} />
                  )}

                  {m.actions && m.actions.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {m.actions.map((act) => {
                        const cls =
                          act.kind === "primary"
                            ? "bg-forest text-ivory hover:bg-forest-deep"
                            : act.kind === "whatsapp"
                              ? "border border-emerald-600/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                              : "border border-forest/20 bg-ivory text-forest hover:border-forest";
                        if (act.kind === "callback" && act.prompt) {
                          return (
                            <button
                              key={act.label}
                              type="button"
                              onClick={() => void sendMessage(act.prompt!)}
                              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${cls}`}
                            >
                              <Phone className="size-3" aria-hidden />
                              {act.label}
                            </button>
                          );
                        }
                        if (act.external && act.href) {
                          return (
                            <a
                              key={act.label}
                              href={act.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${cls}`}
                            >
                              {act.label}
                              <ArrowUpRight className="size-3" aria-hidden />
                            </a>
                          );
                        }
                        return act.href ? (
                          <Link
                            key={act.label}
                            href={act.href}
                            onClick={() => setOpen(false)}
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${cls}`}
                          >
                            {act.label}
                          </Link>
                        ) : null;
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {typing && (
              <div className="flex items-start">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-forest/10 bg-white px-4 py-3 shadow-sm">
                  <span className="size-1.5 animate-bounce rounded-full bg-forest/50 [animation-delay:0ms]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-forest/50 [animation-delay:140ms]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-forest/50 [animation-delay:280ms]" />
                </div>
              </div>
            )}

            {/* Dynamic contextual quick-reply chips */}
            {!typing && latestBot?.suggestions && latestBot.suggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {latestBot.suggestions.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void sendMessage(chip)}
                    className="rounded-full border border-forest/20 bg-white px-3 py-1.5 text-[11px] font-medium text-forest transition-colors hover:border-forest hover:bg-forest hover:text-ivory"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="border-t border-forest/10 bg-white px-3 py-2.5"
          >
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about rhinoplasty, recovery, slots..."
                maxLength={500}
                className="min-w-0 flex-1 rounded-full border border-forest/20 bg-ivory/60 px-4 py-2 text-sm text-ink placeholder:text-stone/70 focus:border-forest focus:outline-none sm:text-xs"
              />
              <button
                type="submit"
                disabled={!input.trim() || typing}
                aria-label="Send message"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-forest text-ivory transition-all hover:bg-forest-deep disabled:opacity-40"
              >
                <Send className="size-4" aria-hidden />
              </button>
            </div>
            <p className="mt-1.5 text-center text-[10px] text-stone/80">
              Educational guidance only — not medical advice or diagnosis.
            </p>
          </form>
        </section>
      )}

      {/* Floating Circular Launcher Button */}
      <button
        type="button"
        onClick={openChat}
        aria-label={open ? "Close clinical concierge chat" : "Open clinical concierge chat"}
        aria-expanded={open}
        className="pointer-events-auto relative grid size-14 place-items-center rounded-full bg-forest text-ivory shadow-[0_12px_32px_rgba(15,43,35,0.32)] ring-1 ring-gold/30 transition-all duration-300 hover:scale-105 hover:bg-forest-deep active:scale-95"
      >
        {open ? <X className="size-6" aria-hidden /> : <MessageCircle className="size-6" aria-hidden />}
        {!open && unread && (
          <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-rose-600 text-[10px] font-bold text-white shadow ring-2 ring-white">
            1
          </span>
        )}
      </button>
    </div>
  );
}
