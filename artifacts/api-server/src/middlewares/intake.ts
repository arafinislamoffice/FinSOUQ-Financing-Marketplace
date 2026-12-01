import { randomBytes, createHash } from "node:crypto";
import type { Request, Response, NextFunction } from "express";

// Anonymous browser-scoped access, not an account or identity verification.
export function browserOwner(req: Request, res: Response): string {
  const existing: unknown = req.cookies?.finsouq_browser;
  const token = typeof existing === "string" && /^[a-f0-9]{64}$/.test(existing)
    ? existing
    : randomBytes(32).toString("hex");
  if (token !== existing) {
    res.cookie("finsouq_browser", token, {
      httpOnly: true,
      secure: req.secure || req.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https",
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60 * 1000,
      path: "/api",
    });
  }
  return createHash("sha256").update(token).digest("hex");
}

const windows = new Map<string, { count: number; expires: number }>();
export function intakeGuard(req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "GET") { next(); return; }
  if (req.get("sec-fetch-site") === "cross-site") {
    res.status(403).json({ error: "Please submit from the FinSOUQ website." }); return;
  }
  const now = Date.now();
  if (windows.size > 10000) {
    for (const [key, value] of windows) if (value.expires < now) windows.delete(key);
    if (windows.size > 10000) { res.status(503).json({ error: "Please try again shortly." }); return; }
  }
  const key = req.ip ?? "unknown";
  let window = windows.get(key);
  if (!window || window.expires < now) {
    window = { count: 0, expires: now + 60000 };
    windows.set(key, window);
  }
  if (++window.count > 40) {
    res.setHeader("Retry-After", "60");
    res.status(429).json({ error: "Too many requests. Please wait a minute." }); return;
  }
  next();
}
