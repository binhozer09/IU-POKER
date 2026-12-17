"""Experimental IU POKER decision engine.

OpenSpiel Universal Poker validates the 3/6-seat no-limit Hold'em ruleset.
The decision policy uses Monte Carlo equity sampling and never receives
opponents' private cards.
"""
from __future__ import annotations

import itertools
import random
from typing import Any

try:
    import pyspiel
except ImportError:  # Allows unit tests for the independent evaluator.
    pyspiel = None

RANKS = "23456789TJQKA"
SUITS = "shdc"
DECK = tuple(r + s for r in RANKS for s in SUITS)
ENGINE_VERSION = "0.1.0-experimental"

PROFILES = {
    "balanced": {"tight": 0.00, "aggression": 0.66, "bluff": 0.035},
    "tight": {"tight": 0.055, "aggression": 0.48, "bluff": 0.012},
    "aggressive": {"tight": -0.035, "aggression": 0.84, "bluff": 0.075},
    "tricky": {"tight": -0.005, "aggression": 0.73, "bluff": 0.095},
    "adaptive": {"tight": 0.015, "aggression": 0.70, "bluff": 0.045},
}


def verify_openspiel() -> dict[str, Any]:
    if pyspiel is None:
        raise RuntimeError("OpenSpiel is not installed. Install ai-engine/requirements.txt")
    verified = {}
    for seats in (3, 6):
        stacks = " ".join(["500"] * seats)
        # Seat 0 is the button; seats 1 and 2 are the small and big blinds.
        blinds = " ".join(["0", "1", "2"] + ["0"] * (seats - 3))
        game_spec = (
            "universal_poker("
            "betting=nolimit,"
            f"numPlayers={seats},"
            "numRounds=4,"
            f"blind={blinds},"
            "firstPlayer=1 1 1 1,"
            "numSuits=4,"
            "numRanks=13,"
            "numHoleCards=2,"
            "numBoardCards=0 3 1 1,"
            f"stack={stacks},"
            "bettingAbstraction=fcpa)"
        )
        game = pyspiel.load_game(game_spec)
        if game.get_type().short_name != "universal_poker" or game.num_players() != seats:
            raise RuntimeError(f"OpenSpiel did not load the expected {seats}-seat game")
        verified[str(seats)] = game.num_players()
    return {"library": "OpenSpiel", "game": "universal_poker", "verified_seats": verified}


def parse_card(card: str) -> tuple[int, str]:
    if not isinstance(card, str) or len(card) != 2:
        raise ValueError("Cards must use two-character notation, e.g. As or Td")
    rank, suit = card[0].upper(), card[1].lower()
    if rank not in RANKS or suit not in SUITS:
        raise ValueError(f"Invalid card: {card}")
    return RANKS.index(rank) + 2, suit


def score_five(cards: list[tuple[int, str]]) -> tuple[int, ...]:
    ranks = sorted((r for r, _ in cards), reverse=True)
    suits = [s for _, s in cards]
    counts: dict[int, int] = {}
    for rank in ranks:
        counts[rank] = counts.get(rank, 0) + 1
    groups = sorted(counts, key=lambda r: (counts[r], r), reverse=True)
    unique = sorted(set(ranks), reverse=True)
    straight_high = 0
    if len(unique) == 5:
        if unique[0] - unique[-1] == 4:
            straight_high = unique[0]
        elif unique == [14, 5, 4, 3, 2]:
            straight_high = 5
    flush = len(set(suits)) == 1
    if straight_high and flush:
        return (8, straight_high)
    if counts[groups[0]] == 4:
        return (7, groups[0], groups[1])
    if counts[groups[0]] == 3 and counts[groups[1]] == 2:
        return (6, groups[0], groups[1])
    if flush:
        return (5, *ranks)
    if straight_high:
        return (4, straight_high)
    if counts[groups[0]] == 3:
        kickers = sorted((r for r in ranks if r != groups[0]), reverse=True)
        return (3, groups[0], *kickers)
    pairs = sorted((r for r, n in counts.items() if n == 2), reverse=True)
    if len(pairs) == 2:
        kicker = max(r for r, n in counts.items() if n == 1)
        return (2, pairs[0], pairs[1], kicker)
    if len(pairs) == 1:
        kickers = sorted((r for r in ranks if r != pairs[0]), reverse=True)
        return (1, pairs[0], *kickers)
    return (0, *ranks)


def best_hand(cards: list[tuple[int, str]]) -> tuple[int, ...]:
    if len(cards) < 5:
        raise ValueError("At least five cards are required to rank a hand")
    return max(score_five(list(combo)) for combo in itertools.combinations(cards, 5))


