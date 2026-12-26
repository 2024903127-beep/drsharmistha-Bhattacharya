import { requireModule } from "@/lib/session";
import { PageHeader } from "@/components/portal/ui";
import { WhatsAppInbox } from "@/components/portal/WhatsAppInbox";

export const dynamic = "force-dynamic";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ phone?: string }>;
}) {
  await requireModule("messages");
  const { phone } = await searchParams;
  return (
    <>
      <PageHeader
        title="WhatsApp Inbox"
        sub="Live patient replies, button taps, and sent template history via Meta WhatsApp Cloud API."
      />
      <WhatsAppInbox initialPhone={phone ?? ""} />
    </>
  );
}
