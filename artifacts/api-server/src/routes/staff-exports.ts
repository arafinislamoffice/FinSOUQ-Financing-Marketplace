import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { count, desc, eq, sql } from "drizzle-orm";
import { db, accountsTable, profilesTable, applicationsTable, auditTable } from "@workspace/db";
import { PreviewStaffExportBody, PreviewStaffExportResponse, DownloadStaffExportBody } from "@workspace/api-zod";
import type { StaffExportFilter } from "@workspace/api-zod";
import { accountContext } from "../middlewares/account";
import { applicantFilter, applicationFilter, applicantSummaryFields } from "../lib/staff-filters";
import { exportColumns, makeCsv, MAX_EXPORT_RECORDS } from "../lib/staff-csv";

// Mounted only after the parent staff router's account and staff middleware.
const router: IRouter = Router();

function validFields(body: Record<string, unknown>, download = false) {
  const allowed = ["kind", "search", "status", ...(download ? ["expectedCount"] : [])];
  return Object.keys(body).every(key => allowed.includes(key))
    && !(body.kind === "applicants" && body.status !== undefined);
}

async function matchingCount(source: Pick<typeof db, "select">, filters: StaffExportFilter) {
  const rows = filters.kind === "applicants"
    ? await source.select({ value: count() }).from(accountsTable)
      .leftJoin(profilesTable, eq(profilesTable.accountId, accountsTable.id)).where(applicantFilter(filters.search))
    : await source.select({ value: count() }).from(applicationsTable).where(applicationFilter(filters.search, filters.status));
  return rows[0].value;
}

router.post("/staff/exports/preview", async (req, res): Promise<void> => {
  const parsed = PreviewStaffExportBody.safeParse(req.body);
  if (!parsed.success || !validFields(req.body)) {
    res.status(400).json({ error: "Invalid export filters." }); return;
  }
  const total = await matchingCount(db, parsed.data);
  res.json(PreviewStaffExportResponse.parse({
    count: total, maxRecords: MAX_EXPORT_RECORDS, columns: [...exportColumns[parsed.data.kind]],
  }));
});

router.post("/staff/exports/download", async (req, res): Promise<void> => {
  const parsed = DownloadStaffExportBody.safeParse(req.body);
  if (!parsed.success || !validFields(req.body, true)) {
    res.status(400).json({ error: "Invalid export filters or record count. Preview the export again." }); return;
  }
  const filters = parsed.data;
  const { account } = accountContext(res);
  const result = await db.transaction(async tx => {
    // Hold the actor's role stable while generating and auditing the export.
    const [actor] = await tx.select().from(accountsTable).where(eq(accountsTable.id, account.id)).for("share");
    if (!actor || (actor.role !== "staff" && actor.role !== "admin")) return { error: "forbidden" } as const;
    const total = await matchingCount(tx, filters);
    if (total === 0 || total > MAX_EXPORT_RECORDS) return { error: "limit" } as const;
    if (total !== filters.expectedCount) return { error: "changed" } as const;
    let rows: unknown[][];
    if (filters.kind === "applicants") {
      const records = await tx.select(applicantSummaryFields).from(accountsTable)
        .leftJoin(profilesTable, eq(profilesTable.accountId, accountsTable.id)).where(applicantFilter(filters.search))
        .orderBy(desc(accountsTable.createdAt), accountsTable.id).limit(MAX_EXPORT_RECORDS);
      rows = records.map(row => [row.id, row.email, row.role, row.companyName, row.contactName, row.createdAt.toISOString()]);
    } else {
      // Explicit allowlist: never spread payload, screening, notes or owner hashes.
      const records = await tx.select({
        id: applicationsTable.id, reference: applicationsTable.reference, applicantId: applicationsTable.applicantId,
        company: sql<string>`${applicationsTable.payload}->>'companyName'`,
        email: sql<string>`${applicationsTable.payload}->>'email'`,
        amount: sql<string>`${applicationsTable.payload}->>'amount'`,
        tenor: sql<string>`${applicationsTable.payload}->>'tenorMonths'`,
        products: sql<unknown>`${applicationsTable.payload}->'products'`,
        status: applicationsTable.status, createdAt: applicationsTable.createdAt, updatedAt: applicationsTable.updatedAt,
      }).from(applicationsTable).where(applicationFilter(filters.search, filters.status))
        .orderBy(desc(applicationsTable.createdAt), applicationsTable.id).limit(MAX_EXPORT_RECORDS);
      rows = records.map(row => [
        row.id, row.reference, row.applicantId, row.company, row.email, row.amount, row.tenor,
        Array.isArray(row.products) ? row.products.filter(p => typeof p === "string").join("; ") : "",
        row.status, row.createdAt.toISOString(), row.updatedAt.toISOString(),
      ]);
    }
    const csv = makeCsv(exportColumns[filters.kind], rows);
    // Fail closed: no CSV is sent unless this audit event commits successfully.
    await tx.insert(auditTable).values({
      id: randomUUID(), actorId: account.id, accountId: account.id,
      action: `Staff generated CSV export: ${JSON.stringify({
        kind: filters.kind, count: rows.length,
        filters: { search: filters.search ?? "", status: filters.status ?? null },
        internalNotesIncluded: false,
      })}`,
    });
    return { csv, count: rows.length } as const;
  }, { isolationLevel: "repeatable read" });
  if ("error" in result) {
    if (result.error === "forbidden") res.status(403).json({ error: "Staff access is required." });
    else if (result.error === "limit") res.status(422).json({ error: `Choose between 1 and ${MAX_EXPORT_RECORDS.toLocaleString("en-US")} records. Narrow your filters and preview again.` });
    else res.status(409).json({ error: "The record count changed. Close this dialog and preview the export again." });
    return;
  }
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="finsouq-${filters.kind}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.setHeader("X-Export-Record-Count", String(result.count));
  res.send(result.csv);
});

export default router;
