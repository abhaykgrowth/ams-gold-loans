import { Badge } from "./ui/badge";

type LoanStatus = "ACTIVE" | "DEFAULT" | "EXPIRED" | "ACQUIRED" | "REDEEMED";

const statusConfig: Record<LoanStatus, { label: string; variant: "success" | "warning" | "danger" | "secondary" | "default" }> = {
  ACTIVE:   { label: "Active",    variant: "success" },
  DEFAULT:  { label: "Default",   variant: "danger" },
  EXPIRED:  { label: "Expired",   variant: "warning" },
  ACQUIRED: { label: "Acquired",  variant: "secondary" },
  REDEEMED: { label: "Completed", variant: "default" },
};

export function StatusBadge({ status }: { status: LoanStatus }) {
  const { label, variant } = statusConfig[status];
  return <Badge variant={variant}>{label}</Badge>;
}
