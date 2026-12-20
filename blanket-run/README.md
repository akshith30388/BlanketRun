# Blanket Run

Blanket Run coordinates winter relief inventory, shelter requests, allocations, volunteer pickup, delivery, and receipt. The repository supports a local synthetic demo and a Cognito-authenticated production configuration.

## Implemented in code and infrastructure configuration

- Cognito managed-login authorization-code flow configuration for sign-up, email verification, sign-in, password recovery, TOTP MFA, token refresh, and sign-out. The live Cognito round-trip has not been verified against a deployed pool.
- Four Cognito role groups (Coordinator, CollectionCentre, Shelter, Volunteer); role membership must be assigned by a trusted administrator.
- API Gateway HTTP API JWT authorization plus backend checks against the verified Cognito group and `sub` claims.
- Resource ownership checks for shelter requests, collection-centre inventory, and volunteer assignments.
- Demo-only fixed identities that are accepted only when `DEMO_MODE=true`.
- Donation registration and physical verification; verified stock lots.
- Shelter requests with conditional versioned edits and a progress bar.
- Deterministic matching using **synthetic** point distances (CP-001/CP-002 and SH-001/SH-002).
- DynamoDB transactional allocation and stock reservation; idempotency key on allocation.
- Conditional task claim, transactional pickup, delivery transit/completion/receipt, redirect (updating both origin and destination shelter request accounting), pre-pickup reservation release, and physically verified returns (`RETURN_PENDING` → `RETURNED`, restoring stock only for verified `GOOD`/`FAIR` items).
- Deterministic, idempotent demo seed (`POST /demo/seed`) and safe confirmation-gated reset (`POST /demo/reset`) protected by `DEMO_MODE=true`.
- Audit events and a ledger endpoint that checks stock and request balances (`availableQty = physicalQty - reservedQty`).

Set `VITE_DEMO_MODE=true` explicitly for the local synthetic demo. Hosted builds must set `VITE_DEMO_MODE=false`. Cognito tokens are stored in `Secure`, `SameSite=Lax` browser cookies; JavaScript can read these cookies, so use a backend-for-frontend if `HttpOnly` token storage is required. Optional AI request extraction is deferred.

### Cognito role assignment

New users verify their email before signing in. Self-sign-up does not grant a role. After deployment, a trusted administrator assigns each user to exactly one group using the pool ID output by SAM:

```powershell
aws cognito-idp admin-add-user-to-group --user-pool-id <pool-id> --username <verified-email> --group-name Shelter
```

Use one of `Coordinator`, `CollectionCentre`, `Shelter`, or `Volunteer`. Never assign a user's role from browser input or expose administrator credentials to the frontend. After adding the user to exactly one group, a trusted administrator must also create an active organization mapping. The application has no public role/mapping provisioning API; the Lambda role has read-only access to this table.

The mapping's `role` is the lower-case application role (`coordinator`, `collection-centre`, `shelter`, or `volunteer`). `organizationId` must match the record ownership identifier used by the backend (for example, the shelter ID, collection-point ID, or volunteer ID):

```powershell
aws dynamodb put-item --table-name blanket-run-prod-organization-mappings --item '{\"userSub\":{\"S\":\"<cognito-sub>\"},\"role\":{\"S\":\"shelter\"},\"organizationId\":{\"S\":\"<shelter-id>\"},\"active\":{\"BOOL\":true}}'
```

Only a trusted administrator with the required DynamoDB write permissions should provision or change mappings. Disable access by setting `active` to `false`; do not delete/reassign roles through browser-facing workflows.

## Local frontend

Requires Node.js and npm. In `frontend`:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

For the local demo, set `VITE_API_BASE_URL=http://127.0.0.1:8765` and `VITE_DEMO_MODE=true`. For a hosted build, set `VITE_DEMO_MODE=false`, `VITE_API_BASE_URL`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_APP_CLIENT_ID`, and `VITE_COGNITO_DOMAIN` from the SAM outputs. These Cognito IDs and the domain are public configuration, not credentials. Vite generates a CSP allowing only the configured API and Cognito origins (plus the required Google Fonts origins). `npm test` runs the focused frontend behavior tests; `npm run build` type-checks and builds the production bundle.

The [Amplify Gen 3 config](frontend/amplify.jsonc) sets the `dist` output and SPA fallback for client-side routes. Configure the `VITE_*` values in each Amplify environment before building. [customHttp.yml](frontend/customHttp.yml) supplies defense-in-depth response headers for Amplify Hosting configurations that consume that file; verify deployed response headers because Amplify Gen 3 does not define custom headers in `amplify.jsonc`.

The frontend uses `framer-motion` for smooth page transitions, scroll reveals, floating winter garment animations, and animated dashboard counters (respecting `prefers-reduced-motion`). Decorative 3D-shaded winter clothing illustrations are rendered as lightweight scalable SVG artwork and kept visually distinct from live API inventory data.

For a local demo without SAM or Docker, start the in-memory API in a separate terminal:

```powershell
cd backend
python -m pip install -r requirements.txt
python -m pip install "moto[dynamodb]"
$env:DEMO_MODE = "true"
python dev_server.py
```

The local API listens on `http://127.0.0.1:8765`. Set `VITE_API_BASE_URL=http://127.0.0.1:8765` in `frontend/.env.local`, then run `npm run dev` in `frontend`. The local data is synthetic and resets when the API process stops.

