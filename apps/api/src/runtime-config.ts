export function assertRuntimeConfiguration(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== "production") return;

  const missing: string[] = [];
  if (!env.DATABASE_URL?.trim()) missing.push("DATABASE_URL");
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET === "replace-with-a-long-random-secret") {
    missing.push("JWT_SECRET (at least 32 characters; replace the example value)");
  }
  if (missing.length) {
    throw new Error(`Invalid production configuration: ${missing.join(", ")}`);
  }
}
