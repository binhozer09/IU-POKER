# IU POKER — OpenSpiel AI experiment

This service is isolated from the production website and the production Supabase
Edge Function. It is not called by the live game yet.

## What is included

- OpenSpiel 2.0.2's `universal_poker` ruleset configured as no-limit Hold'em:
  3 or 6 seats, two private cards, four betting rounds, and a 0/3/1/1 board-card
  schedule (pre-flop, flop, turn, river).
- A separate Monte Carlo decision policy that estimates equity by sampling
  unknown opponent hands and future community cards.
- Five configurable bot profiles: balanced, tight, aggressive, tricky, adaptive.
- A Vercel Python API route that validates the caller's Supabase access token before returning a decision.
- Tests for hand ranking, equity bounds, action output, duplicate-card rejection,
  and the rule that opponent private cards must never be sent to the AI.

Important: OpenSpiel supplies the poker rules/game framework here. The first
decision policy is a custom Monte Carlo strategy, not a pre-trained language
model and not a solved six-player Nash equilibrium. Strength must be measured
with repeatable tournaments before it is described as a 90/100 bot.

## Install and test

Python 3.11+ is required by the current OpenSpiel wheels.

```bash
python -m pip install -r requirements.txt
python -m unittest -v
IU_AI_SHARED_SECRET='set-a-long-random-secret' python server.py
```

Local service health check: `GET /health`. Local decisions: `POST /decide` with `X-IU-AI-KEY`. The Vercel preview route is `/api/ai`: it validates a Supabase Bearer token and accepts the same decision JSON.

Example decision request (only the acting bot's own cards are included):

```json
{
  "table_size": 6,
  "hole_cards": ["As", "Kd"],
  "board_cards": ["Qs", "Jh", "2c"],
  "active_opponents": 4,
  "simulations": 700,
  "pot": 80,
  "to_call": 20,
  "stack": 450,
  "current_bet": 40,
  "min_raise_to": 80,
  "max_raise_to": 500,
  "can_raise": true,
  "profile": "aggressive",
  "position": "button",
  "street": "flop"
}
```

## Integration boundary

The APRENDER frontend in this experiment calls the Vercel `/api/ai` route with
the signed-in user's Supabase access token. The route validates that token with
Supabase Auth, then returns only a proposed bot action. The existing game code
remains authoritative for legal action application, chips, hand completion,
and prizes. The route rejects opponent private cards and must never receive
wallet data, Asaas data, CPF, or settlement details.

An async adapter for REAL mode is staged in
`supabase/functions/iu-poker-match/index.ts`. It calls the same authenticated
Vercel route and falls back to the previous bot strategy if the AI request
fails or times out. This Edge Function source is not deployed yet. Deposits,
withdrawals, wallet accounting, and prize settlement were not edited. The
branch remains an experiment; production stays on its existing function until
the preview is validated.

## Rollback

The experiment lives only on branch `experimento/open-spiel-poker-ai`.
Discard this branch or its commits to remove the experiment. Do not merge it
into `main` until tests and head-to-head benchmarks pass and the user approves.
