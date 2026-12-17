import { randomBytes, scryptSync } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const EMAIL = "test@test.com";
const USERNAME = "test";
const PASSWORD = "password";

function databaseUrl() {
  const raw = process.env.SUPABASE_URL?.trim() ?? "";
  if (!raw) throw new Error("Set SUPABASE_URL to the Supabase Postgres connection string.");
  const url = new URL(raw);
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error("SUPABASE_URL must be the Supabase Postgres connection string.");
  }
  if (url.port === "6543") {
    url.searchParams.set("pgbouncer", "true");
    if (!url.searchParams.has("connection_limit")) url.searchParams.set("connection_limit", "1");
  }
  if (!url.searchParams.has("sslmode")) url.searchParams.set("sslmode", "require");
  return url.toString();
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 }).toString("hex");
  return `${salt}:${hash}`;
}

const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl() } } });

try {
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: EMAIL }, { username: USERNAME }] },
  });
  if (existing) {
    console.log("Seed account already exists.");
  } else {
    await prisma.user.create({
      data: {
        id: `u_${randomBytes(6).toString("hex")}`,
        username: USERNAME,
        email: EMAIL,
        passwordHash: hashPassword(PASSWORD),
        role: "creator",
        title: "Site Creator",
        joinedAt: BigInt(Date.now()),
        rulesAcceptedAt: BigInt(Date.now()),
      },
    });
    console.log("Seeded the site creator account.");
  }
} finally {
  await prisma.$disconnect();
}
