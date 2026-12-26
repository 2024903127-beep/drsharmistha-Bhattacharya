import { requireModule } from "@/lib/session";
import { db, dbConfigured } from "@/lib/db";
import { services } from "@/lib/content";
import { istDate, istTime } from "@/lib/fmt";
import { site } from "@/lib/site";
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
      .select("id,ref,patient_id,service,mode,status,starts_at,fee_paise,meet_link,patients(full_name,phone,email)")
      .neq("status", "expired")
      .neq("status", "cancelled")
      .order("starts_at", { ascending: true })
      .limit(500);

    appts = (data ?? []).map((r: any) => {
      const pt = Array.isArray(r.patients) ? r.patients[0] : r.patients;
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
        status: statusLabel[r.status] ?? r.status,
        fee: Math.round((r.fee_paise ?? 0) / 100),
        meetLink: r.meet_link ?? null,
      };
    });
  }

  return (
    <>
      <PageHeader
        title="Clinic Schedule & Occupancy"
        sub="Inspect your monthly calendar, view daily slot occupancy, book new slots with auto Meet links, or open consultations."
      />
      <ScheduleBoard
        appts={appts}
        todayKey={istDate()}
        services={services.map((s) => s.name)}
        consultFeeInr={site.consultFeeInr}
      />
    </>
  );
}
