import { describe, expect, it } from "vitest";
import { safeIdNumber } from "../../src/lib/id";

describe("safeIdNumber", () => {
  it("keeps only the last 4 digits of Aadhaar", () => {
    expect(safeIdNumber("Aadhaar", "1234 5678 9012")).toBe("XXXX XXXX 9012");
    expect(safeIdNumber("aadhar card", "123456789012")).toBe("XXXX XXXX 9012");
    expect(safeIdNumber(null, "1234-5678-9012")).toBe("XXXX XXXX 9012");
    expect(safeIdNumber("Aadhaar", "XXXX XXXX 9012")).toBe("XXXX XXXX 9012");
  });
  it("leaves other IDs alone", () => {
    expect(safeIdNumber("Passport", "N1234567")).toBe("N1234567");
    expect(safeIdNumber("Aadhaar", "")).toBeNull();
  });
});
