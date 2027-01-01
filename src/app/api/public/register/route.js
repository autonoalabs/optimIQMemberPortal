import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { route, z, HttpError, corsOrigins, withCors } from '@/lib/api.js';
import { q, tx } from '@/lib/db.js';

const str = (max) => z.string().trim().min(1).max(max);
const opt = (max) => z.string().trim().max(max).optional().nullable();
const list = z.array(z.string().trim().min(1).max(150)).max(50);
const optList = list.optional().nullable();
const oneOf = (...v) => z.enum(v);

const SCORING_ROLES = ['Consultant', 'Strategic Advisor', 'Project Manager'];

// Step-1 "Consultant" wizard fields (cta_candidates).
const consultant = z.object({
  roles: z.array(oneOf(...SCORING_ROLES)).min(1),
  fullName: str(150),
  professionalEmail: z.string().trim().toLowerCase().email().max(150),
  countryOfResidence: str(100),
  nationality: str(100),
  conflictOfInterestConfirmed: z.boolean(),
  conflictOfInterestDescription: opt(5000),
  primaryDomainOfExpertise: str(100),
  subDomainsOfExpertise: list.min(1),
  yearsTotalIndustryExperience: str(20),
  yearsConsultingAdvisoryExperience: str(20),
  comparableEngagementsDelivered: str(20),
  trackRecordSummary: str(5000),
  highestLevelOfEducation: str(50),
  professionalCertifications: optList,
  priorGccSaudiExperience: str(50),
  arabicLanguageProficiency: str(50),
  otherLanguagesSpoken: optList,
  targetDayRateUsd: str(20),
  preferredEngagementTypes: optList,
  linkedinProfileUrl: z.string().trim().url().max(255).refine((u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } }, { message: 'URL must use HTTPS' }),
  weeksAvailableKsa: str(20),
});

// Step-1 "Consulting firm" form fields (cta_consulting_firms).
const firm = z.object({
  firmLegalName: str(150),
  tradingName: opt(150),
  firmWebsite: z.string().trim().url().max(255).refine((u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } }, { message: 'URL must use HTTPS' }),
  firmType: oneOf('MBB', 'Big-4', 'Tier-2 (Regional / National)', 'Boutique', 'Regional Specialist', 'Independent Practice', 'Other'),
  yearFounded: oneOf('Before 2000', '2000–2010', '2011–2018', '2019–2023', '2024 or later').optional().nullable(),
  ksaRegisteredStatus: oneOf('Yes, fully registered (has a Commercial Registration/CR)', 'In progress', 'No, exploring options', 'Not applicable — we operate via a local partner'),
  globalHqLocation: str(100),
  ksaGccOfficeLocations: optList,
  totalFirmHeadcount: oneOf('1–10', '11–50', '51–200', '201–1,000', '1,001–5,000', '5,000+'),
  ksaGccConsultantHeadcount: oneOf('1–5', '6–20', '21–50', '51–100', '100+'),
  partnersDirectorsCount: oneOf('1–2', '3–5', '6–10', '10+').optional().nullable(),
  annualRevenueGlobal: oneOf('Under $1M', '$1M–$10M', '$10M–$50M', '$50M–$250M', '$250M+', 'Prefer not to say').optional().nullable(),
  annualRevenueKsaGcc: oneOf('Under $500K', '$500K–$2M', '$2M–$10M', '$10M–$50M', '$50M+', 'Prefer not to say').optional().nullable(),
  primaryServiceDomains: list.min(1),
  primarySectorFocus: optList,
  deliveryModelOffered: optList,
  yearsOperatingKsaGcc: oneOf('Less than 1 year', '1–3 years', '4–7 years', '8–15 years', '15+ years'),
  notableEngagementsDelivered: oneOf('1–5', '6–15', '16–50', '50+'),
  trackRecordSummary: str(5000),
  clientReferencesAvailable: oneOf('Yes, 3 or more', 'Yes, 1–2', 'Not at this stage'),
  awardsCertifications: opt(5000),
  primaryInterest: list.min(1),
  preferredEngagementModel: oneOf('Ad hoc, case-by-case referrals', 'Formal MOU-based partnership', 'Ongoing subcontracting relationship', 'Not sure yet — open to discussing options').optional().nullable(),
  typicalDealSize: oneOf('Under $50K', '$50K–$150K', '$150K–$500K', '$500K+').optional().nullable(),
  professionalIndemnityInsurance: oneOf('Yes', 'No', 'Not applicable in our jurisdiction').optional().nullable(),
  contactName: str(150),
  contactRole: oneOf('Partner', 'Director', 'Principal', 'Senior Manager', 'Business Development Lead', 'Other'),
  phoneCountryCode: str(10),
  phoneNumber: str(30),
  additionalNotes: opt(5000),
});

// Step-1 "Client" enquiry fields (cta_client_leads).
const client = z.object({
  organizationName: str(150),
  contactName: str(150),
  phoneCountryCode: str(10),
  phoneNumber: str(30),
  engagementType: oneOf('Consulting Engagement', 'Strategic Advisory', 'Program Leadership', 'Not sure yet'),
  preferredBasis: oneOf('Project-Based', 'Retainer', 'Success Fee', 'Not sure yet').optional().nullable(),
  projectDescription: opt(5000),
  primaryAreaOfNeed: opt(150),
});

const base = {
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(12).max(100),
};
const schema = z.discriminatedUnion('userType', [
  z.object({ ...base, userType: z.literal('consultant'), profile: consultant }),
  z.object({ ...base, userType: z.literal('firm'), profile: firm }),
  z.object({ ...base, userType: z.literal('client'), profile: client }),
]);

