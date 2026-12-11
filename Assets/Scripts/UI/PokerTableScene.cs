using System.Collections;
using System.Collections.Generic;
using System.Linq;
using IUPoker.Core;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.EventSystems;

namespace IUPoker.UI
{
    public sealed class PokerTableScene : MonoBehaviour
    {
        private readonly Color felt = new Color(0.025f, 0.29f, 0.15f);
        private readonly Color gold = new Color(0.78f, 0.60f, 0.28f);
        private readonly Color dark = new Color(0.045f, 0.06f, 0.07f);
        private readonly List<Text> board = new List<Text>();
        private readonly List<Text> hole = new List<Text>();
        private readonly List<Text> opponentCards = new List<Text>();
        private PokerDeck deck;
        private readonly List<PokerCard> human = new List<PokerCard>();
        private readonly List<PokerCard> botOne = new List<PokerCard>();
        private readonly List<PokerCard> botTwo = new List<PokerCard>();
        private readonly List<PokerCard> community = new List<PokerCard>();
        private Text potText, statusText, chipsText, botOneText, botTwoText;
        private Button foldButton, checkCallButton, raiseButton, nextButton;
        private int pot, chips = 5000, streetBet, humanBet;
        private bool handOver, humanActed;
        private int street;
        private int dealer = 0;

        private void Start() { Build(); StartHand(); }

        private void Build()
        {
            var canvasObject = new GameObject("IU Poker Canvas", typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster), typeof(Image));
            var canvas = canvasObject.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvasObject.GetComponent<Image>().color = dark;
            var scaler = canvasObject.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1080, 1920);
            if (EventSystem.current == null) new GameObject("EventSystem", typeof(EventSystem), typeof(StandaloneInputModule));

            var root = canvasObject.GetComponent<RectTransform>();
            MakeText(root, "IU POKER", new Vector2(.5f,.95f), new Vector2(0,90), 38, Color.white, FontStyle.Bold);
            MakeText(root, "TEXAS HOLD'EM  •  MESA DE 3 JOGADORES", new Vector2(.5f,.90f), new Vector2(0,55), 15, gold, FontStyle.Bold);

            var table = MakePanel(root, "Mesa", new Vector2(.5f,.50f), new Vector2(900,1050), new Color(.43f,.30f,.13f));
            var feltPanel = MakePanel(table, "Feltro", new Vector2(.5f,.5f), new Vector2(850,990), felt);
            MakeText(feltPanel, "IU", new Vector2(.5f,.82f), new Vector2(0,50), 28, new Color(1,1,1,.18f), FontStyle.Bold);

            botOneText = MakeText(feltPanel, "OPONENTE 1  •  5.000", new Vector2(.22f,.79f), new Vector2(0,70), 16, Color.white, FontStyle.Bold);
            botTwoText = MakeText(feltPanel, "OPONENTE 2  •  5.000", new Vector2(.78f,.79f), new Vector2(0,70), 16, Color.white, FontStyle.Bold);
            MakeText(feltPanel, "CARTAS DOS OPONENTES", new Vector2(.5f,.69f), new Vector2(0,40), 12, gold, FontStyle.Bold);
            for (int i=0;i<4;i++) opponentCards.Add(MakeCard(feltPanel, "■", new Vector2(.5f+(i%2==0?-.07f:.07f),.62f), new Vector2(90,125), false));

            potText = MakeText(feltPanel, "POTE  0", new Vector2(.5f,.51f), new Vector2(0,40), 23, Color.white, FontStyle.Bold);
            for (int i=0;i<5;i++) board.Add(MakeCard(feltPanel, "?", new Vector2(.5f+(i-2)*.115f,.42f), new Vector2(92,132), false));
            statusText = MakeText(feltPanel, "Distribuindo cartas…", new Vector2(.5f,.31f), new Vector2(0,55), 16, Color.white, FontStyle.Bold);

