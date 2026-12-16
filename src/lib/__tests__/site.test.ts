import { afterEach, describe, expect, it } from "vitest";
import { resolveSiteUrl } from "@/lib/site";

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const originalProduction = process.env.VERCEL_PROJECT_PRODUCTION_URL;

afterEach(() => {
  if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;

  if (originalProduction === undefined) {
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  } else {
    process.env.VERCEL_PROJECT_PRODUCTION_URL = originalProduction;
  }
});

describe("resolveSiteUrl", () => {
  it("prefers the configured site URL and normalises it to an origin", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://shortlist.example/reports/1";
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;

    expect(resolveSiteUrl()).toBe("https://shortlist.example");
  });

  it("falls back to the Vercel production domain", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "shortlist.vercel.app";

    expect(resolveSiteUrl()).toBe("https://shortlist.vercel.app");
  });

  it("ignores a malformed configured URL", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "not a url";
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "shortlist.vercel.app";

    expect(resolveSiteUrl()).toBe("https://shortlist.vercel.app");
  });

  it("defaults to localhost when nothing is configured", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;

    expect(resolveSiteUrl()).toBe("http://localhost:3000");
  });
});
