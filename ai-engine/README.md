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
- A private HTTP API protected by `X-IU-AI-KEY`.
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

Health check: `GET /health`. Decisions: `POST /decide`.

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

The current IU POKER match engine is authoritative for dealing, legal actions,
chip accounting, match completion, and prize settlement. This service must only
return a proposed action; the authoritative game engine must validate and apply
it. Do not send other seats' hole cards, wallet data, Asaas data, CPF, or prize
settlement data to this service.

The live Edge Function currently advances bots synchronously. Integrating this
HTTP service requires a separate, reviewed async adapter and a configured
private service URL/secret. That integration is intentionally not enabled by
this experiment commit. Production gameplay, deposits, withdrawals, and
settlement remain untouched.

## Rollback

The experiment lives only on branch `experimento/open-spiel-poker-ai`.
Discard this branch or its commits to remove the experiment. Do not merge it
into `main` until tests and head-to-head benchmarks pass and the user approves.