// Per-instance throttle: 10 sign-ups per IP per hour. Bounded map to prevent unbounded memory growth.
const MAX_IP_ENTRIES = 10000;
const hits = new Map();
function throttle(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (recent.length >= 10) throw new HttpError(429, 'Too many sign-ups, try again later');
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > MAX_IP_ENTRIES) {
    const oldest = hits.keys().next().value;
    hits.delete(oldest);
  }
}

const n = (v) => (v === undefined || v === '' ? null : v);
const j = (v) => (v == null ? null : JSON.stringify(v));
const camelToSnake = (s) => s.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);

// Canonicalize mailbox: lowercase, strip Gmail dots and +tag suffixes.
function normalizeEmail(email) {
  const [local, domain] = String(email).toLowerCase().split('@');
  if (!domain) return String(email).toLowerCase();
  const isGmail = /^(gmail\.com|googlemail\.com)$/.test(domain);
  let normLocal = isGmail ? local.replace(/\./g, '').split('+')[0] : local.split('+')[0];
  return `${normLocal}@${domain}`;
}

// Inserts one row from a camelCase object, JSON-encoding arrays. Column names come only from the zod schema.
async function insertProfile(c, table, extra, profile) {
  const cols = { ...extra };
  for (const [k, v] of Object.entries(profile)) cols[camelToSnake(k)] = Array.isArray(v) ? j(v) : typeof v === 'boolean' ? (v ? 1 : 0) : n(v);
  const names = Object.keys(cols);
  const [r] = await c.execute(
    `INSERT INTO ${table} (${names.map((x) => `\`${x}\``).join(',')}) VALUES (${names.map(() => '?').join(',')})`,
    names.map((x) => cols[x] ?? null));
  return r.insertId;
}

// Registers a step-1 (CTA) applicant: creates the login (users) and the full step-1 profile in one transaction.
export const POST = route({ publicRoute: true, crossOrigin: true, apiKey: true, schema }, async ({ req, body }) => {
  throttle((req.headers.get('x-forwarded-for') || 'local').split(',')[0].trim());
  const { userType, email, password, profile: p } = body;
  const normEmail = normalizeEmail(email);

  const [dup] = await q('SELECT id, public_id FROM users WHERE email = ?', [normEmail]);
  if (dup) throw new HttpError(409, 'An account with this email already exists');
  const [role] = await q('SELECT id FROM roles WHERE code = ?', [userType]);
  const hash = await bcrypt.hash(password, 12);

  const fullName = userType === 'consultant' ? p.fullName : p.contactName;
  const phone = userType === 'consultant' ? null : `${p.phoneCountryCode} ${p.phoneNumber}`.trim();

  const ids = await tx(async (c) => {
    let orgId = null;
    if (userType !== 'consultant') {
      const [o] = await c.execute('INSERT INTO organizations (name, org_type) VALUES (?,?)', [
        userType === 'firm' ? p.firmLegalName : p.organizationName,
        userType === 'firm' ? 'consulting_firm' : 'client',
      ]);
      orgId = o.insertId;
    }
    const publicId = randomUUID();
    const [u] = await c.execute(
      `INSERT INTO users (public_id,email,password_hash,full_name,phone,country_of_origin,country_of_residence,
                          user_type,organization_id,source_system,must_change_password)
       VALUES (?,?,?,?,?,?,?,?,?,'cta',0)`,
      [publicId, normEmail, hash, fullName, phone, n(p.nationality) ?? null, n(p.countryOfResidence) ?? null, userType, orgId]);
    const userId = u.insertId;
    await c.execute('INSERT INTO user_roles (user_id, role_id) VALUES (?,?)', [userId, role.id]);

    let profileId;
    if (userType === 'consultant') {
      profileId = await insertProfile(c, 'cta_candidates',
        { user_id: userId, contact_type: 'Email', contact_value: normEmail }, p);
      // Roles chosen on the step-1 form become the consultant's selected roles.
      const [sr] = await c.query('SELECT id, name FROM ctq_scoring_roles WHERE name IN (?)', [p.roles]);
      for (const r of sr) {
        await c.execute("INSERT IGNORE INTO user_selected_roles (user_id, scoring_role_id, origin) VALUES (?,?,'cta')", [userId, r.id]);
      }
    } else if (userType === 'firm') {
      profileId = await insertProfile(c, 'cta_consulting_firms', { user_id: userId, organization_id: orgId, email: normEmail }, p);
    } else {
      profileId = await insertProfile(c, 'cta_client_leads', { user_id: userId, organization_id: orgId, email: normEmail }, p);
    }

    await c.execute(
      `INSERT INTO cta_account_profiles (user_id, contact_type, contact_verified, registration_status, cta_roles, wizard_draft)
       VALUES (?,'Email',1,'submitted',?,?)`,
      [userId, userType === 'consultant' ? j(p.roles) : null, j({ profileTable: userType, profileId })]);
    // Sync prospects: mark matching prospect rows as inactive on registration.
    try {
      await c.execute('UPDATE prospects SET status = ? WHERE email = ? AND status <> ?', ['inactive', normEmail, 'inactive']);
    } catch { /* prospects table may not exist in all environments */ }

    return { publicId, profileId };
  });

  return { ok: true, publicId: ids.publicId, profileId: ids.profileId, redirect: '/login' };
});

export function OPTIONS(req) {
  const origin = req.headers.get('origin');
  const res = new NextResponse(null, { status: 204 });
  return origin && corsOrigins().includes(origin) ? withCors(res, origin) : res;
}
