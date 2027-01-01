import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const demoCompanies = [
    ["TATAELXSI", "Tata Elxsi", "NSE", "Technology", "Design & Engineering"],
    ["KPITTECH", "KPIT Technologies", "NSE", "Technology", "Automotive Software"],
    ["CAMS", "Computer Age Management Services", "NSE", "Financial Services", "RTA Services"],
    ["ELECON", "Elecon Engineering", "NSE", "Industrials", "Industrial Machinery"],
    ["GRAVITA", "Gravita India", "NSE", "Materials", "Recycling"],
  ] as const;

  for (const [symbol, name, exchange, sector, industry] of demoCompanies) {
    const company = await prisma.company.upsert({
      where: { symbol },
      update: { name, exchange, sector, industry },
      create: { name, symbol, exchange, sector, industry },
    });
    await prisma.stock.upsert({
      where: { symbol },
      update: { exchange, companyId: company.id },
      create: { symbol, exchange, companyId: company.id },
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
