import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle } from "lucide-react";
import { RateManager } from "@/components/admin/rate-manager";
import { SmsStageManager } from "@/components/admin/sms-stage-manager";
import { getInterestTiers, getPayoutRates, getDefaultLvr, getMaxLvr, getSmsStages } from "@/lib/settings";

export default async function AdminPage() {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  if (role !== "ADMIN") redirect("/dashboard");

  const [users, branches, tiers, rates, defaultLvr, maxLvr, smsStages] = await Promise.all([
    prisma.user.findMany({ include: { branch: true }, orderBy: { name: "asc" } }),
    prisma.branch.findMany({ include: { _count: { select: { users: true, loans: true } } } }),
    getInterestTiers(),
    getPayoutRates(),
    getDefaultLvr(),
    getMaxLvr(),
    getSmsStages(),
  ]);

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-bold text-zinc-900">Admin</h1>

      {/* Legal compliance notices */}
      <Card className="border-amber-200 bg-amber-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-amber-800 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" /> Outstanding Legal Actions Required
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-amber-900 space-y-2">
          <p>1. <strong>Interest rates</strong> — Must be confirmed by lawyer against the prescribed maximum under the Second-hand Dealers and Pawnbrokers Regulation 2004 (Qld) before going live.</p>
          <p>2. <strong>AMS / GK Gold intercompany contract</strong> — AMS and GK Gold are separate legal entities. No formal intercompany contract currently exists. Lawyer must draft before any acquired item sale is completed.</p>
          <p>3. <strong>CashNet property register print function</strong> — Confirm the new system property register is available for police inspection on demand (s53/s55 Act). Test print flow before going live.</p>
          <p>4. <strong>Age requirement</strong> — Confirmed: 17+ for pawn services (AMS). 18+ applies to Cash for Gold at GK Gold under second-hand dealer regulations (separate entity).</p>
          <p>5. <strong>Surplus trust account</strong> — Surplus proceeds from acquired item sales must be held in trust for 12 months. If unclaimed: transfer to Public Trustee (s64 Act — max penalty 200 units).</p>
        </CardContent>
      </Card>

      {/* Rate management */}
      <RateManager
        initialTiers={tiers}
        initialRates={rates}
        initialDefaultLvr={defaultLvr}
        initialMaxLvr={maxLvr}
      />

      {/* SMS escalation management */}
      <SmsStageManager initialStages={smsStages} />

      {/* Branches */}
      <Card>
        <CardHeader><CardTitle className="text-base">Branches</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b">
                <th className="pb-2">Name</th><th className="pb-2">Location</th><th className="pb-2">ABN</th><th className="pb-2">Staff</th><th className="pb-2">Loans</th>
              </tr>
            </thead>
            <tbody>
              {branches.map((b) => (
                <tr key={b.id} className="border-b last:border-0">
                  <td className="py-2 font-medium">{b.name}</td>
                  <td className="py-2 text-zinc-500">{b.location}</td>
                  <td className="py-2">{b.abn}</td>
                  <td className="py-2">{b._count.users}</td>
                  <td className="py-2">{b._count.loans}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Users */}
      <Card>
        <CardHeader><CardTitle className="text-base">Staff Accounts</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-zinc-500 border-b">
                <th className="pb-2">Name</th><th className="pb-2">Email</th><th className="pb-2">Branch</th><th className="pb-2">Role</th><th className="pb-2">Created</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b last:border-0">
                  <td className="py-2 font-medium">{u.name}</td>
                  <td className="py-2">{u.email}</td>
                  <td className="py-2">{u.branch.name}</td>
                  <td className="py-2"><Badge variant={u.role === "ADMIN" ? "default" : u.role === "MANAGER" ? "warning" : "secondary"}>{u.role}</Badge></td>
                  <td className="py-2 text-zinc-500">{formatDate(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
