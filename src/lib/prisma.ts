import { PrismaClient } from "@prisma/client";
import { createEncryptedPrismaClient } from "./db-encryption";

declare global {
  // eslint-disable-next-line no-var
  var __psiEncryptedPrismaV1: PrismaClient | undefined;
}

function buildPrismaClient(): PrismaClient {
  const baseClient = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
  return createEncryptedPrismaClient(baseClient) as unknown as PrismaClient;
}

export const prisma: PrismaClient = global.__psiEncryptedPrismaV1 || buildPrismaClient();

if (process.env.NODE_ENV !== "production") {
  global.__psiEncryptedPrismaV1 = prisma;
}
