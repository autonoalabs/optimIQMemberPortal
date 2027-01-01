import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { route, z, HttpError, corsOrigins, withCors } from '@/lib/api.js';
import { q, tx } from '@/lib/db.js';

const text = (max) => z.string().trim().max(max).optional().default('');

// Fields posted by the three public consultant forms (Consultant / Strategic Advisor / Project Manager).
const schema = z.object({
  role: z.enum(['Consultant', 'Strategic Advisor', 'Project Manager']),
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(12).max(100),
  fullName: z.string().trim().min(1).max(150),
  phone: text(40),
  fields: z.record(z.string().max(60), z.string().max(5000)).default({}),
});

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

const cut = (v, n) => String(v ?? '').slice(0, n);

// Canonicalize mailbox: lowercase, strip Gmail dots and +tag suffixes.
function normalizeEmail(email) {
  const [local, domain] = String(email).toLowerCase().split('@');
  if (!domain) return String(email).toLowerCase();
  const isGmail = /^(gmail\.com|googlemail\.com)$/.test(domain);
  let normLocal = isGmail ? local.replace(/\./g, '').split('+')[0] : local.split('+')[0];
  return `${normLocal}@${domain}`;
}

// Creates a consultant login plus a cta_candidates row from the short step-1 form (no OTP).
export const POST = route({ publicRoute: true, crossOrigin: true, apiKey: true, schema }, async ({ req, body }) => {
  throttle((req.headers.get('x-forwarded-for') || 'local').split(',')[0].trim());
  const { role, email, password, fullName, phone, fields: f } = body;
  const normEmail = normalizeEmail(email);

  const [dup] = await q('SELECT id FROM users WHERE email = ?', [normEmail]);
  if (dup) throw new HttpError(409, 'An account with this email already exists');
  const [userRole] = await q("SELECT id FROM roles WHERE code = 'consultant'");
  if (!userRole) throw new HttpError(500, 'Consultant role not configured');
  const hash = await bcrypt.hash(password, 12);

  const sub = [f.secondary_expertise].filter(Boolean);
  const publicId = randomUUID();
  const ids = await tx(async (c) => {
    const [u] = await c.execute(
      `INSERT INTO users (public_id,email,password_hash,full_name,phone,user_type,source_system,must_change_password)
       VALUES (?,?,?,?,?,'consultant','cta',0)`,
      [publicId, normEmail, hash, fullName, phone || null]);
    const userId = u.insertId;
    await c.execute('INSERT INTO user_roles (user_id, role_id) VALUES (?,?)', [userId, userRole.id]);

    const [cand] = await c.execute(
      `INSERT INTO cta_candidates
        (user_id, roles, contact_type, contact_value, full_name, professional_email, country_of_residence, nationality,
         primary_domain_of_expertise, sub_domains_of_expertise, years_total_industry_experience,
         years_consulting_advisory_experience, comparable_engagements_delivered, track_record_summary,
         highest_level_of_education, prior_gcc_saudi_experience, arabic_language_proficiency, target_day_rate_usd,
         linkedin_profile_url, weeks_available_ksa)
       VALUES (?,?,'Email',?,?,?,'','',?,?,?,?,?,?,'','','',?,?,'')`,
      [userId, JSON.stringify([role]), normEmail, fullName, normEmail,
        cut(f.primary_expertise || f.current_role || 'Not provided', 100), JSON.stringify(sub),
        cut(f.years_experience || f.years_as_pm, 20), cut(f.years_consulting, 20), cut(f.largest_program, 20),
        f.story || f.impact || f.programs || f.highest_roles || '',
        cut(f.day_rate, 20), cut(f.linkedin_url || f.linkedin_bio, 255)]);

    const [sr] = await c.execute('SELECT id FROM ctq_scoring_roles WHERE name = ?', [role]);
    if (sr[0]) await c.execute("INSERT IGNORE INTO user_selected_roles (user_id, scoring_role_id, origin) VALUES (?,?,'cta')", [userId, sr[0].id]);

    await c.execute(
      `INSERT INTO cta_account_profiles (user_id, contact_type, contact_verified, registration_status, cta_roles, wizard_draft)
       VALUES (?,'Email',1,'submitted',?,?)`,
      [userId, JSON.stringify([role]), JSON.stringify({ profileTable: 'cta_candidates', profileId: cand.insertId, form: f })]);

    // Sync prospects: mark matching prospect rows as inactive on registration.
    try {
      await c.execute('UPDATE prospects SET status = ? WHERE email = ? AND status <> ?', ['inactive', normEmail, 'inactive']);
    } catch { /* prospects table may not exist in all environments */ }

    return { publicId, profileId: cand.insertId };
  });

  return { ok: true, publicId: ids.publicId, profileId: ids.profileId, redirect: '/login' };
});

export function OPTIONS(req) {
  const origin = req.headers.get('origin');
  const res = new NextResponse(null, { status: 204 });
  return origin && corsOrigins().includes(origin) ? withCors(res, origin) : res;
}
