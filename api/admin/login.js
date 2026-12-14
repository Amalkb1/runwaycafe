import {
  createSessionCookie,
  createSessionToken,
  verifyAdminPassword,
} from "../../server/auth.js";
import {
  checkLoginRateLimit,
  resetLoginRateLimit,
} from "../../server/rate-limit.js";

function getIp(request) {
  const forwarded = request.headers["x-forwarded-for"];
  if (typeof forwarded === "string") return forwarded.split(",")[0].trim();
  return request.socket?.remoteAddress || "unknown";
}

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Method not allowed." });
  }

  const ip = getIp(request);
  const rateLimit = checkLoginRateLimit(ip);
  if (!rateLimit.allowed) {
    response.setHeader("Retry-After", String(rateLimit.retryAfter));
    return response.status(429).json({
      error: "Too many login attempts. Please try again later.",
    });
  }

  try {
    const password = request.body?.password;
    if (typeof password !== "string" || !verifyAdminPassword(password)) {
      return response.status(401).json({ error: "Incorrect admin password." });
    }
    resetLoginRateLimit(ip);
    response.setHeader("Set-Cookie", createSessionCookie(request, createSessionToken()));
    return response.status(200).json({ authenticated: true });
  } catch (error) {
    console.error("Admin login failed:", error);
    return response.status(500).json({
      error: "Admin login is not configured.",
    });
  }
}
