import { requireModule } from "@/lib/session";
import { listAppointments, listPayments } from "@/lib/repo";
import { PageHeader, Badge, Table, Stat } from "@/components/portal/ui";
import { RefundButton } from "@/components/portal/Actions";
import { MarkPaidButton } from "@/components/portal/MarkPaidButton";

export default async function Billing() {
  await requireModule("billing");
  const [rows, appts] = await Promise.all([listPayments(), listAppointments()]);
  const paidRows = rows.filter((p) => p.status === "Paid");
  const totalInr = paidRows.filter((p) => p.currency === "INR").reduce((n, p) => n + p.amount, 0);
  const totalUsd = paidRows.filter((p) => p.currency === "USD").reduce((n, p) => n + p.amount, 0);
  const unpaid = appts.filter((a) => !a.paid && a.status !== "Cancelled");

  return (
    <>
      <PageHeader
        title="Billing"
        sub="Consultation fees across Video (₹1,000), In-Person (₹1,500), and International ($40 USD). Verify UPI / HDFC Bank / PayPal payments and click Mark Paid to send the official Receipt PDF."
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Collected (INR)" value={`₹${totalInr.toLocaleString("en-IN")}`} note="Video & In-Person" />
        <Stat label="Collected (USD)" value={`$${totalUsd.toLocaleString("en-US")} USD`} note="International (PayPal)" />
        <Stat label="Awaiting Verification" value={String(unpaid.length)} note="Unpaid active bookings" />
        <Stat label="Refunded" value={String(rows.filter((p) => p.status === "Refunded").length)} />
      </div>

      {unpaid.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-semibold text-p-primary">Pending Consultation Payments</h2>
          <Table min="54rem" rows={unpaid} cols={[
            { h: "Reference", c: (r) => <span className="font-mono text-xs font-semibold">{r.ref}</span> },
            { h: "Patient", c: (r) => <><span className="font-semibold">{r.patient}</span><br /><span className="text-xs text-p-muted">{r.phone}</span></> },
            { h: "Type", c: (r) => r.consultTypeLabel },
            { h: "Slot", c: (r) => r.when },
            { h: "Fee", c: (r) => <span className="font-semibold text-p-primary">{r.feeDisplay}</span> },
            { h: "Action", c: (r) => <MarkPaidButton appointmentId={r.id} amount={r.fee} currency={r.currency} /> },
          ]} />
        </section>
      )}

      <h2 className="mb-3 text-lg font-semibold text-p-primary">Payment History</h2>
      <Table rows={rows} cols={[
        { h: "Reference", c: (r) => r.ref },
        { h: "Patient", c: (r) => <span className="font-semibold">{r.patient}</span> },
        { h: "Amount", c: (r) => <span className="font-semibold">{r.displayAmount}</span> },
        { h: "Method", c: (r) => r.method },
        { h: "Status", c: (r) => <Badge>{r.status}</Badge> },
        { h: "When", c: (r) => r.when },
        { h: "", c: (r) => (r.canRefund ? <RefundButton id={r.id} /> : null) },
      ]} />
    </>
  );
}
