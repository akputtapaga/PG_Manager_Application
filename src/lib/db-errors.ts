/** Turns the database's "already exists" rejections into messages people understand. */
export function friendlyDbError(e: unknown): string | null {
  const text = [e, (e as { cause?: unknown } | null)?.cause]
    .map((x) => {
      const o = x as { constraint_name?: string; constraint?: string; message?: string } | null | undefined;
      return `${o?.constraint_name ?? ""} ${o?.constraint ?? ""} ${o?.message ?? ""}`;
    })
    .join(" ");
  if (/violates unique constraint.*tenants_bed_occupied_idx|^tenants_bed_occupied_idx/.test(text.trim())) return "That bed was just taken. Choose another bed.";
  if (/violates unique constraint.*payments_one_pending_idx|^payments_one_pending_idx/.test(text.trim())) return "A payment for this bill is already waiting for the owner's check";
  return null;
}
