import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { requireOwnerRole } from "@/lib/auth";
import { getProperties } from "@/lib/queries";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { importTenants } from "@/app/actions/import";
import { ImportForm } from "./form";

export const metadata = { title: "Import tenants" };

export default async function ImportPage() {
  const { org, db } = await requireOwnerRole();
  const props = await getProperties(db, org.id);
  return (
    <>
      <Link href="/app/settings" className="mb-4 inline-flex items-center gap-1.5 text-[14px] text-graphite hover:text-ink">
        <ArrowLeft className="size-4" /> Settings
      </Link>
      <PageHeader title="Import tenants" sub="Moving from a register or Excel? Bring everyone in at once." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card className="space-y-4 p-6 text-[14.5px]">
          <ol className="list-decimal space-y-2.5 pl-5">
            <li>
              Download the template and fill one row per tenant in Excel or Google Sheets.
              <a href="/api/import-template" className={buttonClass("secondary", "sm") + " mt-2 flex w-fit"}>
                <Download className="size-4" /> Template (CSV)
              </a>
            </li>
            <li>
              The <b>Property</b> column must match a property name exactly:{" "}
              <span className="text-graphite">{props.map((p) => p.name).join(", ") || "add a property first"}</span>.
            </li>
            <li>Rooms and beds that don&apos;t exist yet are created for you.</li>
            <li>Dates as DD/MM/YYYY. Save the file as CSV and upload it here.</li>
          </ol>
        </Card>
        <Card className="p-6">
          <ImportForm action={importTenants} />
        </Card>
      </div>
    </>
  );
}
