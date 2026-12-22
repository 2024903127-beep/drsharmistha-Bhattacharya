import { notFound } from "next/navigation";
import { requireModule } from "@/lib/session";
import { dbConfigured } from "@/lib/db";
import { getPatient } from "@/lib/repo";
import { getArchivedVisitIds } from "@/lib/visit-state";
import { PageHeader } from "@/components/portal/ui";
import { ReportUpload, StartPatientConsultationButton } from "@/components/portal/Actions";
import { PatientVisitsArchive } from "@/components/portal/PatientVisitsArchive";

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("patients");
  const p = await getPatient((await params).id);
  if (!p) notFound();
  const archivedIds = await getArchivedVisitIds(p.id);

  return (
    <>
      <PageHeader
        title={
          <div className="flex flex-wrap items-center gap-3">
            <span>{p.name}</span>
            <span className="badge b-green font-mono text-sm">{p.patientNo}</span>
          </div>
        }
        sub={`${p.phone}${p.email ? `, ${p.email}` : ""}`}
        action={<StartPatientConsultationButton patientId={p.id} />}
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="min-w-0">
          <PatientVisitsArchive
            patientId={p.id}
            appts={p.appts}
            docs={p.docs}
            initialArchivedIds={archivedIds}
          />
        </div>

        {dbConfigured() && <ReportUpload patientId={p.id} />}
      </div>
    </>
  );
}
