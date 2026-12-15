import { fmtDate, inr } from "./format";

/**
 * A plain-language leave-and-licence style agreement for PG accommodation.
 * NOT legal advice: owners should have their own lawyer review it, and add terms in Settings.
 */
export function agreementSections(o: {
  pg: string;
  ownerName: string;
  address: string;
  tenant: string;
  phone: string;
  room: string;
  rent: number;
  deposit: number;
  moveIn: string;
  dueDay: number;
  lateFeePerDay: number;
  graceDays: number;
  noticeDays: number;
  electricityRate: number; // paise
  houseRules?: string | null;
  extraTerms?: string | null;
}) {
  const sections: { title: string; body: string }[] = [
    {
      title: "Parties",
      body: `This agreement is between ${o.pg} (“the PG”), represented by ${o.ownerName}, at ${o.address}, and ${o.tenant} (mobile ${o.phone}) (“the resident”).`,
    },
    {
      title: "Accommodation",
      body: `The resident is given a bed in ${o.room} from ${fmtDate(o.moveIn)}, on a paying-guest (licence) basis. This does not create a tenancy or any right in the property.`,
    },
    {
      title: "Rent and payment",
      body: `Monthly charge: ${inr(o.rent)}, due on the ${o.dueDay}${ord(o.dueDay)} of every month. The first month is charged for the days stayed. After ${o.graceDays} grace days, a late fee of ${inr(o.lateFeePerDay)} per day applies.`,
    },
    {
      title: "Security deposit",
      body: `A refundable deposit of ${inr(o.deposit)} is paid at check-in. It is returned within 7 days of moving out, after deducting unpaid dues and the cost of any damage beyond normal wear.`,
    },
    {
      title: "Electricity",
      body: `Electricity is charged by each room's meter at ₹${(o.electricityRate / 100).toFixed(2).replace(/\.00$/, "")} per unit, split among the room's residents by the days they stayed.`,
    },
    {
      title: "Notice period",
      body: `Either side may end this agreement with ${o.noticeDays} days' notice, given through the PG app or in writing. Rent is payable for the notice period.`,
    },
    {
      title: "House rules",
      body: o.houseRules?.trim() || "The resident will follow the PG's rules on timings, visitors, cleanliness and safety.",
    },
  ];
  if (o.extraTerms?.trim()) sections.push({ title: "Additional terms", body: o.extraTerms.trim() });
  sections.push({
    title: "Identity and consent",
    body: "The resident confirms the details and ID documents shared are true, and agrees to their use for police verification and the PG's records. Signing electronically has the same effect as signing on paper.",
  });
  return sections;
}

function ord(n: number) {
  if (n % 100 >= 11 && n % 100 <= 13) return "th";
  return ["th", "st", "nd", "rd"][n % 10] ?? "th";
}