## Backend validation

Requires Python 3.12+. In `backend`:

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest -v
```

The tests use Moto's DynamoDB implementation. They cover donation-to-confirmation flow, Cognito role and ownership enforcement, production rejection of demo tokens, stale request edits, release, deterministic seed/reset (`DEMO_MODE`), verified good/damaged returns, redirect accounting, idempotent allocation replays/conflicts, parallel allocation races, partial confirmations, invalid transitions, stock invariants, and competing claims. Frontend tests cover physical verification submission and rejection of counts above the reported quantity. They do not prove AWS deployment behavior against a live deployed API.

## AWS deployment

The `infra/template.yaml` SAM stack defines Cognito, API Gateway (`HttpApi`), one Lambda (`python3.12`), retained CloudWatch log groups, a 5xx alarm, and seven on-demand DynamoDB tables parameterized by `EnvironmentName` (`blanket-run-${EnvironmentName}-*`). Cognito-authenticated deployments create a managed-login domain and v2 branding; the public app client uses OAuth authorization code, no client secret, token revocation, and refresh-token rotation. Production uses an API Gateway JWT authorizer and required TOTP MFA. Organization mappings are read-only to the Lambda. DynamoDB is encrypted; production tables enable point-in-time recovery and deletion protection. All tables are retained if the stack is deleted or replaced. API routes use access logs, detailed metrics, and default throttling of 50 requests/second with a burst of 100. Demo mode is only allowed in the `demo` environment, and Cognito-authenticated deployments require an HTTPS frontend origin.

Before deploying, configure AWS credentials locally (`aws login` or `aws configure`), check account billing, and set a budget alert. From `infra`:

```powershell
sam validate --lint
sam build
sam deploy --guided --parameter-overrides EnvironmentName=prod FrontendOrigin=https://your-actual-amplify-domain.amplifyapp.com DemoMode=false LogRetentionDays=30
```

Use the actual Amplify origin reported by the hosting setup, without a trailing slash. The stack rejects the default placeholder when Cognito login is enabled. Configure frontend builds from the `ApiUrl`, `CognitoUserPoolId`, `CognitoAppClientId`, and `CognitoDomain` outputs. For Amplify Gen 3, set those public values per environment with `aws amplifygen3 var set VITE_API_BASE_URL <value> -e production` (repeat for the other `VITE_*` values), then deploy from the `frontend` app root. Confirm Cognito email delivery, TOTP enrollment, role assignments and organization mappings, table backups, budgets, and deployed security headers before production use. No AWS resources were created or modified as part of this repository work; a deployed Cognito/API/hosting round-trip remains unverified.

For an explicitly isolated synthetic demo stack, use `EnvironmentName=demo DemoMode=true`; the API accepts fixed demo tokens and does not enforce a JWT authorizer. Demo mode can only be used with `EnvironmentName=demo`; it must never be used for real relief data.

## Demo sequence

1. Choose Coordinator, register and verify a donation.
2. Choose Hope Shelter, create a request.
3. Choose Coordinator, find matches and approve an allocation.
4. Choose Ava Volunteer, claim, confirm pickup, start transit, and mark delivered.
5. Choose Hope Shelter, confirm receipt.
6. Choose Coordinator, check the ledger and activity log.

To demonstrate changed needs, edit a shelter request while a delivery is in transit. The request progress shows the surplus. A coordinator can release reservations before pickup or redirect a whole in-transit delivery to another shelter with compatible need.

## API

`GET /health`, `/dashboard`, `/inventory`, `/requests`, `/tasks`, `/deliveries`, `/events`, `/ledger/verify`; `POST /donations`, `/donations/{id}/verify`, `/requests`, `/requests/{id}/allocate`, `/allocations/{id}/release`, `/tasks/{id}/claim`, `/tasks/{id}/pickup`, `/deliveries/{id}/transit`, `/deliveries/{id}/complete`, `/deliveries/{id}/confirm`, `/deliveries/{id}/redirect`, `/deliveries/{id}/return`, `/deliveries/{id}/return/verify`, `/demo/seed`, `/demo/reset`; `PATCH /requests/{id}`; `GET /requests/{id}/matches`.

In demo mode, authenticated routes use `x-demo-token` with one of the fixed demo identities. In production, the HTTP API requires a Cognito access token in `Authorization: Bearer <token>`; the backend derives the role from the single assigned Cognito group and the principal ID from the token's `sub`. `GET /health` is public and contains no private record data.
