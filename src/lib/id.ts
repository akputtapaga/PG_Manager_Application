export const isAadhaar = (type?: string | null) => /aadha?ar/i.test(type ?? "");

/** Only the last 4 digits of an Aadhaar number are ever stored. Other ID numbers are kept as typed. */
export function safeIdNumber(type?: string | null, number?: string | null): string | null {
  const value = (number ?? "").trim();
  if (!value) return null;
  const looksAadhaar = !type?.trim() && /^\d{4}[\s-]?\d{4}[\s-]?\d{4}$/.test(value);
  if (!isAadhaar(type) && !looksAadhaar) return value;
  return `XXXX XXXX ${value.replace(/\D/g, "").slice(-4)}`;
}
