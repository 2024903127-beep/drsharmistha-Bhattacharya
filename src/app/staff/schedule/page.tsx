import { requireModule } from "@/lib/session";
import { db, dbConfigured } from "@/lib/db";
import { services } from "@/lib/content";
import { istDate, istTime } from "@/lib/fmt";
import { resolveApptPaymentInfo } from "@/lib/payment-tiers";
import { PageHeader } from "@/components/portal/ui";
import { ScheduleBoard, type ScheduleAppt } from "@/components/portal/ScheduleBoard";

export const dynamic = "force-dynamic";

const statusLabel: Record<string, string> = {
  held: "Pending payment",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  expired: "Cancelled",
  conflict: "Payment conflict",
};

export default async function SchedulePage() {
  await requireModule("schedule");
  let appts: ScheduleAppt[] = [];

  if (dbConfigured()) {
    const { data } = await db()
      .from("appointments")
      .select("id,ref,patient_id,service,mode,status,starts_at,fee_paise,meet_link,attribution,patients(full_name,phone,email),payments(status,method)")
      .neq("status", "expired")
      .neq("status", "cancelled")
      .order("starts_at", { ascending: true })
      .limit(500);

    appts = (data ?? []).map((r: any) => {
      const pt = Array.isArray(r.patients) ? r.patients[0] : r.patients;
      const paidRow = (r.payments ?? []).find((p: any) => p.status === "captured");
      const info = resolveApptPaymentInfo(r.fee_paise, r.attribution, r.mode);
      return {
        id: r.id,
        ref: r.ref,
        patientId: r.patient_id,
        patient: pt?.full_name ?? "Patient",
        phone: pt?.phone ?? "",
        email: pt?.email ?? "",
        service: r.service,
        dateKey: istDate(new Date(r.starts_at)),
        timeKey: istTime(r.starts_at),
        mode: r.mode === "online" ? "Online" : "In person",
        consultType: info.consultType,
        consultTypeLabel: info.label,
        status: statusLabel[r.status] ?? r.status,
        fee: info.amount,
        currency: info.currency,
        feeDisplay: info.display,
        paid: Boolean(paidRow),
        paidMethod: paidRow?.method ?? null,
        meetLink: r.meet_link ?? null,
      };
    });
  }

  return (
    <>
      <PageHeader
        title="Clinic Schedule & Occupancy"
        sub="Inspect your monthly calendar, view daily slot occupancy, book Video (₹1,000), In-Person (₹1,500), or International ($40 USD) slots, and mark payments as Paid."
      />
      <ScheduleBoard
        appts={appts}
        todayKey={istDate()}
        services={services.map((s) => s.name)}
      />
    </>
  );
}
