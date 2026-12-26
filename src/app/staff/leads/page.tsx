import { requireModule } from "@/lib/session";
import { listLeads } from "@/lib/repo";
import { PageHeader } from "@/components/portal/ui";
import { LeadsBoard } from "@/components/portal/LeadsBoard";

export const dynamic = "force-dynamic";

export default async function Leads() {
  await requireModule("leads");
  const leads = await listLeads();
  return (
    <>
      <PageHeader
        title="Enquiries & Bookings"
        sub="Website forms, chatbot callbacks, and live WhatsApp button requests — filter, reply in WhatsApp Inbox, or schedule immediately."
      />
      <LeadsBoard leads={leads} />
    </>
  );
}
