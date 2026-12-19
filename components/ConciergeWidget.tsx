"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { SafeImage } from "@/components/SafeImage";
import { formatINR } from "@/lib/pricing";

interface Card { slug: string; name: string; image: string; price: number; purity: string | null; metal: string; category: string }
interface Msg { role: "user" | "assistant"; content: string; products?: Card[] }

/** Dispatched by the navbar Help button. */
export const OPEN_GEHNI_EVENT = "gehnabox:open-gehni";

const CHIPS = [
  "Find a gift under ₹25,000",
  "22K vs 18K gold purity guide",
  "Everyday wear recommendations",
  "Check gold/silver pricing",
];
const GREETING: Msg = {
  role: "assistant",
  content: "Namaste, I'm Gehni, your GehnaBox concierge. Ask me for gift ideas, purity advice, or pieces within your budget.",
};

/** **bold** and line breaks only; everything else is plain text (no HTML injection). */
function Text({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <span key={i} className="block min-h-[1em]">
          {line.split(/(\*\*[^*]+\*\*)/g).map((p, j) => p.startsWith("**") ? <strong key={j}>{p.slice(2, -2)}</strong> : p)}
        </span>
      ))}
    </>
  );
}

export function ConciergeWidget() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([GREETING]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy, open]);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => {
    const openIt = () => setOpen(true);
    window.addEventListener(OPEN_GEHNI_EVENT, openIt);
    return () => window.removeEventListener(OPEN_GEHNI_EVENT, openIt);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (path.startsWith("/admin") || /\/certificate$/.test(path)) return null;

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/concierge", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }),
      });
      const data = await res.json();
      setMsgs([...next, { role: "assistant", content: data.reply ?? data.error ?? "Sorry, something went wrong.", products: data.products }]);
    } catch {
      setMsgs([...next, { role: "assistant", content: "I couldn't connect just now. Please check your connection and try again." }]);
    } finally { setBusy(false); }
  }

  return (
    <div className="print:hidden flex flex-col items-end gap-3" style={{ position: "fixed", bottom: 24, right: 24, zIndex: 9999 }}>
      <section
        role="dialog" aria-label="Gehni, GehnaBox concierge" aria-hidden={!open}
        className={`flex h-[min(34rem,calc(100dvh-8.5rem))] w-[min(23rem,calc(100vw-2rem))] origin-bottom-right flex-col overflow-hidden rounded-2xl border border-gold/40 bg-ivory shadow-2xl shadow-maroon/20 transition duration-200 ease-out ${open ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-3 scale-95 opacity-0"}`}
        {...(!open ? { inert: true } : {})}
      >
        <header className="flex items-center gap-3 bg-maroon px-4 py-3 text-white">
          <span className="flex size-9 items-center justify-center rounded-full border border-gold/70 font-serif text-lg text-gold" aria-hidden>A</span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-serif text-lg">Gehni</p>
            <p className="text-xs text-gold">GehnaBox concierge</p>
          </div>
          <button onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-3 py-4 text-sm" aria-live="polite">
          {msgs.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
              <div className={m.role === "user" ? "max-w-[85%] rounded-2xl rounded-br-sm bg-maroon px-3.5 py-2 text-white" : "max-w-[92%]"}>
                {m.role === "assistant" ? (
                  <div className="rounded-2xl rounded-bl-sm border border-gold/25 bg-white px-3.5 py-2 text-neutral-800"><Text text={m.content} /></div>
                ) : m.content}
                {m.products && m.products.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {m.products.map((p) => (
                      <li key={p.slug}>
                        <Link href={`/products/${p.slug}`} onClick={() => setOpen(false)}
                          className="flex items-center gap-3 rounded-xl border border-gold/30 bg-white p-2 transition hover:border-maroon hover:shadow-md">
                          <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-ivory">
                            <SafeImage src={p.image} alt="" fill sizes="56px" className="object-cover" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-neutral-900">{p.name}</span>
                            <span className="block truncate text-xs text-neutral-500">{p.category}{p.purity ? ` · ${p.purity}` : p.metal === "fashion" ? " · Fashion" : ""}</span>
                            <span className="block font-semibold text-maroon">{formatINR(p.price)}</span>
                          </span>
                          <span aria-hidden className="pr-1 text-gold-dark">›</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-sm border border-gold/25 bg-white px-3.5 py-3" role="status" aria-label="Gehni is typing">
              {[0, 150, 300].map((d) => <span key={d} className="size-1.5 animate-bounce rounded-full bg-gold" style={{ animationDelay: `${d}ms` }} />)}
            </div>
          )}
          {msgs.length === 1 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {CHIPS.map((c) => (
                <button key={c} onClick={() => send(c)} className="rounded-full border border-gold bg-white px-3 py-1.5 text-left text-xs text-maroon transition hover:bg-gold/15">{c}</button>
              ))}
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-center gap-2 border-t border-gold/25 bg-white p-3">
          <input ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} maxLength={300} aria-label="Message Gehni"
            placeholder="Ask about gifts, purity, budget…" className="min-w-0 flex-1 rounded-full border border-gold/40 bg-ivory px-4 py-2 text-sm outline-none focus:border-maroon" />
          <button type="submit" disabled={busy || !input.trim()} aria-label="Send message"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-maroon text-gold transition hover:bg-maroon/90 disabled:opacity-40">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
        </form>
      </section>

      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Close concierge chat" : "Chat with Gehni, our jewellery concierge"}
        className="flex h-14 items-center gap-2 rounded-full border border-gold bg-maroon px-5 text-white shadow-lg shadow-maroon/30 transition hover:scale-105 hover:bg-maroon/95">
        <span className="font-serif text-xl text-gold" aria-hidden>✦</span>
        <span className={`overflow-hidden whitespace-nowrap text-sm transition-all duration-200 ${open ? "max-w-0 opacity-0" : "max-w-24 opacity-100"}`}>Ask Gehni</span>
      </button>
    </div>
  );
}
