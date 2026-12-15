import { describe, expect, it } from "vitest";
import {
  addMonths,
  daysInMonth,
  daysStayed,
  dueDateFor,
  invoiceStatus,
  lateFee,
  proratedRent,
  setLine,
  settleDeposit,
  splitElectricity,
  sumLines,
} from "@/lib/billing";
import { inr, inrShort, fmtDate, fmtPeriod, normPhone } from "@/lib/format";
import { upiLink } from "@/lib/upi";

describe("months and days", () => {
  it("knows month lengths, including leap years", () => {
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2026-12")).toBe(31);
  });
  it("adds months across years", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(addMonths("2026-06", -12)).toBe("2025-06");
  });
  it("clamps the due day to the month", () => {
    expect(dueDateFor("2026-02", 31)).toBe("2026-02-28");
    expect(dueDateFor("2026-12", 5)).toBe("2026-12-05");
  });
});

describe("prorated rent", () => {
  it("charges full rent for a full month", () => {
    expect(proratedRent(9000, "2026-12", "2026-01-10").amount).toBe(9000);
  });
  it("prorates a mid-month move-in (inclusive of move-in day)", () => {
    const r = proratedRent(9300, "2026-12", "2026-12-21");
    expect(r.stayed).toBe(11);
    expect(r.amount).toBe(3300);
    expect(r.prorated).toBe(true);
  });
  it("prorates a mid-month move-out", () => {
    const r = proratedRent(9000, "2026-11", "2026-01-01", "2026-11-15");
    expect(r.stayed).toBe(15);
    expect(r.amount).toBe(4500);
  });
  it("charges nothing for a month outside the stay", () => {
    expect(proratedRent(9000, "2026-10", "2026-11-01").amount).toBe(0);
    expect(daysStayed("2027-01", "2026-01-01", "2026-12-31")).toBe(0);
  });
});

describe("late fee", () => {
  const rules = { perDay: 50, graceDays: 2, cap: 1000 };
  it("is free within the grace period", () => {
    expect(lateFee("2026-12-05", "2026-12-05", rules)).toBe(0);
    expect(lateFee("2026-12-05", "2026-12-07", rules)).toBe(0);
  });
  it("charges per day after grace", () => {
    expect(lateFee("2026-12-05", "2026-12-08", rules)).toBe(50);
    expect(lateFee("2026-12-05", "2026-12-15", rules)).toBe(400);
  });
  it("is capped", () => {
    expect(lateFee("2026-10-05", "2026-12-15", rules)).toBe(1000);
  });
  it("can be switched off", () => {
    expect(lateFee("2026-10-05", "2026-12-15", { ...rules, perDay: 0 })).toBe(0);
  });
});

describe("electricity split", () => {
  it("splits by days stayed and always sums exactly", () => {
    const r = splitElectricity(101, 1000, [
      { tenantId: "a", days: 31 },
      { tenantId: "b", days: 31 },
      { tenantId: "c", days: 10 },
    ]);
    expect(r.total).toBe(1010);
    expect(r.shares.reduce((x, s) => x + s.amount, 0)).toBe(1010);
    const a = r.shares.find((s) => s.tenantId === "a")!.amount;
    const c = r.shares.find((s) => s.tenantId === "c")!.amount;
    expect(a).toBeGreaterThan(c * 2.5);
  });
  it("handles rates in paise (₹8.50 per unit)", () => {
    expect(splitElectricity(100, 850, [{ tenantId: "a", days: 30 }]).total).toBe(850);
  });
  it("returns no shares for an empty room", () => {
    expect(splitElectricity(80, 1000, []).shares).toEqual([]);
  });
});

describe("invoice lines", () => {
  it("replaces a line of the same kind and keeps order", () => {
    let lines = setLine([{ kind: "rent", label: "Rent", amount: 9000 }], { kind: "late_fee", label: "Late fee", amount: 100 });
    lines = setLine(lines, { kind: "electricity", label: "Electricity", amount: 640 });
    lines = setLine(lines, { kind: "late_fee", label: "Late fee", amount: 250 });
    expect(lines.map((l) => l.kind)).toEqual(["rent", "electricity", "late_fee"]);
    expect(sumLines(lines)).toBe(9890);
  });
  it("removes a line set to zero", () => {
    const lines = setLine([{ kind: "rent", label: "Rent", amount: 9000 }, { kind: "electricity", label: "E", amount: 500 }], {
      kind: "electricity",
      label: "E",
      amount: 0,
    });
    expect(lines).toHaveLength(1);
  });
  it("derives status from amounts", () => {
    expect(invoiceStatus(9000, 0)).toBe("unpaid");
    expect(invoiceStatus(9000, 4000)).toBe("partial");
    expect(invoiceStatus(9000, 9000)).toBe("paid");
    expect(invoiceStatus(9000, 9500)).toBe("paid");
  });
});

describe("deposit settlement", () => {
  it("refunds deposit minus deductions and dues", () => {
    expect(settleDeposit(18000, [{ amount: 1500 }, { amount: 500 }], 2000)).toBe(14000);
  });
  it("goes negative when the tenant owes more than the deposit", () => {
    expect(settleDeposit(5000, [{ amount: 1000 }], 9000)).toBe(-5000);
  });
  it("ignores negative deductions", () => {
    expect(settleDeposit(10000, [{ amount: -500 }], 0)).toBe(10000);
  });
});

describe("Indian formatting", () => {
  it("uses lakh grouping", () => {
    expect(inr(125000)).toBe("₹1,25,000");
    expect(inr(9500)).toBe("₹9,500");
    expect(inr(-2500)).toBe("-₹2,500");
    expect(inr(12345678)).toBe("₹1,23,45,678");
  });
  it("shortens big numbers", () => {
    expect(inrShort(250000)).toBe("₹2.5L");
    expect(inrShort(12500)).toBe("₹12.5K");
  });
  it("formats dates and periods", () => {
    expect(fmtDate("2026-12-05")).toBe("5 Dec 2026");
    expect(fmtPeriod("2026-12")).toBe("December 2026");
  });
  it("normalises phone numbers", () => {
    expect(normPhone("+91 98450 12345")).toBe("9845012345");
    expect(normPhone("098450-12345")).toBe("9845012345");
  });
});

describe("UPI link", () => {
  it("builds a payable upi:// link", () => {
    const l = upiLink({ upiId: "pg@okaxis", name: "Sai PG", amount: 9500, note: "Rent Dec", ref: "INV1" });
    expect(l.startsWith("upi://pay?")).toBe(true);
    expect(l).toContain("pa=pg%40okaxis");
    expect(l).toContain("am=9500");
    expect(l).toContain("pn=Sai%20PG");
    expect(l).toContain("cu=INR");
  });
});

