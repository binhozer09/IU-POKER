using System;
using System.Collections.Generic;
using System.Linq;

namespace IUPoker.Core
{
    public enum PlayerActionType { Fold, Check, Call, Bet, Raise, AllIn }
    public enum BettingStreet { PreFlop, Flop, Turn, River, Showdown, Complete }

    [Serializable]
    public sealed class PokerPlayer
    {
        public string Id { get; }
        public string DisplayName { get; }
        public int Chips { get; internal set; }
        public int CurrentBet { get; internal set; }
        public bool Folded { get; internal set; }
        public bool AllIn { get; internal set; }
        public List<PokerCard> HoleCards { get; } = new List<PokerCard>(2);

        public PokerPlayer(string id, string displayName, int startingChips)
        {
            if (string.IsNullOrWhiteSpace(id)) throw new ArgumentException("ID obrigatório.");
            if (startingChips < 0) throw new ArgumentOutOfRangeException(nameof(startingChips));
            Id = id;
            DisplayName = string.IsNullOrWhiteSpace(displayName) ? "Jogador" : displayName;
            Chips = startingChips;
        }
    }

    public sealed class PokerTable
    {
        private readonly List<PokerPlayer> players;
        private readonly List<PokerCard> communityCards = new List<PokerCard>(5);
        private PokerDeck deck;
        private int currentBet;

        public IReadOnlyList<PokerPlayer> Players => players;
        public IReadOnlyList<PokerCard> CommunityCards => communityCards;
        public BettingStreet Street { get; private set; }
        public int Pot { get; private set; }
        public int SmallBlind { get; }
        public int BigBlind { get; }
        public int CurrentPlayerIndex { get; private set; }

        public PokerTable(IEnumerable<PokerPlayer> seatedPlayers, int smallBlind, int bigBlind)
        {
            players = seatedPlayers?.ToList() ?? throw new ArgumentNullException(nameof(seatedPlayers));
            if (players.Count < 3 || players.Count > 6)
                throw new ArgumentException("A mesa aceita de 3 a 6 jogadores.");
            if (smallBlind <= 0 || bigBlind < smallBlind)
                throw new ArgumentException("Blinds inválidos.");

            SmallBlind = smallBlind;
            BigBlind = bigBlind;
        }

        public void StartHand(int dealerIndex)
        {
            if (players.Count(p => p.Chips > 0) < 2)
                throw new InvalidOperationException("Não há jogadores suficientes com fichas.");

            deck = new PokerDeck();
            communityCards.Clear();
            Pot = 0;
            currentBet = 0;

            foreach (PokerPlayer player in players)
            {
                player.HoleCards.Clear();
                player.CurrentBet = 0;
                player.Folded = player.Chips == 0;
                player.AllIn = false;
            }

            for (int round = 0; round < 2; round++)
                foreach (int index in ActiveSeatOrder(dealerIndex))
                    if (!players[index].Folded) players[index].HoleCards.Add(deck.Draw());

            int smallIndex = NextEligible(dealerIndex);
            int bigIndex = NextEligible(smallIndex);
            PostBlind(players[smallIndex], SmallBlind);
            PostBlind(players[bigIndex], BigBlind);
            currentBet = players.Max(p => p.CurrentBet);
            CurrentPlayerIndex = NextActionable(bigIndex);
            Street = BettingStreet.PreFlop;
        }

