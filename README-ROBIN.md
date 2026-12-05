# AI Town — local install notes (LM Studio + Hermes profiles)

This fork is set up to run self-hosted on a home box ("Robin") with all
inference from a local LM Studio server. No cloud keys are needed.

## Architecture

- **Convex backend + dashboard**: `docker compose up -d backend dashboard`.
  The backend uses `network_mode: host` so it can reach LM Studio on
  `127.0.0.1:1234` (e.g. an SSH tunnel to the machine running LM Studio).
  Backend `:3210`, site proxy `:3211`, dashboard `:6791`.
- **Frontend**: Vite dev server on `:5173` (systemd user service
  `ai-town-frontend`, see `tools/systemd/`). Set `VITE_CONVEX_URL` to the
  address browsers use to reach the backend, e.g. `http://<box-ip>:3210`.
- **Control service**: `tools/control-service/server.mjs` on `:5180`
  (systemd user service `ai-town-control`). It powers the Models, Profiles
  and Settings panels in the WebUI. Runtime state (connection config,
  Hermes profile cache, resident assignments) lives in `~/ai-town-runtime/`
  — outside the repo, never committed.

## Connecting LM Studio

`convex/util/llm.ts` is configured for a generic OpenAI-compatible provider:

- `EMBEDDING_DIMENSION = 768` (matches `text-embedding-nomic-embed-text-v1.5`).
- Convex env (set from the Settings/Models panels, or by hand):
  - `LLM_API_URL` — the LM Studio base URL **without** a trailing `/v1`
    (the code appends `/v1/chat/completions` itself), e.g. `http://127.0.0.1:1234`
  - `LLM_MODEL` — e.g. `qwen4-35b-a3b`
  - `LLM_EMBEDDING_MODEL` — e.g. `text-embedding-nomic-embed-text-v1.5`
  - `LLM_API_KEY` — only if your LM Studio requires one (a plain tunnel does not).
- If you change the embedding model, its dimension must match
  `EMBEDDING_DIMENSION`; changing it invalidates old memories — wipe & reseed.

First-time backend setup (from the README's self-host flow): generate an
admin key with `docker compose exec backend ./generate_admin_key.sh`, put it
in `.env.local` (gitignored) as `CONVEX_SELF_HOSTED_ADMIN_KEY` with
`CONVEX_SELF_HOSTED_URL="http://127.0.0.1:3210"`, then `npm run predev`.

## Picking models

Open the town, go to **Models**: the list comes live from LM Studio
(`/api/v1/models`), loaded models first and marked. Applying a model only
changes Convex env — it never loads/unloads anything in LM Studio.

## Hermes profiles as residents

**Profiles** tab: the control service fetches profile names, models and
SOUL personas from the Hermes host over SSH (read-only; set the host in
Settings — it is stored only in the runtime config). Check profiles, then
**Apply residents**: the service generates `data/hermesDescriptions.ts`
(local-only, do not commit the generated copy), redeploys, wipes and
reseeds the world with those profiles as characters.

Per-character models: a resident's chat turns use its profile's model.
`convex/util/llm.ts` reads `AGENT_MODELS_JSON` (Convex env, a
`{character name: model}` map the control service maintains) and routes a
call to the character's model when the prompt names that character,
falling back to the global `LLM_MODEL`. Routes are logged as
`AGENT_MODEL_ROUTE <name> -> <model>` in the Convex function logs.
Profiles whose model is not loaded in LM Studio will fail their turns —
load the model in LM Studio first, or assign a different model in the panel.

## Settings page

Health checklist (LM Studio tunnel/API, loaded chat model, embedding test,
Convex backend, engine status, Hermes source), connection editing + a real
test-connection call, agent pause/resume/kick (the real `testing:stop` /
`testing:resume` / `testing:kick` functions), Hermes source refresh, and
archive / wipe-and-reseed world controls behind confirm dialogs.
