const path = require("path");
const express = require("express");
const cors = require("cors");
const { auditUrl, AuditError } = require("./audit");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

/**
 * POST /api/audit
 * Body: { "url": "https://example.com" }
 * Success 200: { "url", "httpStatus", "responseTimeMs", "title",
 *                "metaDescription", "h1Count", "imageCount",
 *                "imagesMissingAlt", "wordCount" }
 * Failure 4xx/5xx: { "error": { "code", "message" } }
 * See README.md for the full API contract.
 */
app.post("/api/audit", async (req, res) => {
  const { url } = req.body || {};

  try {
    const report = await auditUrl(url);
    res.status(200).json(report);
  } catch (err) {
    if (err instanceof AuditError) {
      return res.status(err.status).json({
        error: { code: err.code, message: err.message },
      });
    }
    // Anything unexpected: never let it crash the process, never leak internals.
    console.error("Unexpected error in /api/audit:", err);
    res.status(500).json({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong while auditing that URL." },
    });
  }
});

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

// Catch malformed JSON bodies etc. instead of letting Express default-crash-log.
app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: { code: "BAD_JSON", message: "Request body must be valid JSON." } });
  }
  console.error("Unhandled error:", err);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Unexpected server error." } });
});

app.listen(PORT, () => {
  console.log(`Page Pulse server listening on http://localhost:${PORT}`);
});

module.exports = app;
