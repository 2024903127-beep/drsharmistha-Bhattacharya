import Link from "next/link";
import { requireModule } from "@/lib/session";
import { can } from "@/lib/permissions";
import { listAppointments } from "@/lib/repo";
import { PageHeader, Badge, Table } from "@/components/portal/ui";
import { ApptActions } from "@/components/portal/Actions";
import { MarkPaidButton } from "@/components/portal/MarkPaidButton";

export default async function Appointments() {
  const s = await requireModule("appointments");
  const rows = await listAppointments();
  const canMarkPaid = can(s.role, "billing") || can(s.role, "appointments") || can(s.role, "schedule");

  return (
    <>
      <PageHeader title="Appointments" sub="Booked consultations appear here automatically. Mark payments received to issue the official Paid Receipt PDF on WhatsApp & email." />
      <Table min="68rem" rows={rows} cols={[
        { h: "When", c: (r) => r.when },
        { h: "Patient", c: (r) => <><Link className="font-semibold underline-offset-2 hover:underline" href={`/staff/patients/${r.patientId}`}>{r.patient}</Link><br /><span className="text-xs text-p-muted">{r.phone}</span></> },
        { h: "Procedure", c: (r) => <>{r.service}<br /><span className="text-xs text-p-muted">{r.consultTypeLabel}</span></> },
        { h: "Status", c: (r) => <Badge>{r.status}</Badge> },
        {
          h: "Fee & Payment",
          c: (r) => r.paid ? (
            <div className="space-y-0.5">
              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                Paid · {r.feeDisplay}
              </span>
              {r.paidMethod && (
                <p className="text-[11px] uppercase text-p-muted">
                  {r.paidMethod}{r.paidInvoiceNo ? ` · ${r.paidInvoiceNo}` : ""}
                </p>
              )}
            </div>
          ) : r.status !== "Cancelled" && canMarkPaid ? (
            <div className="space-y-1">
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                Unpaid · {r.feeDisplay}
              </span>
              <MarkPaidButton appointmentId={r.id} amount={r.fee} currency={r.currency} />
            </div>
          ) : (
            <span className="text-xs text-p-muted">{r.feeDisplay}</span>
          ),
        },
        { h: "Meet", c: (r) => (r.mode === "In person" ? <span className="text-xs text-p-muted">In person</span> : r.meetLink ? <a className="underline" href={r.meetLink} target="_blank" rel="noopener noreferrer">Join</a> : "-") },
        { h: "", c: (r) => <div className="space-y-2">{can(s.role, "consultation") && r.status === "Confirmed" && <Link className="p-btn" href={`/staff/consultation/${r.id}`}>Start</Link>}<ApptActions id={r.id} status={r.status} /></div> },
      ]} />
    </>
  );
}
