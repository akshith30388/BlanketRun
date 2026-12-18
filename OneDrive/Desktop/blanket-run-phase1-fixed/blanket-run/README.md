# Blanket Run

A synthetic demo for winter relief logistics. The application tracks verified stock, shelter needs, allocation, volunteer pickup, delivery, and receipt.

## Implemented locally

- Coordinator, shelter, and volunteer demo workspaces with server-side role checks based on fixed demo tokens.
- Donation registration and physical verification; verified stock lots.
- Shelter requests with conditional versioned edits and a progress bar.
- Deterministic matching using **synthetic** point distances (CP-001/CP-002 and SH-001/SH-002).
- DynamoDB transactional allocation and stock reservation; idempotency key on allocation.
- Conditional task claim, transactional pickup, delivery transit/completion/receipt, redirect (updating both origin and destination shelter request accounting), pre-pickup reservation release, and physically verified returns (`RETURN_PENDING` → `RETURNED`, restoring stock only for verified `GOOD`/`FAIR` items).
- Deterministic, idempotent demo seed (`POST /demo/seed`) and safe confirmation-gated reset (`POST /demo/reset`) protected by `DEMO_MODE=true`.
- Audit events and a ledger endpoint that checks stock and request balances (`availableQty = physicalQty - reservedQty`).

This is a demo identity system, not production authentication. Demo tokens can be selected in the UI and must not be used for real relief operations. Optional AI request extraction is deferred (not yet implemented).

## Local frontend

Requires Node.js and npm. In `frontend`:

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Set `VITE_API_BASE_URL` in `.env.local` to the deployed API URL. `npm run build` validates the production bundle.

The frontend uses `framer-motion` for smooth page transitions, scroll reveals, floating winter garment animations, and animated dashboard counters (respecting `prefers-reduced-motion`). Decorative 3D-shaded winter clothing illustrations are rendered as lightweight scalable SVG artwork and kept visually distinct from live API inventory data.

For a local demo without SAM or Docker, start the in-memory API in a separate terminal:

```powershell
cd backend
python -m pip install -r requirements.txt
python -m pip install "moto[dynamodb]"
python dev_server.py
```

The local API listens on `http://127.0.0.1:8765`. Set `VITE_API_BASE_URL=http://127.0.0.1:8765` in `frontend/.env.local`, then run `npm run dev` in `frontend`. The local data is synthetic and resets when the API process stops.

## Backend validation

Requires Python 3.12+. In `backend`:

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest -v
```

The tests use Moto's DynamoDB implementation (`18 passed`). They cover donation-to-confirmation flow, stale request edits, release, deterministic seed/reset (`DEMO_MODE`), verified good/damaged returns, redirect accounting across both shelters, idempotent allocation replays/conflicts, parallel allocation races, partial confirmations, invalid transitions, stock invariants, and competing claims. They do not prove AWS deployment behavior against a live deployed API.

## AWS deployment

The `infra/template.yaml` SAM stack defines API Gateway (`HttpApi`), one Lambda (`python3.12`), a CloudWatch LogGroup with configurable retention, and six on-demand DynamoDB tables parameterized by `EnvironmentName` (`blanket-run-${EnvironmentName}-*`). `backend/.samignore` keeps tests, `dev_server.py`, and dev dependencies out of the Lambda package. `DemoMode` defaults to `'false'` so `/demo/seed` and `/demo/reset` stay disabled unless explicitly enabled.

Before deploying, configure AWS credentials locally (`aws login` or `aws configure`), check account billing, and set a budget alert. From `infra`:

```powershell
sam validate --lint
sam build
sam deploy --guided --parameter-overrides EnvironmentName=demo FrontendOrigin=https://your-amplify-domain.amplifyapp.com DemoMode=true LogRetentionDays=14
```

Copy the `ApiUrl` output to `frontend/.env.local` (or Amplify environment variables) as `VITE_API_BASE_URL`.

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

Every route except health requires `x-demo-token`: `coordinator-demo`, `shelter-hope-demo`, `shelter-haven-demo`, `volunteer-ava-demo`, or `volunteer-raj-demo`.