def estimate_equity(
    hole_cards: list[str],
    board_cards: list[str],
    active_opponents: int,
    simulations: int = 700,
    rng: random.Random | None = None,
) -> float:
    """Estimate share of pot against randomly sampled unknown opponent hands."""
    if len(hole_cards) != 2 or len(board_cards) not in (0, 3, 4, 5):
        raise ValueError("Expected two private cards and 0, 3, 4 or 5 board cards")
    if not 1 <= active_opponents <= 5:
        raise ValueError("active_opponents must be between 1 and 5")
    if not 100 <= simulations <= 5000:
        raise ValueError("simulations must be between 100 and 5000")

    hero = [parse_card(c) for c in hole_cards]
    board = [parse_card(c) for c in board_cards]
    known = [f"{RANKS[r - 2]}{s}" for r, s in [*hero, *board]]
    if len(set(known)) != len(known):
        raise ValueError("Duplicate cards detected")
    remaining = [c for c in DECK if c not in known]
    needed = active_opponents * 2 + (5 - len(board))
    if needed > len(remaining):
        raise ValueError("Not enough unseen cards")

    rng = rng or random.SystemRandom()
    share = 0.0
    for _ in range(simulations):
        draw = rng.sample(remaining, needed)
        cursor = 0
        opponents = []
        for _seat in range(active_opponents):
            opponents.append([parse_card(draw[cursor]), parse_card(draw[cursor + 1])])
            cursor += 2
        final_board = board + [parse_card(c) for c in draw[cursor:]]
        hero_score = best_hand(hero + final_board)
        opponent_scores = [best_hand(hand + final_board) for hand in opponents]
        top = max([hero_score, *opponent_scores])
        winners = (1 if hero_score == top else 0) + sum(s == top for s in opponent_scores)
        if hero_score == top:
            share += 1.0 / winners
    return share / simulations


def decide(payload: dict[str, Any], rng: random.Random | None = None) -> dict[str, Any]:
    # The API deliberately rejects hidden opponent cards: only public state and
    # the acting bot's own two cards may enter the decision engine.
    if "opponent_hole_cards" in payload or "all_hole_cards" in payload:
        raise ValueError("Private opponent cards must never be sent to the AI engine")

    seats = int(payload.get("table_size", 0))
    if seats not in (3, 6):
        raise ValueError("table_size must be 3 or 6")
    profile_name = str(payload.get("profile", "balanced"))
    if profile_name not in PROFILES:
        raise ValueError("Unknown bot profile")

    hole = payload.get("hole_cards")
    board = payload.get("board_cards", [])
    opponents = int(payload.get("active_opponents", 0))
    simulations = int(payload.get("simulations", 700))
    equity = estimate_equity(hole, board, opponents, simulations, rng)

    to_call = max(0, float(payload.get("to_call", 0)))
    pot = max(0, float(payload.get("pot", 0)))
    stack = max(0, float(payload.get("stack", 0)))
    current_bet = max(0, float(payload.get("current_bet", 0)))
    min_raise_to = max(current_bet + 1, float(payload.get("min_raise_to", current_bet + 1)))
    max_raise_to = min(stack + current_bet, float(payload.get("max_raise_to", stack + current_bet)))
    can_raise = bool(payload.get("can_raise", False)) and max_raise_to >= min_raise_to
    position = str(payload.get("position", "middle")).lower()
    street = str(payload.get("street", "preflop")).lower()
    profile = PROFILES[profile_name]

    position_bonus = {"early": -0.025, "middle": 0.0, "late": 0.025, "button": 0.04}.get(position, 0.0)
    street_bluff = {"preflop": 0.0, "flop": 0.012, "turn": 0.006, "river": -0.008}.get(street, 0.0)
    adjusted = max(0.0, min(1.0, equity + position_bonus - profile["tight"]))
    pot_odds = to_call / (pot + to_call) if to_call > 0 else 0.0
    rng = rng or random.SystemRandom()
    roll = rng.random()
    action = "check_call"
    raise_to = None
    reason = "Pot odds and estimated equity support continuing."

    if to_call > 0 and adjusted < max(0.02, pot_odds - 0.055):
        action = "fold"
        reason = "Estimated equity is below the price required to continue."
    else:
        value_threshold = 0.56 if position in ("late", "button") else 0.62
        raise_threshold = max(value_threshold, pot_odds + 0.17)
        wants_value_raise = adjusted >= raise_threshold and roll < profile["aggression"]
        wants_bluff = to_call == 0 and adjusted >= 0.20 and roll < profile["bluff"] + street_bluff
        if can_raise and (wants_value_raise or wants_bluff):
            target = current_bet + max(1.0, (pot + to_call) * (0.55 if adjusted < 0.82 else 0.80))
            raise_to = int(max(min_raise_to, min(max_raise_to, round(target))))
            action = "raise"
            reason = "Value raise based on estimated equity, position and pot size." if wants_value_raise else "Low-frequency positional bluff."
    return {
        "engine_version": ENGINE_VERSION,
        "action": action,
        "raise_to": raise_to,
        "equity": round(equity, 4),
        "pot_odds": round(pot_odds, 4),
        "profile": profile_name,
        "simulations": simulations,
        "reason": reason,
    }
