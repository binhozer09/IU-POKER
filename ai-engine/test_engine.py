import random
import unittest

from engine import best_hand, decide, estimate_equity, parse_card, score_five


class PokerEngineTests(unittest.TestCase):
    def test_card_parser(self):
        self.assertEqual(parse_card("As"), (14, "s"))

    def test_royal_flush_beats_four_kind(self):
        royal = [parse_card(c) for c in ["As", "Ks", "Qs", "Js", "Ts"]]
        quads = [parse_card(c) for c in ["Ah", "Ad", "Ac", "As", "2d"]]
        self.assertGreater(score_five(royal), score_five(quads))

    def test_best_hand_uses_best_five_of_seven(self):
        cards = [parse_card(c) for c in ["As", "Ks", "Qs", "Js", "Ts", "2d", "3c"]]
        self.assertEqual(best_hand(cards)[0], 8)

    def test_equity_is_bounded_and_does_not_need_opponent_cards(self):
        equity = estimate_equity(["As", "Ah"], ["Ad", "Ac", "2s"], 2, 120, random.Random(7))
        self.assertGreaterEqual(equity, 0)
        self.assertLessEqual(equity, 1)

    def test_decision_returns_legal_action_shape(self):
        result = decide({
            "table_size": 3, "hole_cards": ["As", "Ah"], "board_cards": ["Ad", "Ac", "2s"],
            "active_opponents": 2, "simulations": 120, "pot": 40, "to_call": 5,
            "stack": 500, "current_bet": 10, "min_raise_to": 20, "max_raise_to": 500,
            "can_raise": True, "profile": "balanced", "position": "button", "street": "flop",
        }, random.Random(3))
        self.assertIn(result["action"], {"fold", "check_call", "raise"})
        if result["action"] == "raise":
            self.assertGreaterEqual(result["raise_to"], 20)
            self.assertLessEqual(result["raise_to"], 500)

    def test_rejects_hidden_opponent_cards(self):
        with self.assertRaises(ValueError):
            decide({"opponent_hole_cards": [["Kh", "Kd"]]})

    def test_rejects_duplicate_cards(self):
        with self.assertRaises(ValueError):
            estimate_equity(["As", "as"], [], 1, 100, random.Random(1))


if __name__ == "__main__":
    unittest.main()
