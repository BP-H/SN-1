import { NextResponse } from "next/server";

// Retired public prompt endpoint. Never parse prompts or accept browser keys.
export function POST() {
  return NextResponse.json(
    {
      reply: "Use a signed-in delegate in AI Genesis.",
      ai_configured: false,
      used_key_source: "none",
      client_keys_allowed: false,
    },
    { status: 410, headers: { "Cache-Control": "private, no-store" } },
  );
}
