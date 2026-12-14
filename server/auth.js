import crypto from "node:crypto";

const COOKIE_NAME = "runway_admin_session";
const SESSION_LIFETIME_SECONDS = 60 * 60 * 12;

function timingSafeEqual(left, right) {
  const leftHash = crypto.createHash("sha256").update(left).digest();
  const rightHash = crypto.createHash("sha256").update(right).digest();
  return crypto.timingSafeEqual(leftHash, rightHash);
}

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }
  return secret;
}

function encode(value) {
  return Buffer.from(value).toString("base64url");
}

function decode(value) {
  return Buffer.from(value, "base64url").toString("utf8");
}

export function verifyAdminPassword(password) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) throw new Error("ADMIN_PASSWORD is not configured.");
  return timingSafeEqual(String(password), expected);
}

export function createSessionToken() {
  const payload = encode(
    JSON.stringify({
      exp: Math.floor(Date.now() / 1000) + SESSION_LIFETIME_SECONDS,
      nonce: crypto.randomBytes(16).toString("hex"),
    }),
  );
  const signature = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function verifySessionToken(token) {
  if (!token || !token.includes(".")) return false;
  const [payload, signature] = token.split(".");
  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (signatureBuffer.length !== expectedBuffer.length) return false;
  if (!crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) return false;

  try {
    const parsed = JSON.parse(decode(payload));
    return (
      typeof parsed.exp === "number" &&
      parsed.exp > Math.floor(Date.now() / 1000) &&
      typeof parsed.nonce === "string"
    );
  } catch {
    return false;
  }
}

function parseCookies(header = "") {
  return Object.fromEntries(
    header
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const separator = part.indexOf("=");
        return [
          part.slice(0, separator),
          decodeURIComponent(part.slice(separator + 1)),
        ];
      }),
  );
}

export function getSessionFromRequest(request) {
  const cookies = parseCookies(request.headers.cookie);
  return cookies[COOKIE_NAME] ?? "";
}

export function isAdminRequest(request) {
  return verifySessionToken(getSessionFromRequest(request));
}

function isSecureRequest(request) {
  return (
    process.env.VERCEL_ENV === "production" ||
    request.headers["x-forwarded-proto"] === "https"
  );
}

export function createSessionCookie(request, token) {
  const secure = isSecureRequest(request) ? "; Secure" : "";
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_LIFETIME_SECONDS}${secure}`;
}

export function clearSessionCookie(request) {
  const secure = isSecureRequest(request) ? "; Secure" : "";
  return `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`;
}
