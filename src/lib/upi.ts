import QRCode from "qrcode";

/** UPI deep link that opens GPay / PhonePe / Paytm with the amount filled in. */
export function upiLink(opts: { upiId: string; name: string; amount: number; note: string; ref?: string }) {
  const p = new URLSearchParams({
    pa: opts.upiId,
    pn: opts.name,
    am: String(opts.amount),
    cu: "INR",
    tn: opts.note.slice(0, 60),
  });
  if (opts.ref) p.set("tr", opts.ref.slice(0, 35));
  return `upi://pay?${p.toString().replace(/\+/g, "%20")}`;
}

export async function qrSvg(text: string, dark = "#22201d") {
  return QRCode.toString(text, { type: "svg", margin: 1, color: { dark, light: "#0000" } });
}
