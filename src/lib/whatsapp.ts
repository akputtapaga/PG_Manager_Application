import "server-only";
import { inr, fmtDate, fmtPeriod } from "./format";

/**
 * WhatsApp is tap-to-send: we open wa.me with the message typed in and the owner taps Send.
 * Free, needs no Meta account, and works for every tenant.
 */
export function waLink(phone: string, text: string) {
  const d = phone.replace(/\D/g, "");
  const full = d.length === 10 ? `91${d}` : d;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export const templates = {
  reminder(o: { name: string; pg: string; amount: number; period: string; due: string; link: string; overdue: boolean }) {
    const first = o.name.split(" ")[0];
    return o.overdue
      ? `Hi ${first}, your ${fmtPeriod(o.period)} rent of ${inr(o.amount)} at ${o.pg} was due on ${fmtDate(o.due)} and is still pending. Late fees apply from today. Pay in 10 seconds via UPI: ${o.link}`
      : `Hi ${first}, a friendly reminder from ${o.pg}: your ${fmtPeriod(o.period)} rent of ${inr(o.amount)} is due on ${fmtDate(o.due)}. Pay via UPI here: ${o.link}`;
  },
  receipt(o: { name: string; pg: string; amount: number; receiptNo: string; link: string }) {
    return `Payment received. Thank you ${o.name.split(" ")[0]}! ${inr(o.amount)} received by ${o.pg}. Receipt ${o.receiptNo}: ${o.link}`;
  },
  welcome(o: { name: string; pg: string; room: string; link: string }) {
    return `Welcome to ${o.pg}, ${o.name.split(" ")[0]}! Your bed: ${o.room}. Your tenant app (rent, receipts, complaints, food): ${o.link}`;
  },
  invite(o: { pg: string; link: string }) {
    return `Hi! Please complete your check-in for ${o.pg} here (takes 3 minutes, keep your Aadhaar ready): ${o.link}`;
  },
  complaintUpdate(o: { name: string; category: string; status: string }) {
    return `Hi ${o.name.split(" ")[0]}, update on your ${o.category} complaint: ${o.status.replace("_", " ")}.`;
  },
};
