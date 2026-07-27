# Page Pulse

A small tool that audits any URL: fetches the page and returns HTTP status,
response time, title, meta description, H1 count, images missing `alt`
text, and an approximate word count.

Built for the Digital Heroes SDE internship task (Task A + Task B).

Live demo:https://page-pulse-pink-zeta.vercel.app/
Repo: https://github.com/SarikaDorepally/page-pulse

---

## Setup

Requires Node 18+.

```bash
git clone <your-repo-url>
cd page-pulse
npm install
npm start
```

The server starts on `http://localhost:3000` and also serves the frontend
at that same address (open it in a browser and paste a URL in).

Run the test suite:

```bash
npm test
```

### Environment
No environment variables or API keys are required — it's a stateless
fetch-and-parse tool with no external dependencies beyond the target site
itself.

---

## API Contract

### `POST /api/audit`

Request body

```json
{ "url": "https://example.com" }
```

`url` is required. If it's missing a scheme (`example.com` instead of
`https://example.com`), Page Pulse assumes `https://` and proceeds — this
is a convenience for people typing casually, not a silent failure.

**Success response — `200 OK`**

```json
{
  "url": "https://example.com/",
  "httpStatus": 200,
  "responseTimeMs": 184,
  "title": "Example Domain",
  "metaDescription": null,
  "h1Count": 1,
  "imageCount": 0,
  "imagesMissingAlt": 0,
  "wordCount": 28
}
```

| Field | Type | Notes |
|---|---|---|
| `url` | string | The normalized URL that was actually fetched |
| `httpStatus` | number | The status code the target server returned (Page Pulse reports it even if it's 404/500, it doesn't treat that as its own failure) |
| `responseTimeMs` | number | Wall-clock time for the fetch |
| `title` | string \| null | Contents of `<title>`, trimmed. `null` if absent |
| `metaDescription` | string \| null | Contents of `<meta name="description">`. `null` if absent |
| `h1Count` | number | Count of `<h1>` elements |
| `imageCount` | number | Total `<img>` elements found |
| `imagesMissingAlt` | number | Images with no `alt` attribute, or an empty one |
| `wordCount` | number | Approximate — see Design Decision 3 below |

Error response — `4xx` / `5xx`

```json
{ "error": { "code": "INVALID_URL", "message": "\"foo\" is not a valid URL." } }
```

| `code` | HTTP status | Meaning |
|---|---|---|
| `INVALID_URL` | 400 | Malformed URL, unsupported protocol, or blocked local/private target |
| `NOT_HTML` | 422 | The response's `content-type` wasn't HTML (e.g. a JSON API, an image) |
| `TIMEOUT` | 504 | Target didn't respond within 8 seconds |
| `DNS_ERROR` | 502 | Hostname couldn't be resolved |
| `CONNECTION_REFUSED` | 502 | Target actively refused the connection |
| `FETCH_FAILED` | 502 | Any other network-level failure |
| `BAD_JSON` | 400 | The request body itself wasn't valid JSON |
| `INTERNAL_ERROR` | 500 | Unexpected server-side error (logged, never crashes the process) |

### `GET /api/health`
Returns `{ "status": "ok" }`. Used for deployment platform health checks.

---

## Design Decisions

1. Parsing logic is a pure function, separate from the network call.
`extractMetrics(html, contentType)` in `src/audit.js` takes a string in and
returns data out — no `axios`, no I/O. `auditUrl()` is a thin wrapper that
fetches and then calls it. I split it this way specifically so the parsing
logic (the thing Task B asks to test) could be unit-tested with plain HTML
strings, instantly, with no network mocking required. The network-dependent
paths (timeouts, DNS failures, non-HTML responses arriving from a real
request) get their own separate integration tests using `nock` to simulate
the wire-level failure. Two different failure modes need two different
testing strategies, so I didn't force them into one test file.

2. Errors are a typed exception (`AuditError`), not string-matching.
Every predictable failure — bad URL, timeout, wrong content type, DNS
failure — throws an `AuditError` carrying a machine-readable `code` and an
HTTP `status`. The Express route layer just checks `err instanceof
AuditError` and maps it straight to a response; anything that *isn't* an
`AuditError` is treated as a genuine bug, logged server-side, and returned
as a generic 500 without leaking internals to the caller. This keeps "the
target site did something we expected to handle" cleanly separate from
"something broke in our code," which matters a lot for the failure modes
this task explicitly asks for (invalid URLs, timeouts, non-HTML).

3. Word count is explicitly "approximate," and I chose a cheap, honest
definition over a precise one.** After stripping `<script>`, `<style>`,
and `<noscript>`, I take the text content of `<body>` and split on
whitespace. That will overcount or undercount versus a "real" reading
word count (it doesn't strip punctuation-only tokens, and it can't see
content injected client-side by JavaScript after the initial HTML load,
since Page Pulse doesn't run a headless browser). I chose this over
something heavier like Puppeteer because the brief scopes this as a
lightweight audit tool with a few hours of build time, not an SEO product,
and a fast static-HTML fetch is also what keeps `responseTimeMs`
meaningful as a measurement of *server* response time rather than *render*
time. The tradeoff is documented here and in the API contract instead of
being hidden.

---
-

## What I'd change with another day
See the Loom walkthrough. Short version: I'd swap the plain word-count
heuristic for one that also strips things like nav/footer boilerplate
(the current version counts a site's cookie banner text the same as its
actual article body), and I'd add a small in-memory rate limiter on
`/api/audit` since right now nothing stops someone from hammering it with
requests against an arbitrary target — that's fine for a take-home demo,
not fine for anything real.

---

## Where I used AI, and what I changed afterward
*(Personalize this paragraph before you submit — write it in your own
words, honestly describing your actual process. A starting point:)*

I used Claude to scaffold the initial Express/Express+cheerio structure and
generate the first pass of parsing logic, tests, and README. I then [describe
what you actually reviewed, tested, or rewrote — e.g. "ran the test suite
myself and fixed a bug in the URL validation where ftp:// URLs weren't being
rejected correctly," "reworded the design-decision reasoning to match how I
actually think about the tradeoffs," "changed X because I disagreed with the
default approach," etc.]. I understand every function in `src/audit.js` and
can walk through the request lifecycle end-to-end in the interview.

---
