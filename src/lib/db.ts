import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SEED_CANDIDATES, SEED_HISTORICAL_BCBAS } from "./seed-data";
import type {
  Candidate,
  HistoricalBCBA,
  InterviewRecord,
  OutreachMessage,
  PipelineStage,
  ScoringWeights,
  SettingType,
  TimelineEvent,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "aba-talent.db");

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS candidates (
      id TEXT PRIMARY KEY,
      npi TEXT UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      credentials TEXT DEFAULT '',
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      city TEXT DEFAULT '',
      state TEXT DEFAULT 'RI',
      zip TEXT DEFAULT '',
      source TEXT DEFAULT 'Manual',
      stage TEXT DEFAULT 'Sourced',
      license_number TEXT DEFAULT '',
      taxonomy TEXT DEFAULT '103K00000X - Behavior Analyst',
      bacb_active INTEGER DEFAULT 1,
      ri_lba INTEGER DEFAULT 0,
      ma_laba INTEGER DEFAULT 0,
      enriched INTEGER DEFAULT 0,
      commute_zone TEXT DEFAULT '',
      estimated_drive_miles REAL DEFAULT 16,
      setting_match TEXT DEFAULT '["Center","Home"]',
      employment_preference TEXT DEFAULT 'Full-Time',
      expected_comp TEXT DEFAULT '$90,000/yr',
      years_experience REAL DEFAULT 3,
      rbt_supervision_exp INTEGER DEFAULT 5,
      age_groups TEXT DEFAULT '["Early Learners","School-Age"]',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS historical_bcbas (
      id TEXT PRIMARY KEY,
      anon_code TEXT UNIQUE NOT NULL,
      state TEXT NOT NULL,
      region TEXT NOT NULL,
      tenure_months INTEGER NOT NULL,
      billable_hours_wk REAL NOT NULL,
      billable_utilization_pct REAL NOT NULL,
      employment_type TEXT NOT NULL,
      comp_rate REAL NOT NULL,
      sign_on_bonus REAL NOT NULL,
      cost_per_billable_hour REAL NOT NULL,
      rbt_retention_pct REAL NOT NULL,
      avg_drive_miles REAL NOT NULL,
      setting_preference TEXT NOT NULL,
      dual_licensed INTEGER NOT NULL,
      performance_tier TEXT NOT NULL,
      active INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scoring_weights (
      id TEXT PRIMARY KEY,
      retention_similarity INTEGER NOT NULL,
      cost_efficiency INTEGER NOT NULL,
      territory_fit INTEGER NOT NULL,
      dual_licensure INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outreach_messages (
      id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL,
      channel TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      sent_at TEXT,
      FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS candidate_timeline (
      id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS interviews (
      id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      prep_guide_json TEXT DEFAULT '[]',
      live_transcript TEXT DEFAULT '',
      live_rubric_json TEXT DEFAULT 'null',
      scorecard_json TEXT DEFAULT 'null',
      overrides_json TEXT DEFAULT '{}',
      updated_at TEXT NOT NULL,
      FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
    );
  `);

  seedIfEmpty(db);
  dbInstance = db;
  return db;
}

export function resetDemoDatabase(): {
  historicalCount: number;
  candidateCount: number;
  outreachCount: number;
} {
  const db = getDb();
  db.exec(`
    DELETE FROM interviews;
    DELETE FROM outreach_messages;
    DELETE FROM candidate_timeline;
    DELETE FROM candidates;
    DELETE FROM historical_bcbas;
    DELETE FROM scoring_weights;
  `);
  seedIfEmpty(db);
  const historicalCount = (
    db.prepare("SELECT COUNT(*) as c FROM historical_bcbas").get() as { c: number }
  ).c;
  const candidateCount = (
    db.prepare("SELECT COUNT(*) as c FROM candidates").get() as { c: number }
  ).c;
  const outreachCount = (
    db.prepare("SELECT COUNT(*) as c FROM outreach_messages").get() as { c: number }
  ).c;
  return { historicalCount, candidateCount, outreachCount };
}

function seedIfEmpty(db: DatabaseSync) {
  const histCount = db.prepare("SELECT COUNT(*) as c FROM historical_bcbas").get() as { c: number };
  if (histCount.c === 0) {
    const insertHist = db.prepare(`
      INSERT INTO historical_bcbas (
        id, anon_code, state, region, tenure_months, billable_hours_wk,
        billable_utilization_pct, employment_type, comp_rate, sign_on_bonus,
        cost_per_billable_hour, rbt_retention_pct, avg_drive_miles,
        setting_preference, dual_licensed, performance_tier, active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const h of SEED_HISTORICAL_BCBAS) {
      insertHist.run(
        h.id,
        h.anonCode,
        h.state,
        h.region,
        h.tenureMonths,
        h.billableHoursWk,
        h.billableUtilizationPct,
        h.employmentType,
        h.compRate,
        h.signOnBonus,
        h.costPerBillableHour,
        h.rbtRetentionPct,
        h.avgDriveMiles,
        h.settingPreference,
        h.dualLicensed ? 1 : 0,
        h.performanceTier,
        h.active ? 1 : 0
      );
    }
  }

  const weightsCount = db.prepare("SELECT COUNT(*) as c FROM scoring_weights").get() as { c: number };
  if (weightsCount.c === 0) {
    db.prepare(`
      INSERT INTO scoring_weights (id, retention_similarity, cost_efficiency, territory_fit, dual_licensure)
      VALUES ('default', 35, 25, 20, 20)
    `).run();
  }

  const candCount = db.prepare("SELECT COUNT(*) as c FROM candidates").get() as { c: number };
  if (candCount.c === 0) {
    const now = new Date().toISOString();
    const insertCand = db.prepare(`
      INSERT INTO candidates (
        id, npi, first_name, last_name, credentials, email, phone, city, state, zip,
        source, stage, license_number, taxonomy, bacb_active, ri_lba, ma_laba, enriched,
        commute_zone, estimated_drive_miles, setting_match, employment_preference,
        expected_comp, years_experience, rbt_supervision_exp, age_groups, notes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertEvent = db.prepare(`
      INSERT INTO candidate_timeline (id, candidate_id, event_type, summary, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const c of SEED_CANDIDATES) {
      insertCand.run(
        c.id,
        c.npi,
        c.firstName,
        c.lastName,
        c.credentials,
        c.email,
        c.phone,
        c.city,
        c.state,
        c.zip,
        c.source,
        c.stage,
        c.licenseNumber,
        c.taxonomy,
        c.bacbActive ? 1 : 0,
        c.riLba ? 1 : 0,
        c.maLaba ? 1 : 0,
        c.enriched ? 1 : 0,
        c.commuteZone,
        c.estimatedDriveMiles,
        JSON.stringify(c.settingMatch),
        c.employmentPreference,
        c.expectedComp,
        c.yearsExperience,
        c.rbtSupervisionExp,
        JSON.stringify(c.ageGroups),
        c.notes,
        now,
        now
      );
      insertEvent.run(
        `evt-seed-${c.id}`,
        c.id,
        "Sourced",
        `Imported from ${c.source} (${c.city}, ${c.state}) into BCBA recruiting pipeline.`,
        now
      );
    }

    // Seed two outreach messages (1 sent, 1 pending approval)
    const insertOutreach = db.prepare(`
      INSERT INTO outreach_messages (id, candidate_id, channel, subject, body, status, created_at, sent_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertOutreach.run(
      "out-seed-1",
      "cand-04",
      "Email",
      "Flexible BCBA opportunity in Central MA — $80k–$100k + $10k sign-on",
      "Hi Claire,\n\nI noticed your MA LABA credentials and school/clinic ABA work around Worcester. Our RI/MA clinical team is expanding thoughtfully with flexible 8 a.m.–7 p.m. scheduling, $80,000–$100,000 FT (or $50–$80/hr PT), and a $10,000 sign-on bonus.\n\nIf you're open to exploring what a tighter territory radius looks like, we start with a quick, confidential questionnaire — no application, no commitment.\n\nBest,\nABA Clinical Recruiting Team",
      "Sent",
      now,
      now
    );
    insertOutreach.run(
      "out-seed-2",
      "cand-06",
      "LinkedIn DM",
      "RI/MA Border BCBA role — Fall River / East Bay",
      "Hi Sofia — saw your MA LABA background near Fall River! Our RI/MA ABA practice serves early learners, school-age kids, and teens with FT ($80k–$100k + $10k sign-on) or PT ($50–$80/hr) and flexible 8 a.m.–7 p.m. hours. Would love to share our quick, confidential questionnaire — no application, no commitment.",
      "Pending Approval",
      now,
      null
    );
  }
}

function mapCandidateRow(row: Record<string, unknown>): Candidate {
  return {
    id: String(row.id),
    npi: row.npi ? String(row.npi) : null,
    firstName: String(row.first_name),
    lastName: String(row.last_name),
    credentials: String(row.credentials || ""),
    email: String(row.email || ""),
    phone: String(row.phone || ""),
    city: String(row.city || ""),
    state: (String(row.state) === "MA" ? "MA" : "RI") as "RI" | "MA",
    zip: String(row.zip || ""),
    source: String(row.source || "Manual"),
    stage: (row.stage || "Sourced") as PipelineStage,
    licenseNumber: String(row.license_number || ""),
    taxonomy: String(row.taxonomy || "103K00000X - Behavior Analyst"),
    bacbActive: Boolean(row.bacb_active),
    riLba: Boolean(row.ri_lba),
    maLaba: Boolean(row.ma_laba),
    enriched: Boolean(row.enriched),
    commuteZone: String(row.commute_zone || ""),
    estimatedDriveMiles: Number(row.estimated_drive_miles ?? 16),
    settingMatch: safeJsonParse<SettingType[]>(row.setting_match, ["Center", "Home"]),
    employmentPreference: (row.employment_preference || "Full-Time") as Candidate["employmentPreference"],
    expectedComp: String(row.expected_comp || "$90,000/yr"),
    yearsExperience: Number(row.years_experience ?? 3),
    rbtSupervisionExp: Number(row.rbt_supervision_exp ?? 5),
    ageGroups: safeJsonParse<string[]>(row.age_groups, ["Early Learners", "School-Age"]),
    notes: String(row.notes || ""),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function safeJsonParse<T>(val: unknown, fallback: T): T {
  if (typeof val !== "string") return fallback;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

export function listCandidates(): Candidate[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM candidates ORDER BY updated_at DESC").all() as Record<string, unknown>[];
  return rows.map(mapCandidateRow);
}

export function getCandidateById(id: string): Candidate | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM candidates WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? mapCandidateRow(row) : null;
}

export function getCandidateByNpi(npi: string): Candidate | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM candidates WHERE npi = ?").get(npi) as Record<string, unknown> | undefined;
  return row ? mapCandidateRow(row) : null;
}

export function createCandidate(
  input: Partial<Candidate> & { firstName: string; lastName: string }
): { candidate: Candidate; deduplicated: boolean } {
  const db = getDb();
  if (input.npi) {
    const existing = getCandidateByNpi(input.npi);
    if (existing) {
      return { candidate: existing, deduplicated: true };
    }
  }
  const existingNameCity = db
    .prepare("SELECT * FROM candidates WHERE LOWER(first_name) = LOWER(?) AND LOWER(last_name) = LOWER(?) AND LOWER(city) = LOWER(?)")
    .get(input.firstName, input.lastName, input.city || "") as Record<string, unknown> | undefined;
  if (existingNameCity) {
    return { candidate: mapCandidateRow(existingNameCity), deduplicated: true };
  }

  const now = new Date().toISOString();
  const id = `cand-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const state = input.state === "MA" ? "MA" : "RI";
  const city = input.city || (state === "RI" ? "Providence" : "Attleboro");

  db.prepare(`
    INSERT INTO candidates (
      id, npi, first_name, last_name, credentials, email, phone, city, state, zip,
      source, stage, license_number, taxonomy, bacb_active, ri_lba, ma_laba, enriched,
      commute_zone, estimated_drive_miles, setting_match, employment_preference,
      expected_comp, years_experience, rbt_supervision_exp, age_groups, notes,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.npi || null,
    input.firstName,
    input.lastName,
    input.credentials || "BCBA",
    input.email || `${input.firstName.toLowerCase()}.${input.lastName.toLowerCase()}@example.com`,
    input.phone || "",
    city,
    state,
    input.zip || "",
    input.source || "CMS NPPES",
    input.stage || "Sourced",
    input.licenseNumber || "",
    input.taxonomy || "103K00000X - Behavior Analyst",
    input.bacbActive === false ? 0 : 1,
    input.riLba ? 1 : state === "RI" ? 1 : 0,
    input.maLaba ? 1 : state === "MA" ? 1 : 0,
    input.enriched ? 1 : 0,
    input.commuteZone || `${city}, ${state} Metro (15 mi)`,
    input.estimatedDriveMiles ?? 15,
    JSON.stringify(input.settingMatch || ["Center", "Home"]),
    input.employmentPreference || "Full-Time",
    input.expectedComp || "$90,000/yr",
    input.yearsExperience ?? 3.5,
    input.rbtSupervisionExp ?? 6,
    JSON.stringify(input.ageGroups || ["Early Learners", "School-Age"]),
    input.notes || "",
    now,
    now
  );

  addTimelineEvent(id, "Sourced", `Added to pipeline via ${input.source || "CMS NPPES"} (${city}, ${state}).`);
  return { candidate: getCandidateById(id)!, deduplicated: false };
}

export function updateCandidate(id: string, patch: Partial<Candidate>): Candidate | null {
  const existing = getCandidateById(id);
  if (!existing) return null;
  const db = getDb();
  const merged = { ...existing, ...patch, updatedAt: new Date().toISOString() };

  db.prepare(`
    UPDATE candidates SET
      first_name = ?, last_name = ?, credentials = ?, email = ?, phone = ?,
      city = ?, state = ?, zip = ?, stage = ?, license_number = ?,
      bacb_active = ?, ri_lba = ?, ma_laba = ?, enriched = ?,
      commute_zone = ?, estimated_drive_miles = ?, setting_match = ?,
      employment_preference = ?, expected_comp = ?, years_experience = ?,
      rbt_supervision_exp = ?, age_groups = ?, notes = ?, updated_at = ?
    WHERE id = ?
  `).run(
    merged.firstName,
    merged.lastName,
    merged.credentials,
    merged.email,
    merged.phone,
    merged.city,
    merged.state,
    merged.zip,
    merged.stage,
    merged.licenseNumber,
    merged.bacbActive ? 1 : 0,
    merged.riLba ? 1 : 0,
    merged.maLaba ? 1 : 0,
    merged.enriched ? 1 : 0,
    merged.commuteZone,
    merged.estimatedDriveMiles,
    JSON.stringify(merged.settingMatch),
    merged.employmentPreference,
    merged.expectedComp,
    merged.yearsExperience,
    merged.rbtSupervisionExp,
    JSON.stringify(merged.ageGroups),
    merged.notes,
    merged.updatedAt,
    id
  );

  if (patch.stage && patch.stage !== existing.stage) {
    addTimelineEvent(id, "Stage Changed", `Pipeline stage updated from ${existing.stage} to ${patch.stage}.`);
  }
  return getCandidateById(id);
}

export function listHistoricalBcbas(): HistoricalBCBA[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM historical_bcbas ORDER BY tenure_months DESC").all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    anonCode: String(r.anon_code),
    state: (String(r.state) === "MA" ? "MA" : "RI") as "RI" | "MA",
    region: String(r.region),
    tenureMonths: Number(r.tenure_months),
    billableHoursWk: Number(r.billable_hours_wk),
    billableUtilizationPct: Number(r.billable_utilization_pct),
    employmentType: String(r.employment_type) as "Full-Time" | "Part-Time",
    compRate: Number(r.comp_rate),
    signOnBonus: Number(r.sign_on_bonus),
    costPerBillableHour: Number(r.cost_per_billable_hour),
    rbtRetentionPct: Number(r.rbt_retention_pct),
    avgDriveMiles: Number(r.avg_drive_miles),
    settingPreference: String(r.setting_preference) as HistoricalBCBA["settingPreference"],
    dualLicensed: Boolean(r.dual_licensed),
    performanceTier: String(r.performance_tier) as HistoricalBCBA["performanceTier"],
    active: Boolean(r.active),
  }));
}

export function getScoringWeights(): ScoringWeights {
  const db = getDb();
  const row = db.prepare("SELECT * FROM scoring_weights WHERE id = 'default'").get() as Record<string, unknown> | undefined;
  if (!row) {
    return { retentionSimilarity: 35, costEfficiency: 25, territoryFit: 20, dualLicensure: 20 };
  }
  return {
    retentionSimilarity: Number(row.retention_similarity),
    costEfficiency: Number(row.cost_efficiency),
    territoryFit: Number(row.territory_fit),
    dualLicensure: Number(row.dual_licensure),
  };
}

export function saveScoringWeights(weights: ScoringWeights): ScoringWeights {
  const db = getDb();
  db.prepare(`
    UPDATE scoring_weights
    SET retention_similarity = ?, cost_efficiency = ?, territory_fit = ?, dual_licensure = ?
    WHERE id = 'default'
  `).run(
    weights.retentionSimilarity,
    weights.costEfficiency,
    weights.territoryFit,
    weights.dualLicensure
  );
  return getScoringWeights();
}

export function addTimelineEvent(candidateId: string, eventType: string, summary: string): TimelineEvent {
  const db = getDb();
  const id = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO candidate_timeline (id, candidate_id, event_type, summary, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, candidateId, eventType, summary, createdAt);
  return { id, candidateId, eventType, summary, createdAt };
}

export function listTimelineEvents(candidateId?: string): TimelineEvent[] {
  const db = getDb();
  const rows = candidateId
    ? (db.prepare("SELECT * FROM candidate_timeline WHERE candidate_id = ? ORDER BY created_at DESC LIMIT 50").all(candidateId) as Record<string, unknown>[])
    : (db.prepare("SELECT * FROM candidate_timeline ORDER BY created_at DESC LIMIT 50").all() as Record<string, unknown>[]);

  return rows.map((r) => ({
    id: String(r.id),
    candidateId: String(r.candidate_id),
    eventType: String(r.event_type),
    summary: String(r.summary),
    createdAt: String(r.created_at),
  }));
}

export function listOutreachMessages(): OutreachMessage[] {
  const db = getDb();
  const rows = db.prepare(`
    SELECT m.*, c.first_name, c.last_name, c.state as candidate_state
    FROM outreach_messages m
    JOIN candidates c ON c.id = m.candidate_id
    ORDER BY m.created_at DESC
  `).all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    candidateId: String(r.candidate_id),
    candidateName: `${r.first_name} ${r.last_name}`,
    candidateState: String(r.candidate_state),
    channel: String(r.channel) as OutreachMessage["channel"],
    subject: String(r.subject),
    body: String(r.body),
    status: String(r.status) as OutreachMessage["status"],
    createdAt: String(r.created_at),
    sentAt: r.sent_at ? String(r.sent_at) : null,
  }));
}

export function createOutreachMessage(input: {
  candidateId: string;
  channel: OutreachMessage["channel"];
  subject: string;
  body: string;
}): OutreachMessage {
  const db = getDb();
  const id = `out-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO outreach_messages (id, candidate_id, channel, subject, body, status, created_at, sent_at)
    VALUES (?, ?, ?, ?, ?, 'Pending Approval', ?, NULL)
  `).run(id, input.candidateId, input.channel, input.subject, input.body, createdAt);

  return {
    id,
    candidateId: input.candidateId,
    channel: input.channel,
    subject: input.subject,
    body: input.body,
    status: "Pending Approval",
    createdAt,
    sentAt: null,
  };
}

export function updateOutreachStatus(
  id: string,
  status: OutreachMessage["status"],
  editedSubject?: string,
  editedBody?: string
): OutreachMessage | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM outreach_messages WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!row) return null;

  const sentAt = status === "Sent" ? new Date().toISOString() : (row.sent_at ? String(row.sent_at) : null);
  db.prepare(`
    UPDATE outreach_messages
    SET status = ?, subject = ?, body = ?, sent_at = ?
    WHERE id = ?
  `).run(
    status,
    editedSubject ?? String(row.subject),
    editedBody ?? String(row.body),
    sentAt,
    id
  );

  if (status === "Sent") {
    const candidateId = String(row.candidate_id);
    addTimelineEvent(
      candidateId,
      "Outreach Sent",
      `${row.channel} sent via Human-in-the-Loop queue: "${editedSubject ?? row.subject}".`
    );
    const cand = getCandidateById(candidateId);
    if (cand && cand.stage === "Sourced") {
      updateCandidate(candidateId, { stage: "Contacted" });
    }
  }

  return listOutreachMessages().find((m) => m.id === id) || null;
}

export function getInterviewByCandidateId(candidateId: string): InterviewRecord | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM interviews WHERE candidate_id = ?").get(candidateId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    candidateId: String(row.candidate_id),
    status: String(row.status) as InterviewRecord["status"],
    prepGuide: safeJsonParse(row.prep_guide_json, []),
    liveTranscript: String(row.live_transcript || ""),
    liveRubric: safeJsonParse(row.live_rubric_json, null),
    scorecard: safeJsonParse(row.scorecard_json, null),
    overrides: safeJsonParse(row.overrides_json, {}),
    updatedAt: String(row.updated_at),
  };
}

export function upsertInterview(candidateId: string, patch: Partial<InterviewRecord>): InterviewRecord {
  const db = getDb();
  const existing = getInterviewByCandidateId(candidateId);
  const now = new Date().toISOString();

  if (!existing) {
    const id = `int-${candidateId}`;
    db.prepare(`
      INSERT INTO interviews (
        id, candidate_id, status, prep_guide_json, live_transcript,
        live_rubric_json, scorecard_json, overrides_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      candidateId,
      patch.status || "Scheduled",
      JSON.stringify(patch.prepGuide || []),
      patch.liveTranscript || "",
      JSON.stringify(patch.liveRubric ?? null),
      JSON.stringify(patch.scorecard ?? null),
      JSON.stringify(patch.overrides || {}),
      now
    );
  } else {
    db.prepare(`
      UPDATE interviews SET
        status = ?,
        prep_guide_json = ?,
        live_transcript = ?,
        live_rubric_json = ?,
        scorecard_json = ?,
        overrides_json = ?,
        updated_at = ?
      WHERE candidate_id = ?
    `).run(
      patch.status ?? existing.status,
      JSON.stringify(patch.prepGuide ?? existing.prepGuide),
      patch.liveTranscript ?? existing.liveTranscript,
      JSON.stringify(patch.liveRubric !== undefined ? patch.liveRubric : existing.liveRubric),
      JSON.stringify(patch.scorecard !== undefined ? patch.scorecard : existing.scorecard),
      JSON.stringify(patch.overrides ?? existing.overrides),
      now,
      candidateId
    );
  }

  return getInterviewByCandidateId(candidateId)!;
}
