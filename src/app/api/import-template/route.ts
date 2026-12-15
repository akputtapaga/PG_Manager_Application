import { IMPORT_COLUMNS } from "@/lib/csv";

/** Downloadable CSV template for importing existing tenants (opens in Excel). */
export function GET() {
  const sample = [
    ["Rohan Sharma", "9845012345", "Sai Comfort Boys PG", "101", "A", "9500", "19000", "01/03/2026", "rohan@gmail.com", "Aadhaar", "XXXX XXXX 1234", "Anil Sharma", "9400012345"],
    ["Priya Nair", "9845098765", "Sai Comfort Ladies PG", "G1", "B", "10000", "20000", "15/07/2026", "", "PAN", "", "", ""],
  ];
  const body = "﻿" + [IMPORT_COLUMNS.join(","), ...sample.map((r) => r.join(","))].join("\r\n");
  return new Response(body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="tenants-import-template.csv"' },
  });
}
