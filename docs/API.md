# OptimIQ Consultus – Public Registration API

Used by the step-1 (CTA) website to create accounts in the shared OptimIQ database.
Users created here can sign in to the CTQ portal with the same email and password. No OTP step.

| | |
|---|---|
| Base URL | `<your-portal-base-url>` (example: `http://localhost:3000`) |
| Format | JSON (`Content-Type: application/json`) |

## 1. Authentication (API key)

Every request must send the header:

```
X-API-Key: <your key>
```

- The server checks the key configured in the `CTA_API_KEYS` environment variable.
- If the key is missing or wrong the API returns `401 Invalid or missing API key`. If no key is configured on the server, every request is rejected.
- **Never put the key in browser code.** Anything a browser can read is public. Call the API from your server, or from a reverse proxy that adds the header. The CTA dev setup does this with a Vite proxy (`vite.config.js`, variables `PORTAL_API_URL` / `PORTAL_API_KEY`, no `VITE_` prefix).
- Browser calls straight to the API are only possible from origins listed in `CTA_ALLOWED_ORIGINS`, and still need the key, so avoid them.

## 2. Common behaviour

| Status | Body | Meaning |
|---|---|---|
| 200 | `{ "ok": true, "userId": 18, "profileId": 2, "redirect": "/login" }` | Account created |
| 400 | `{ "error": "profile.firmType: Invalid option…" }` | Validation failed (lists every bad field) |
| 401 | `{ "error": "Invalid or missing API key" }` | Missing or wrong `X-API-Key` |
| 409 | `{ "error": "An account with this email already exists" }` | Duplicate email |
| 429 | `{ "error": "Too many sign-ups, try again later" }` | Over 10 sign-ups per IP per hour (per server instance) |
| 500 | `{ "error": "Something went wrong" }` | Server error |

Passwords: 10–100 characters, stored as bcrypt hashes. Accounts are created as verified with no forced password change. Admin-managed fields (stage, scores, notes) cannot be set through this API.

## 3. `POST /api/public/register` – full profile

Body: `{ userType, email, password, profile }` where `userType` is `consultant`, `firm` or `client`. Field names in `profile` are camelCase.

```bash
curl -X POST <your-portal-base-url>/api/public/register \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $PORTAL_API_KEY" \
  --data-binary @payload.json
```

Node (server side):

```js
const res = await fetch(`${process.env.PORTAL_API_URL}/api/public/register`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-API-Key': process.env.PORTAL_API_KEY },
  body: JSON.stringify(payload),
});
const data = await res.json();
```

### 3.1 Consultant

```json
{
  "userType": "consultant",
  "email": "jane@example.com",
  "password": "StrongPass#123",
  "profile": {
    "roles": ["Consultant", "Project Manager"],
    "fullName": "Jane Doe",
    "professionalEmail": "jane@example.com",
    "countryOfResidence": "United Arab Emirates",
    "nationality": "British",
    "conflictOfInterestConfirmed": true,
    "conflictOfInterestDescription": "",
    "primaryDomainOfExpertise": "Digital Transformation",
    "subDomainsOfExpertise": ["ERP", "Data & AI"],
    "yearsTotalIndustryExperience": "15",
    "yearsConsultingAdvisoryExperience": "10",
    "comparableEngagementsDelivered": "12",
    "trackRecordSummary": "Led 12 programmes...",
    "highestLevelOfEducation": "Master's",
    "professionalCertifications": ["PMP"],
    "priorGccSaudiExperience": "Yes",
    "arabicLanguageProficiency": "Basic",
    "otherLanguagesSpoken": ["French"],
    "targetDayRateUsd": "1500",
    "preferredEngagementTypes": ["Project-Based"],
    "linkedinProfileUrl": "https://linkedin.com/in/janedoe",
    "weeksAvailableKsa": "20"
  }
}
```

- `roles` (at least one): `Consultant`, `Strategic Advisor`, `Project Manager`. They become the user's selected scoring roles.
- Optional: `conflictOfInterestDescription`, `professionalCertifications`, `otherLanguagesSpoken`, `preferredEngagementTypes`. All other fields are required. `subDomainsOfExpertise` needs at least one item.
- Stored in `cta_candidates`.

### 3.2 Consulting firm

```json
{
  "userType": "firm",
  "email": "partner@acme.com",
  "password": "StrongPass#123",
  "profile": {
    "firmLegalName": "Acme Consulting LLC",
    "tradingName": "Acme",
    "firmWebsite": "https://acme.com",
    "firmType": "Boutique",
    "yearFounded": "2011–2018",
    "ksaRegisteredStatus": "In progress",
    "globalHqLocation": "Dubai, UAE",
    "ksaGccOfficeLocations": ["Riyadh"],
    "totalFirmHeadcount": "51–200",
    "ksaGccConsultantHeadcount": "21–50",
    "partnersDirectorsCount": "3–5",
    "annualRevenueGlobal": "$10M–$50M",
    "annualRevenueKsaGcc": "$2M–$10M",
    "primaryServiceDomains": ["Strategy", "Technology"],
    "primarySectorFocus": ["Government"],
    "deliveryModelOffered": ["On-site"],
    "yearsOperatingKsaGcc": "4–7 years",
    "notableEngagementsDelivered": "16–50",
    "trackRecordSummary": "Delivered...",
    "clientReferencesAvailable": "Yes, 3 or more",
    "awardsCertifications": "ISO 9001",
    "primaryInterest": ["Seller"],
    "preferredEngagementModel": "Formal MOU-based partnership",
    "typicalDealSize": "$150K–$500K",
    "professionalIndemnityInsurance": "Yes",
    "contactName": "John Smith",
    "contactRole": "Partner",
    "phoneCountryCode": "+971",
    "phoneNumber": "501234567",
    "additionalNotes": ""
  }
}
```

