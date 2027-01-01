import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { databaseHealth, disconnectPrisma } from "./repository.js";
import { assertRuntimeConfiguration } from "./runtime-config.js";

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)) });

async function startServer() {
  assertRuntimeConfiguration();
  if (process.env.NODE_ENV === "production") {
    const database = await databaseHealth();
    if (!database.connected) {
      throw new Error("PostgreSQL is unavailable; refusing to start the production API.");
    }
  }

  const port = Number(process.env.PORT ?? 4000);
  const server = createApp().listen(port, () => {
    console.log(`RN AlphaLens API listening on http://localhost:${port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}; shutting down`);
    server.close(async () => {
      await disconnectPrisma();
      process.exit(0);
    });
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

void startServer().catch((error: unknown) => {
  console.error("API startup failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
