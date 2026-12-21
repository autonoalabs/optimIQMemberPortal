# QA Report Progress

Status as of 8 November 2026.

| ID | Finding | Progress |
|---|---|---|
| D01 | Login validation | Implemented inline field guidance. |
| D02 | Forgot password | Implemented; SMTP settings are configured, but production email delivery remains unverified. |
| D03 | Login marketing copy | Removed unapproved copy. |
| D04 | Login layout | Updated to follow the approved wireframe. |
| D05 | Intermittent admin Users navigation | Blocked: needs reproduction with an authenticated admin test account. No speculative change made. |
| D06 | CTQ access before terms acceptance | Added consultant terms checks to the page and write APIs. |
| D07 | Temporary password | Enforced password replacement before workspace access. |
| D08 | Withdrawn finding | No change made. |
| D09 | Role selection redirect | Redirects to the consultant dashboard after a successful save. |
| D10 | Internal CTQ headings | Changed member-facing headings to neutral step labels. |
| D11 | Section focus and scrolling | Selecting a section focuses and scrolls to its first question. |
| D12 | Client test question | Deactivated the identified test field; historical data was preserved. |
| D13 | Weight precision | Added six-decimal input precision and total validation. |
| D14 | Portal sizing | Adjusted shared shell dimensions. |
| D15 | Account/profile menu | Added the responsive account menu and profile page. |
| D16 | Consultant navigation | Restored the journey order and retained accepted-terms review. |
| D17 | Firm qualification result | On hold by user direction: firm submissions remain unscored until the firm model is approved. |
| D18 | Accessible control names | Added role-fit checkbox names and context for admin numeric inputs. |
| D19 | Final CTQ action label | Standardized it to "Submit CTQ form." |

## Deployment and verification

The implemented changes and database migrations were deployed to production. The application build and all seven automated tests passed. The report items have not all been independently re-tested end-to-end in production.

## Round 3

The implemented Round 3 changes were deployed to production on 8 November 2026. No database migration was needed. Production login, forgot-password and icon endpoints responded successfully; the password-change notice, login styles and the recovery form's invalid-input POST redirect were checked on the live site. Authenticated end-to-end testing remains outstanding.

| ID | Finding | Progress |
|---|---|---|
| D02 | Password recovery | Added a POST fallback and accessible response when JavaScript does not handle the form. A malformed native POST was verified without placing the input in the URL. SMTP is configured in development and production, and a development-side TLS authentication check succeeded. Actual production email delivery, token lifecycle and rate limits still need an isolated inbox test. |
| D04 | Login label size | Set to 15px; checked in production at 1280px, 390px and 320px widths. |
| D06 | Firm and client terms prerequisite | Added current-terms checks to CTQ page, draft and submit paths for all member audiences. Authenticated before/after acceptance regression tests remain outstanding. |
| D11 | Current-step focus | Reuses the first-question focus routine when activating the current step. Authenticated browser retest remains outstanding. |
| D14 | CTQ theme | Updated body color and select size to the specified tokens. Body color checked in the production browser; authenticated CTQ select measurement remains outstanding. |
| D15 | Saved roles | Added display-only saved role-fit selections to the account menu; no role switching. Authenticated browser retest remains outstanding. |
| D17 | Firm assessment | **Not implemented.** The provided expected-outcome document does not include the 23 approved per-field weights or specify scoring for unanswered optional questions. Do not assign arbitrary weights or present a result as approved. Historical firm model versions are also unavailable. |
| D20 | Consultant priorities | Passed snapshot priorities to the form and shared required-field validation. The development snapshot contains 17 must-have, 14 good-to-have and 5 luxury questions, including A02 luxury and A03 good-to-have. Existing consultant scoring treats unanswered fields as zero. |
| D21 | Password-change guidance | Added a sign-in success notice; verified the notice on the production login page. The full password-change flow remains to be retested. |
| D22 | Accepted terms review | Restored terms navigation and review for all audiences, with accepted historical versions. Authenticated browser retest remains outstanding. |

D05 remains an investigation without a reproducible root cause; D08 remains withdrawn. The deployed changes still require authenticated end-to-end QA.
