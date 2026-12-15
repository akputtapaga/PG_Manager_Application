import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

/** One business (the PG owner's company). A deployment normally holds one org. */
export const orgs = pgTable("orgs", {
  id: id(),
  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email"),
  address: text("address"),
  upiId: text("upi_id"),
  upiName: text("upi_name"),
  logoUrl: text("logo_url"),
  rentDueDay: integer("rent_due_day").default(5).notNull(),
  lateFeePerDay: integer("late_fee_per_day").default(50).notNull(),
  lateFeeGraceDays: integer("late_fee_grace_days").default(2).notNull(),
  lateFeeCap: integer("late_fee_cap").default(1000).notNull(),
  electricityRate: integer("electricity_rate_paise").default(1000).notNull(), // paise per unit
  foodCharge: integer("food_charge").default(0).notNull(), // monthly, 0 = included in rent
  noticePeriodDays: integer("notice_period_days").default(30).notNull(),
  agreementTerms: text("agreement_terms"),
  houseRules: text("house_rules"),
  createdAt: createdAt(),
});

export const users = pgTable(
  "users",
  {
    id: id(),
    orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    passwordHash: text("password_hash").notNull(),
    role: text("role", { enum: ["owner", "manager"] }).default("owner").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const properties = pgTable("properties", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  address: text("address"),
  area: text("area"),
  city: text("city"),
  gender: text("gender", { enum: ["boys", "girls", "coliving"] }).default("coliving").notNull(),
  description: text("description"),
  amenities: jsonb("amenities").$type<string[]>().default([]).notNull(),
  photos: jsonb("photos").$type<string[]>().default([]).notNull(),
  listed: boolean("listed").default(true).notNull(),
  mapUrl: text("map_url"),
  createdAt: createdAt(),
});

export const rooms = pgTable(
  "rooms",
  {
    id: id(),
    propertyId: text("property_id").notNull().references(() => properties.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    floor: integer("floor").default(0).notNull(),
    sharing: integer("sharing").default(2).notNull(),
    rent: integer("rent").notNull(), // per bed per month
    ac: boolean("ac").default(false).notNull(),
    attachedBath: boolean("attached_bath").default(true).notNull(),
    meterNo: text("meter_no"),
  },
  (t) => [index("rooms_property_idx").on(t.propertyId)],
);

export const beds = pgTable(
  "beds",
  {
    id: id(),
    roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
  },
  (t) => [index("beds_room_idx").on(t.roomId)],
);

export const tenants = pgTable(
  "tenants",
  {
    id: id(),
    orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    propertyId: text("property_id").references(() => properties.id, { onDelete: "set null" }),
    bedId: text("bed_id").references(() => beds.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    gender: text("gender"),
    dob: date("dob"),
    occupation: text("occupation"),
    workplace: text("workplace"),
    homeAddress: text("home_address"),
    emergencyName: text("emergency_name"),
    emergencyPhone: text("emergency_phone"),
    idType: text("id_type"),
    idNumber: text("id_number"),
    idDocKey: text("id_doc_key"),
    photoKey: text("photo_key"),
    pinHash: text("pin_hash"),
    status: text("status", { enum: ["onboarding", "active", "notice", "exited"] })
      .default("active")
      .notNull(),
    rent: integer("rent").notNull(),
    deposit: integer("deposit").default(0).notNull(),
    depositPaid: integer("deposit_paid").default(0).notNull(),
    foodOpted: boolean("food_opted").default(true).notNull(),
    moveInDate: date("move_in_date").notNull(),
    noticeDate: date("notice_date"),
    moveOutDate: date("move_out_date"),
    signatureDataUrl: text("signature_data_url"),
    agreementSignedAt: timestamp("agreement_signed_at", { withTimezone: true }),
    kycVerified: boolean("kyc_verified").default(false).notNull(),
    exitSettlement: jsonb("exit_settlement").$type<{
      deductions: { label: string; amount: number }[];
      refund: number;
      settledAt: string;
    }>(),
    createdAt: createdAt(),
  },
  (t) => [
    index("tenants_org_idx").on(t.orgId),
    index("tenants_phone_idx").on(t.phone),
    index("tenants_bed_idx").on(t.bedId),
    // One bed, one current tenant: enforced by the database, so two requests at once cannot both win.
    uniqueIndex("tenants_bed_occupied_idx").on(t.bedId).where(sql`status in ('onboarding', 'active', 'notice')`),
  ],
);

export type InvoiceLine = {
  kind: "rent" | "electricity" | "food" | "late_fee" | "other";
  label: string;
  amount: number;
};

export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    number: text("number").notNull(),
    period: text("period").notNull(), // YYYY-MM
    lines: jsonb("lines").$type<InvoiceLine[]>().notNull(),
    total: integer("total").notNull(),
    paid: integer("paid").default(0).notNull(),
    dueDate: date("due_date").notNull(),
    status: text("status", { enum: ["unpaid", "partial", "paid", "void"] }).default("unpaid").notNull(),
    publicToken: text("public_token")
      .notNull()
      .$defaultFn(() => crypto.randomUUID().replace(/-/g, "")),
    lastReminderAt: timestamp("last_reminder_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("invoices_tenant_period_idx").on(t.tenantId, t.period),
    index("invoices_org_period_idx").on(t.orgId, t.period),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    invoiceId: text("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    kind: text("kind", { enum: ["rent", "deposit", "refund"] }).default("rent").notNull(),
    amount: integer("amount").notNull(),
    method: text("method", { enum: ["cash", "upi", "bank"] }).notNull(),
    reference: text("reference"), // UTR / bank reference
    status: text("status", { enum: ["verifying", "confirmed", "rejected"] }).default("confirmed").notNull(),
    receiptNo: text("receipt_no"),
    publicToken: text("public_token")
      .notNull()
      .$defaultFn(() => crypto.randomUUID().replace(/-/g, "")),
    paidAt: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
    note: text("note"),
  },
  (t) => [
    index("payments_org_idx").on(t.orgId),
    index("payments_tenant_idx").on(t.tenantId),
    uniqueIndex("payments_one_pending_idx").on(t.invoiceId).where(sql`status = 'verifying'`),
  ],
);

export const meterReadings = pgTable(
  "meter_readings",
  {
    id: id(),
    roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
    period: text("period").notNull(),
    previous: integer("previous").notNull(),
    current: integer("current").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("meter_room_period_idx").on(t.roomId, t.period)],
);

export const complaints = pgTable("complaints", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  tenantId: text("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
  propertyId: text("property_id").references(() => properties.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  description: text("description").notNull(),
  photoKey: text("photo_key"),
  status: text("status", { enum: ["open", "in_progress", "resolved"] }).default("open").notNull(),
  createdAt: createdAt(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const expenses = pgTable("expenses", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  propertyId: text("property_id").references(() => properties.id, { onDelete: "set null" }),
  category: text("category").notNull(),
  amount: integer("amount").notNull(),
  spentOn: date("spent_on").notNull(),
  note: text("note"),
  createdAt: createdAt(),
});

export const menus = pgTable(
  "menus",
  {
    id: id(),
    propertyId: text("property_id").notNull().references(() => properties.id, { onDelete: "cascade" }),
    day: integer("day").notNull(), // 0 = Monday ... 6 = Sunday
    breakfast: text("breakfast").default("").notNull(),
    lunch: text("lunch").default("").notNull(),
    dinner: text("dinner").default("").notNull(),
  },
  (t) => [uniqueIndex("menus_property_day_idx").on(t.propertyId, t.day)],
);

export const mealOptOuts = pgTable(
  "meal_opt_outs",
  {
    id: id(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    onDate: date("on_date").notNull(),
    meal: text("meal", { enum: ["breakfast", "lunch", "dinner"] }).notNull(),
  },
  (t) => [uniqueIndex("meal_opt_unique").on(t.tenantId, t.onDate, t.meal)],
);

export const announcements = pgTable("announcements", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  propertyId: text("property_id").references(() => properties.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

export const leads = pgTable("leads", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  propertyId: text("property_id").references(() => properties.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  sharing: integer("sharing"),
  moveIn: date("move_in"),
  message: text("message"),
  status: text("status", { enum: ["new", "contacted", "visited", "converted", "lost"] }).default("new").notNull(),
  createdAt: createdAt(),
});

export const invites = pgTable("invites", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  token: text("token")
    .notNull()
    .unique()
    .$defaultFn(() => crypto.randomUUID().replace(/-/g, "")),
  bedId: text("bed_id").references(() => beds.id, { onDelete: "cascade" }),
  rent: integer("rent"),
  deposit: integer("deposit"),
  moveInDate: date("move_in_date"),
  usedByTenantId: text("used_by_tenant_id"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const messages = pgTable("messages", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  tenantId: text("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // reminder, receipt, welcome, announcement
  channel: text("channel", { enum: ["whatsapp_link", "whatsapp_cloud"] }).notNull(),
  body: text("body").notNull(),
  status: text("status", { enum: ["queued", "sent", "failed"] }).default("sent").notNull(),
  error: text("error"),
  createdAt: createdAt(),
});

export const counters = pgTable("counters", {
  key: text("key").primaryKey(),
  value: integer("value").default(0).notNull(),
});

/** Counters for login attempts and public form throttling (works across servers). */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").default(0).notNull(),
  until: timestamp("until", { withTimezone: true }).notNull(),
});
