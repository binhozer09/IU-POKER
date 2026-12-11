using System;
using System.Collections.Generic;
using System.Linq;
using IUPoker.Core;
using UnityEditor;
using UnityEngine;

namespace IUPoker.Editor
{
    public static class PokerRulesSmokeTest
    {
        [MenuItem("IU POKER/Run Rules Smoke Test")]
        public static void Run()
        {
            var deck = new PokerDeck();
            var cards = new HashSet<PokerCard>();
            for (int i = 0; i < 52; i++)
                if (!cards.Add(deck.Draw()))
                    throw new InvalidOperationException("O baralho contém cartas duplicadas.");

            var players = new List<PokerPlayer>
            {
                new PokerPlayer("p1", "Teste 1", 5000),
                new PokerPlayer("p2", "Teste 2", 5000),
                new PokerPlayer("p3", "Teste 3", 5000)
            };
            var table = new PokerTable(players, 10, 20);
            table.StartHand(0);
            if (players.Any(p => p.HoleCards.Count != 2))
                throw new InvalidOperationException("Cada jogador deve receber duas cartas.");

            // Pre-flop: call, small blind call, big blind check.
            table.ApplyAction(0, PlayerActionType.Call);
            table.ApplyAction(1, PlayerActionType.Call);
            table.ApplyAction(2, PlayerActionType.Check);
            if (table.CommunityCards.Count != 3)
                throw new InvalidOperationException("O flop não foi distribuído.");

            // Check through flop, turn and river.
            while (!table.IsHandComplete)
            {
                if (table.Street == BettingStreet.Showdown)
                {
                    table.AwardPot();
                    break;
                }
                table.ApplyAction(table.CurrentPlayerIndex, PlayerActionType.Check);
            }

            if (!table.IsHandComplete || table.Pot != 0)
                throw new InvalidOperationException("A mão não foi encerrada ou o pote não foi distribuído.");
            if (players.Sum(p => p.Chips) != 15000)
                throw new InvalidOperationException("A quantidade total de fichas foi alterada.");

            Debug.Log("IU POKER: smoke test aprovado (baralho, distribuição, streets e pote).");
        }
    }
}