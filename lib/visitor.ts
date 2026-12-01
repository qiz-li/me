// Client side of the live visitor count (see app/api/visitor/route.ts).
// Both calls resolve to null on any failure, so the page can simply not show
// a number rather than show a wrong one.

export const TOTAL = 1_000_000;

export type VisitorState = { count: number; joined: boolean };

async function call(method: "GET" | "POST"): Promise<VisitorState | null> {
  try {
    const res = await fetch("/api/visitor", { method, cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<VisitorState>;
    return typeof body.count === "number" && Number.isFinite(body.count)
      ? { count: body.count, joined: body.joined === true }
      : null;
  } catch {
    return null;
  }
}

// The count, and whether this browser is already in it. Counts nobody.
export const peekVisitor = () => call("GET");

// Counts this browser (once — the server remembers it by cookie) and returns
// the count including it.
export const joinVisitor = () => call("POST");
