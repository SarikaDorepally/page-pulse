const { validateUrl, AuditError } = require("../src/audit");

describe("validateUrl", () => {
  test("accepts a well-formed https URL unchanged", () => {
    expect(validateUrl("https://example.com/path")).toBe("https://example.com/path");
  });

  test("is forgiving of missing scheme and assumes https", () => {
    expect(validateUrl("example.com")).toBe("https://example.com/");
  });

  test("rejects an empty string", () => {
    expect(() => validateUrl("")).toThrow(AuditError);
  });

  test("rejects garbage input that isn't a URL", () => {
    expect(() => validateUrl("not a url at all!!")).toThrow(AuditError);
  });

  test("rejects unsupported protocols like ftp", () => {
    expect(() => validateUrl("ftp://example.com/file")).toThrow(AuditError);
  });

  test("rejects private/local network targets as a basic SSRF guard", () => {
    expect(() => validateUrl("http://localhost:3000")).toThrow(AuditError);
    expect(() => validateUrl("http://127.0.0.1")).toThrow(AuditError);
    expect(() => validateUrl("http://192.168.1.5")).toThrow(AuditError);
  });
});