Dropdown values must match exactly (including en-dashes `–` and the em-dash `—`):

| Field | Allowed values |
|---|---|
| `firmType` | `MBB`, `Big-4`, `Tier-2 (Regional / National)`, `Boutique`, `Regional Specialist`, `Independent Practice`, `Other` |
| `yearFounded` | `Before 2000`, `2000–2010`, `2011–2018`, `2019–2023`, `2024 or later` |
| `ksaRegisteredStatus` | `Yes, fully registered (has a Commercial Registration/CR)`, `In progress`, `No, exploring options`, `Not applicable — we operate via a local partner` |
| `totalFirmHeadcount` | `1–10`, `11–50`, `51–200`, `201–1,000`, `1,001–5,000`, `5,000+` |
| `ksaGccConsultantHeadcount` | `1–5`, `6–20`, `21–50`, `51–100`, `100+` |
| `partnersDirectorsCount` | `1–2`, `3–5`, `6–10`, `10+` |
| `annualRevenueGlobal` | `Under $1M`, `$1M–$10M`, `$10M–$50M`, `$50M–$250M`, `$250M+`, `Prefer not to say` |
| `annualRevenueKsaGcc` | `Under $500K`, `$500K–$2M`, `$2M–$10M`, `$10M–$50M`, `$50M+`, `Prefer not to say` |
| `yearsOperatingKsaGcc` | `Less than 1 year`, `1–3 years`, `4–7 years`, `8–15 years`, `15+ years` |
| `notableEngagementsDelivered` | `1–5`, `6–15`, `16–50`, `50+` |
| `clientReferencesAvailable` | `Yes, 3 or more`, `Yes, 1–2`, `Not at this stage` |
| `preferredEngagementModel` | `Ad hoc, case-by-case referrals`, `Formal MOU-based partnership`, `Ongoing subcontracting relationship`, `Not sure yet — open to discussing options` |
| `typicalDealSize` | `Under $50K`, `$50K–$150K`, `$150K–$500K`, `$500K+` |
| `professionalIndemnityInsurance` | `Yes`, `No`, `Not applicable in our jurisdiction` |
| `contactRole` | `Partner`, `Director`, `Principal`, `Senior Manager`, `Business Development Lead`, `Other` |

Optional: `tradingName`, `yearFounded`, `ksaGccOfficeLocations`, `partnersDirectorsCount`, `annualRevenueGlobal`, `annualRevenueKsaGcc`, `primarySectorFocus`, `deliveryModelOffered`, `awardsCertifications`, `preferredEngagementModel`, `typicalDealSize`, `professionalIndemnityInsurance`, `additionalNotes`. `primaryServiceDomains` and `primaryInterest` need at least one item.
Creates an organization (type `consulting_firm`) and a row in `cta_consulting_firms`.

### 3.3 Client

```json
{
  "userType": "client",
  "email": "cto@client.com",
  "password": "StrongPass#123",
  "profile": {
    "organizationName": "Client Co",
    "contactName": "Sara Ali",
    "phoneCountryCode": "+966",
    "phoneNumber": "500000000",
    "engagementType": "Strategic Advisory",
    "preferredBasis": "Project-Based",
    "projectDescription": "Need help with...",
    "primaryAreaOfNeed": "Digital"
  }
}
```

Optional: `preferredBasis`, `projectDescription`, `primaryAreaOfNeed`. `engagementType` and `preferredBasis` are dropdowns; the exact allowed values are defined in `src/app/api/public/register/route.js` (the `client` schema). Creates an organization (type `client`) and a row in `cta_client_leads`.

## 4. `POST /api/public/interest` – short consultant forms

Used by the three forms on `/for-consultants-form`. Creates a consultant login and a basic `cta_candidates` row. The raw answers are kept in the account profile.

```json
{
  "role": "Project Manager",
  "email": "pm@example.com",
  "password": "StrongPass#123",
  "fullName": "Pat Manager",
  "phone": "+966500000000",
  "fields": {
    "years_as_pm": "8–12 years",
    "largest_program": "$10M+",
    "primary_expertise": "Digital",
    "day_rate": "$1,000–$1,500",
    "programs": "Led ...",
    "linkedin_url": "https://linkedin.com/in/pat"
  }
}
```

- `role`: `Consultant`, `Strategic Advisor` or `Project Manager`. `phone` is optional.
- `fields` is a flat map of strings (each up to 5000 characters). Keys per role:
  - Consultant: `primary_expertise`, `secondary_expertise`, `years_experience`, `years_consulting`, `day_rate`, `story`, `linkedin_url`
  - Strategic Advisor: `current_role`, `highest_roles`, `preferred_commitment`, `day_rate`, `linkedin_bio`, `impact`, `why_optimiq`
  - Project Manager: `years_as_pm`, `largest_program`, `primary_expertise`, `day_rate`, `programs`, `linkedin_url`
- Response: same as section 2 (`200` with `userId`, `profileId`). CV files are not uploaded through this API.

## 5. Signing in afterwards

Open `/login` on the portal and use the same email and password. The first sign-in lands on `/<userType>/terms`.

## 6. Configuration

To allow a browser origin, add it to `CTA_ALLOWED_ORIGINS` (comma-separated). The API key is still required.