        public void ApplyAction(int playerIndex, PlayerActionType action, int raiseToTotal = 0)
        {
            if (Street == BettingStreet.Showdown || Street == BettingStreet.Complete)
                throw new InvalidOperationException("A rodada de apostas terminou.");
            if (playerIndex != CurrentPlayerIndex)
                throw new InvalidOperationException("Não é a vez deste jogador.");

            PokerPlayer player = players[playerIndex];
            if (player.Folded || player.AllIn) throw new InvalidOperationException("Jogador não pode agir.");

            int toCall = Math.Max(0, currentBet - player.CurrentBet);
            switch (action)
            {
                case PlayerActionType.Fold:
                    player.Folded = true;
                    break;
                case PlayerActionType.Check:
                    if (toCall != 0) throw new InvalidOperationException("Não é possível passar: existe aposta a pagar.");
                    break;
                case PlayerActionType.Call:
                    if (toCall == 0) throw new InvalidOperationException("Não há aposta para pagar; use passar.");
                    Commit(player, toCall);
                    break;
                case PlayerActionType.Bet:
                case PlayerActionType.Raise:
                    if (raiseToTotal <= currentBet || raiseToTotal <= player.CurrentBet)
                        throw new InvalidOperationException("O valor deve superar a aposta atual.");
                    Commit(player, raiseToTotal - player.CurrentBet);
                    currentBet = player.CurrentBet;
                    break;
                case PlayerActionType.AllIn:
                    if (player.Chips <= 0) throw new InvalidOperationException("Sem fichas.");
                    Commit(player, player.Chips);
                    if (player.CurrentBet > currentBet) currentBet = player.CurrentBet;
                    break;
                default:
                    throw new ArgumentOutOfRangeException(nameof(action));
            }

            if (players.Count(p => !p.Folded) <= 1)
            {
                Street = BettingStreet.Showdown;
                return;
            }

            CurrentPlayerIndex = NextActionable(playerIndex);
        }

        public void DealFlop()
        {
            RequireStreet(BettingStreet.PreFlop);
            deck.Draw(); // burn
            communityCards.Add(deck.Draw());
            communityCards.Add(deck.Draw());
            communityCards.Add(deck.Draw());
            ResetStreetBets(BettingStreet.Flop);
        }

        public void DealTurn()
        {
            RequireStreet(BettingStreet.Flop);
            deck.Draw();
            communityCards.Add(deck.Draw());
            ResetStreetBets(BettingStreet.Turn);
        }

        public void DealRiver()
        {
            RequireStreet(BettingStreet.Turn);
            deck.Draw();
            communityCards.Add(deck.Draw());
            ResetStreetBets(BettingStreet.River);
        }

        public IReadOnlyList<PokerPlayer> GetWinners()
        {
            PokerPlayer[] contenders = players.Where(p => !p.Folded).ToArray();
            if (contenders.Length == 1) return contenders;

            if (communityCards.Count != 5)
                throw new InvalidOperationException("O showdown exige cinco cartas comunitárias.");

            HandValue best = null;
            List<PokerPlayer> winners = new List<PokerPlayer>();
            foreach (PokerPlayer player in contenders)
            {
                HandValue value = PokerHandEvaluator.EvaluateBest(player.HoleCards.Concat(communityCards));
                int comparison = best == null ? 1 : value.CompareTo(best);
                if (comparison > 0) { best = value; winners.Clear(); winners.Add(player); }
                else if (comparison == 0) winners.Add(player);
            }
            return winners;
        }

        private void PostBlind(PokerPlayer player, int amount) => Commit(player, Math.Min(amount, player.Chips));

        private void Commit(PokerPlayer player, int amount)
        {
            int paid = Math.Min(amount, player.Chips);
            player.Chips -= paid;
            player.CurrentBet += paid;
            Pot += paid;
            if (player.Chips == 0) player.AllIn = true;
        }

        private void ResetStreetBets(BettingStreet nextStreet)
        {
            foreach (PokerPlayer player in players) player.CurrentBet = 0;
            currentBet = 0;
            Street = nextStreet;
            CurrentPlayerIndex = NextActionable(CurrentPlayerIndex);
        }

        private void RequireStreet(BettingStreet expected)
        {
            if (Street != expected) throw new InvalidOperationException("Etapa incorreta da mão.");
        }

        private IEnumerable<int> ActiveSeatOrder(int dealer)
        {
            for (int offset = 1; offset <= players.Count; offset++)
                yield return (dealer + offset) % players.Count;
        }

        private int NextEligible(int from)
        {
            for (int offset = 1; offset <= players.Count; offset++)
            {
                int index = (from + offset) % players.Count;
                if (players[index].Chips > 0) return index;
            }
            throw new InvalidOperationException("Nenhum jogador elegível.");
        }

        private int NextActionable(int from)
        {
            for (int offset = 1; offset <= players.Count; offset++)
            {
                int index = (from + offset) % players.Count;
                if (!players[index].Folded && !players[index].AllIn) return index;
            }
            return from;
        }
    }
}
