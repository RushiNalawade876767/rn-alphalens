import { describe, expect, it } from "vitest";
import { assertRuntimeConfiguration } from "./runtime-config.js";

describe("production runtime configuration", () => {
  it("allows local development without production secrets", () => {
    expect(() => assertRuntimeConfiguration({ NODE_ENV: "development" })).not.toThrow();
  });

  it("requires persistent storage and a non-placeholder JWT secret in production", () => {
    expect(() => assertRuntimeConfiguration({ NODE_ENV: "production" })).toThrow(/DATABASE_URL.*JWT_SECRET/);
    expect(() => assertRuntimeConfiguration({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://localhost/app",
      JWT_SECRET: "replace-with-a-long-random-secret",
    })).toThrow(/JWT_SECRET/);
  });

  it("accepts configured production dependencies", () => {
    expect(() => assertRuntimeConfiguration({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://localhost/app",
      JWT_SECRET: "this-is-a-long-random-secret-for-production",
    })).not.toThrow();
  });
});
