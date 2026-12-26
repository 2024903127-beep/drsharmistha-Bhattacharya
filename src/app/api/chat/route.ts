import { NextResponse } from "next/server";
import { z } from "zod";
import { getChatReply } from "@/lib/chatbot";
import { allow, clientIp } from "@/lib/ratelimit";

const schema = z.object({
  message: z.string().trim().min(1).max(500),
});

export async function POST(req: Request) {
  if (!(await allow(`chat:${clientIp(req)}`, 40, 60))) {
    return NextResponse.json(
      { ok: false, error: "Too many messages right now. Please pause a moment or reach us on WhatsApp." },
      { status: 429 },
    );
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Please type a short question." }, { status: 400 });
  }
  const reply = getChatReply(parsed.data.message);
  return NextResponse.json({ ok: true, reply });
}
