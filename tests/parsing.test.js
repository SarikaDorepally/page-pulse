const { extractMetrics, AuditError } = require("../src/audit");

describe("extractMetrics (happy path)", () => {
  const html = `
    <html>
      <head>
        <title>  My Great Page  </title>
        <meta name="description" content="A page about testing." />
      </head>
      <body>
        <h1>Welcome</h1>
        <h1>Second heading (edge case, still counted)</h1>
        <img src="a.png" alt="described image" />
        <img src="b.png" alt="" />
        <img src="c.png" />
        <p>Some visible words here for the count to pick up.</p>
        <script>var shouldNotCount = "these words in script are not content";</script>
        <style>.also-not-content { color: red; }</style>
      </body>
    </html>
  `;

  const result = extractMetrics(html, "text/html; charset=utf-8");

  test("extracts and trims the title", () => {
    expect(result.title).toBe("My Great Page");
  });

  test("extracts the meta description", () => {
    expect(result.metaDescription).toBe("A page about testing.");
  });

  test("counts all h1 tags", () => {
    expect(result.h1Count).toBe(2);
  });

  test("counts total images", () => {
    expect(result.imageCount).toBe(3);
  });

  test("flags images with empty or missing alt as missing", () => {
    // b.png has alt="" (empty) and c.png has no alt attribute at all -> 2 missing
    expect(result.imagesMissingAlt).toBe(2);
  });

  test("computes a word count that excludes script/style content", () => {
    expect(result.wordCount).toBeGreaterThan(0);
    expect(result.wordCount).toBeLessThan(20); // sanity bound; body text is short
  });
});

describe("extractMetrics (edge cases within parsing)", () => {
  test("returns null title/description when absent, instead of throwing", () => {
    const html = "<html><head></head><body><p>no title or meta here</p></body></html>";
    const result = extractMetrics(html, "text/html");
    expect(result.title).toBeNull();
    expect(result.metaDescription).toBeNull();
    expect(result.h1Count).toBe(0);
  });

  test("handles an empty body without throwing, word count is 0", () => {
    const html = "<html><head><title>Empty</title></head><body></body></html>";
    const result = extractMetrics(html, "text/html");
    expect(result.wordCount).toBe(0);
  });
});

describe("extractMetrics (failure case: non-HTML content-type)", () => {
  test("throws AuditError with code NOT_HTML for a JSON response", () => {
    const jsonBody = JSON.stringify({ hello: "world" });
    expect(() => extractMetrics(jsonBody, "application/json")).toThrow(AuditError);

    try {
      extractMetrics(jsonBody, "application/json");
    } catch (err) {
      expect(err.code).toBe("NOT_HTML");
      expect(err.status).toBe(422);
    }
  });

  test("throws AuditError with code NOT_HTML for a plain image content-type", () => {
    expect(() => extractMetrics("binarydata", "image/png")).toThrow(AuditError);
  });
});
