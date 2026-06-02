import { prisma } from "./prisma";

export async function auditLog(params: {
  entityType: string;
  entityId: string;
  action: string;
  userId?: string;
  loanId?: string;
  diff?: object;
}) {
  await prisma.auditLog.create({ data: params });
}
