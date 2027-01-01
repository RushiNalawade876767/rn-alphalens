import { PrismaClient } from "@prisma/client";

let prisma: PrismaClient | null = null;

export function getPrisma(): PrismaClient | null {
  if (!process.env.DATABASE_URL) return null;
  if (!prisma) prisma = new PrismaClient();
  return prisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
  }
}

export async function databaseHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  error?: string;
}> {
  const configured = Boolean(process.env.DATABASE_URL?.trim());
  if (!configured) return { configured: false, connected: false };
  try {
    const client = getPrisma();
    if (!client) return { configured: false, connected: false };
    await client.$queryRaw`SELECT 1`;
    return { configured: true, connected: true };
  } catch {
    return {
      configured,
      connected: false,
      error: "Database connection failed",
    };
  }
}
