import { describe, expect, it } from "vitest";
import { parseCsv, parseIndianDate } from "@/lib/csv";
describe("CSV import helpers", () => {
  it("parses quotes, commas and CRLF", () => {
    expect(parseCsv('﻿Name,Note\r\n"Sharma, Rohan","He said ""hi"""\r\n')).toEqual([
      ["Name", "Note"],
      ["Sharma, Rohan", 'He said "hi"'],
    ]);
  });
  it("reads Indian day-first dates", () => {
    expect(parseIndianDate("05/03/2026")).toBe("2026-03-05");
    expect(parseIndianDate("5-3-26")).toBe("2026-03-05");
    expect(parseIndianDate("2026-03-05")).toBe("2026-03-05");
    expect(parseIndianDate("31/13/2026")).toBeNull();
  });
});
