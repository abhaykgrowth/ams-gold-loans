import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const melb = await prisma.branch.upsert({
    where: { id: "branch-melbourne" },
    update: {},
    create: {
      id: "branch-melbourne",
      name: "Melbourne",
      location: "Suite 701, Level 7/227 Collins St, Melbourne VIC 3000",
      phone: "(03) 8678 2050",
      abn: "86608402044",
    },
  });

  const bris = await prisma.branch.upsert({
    where: { id: "branch-brisbane" },
    update: {},
    create: {
      id: "branch-brisbane",
      name: "Brisbane",
      location: "Brisbane QLD",
      phone: "(07) 0000 0000",
      abn: "86608402044",
    },
  });

  const adminHash = await bcrypt.hash("admin123", 12);
  const staffHash = await bcrypt.hash("staff123", 12);

  await prisma.user.upsert({
    where: { email: "admin@ams.com.au" },
    update: {},
    create: {
      name: "Admin",
      email: "admin@ams.com.au",
      passwordHash: adminHash,
      role: Role.ADMIN,
      branchId: melb.id,
    },
  });

  await prisma.user.upsert({
    where: { email: "manager@ams.com.au" },
    update: {},
    create: {
      name: "Michael",
      email: "manager@ams.com.au",
      passwordHash: adminHash,
      role: Role.MANAGER,
      branchId: melb.id,
    },
  });

  await prisma.user.upsert({
    where: { email: "staff@ams.com.au" },
    update: {},
    create: {
      name: "Daniel",
      email: "staff@ams.com.au",
      passwordHash: staffHash,
      role: Role.STAFF,
      branchId: melb.id,
    },
  });

  await prisma.user.upsert({
    where: { email: "gagan@ams.com.au" },
    update: {},
    create: {
      name: "Gagan",
      email: "gagan@ams.com.au",
      passwordHash: staffHash,
      role: Role.STAFF,
      branchId: bris.id,
    },
  });

  // Interest tiers (SOP-RO-006 Step 7 / Gold Loan Interest Rate Structure)
  // Periods: 7/14/30/60/90/365. rate60 defaults to rate30, rate365 to rate90
  // (admin-editable). All client-confirmed June 2026.
  const tiers = [
    { minAmount: 200,   rate7: 0.05,  rate14: 0.06,  rate30: 0.10, rate60: 0.10, rate90: 0.10, rate365: 0.10 },
    { minAmount: 1000,  rate7: 0.04,  rate14: 0.05,  rate30: 0.08, rate60: 0.08, rate90: 0.08, rate365: 0.08 },
    { minAmount: 4000,  rate7: 0.035, rate14: 0.04,  rate30: 0.07, rate60: 0.07, rate90: 0.07, rate365: 0.07 },
    { minAmount: 7000,  rate7: 0.03,  rate14: 0.04,  rate30: 0.06, rate60: 0.06, rate90: 0.06, rate365: 0.06 },
    { minAmount: 10000, rate7: 0.025, rate14: 0.03,  rate30: 0.05, rate60: 0.05, rate90: 0.05, rate365: 0.05 },
    { minAmount: 20000, rate7: 0.015, rate14: 0.025, rate30: 0.04, rate60: 0.04, rate90: 0.04, rate365: 0.04 },
    { minAmount: 30000, rate7: 0.015, rate14: 0.02,  rate30: 0.03, rate60: 0.03, rate90: 0.03, rate365: 0.03 },
  ];
  for (const t of tiers) {
    await prisma.interestTier.upsert({
      where: { minAmount: t.minAmount },
      update: t,
      create: t,
    });
  }

  // Purity payout rates (per gram, by carat) — Live Payout Rate table
  const payoutRates = [
    { carat: 24, purityPercent: 99.99, ratePerGram: 193.09 },
    { carat: 22, purityPercent: 91.67, ratePerGram: 176.87 },
    { carat: 21, purityPercent: 87.5,  ratePerGram: 168.96 },
    { carat: 18, purityPercent: 75.0,  ratePerGram: 144.82 },
    { carat: 14, purityPercent: 58.33, ratePerGram: 112.63 },
    { carat: 9,  purityPercent: 37.5,  ratePerGram: 72.41 },
    { carat: 8,  purityPercent: 33.3,  ratePerGram: 62.20 },
  ];
  for (const p of payoutRates) {
    await prisma.payoutRate.upsert({
      where: { carat: p.carat },
      update: p,
      create: p,
    });
  }

  // Settings
  await prisma.setting.upsert({
    where: { key: "defaultLvr" },
    update: {},
    create: { key: "defaultLvr", value: "70" },
  });
  await prisma.setting.upsert({
    where: { key: "maxLvr" },
    update: {},
    create: { key: "maxLvr", value: "80" },
  });

  console.log("Seed complete: 2 branches, 4 users, 7 interest tiers, 7 payout rates, settings");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
