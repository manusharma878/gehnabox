import { NextResponse } from "next/server";
import { concierge, type ChatMessage } from "@/lib/server/concierge";

/** POST /api/concierge  Body: { messages: [{ role: "user" | "assistant", content }] }  (public: reads the public catalogue only) */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { messages?: unknown } | null;
  const raw = Array.isArray(body?.messages) ? body.messages : [];
  const messages: ChatMessage[] = raw
    .filter((m): m is ChatMessage => !!m && typeof m === "object" && ((m as ChatMessage).role === "user" || (m as ChatMessage).role === "assistant") && typeof (m as ChatMessage).content === "string")
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 500) }));
  if (!messages.some((m) => m.role === "user" && m.content.trim())) {
    return NextResponse.json({ error: "Say something and I'll help." }, { status: 400 });
  }
  try {
    return NextResponse.json(await concierge(messages), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("concierge failed", e);
    return NextResponse.json({ reply: "Sorry, I hit a snag. Please try again in a moment.", products: [], source: "rules" });
  }
}
