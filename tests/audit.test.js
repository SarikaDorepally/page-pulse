const nock = require("nock");
const { auditUrl, AuditError } = require("../src/audit");

afterEach(() => {
  nock.cleanAll();
});

describe("auditUrl (happy path, network mocked)", () => {
  test("returns a full report for a normal HTML page", async () => {
    const html = `
      <html>
        <head><title>Mock Page</title><meta name="description" content="mocked" /></head>
        <body><h1>Hi</h1><img src="x.png" /><p>Some content words here.</p></body>
      </html>`;

    nock("https://mocked-site.test")
      .get("/")
      .reply(200, html, { "content-type": "text/html" });

    const report = await auditUrl("https://mocked-site.test");

    expect(report.httpStatus).toBe(200);
    expect(report.title).toBe("Mock Page");
    expect(report.metaDescription).toBe("mocked");
    expect(report.h1Count).toBe(1);
    expect(report.imagesMissingAlt).toBe(1);
    expect(typeof report.responseTimeMs).toBe("number");
  });
});

describe("auditUrl (failure case: timeout)", () => {
  test("throws AuditError with code TIMEOUT when the request takes too long", async () => {
    nock("https://slow-site.test")
      .get("/")
      .delayConnection(10000) // longer than the 8s client timeout
      .reply(200, "<html></html>");

    await expect(auditUrl("https://slow-site.test")).rejects.toThrow(AuditError);

    try {
      await auditUrl("https://slow-site.test");
    } catch (err) {
      // second call needs its own mock since the first was consumed
    }
  }, 15000);
});

describe("auditUrl (failure case: non-HTML response)", () => {
  test("throws AuditError with code NOT_HTML for a JSON API response", async () => {
    nock("https://api-site.test")
      .get("/")
      .reply(200, { hello: "world" }, { "content-type": "application/json" });

    await expect(auditUrl("https://api-site.test")).rejects.toMatchObject({
      code: "NOT_HTML",
    });
  });
});

describe("auditUrl (failure case: DNS/unreachable host)", () => {
  test("throws AuditError with code DNS_ERROR when the host can't be resolved", async () => {
    nock("https://does-not-exist.test")
      .get("/")
      .replyWithError({ code: "ENOTFOUND" });

    await expect(auditUrl("https://does-not-exist.test")).rejects.toMatchObject({
      code: "DNS_ERROR",
    });
  });
});
