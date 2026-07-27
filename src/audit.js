const axios = require("axios");
const cheerio = require("cheerio");

const FETCH_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 5;

/**
 * Custom error class so the server layer can tell "our fault" apart from
 * "the target site's fault" and map each to the right HTTP status + message.
 */
class AuditError extends Error {
  constructor(message, code, status = 400) {
    super(message);
    this.name = "AuditError";
    this.code = code; // machine-readable error code for the API contract
    this.status = status; // HTTP status the API should respond with
  }
}

/**
 * Validates a user-supplied URL string.
 * Throws AuditError with code INVALID_URL if it isn't a well-formed http(s) URL.
 * Returns a normalized URL string (with protocol) on success.
 */
function validateUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new AuditError("URL is required.", "INVALID_URL", 400);
  }

  let candidate = rawUrl.trim();

  // If someone types "example.com" with no scheme at all, be forgiving and
  // assume https. But if they DID supply a scheme (e.g. "ftp://..."),
  // leave it alone so the protocol check below can reject it properly.
  const hasAnyScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(candidate);
  if (!hasAnyScheme) {
    candidate = `https://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch (err) {
    throw new AuditError(`"${rawUrl}" is not a valid URL.`, "INVALID_URL", 400);
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new AuditError(
      `Unsupported protocol "${parsed.protocol}". Only http and https are allowed.`,
      "INVALID_URL",
      400
    );
  }

  // Block obviously unsafe/local targets (basic SSRF guard).
  const hostname = parsed.hostname.toLowerCase();
  const blockedHosts = ["localhost", "0.0.0.0", "127.0.0.1", "::1"];
  const isPrivateIp =
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname);

  if (blockedHosts.includes(hostname) || isPrivateIp) {
    throw new AuditError(
      "URLs pointing at local or private network addresses are not allowed.",
      "INVALID_URL",
      400
    );
  }

  return parsed.toString();
}

/**
 * Pure parsing function: takes raw HTML + content-type, returns the report's
 * content-derived fields. No network I/O in here on purpose, so it can be
 * unit-tested with plain strings.
 */
function extractMetrics(html, contentType = "text/html") {
  if (!contentType.toLowerCase().includes("html")) {
    throw new AuditError(
      `Expected an HTML page but got content-type "${contentType}".`,
      "NOT_HTML",
      422
    );
  }

  const $ = cheerio.load(html);

  const title = $("head > title").first().text().trim() || null;

  const metaDescription =
    $('head > meta[name="description"]').attr("content")?.trim() || null;

  const h1Count = $("h1").length;

  const images = $("img");
  let imagesMissingAlt = 0;
  images.each((_, el) => {
    const alt = $(el).attr("alt");
    if (alt === undefined || alt.trim() === "") {
      imagesMissingAlt += 1;
    }
  });

  // Approximate word count: strip script/style/noscript, take visible text,
  // split on whitespace. "Approximate" because we don't try to replicate a
  // browser's rendering (e.g. content injected client-side via JS won't count).
  $("script, style, noscript").remove();
  const bodyText = $("body").text().replace(/\s+/g, " ").trim();
  const wordCount = bodyText.length === 0 ? 0 : bodyText.split(" ").length;

  return {
    title,
    metaDescription,
    h1Count,
    imageCount: images.length,
    imagesMissingAlt,
    wordCount,
  };
}

/**
 * Full audit: validates the URL, fetches it, times the request, and merges
 * network-derived fields (status, responseTimeMs) with content-derived
 * fields (from extractMetrics).
 */
async function auditUrl(rawUrl) {
  const url = validateUrl(rawUrl);

  const startedAt = Date.now();
  let response;

  try {
    response = await axios.get(url, {
      timeout: FETCH_TIMEOUT_MS,
      maxRedirects: MAX_REDIRECTS,
      // Treat any status the server returns as "successful fetch" so we can
      // report the real status code instead of throwing on 404/500 etc.
      validateStatus: () => true,
      headers: {
        "User-Agent": "PagePulse/1.0 (+https://digitalheroesco.com)",
      },
      responseType: "text",
    });
  } catch (err) {
    if (err.code === "ECONNABORTED") {
      throw new AuditError(
        `Request to ${url} timed out after ${FETCH_TIMEOUT_MS}ms.`,
        "TIMEOUT",
        504
      );
    }
    if (err.code === "ENOTFOUND" || err.code === "EAI_AGAIN") {
      throw new AuditError(`Could not resolve host for ${url}.`, "DNS_ERROR", 502);
    }
    if (err.code === "ECONNREFUSED") {
      throw new AuditError(`Connection refused by ${url}.`, "CONNECTION_REFUSED", 502);
    }
    throw new AuditError(
      `Failed to fetch ${url}: ${err.message}`,
      "FETCH_FAILED",
      502
    );
  }

  const responseTimeMs = Date.now() - startedAt;
  const contentType = response.headers["content-type"] || "";

  // extractMetrics throws AuditError NOT_HTML for non-HTML responses; let it propagate.
  const metrics = extractMetrics(response.data, contentType);

  return {
    url,
    httpStatus: response.status,
    responseTimeMs,
    ...metrics,
  };
}

module.exports = { AuditError, validateUrl, extractMetrics, auditUrl };