            var bottom = MakePanel(root, "Painel do jogador", new Vector2(.5f,.12f), new Vector2(990,350), new Color(.08f,.10f,.11f));
            chipsText = MakeText(bottom, "SUAS FICHAS  5.000", new Vector2(.5f,.88f), new Vector2(0,45), 17, gold, FontStyle.Bold);
            MakeText(bottom, "SUAS CARTAS", new Vector2(.5f,.66f), new Vector2(0,35), 13, Color.white, FontStyle.Bold);
            hole.Add(MakeCard(bottom, "?", new Vector2(.43f,.43f), new Vector2(100,145), false));
            hole.Add(MakeCard(bottom, "?", new Vector2(.57f,.43f), new Vector2(100,145), false));
            foldButton = MakeButton(bottom, "DESISTIR", new Vector2(.19f,.13f), new Color(.62f,.12f,.15f), OnFold);
            checkCallButton = MakeButton(bottom, "PASSAR", new Vector2(.50f,.13f), new Color(.12f,.34f,.68f), OnCheckCall);
            raiseButton = MakeButton(bottom, "AUMENTAR", new Vector2(.81f,.13f), new Color(.08f,.48f,.25f), OnRaise);
            nextButton = MakeButton(root, "NOVA MÃO", new Vector2(.5f,.035f), gold, StartHand);
            nextButton.gameObject.SetActive(false);
            MakeText(root, "VERSÃO DE TESTE • FICHAS FICTÍCIAS • JOGO LOCAL", new Vector2(.5f,.005f), new Vector2(0,25), 10, new Color(.65f,.68f,.68f), FontStyle.Normal);
        }

        private RectTransform MakePanel(RectTransform parent, string name, Vector2 anchor, Vector2 size, Color color)
        {
            var go = new GameObject(name, typeof(RectTransform), typeof(Image));
            go.transform.SetParent(parent,false);
            var rt = go.GetComponent<RectTransform>(); rt.anchorMin=rt.anchorMax=anchor; rt.sizeDelta=size;
            go.GetComponent<Image>().color=color; return rt;
        }

        private Text MakeText(RectTransform parent, string value, Vector2 anchor, Vector2 size, int fontSize, Color color, FontStyle style)
        {
            var go = new GameObject("Text "+value, typeof(RectTransform), typeof(Text));
            go.transform.SetParent(parent,false);
            var rt=go.GetComponent<RectTransform>(); rt.anchorMin=rt.anchorMax=anchor; rt.sizeDelta=new Vector2(Mathf.Max(360,size.x),Mathf.Max(60,size.y));
            var t=go.GetComponent<Text>(); t.font=Resources.GetBuiltinResource<Font>("Arial.ttf"); t.text=value; t.fontSize=fontSize; t.color=color; t.fontStyle=style; t.alignment=TextAnchor.MiddleCenter; t.horizontalOverflow=HorizontalWrapMode.Overflow; return t;
        }

        private Text MakeCard(RectTransform parent, string value, Vector2 anchor, Vector2 size, bool face)
        {
            var rt=MakePanel(parent,"Carta",anchor,size,face?Color.white:new Color(.07f,.12f,.20f));
            var t=MakeText(rt,value, new Vector2(.5f,.5f), Vector2.zero, 30, face?CardColor(value):gold, FontStyle.Bold);
            t.rectTransform.sizeDelta=size; return t;
        }

        private Color CardColor(string value) => value.Contains("♥") || value.Contains("♦") ? new Color(.78f,.08f,.10f) : new Color(.08f,.08f,.09f);

        private Button MakeButton(RectTransform parent,string label,Vector2 anchor,Color color,UnityEngine.Events.UnityAction action)
        {
            var go=new GameObject(label,typeof(RectTransform),typeof(Image),typeof(Button)); go.transform.SetParent(parent,false);
            var rt=go.GetComponent<RectTransform>(); rt.anchorMin=rt.anchorMax=anchor; rt.sizeDelta=new Vector2(250,82);
            go.GetComponent<Image>().color=color; var b=go.GetComponent<Button>(); b.onClick.AddListener(action);
            var t=MakeText(rt,label,new Vector2(.5f,.5f),Vector2.zero,18,Color.white,FontStyle.Bold); t.rectTransform.sizeDelta=new Vector2(240,70); return b;
        }

        private void StartHand()
        {
            StopAllCoroutines();
            if (chips<=0) chips=5000;
            deck=new PokerDeck(); human.Clear(); botOne.Clear(); botTwo.Clear(); community.Clear();
            pot=0; streetBet=20; humanBet=10; street=0; humanActed=false; handOver=false;
            chips-=10; pot+=10;
            for(int i=0;i<2;i++){ human.Add(deck.Draw()); botOne.Add(deck.Draw()); botTwo.Add(deck.Draw()); }
            chips-=10; pot+=10;
            UpdateLabels();
            StartCoroutine(DealOpening());
        }

        private IEnumerator DealOpening()
        {
            statusText.text="Distribuindo suas cartas…";
            for(int i=0;i<2;i++)
            {
                yield return new WaitForSeconds(.28f);
                ShowCard(hole[i],human[i].ToString());
            }
            foreach(var c in opponentCards) c.text="■";
            statusText.text="Pré-flop • sua vez";
            checkCallButton.GetComponentInChildren<Text>().text="PAGAR 10";
            SetActions(true);
        }

        private void OnFold()
        {
            if(handOver) return;
            handOver=true; pot+=0; statusText.text="Você desistiu. O pote fica com os adversários.";
            SetActions(false); nextButton.gameObject.SetActive(true);
        }

        private void OnCheckCall()
        {
            if(handOver || humanActed) return;
            int toCall=Mathf.Max(0,streetBet-humanBet);
            int paid=Mathf.Min(chips,toCall); chips-=paid; humanBet+=paid; pot+=paid; humanActed=true;
            UpdateLabels();
            StartCoroutine(BotsAndAdvance());
        }

        private void OnRaise()
        {
            if(handOver || humanActed) return;
            int amount=Mathf.Min(chips,streetBet+40-humanBet);
            if(amount<=0){OnCheckCall();return;}
            chips-=amount; humanBet+=amount; streetBet=humanBet; pot+=amount; humanActed=true;
            UpdateLabels(); StartCoroutine(BotsAndAdvance());
        }

        private IEnumerator BotsAndAdvance()
        {
            SetActions(false);
            statusText.text="Adversários pensando…";
            yield return new WaitForSeconds(.8f);
            if(streetBet>humanBet+80 && Random.value<.25f){statusText.text="Um adversário desistiu.";yield return new WaitForSeconds(.4f);}
            else yield return new WaitForSeconds(.35f);
            if(street<3)
            {
                street++; humanBet=0; streetBet=0; humanActed=false;
                int count=street==1?3:1;
                statusText.text=street==1?"Flop":street==2?"Turn":"River";
                for(int i=0;i<count;i++)
                {
                    yield return new WaitForSeconds(.45f);
                    var card=deck.Draw(); community.Add(card);
                    ShowCard(board[community.Count-1],card.ToString());
                }
                checkCallButton.GetComponentInChildren<Text>().text="PASSAR";
                statusText.text=(street==1?"Flop":street==2?"Turn":"River")+" • sua vez";
                SetActions(true);
            }
            else
            {
                for(int i=community.Count;i<5;i++){yield return new WaitForSeconds(.35f);var c=deck.Draw();community.Add(c);ShowCard(board[i],c.ToString());}
                RevealOpponentCards();
                FinishShowdown();
            }
            UpdateLabels();
        }

        private void FinishShowdown()
        {
            var all=human.Concat(community).ToList();
            var one=botOne.Concat(community).ToList();
            var two=botTwo.Concat(community).ToList();
            var h=PokerHandEvaluator.EvaluateBest(all);
            var a=PokerHandEvaluator.EvaluateBest(one);
            var b=PokerHandEvaluator.EvaluateBest(two);
            var best=new[]{h,a,b}.Max();
            int winners=(h.CompareTo(best)==0?1:0)+(a.CompareTo(best)==0?1:0)+(b.CompareTo(best)==0?1:0);
            if(h.CompareTo(best)==0){int won=pot/winners;chips+=won;statusText.text="VOCÊ VENCEU! "+h.Category+"  •  +"+won+" fichas";}
            else statusText.text="VENCEDOR: "+(a.CompareTo(best)==0?"OPONENTE 1":"OPONENTE 2")+" • "+best.Category;
            handOver=true; SetActions(false); nextButton.gameObject.SetActive(true); UpdateLabels();
        }

        private void RevealOpponentCards()
        {
            for(int i=0;i<2;i++){ShowCard(opponentCards[i],botOne[i].ToString());ShowCard(opponentCards[i+2],botTwo[i].ToString());}
        }

        private void ShowCard(Text target,string value)
        {
            target.text=value; target.color=CardColor(value);
            target.transform.localScale=Vector3.zero;
            StartCoroutine(Flip(target));
        }

        private IEnumerator Flip(Text target)
        {
            float t=0;
            while(t<.16f){t+=Time.deltaTime;target.transform.localScale=Vector3.Lerp(Vector3.zero,Vector3.one,Mathf.Clamp01(t/.16f));yield return null;}
            target.transform.localScale=Vector3.one;
        }

        private void SetActions(bool enabled)
        {
            foldButton.interactable=enabled; checkCallButton.interactable=enabled; raiseButton.interactable=enabled;
        }

        private void UpdateLabels()
        {
            potText.text="POTE  "+pot.ToString("N0");
            chipsText.text="SUAS FICHAS  "+chips.ToString("N0");
            botOneText.text="OPONENTE 1  •  5.000";
            botTwoText.text="OPONENTE 2  •  5.000";
        }
    }
}