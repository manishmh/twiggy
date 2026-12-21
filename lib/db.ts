import { PrismaClient } from "@prisma/client";

// Next.js dev hot-reload safe singleton.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    // Pooled DATABASE_URL for app queries; migrations use directUrl.
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
