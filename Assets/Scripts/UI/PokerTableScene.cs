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
        private readonly Color felt = new Color(.025f,.29f,.15f);
        private readonly Color gold = new Color(.78f,.60f,.28f);
        private readonly Color dark = new Color(.025f,.035f,.04f);
        private readonly List<Text> board = new List<Text>();
        private readonly Text[] seatLabels = new Text[6];
        private readonly Text[,] seatCards = new Text[6,2];
        private readonly List<PokerPlayer> players = new List<PokerPlayer>();
        private PokerTable table;
        private Text potText,statusText,chipsText,betInfoText;
        private Button foldButton,checkCallButton,raiseButton,allInButton,nextButton;
        private int dealerSeat=-1;
        private int handNumber;
        private int smallBlind=10,bigBlind=20;
        private bool tournamentOver;
        private bool busy;
        private const int StartChips=5000;

        private void Start(){Build();CreatePlayers();StartHand();}

        private void Build()
        {
            var canvasObject=new GameObject("IU Poker Canvas",typeof(Canvas),typeof(CanvasScaler),typeof(GraphicRaycaster),typeof(Image));
            var canvas=canvasObject.GetComponent<Canvas>(); canvas.renderMode=RenderMode.ScreenSpaceOverlay;
            canvasObject.GetComponent<Image>().color=dark;
            var scaler=canvasObject.GetComponent<CanvasScaler>(); scaler.uiScaleMode=CanvasScaler.ScaleMode.ScaleWithScreenSize; scaler.referenceResolution=new Vector2(1080,1920);
            if(EventSystem.current==null)new GameObject("EventSystem",typeof(EventSystem),typeof(StandaloneInputModule));
            var root=canvasObject.GetComponent<RectTransform>();
            MakeText(root,"IU POKER",new Vector2(.5f,.965f),new Vector2(700,65),42,gold,FontStyle.Bold);
            MakeText(root,"TEXAS HOLD'EM  •  MESA LOCAL • 6 LUGARES",new Vector2(.5f,.925f),new Vector2(850,42),17,Color.white,FontStyle.Bold);
            var tablePanel=MakePanel(root,"Mesa externa",new Vector2(.5f,.535f),new Vector2(1030,1120),new Color(.40f,.27f,.12f));
            var feltPanel=MakePanel(tablePanel,"Feltro",new Vector2(.5f,.5f),new Vector2(990,1080),felt);
            MakeText(feltPanel,"IU",new Vector2(.5f,.52f),new Vector2(180,100),65,new Color(1,1,1,.10f),FontStyle.Bold);
            var positions=new[]{new Vector2(.18f,.17f),new Vector2(.12f,.78f),new Vector2(.5f,.88f),new Vector2(.88f,.78f),new Vector2(.82f,.17f),new Vector2(.5f,.10f)};
            for(int i=0;i<6;i++)
            {
                seatLabels[i]=MakeText(feltPanel,"LUGAR "+(i+1),positions[i],new Vector2(270,58),15,i==0?gold:Color.white,FontStyle.Bold);
                for(int c=0;c<2;c++)
                    seatCards[i,c]=MakeCard(feltPanel,"■",positions[i]+new Vector2((c==0?-.045f:.045f),i==0?-.065f:.065f),new Vector2(72,100),false);
            }
            potText=MakeText(feltPanel,"POTE 0",new Vector2(.5f,.62f),new Vector2(450,55),25,Color.white,FontStyle.Bold);
            for(int i=0;i<5;i++)board.Add(MakeCard(feltPanel,"?",new Vector2(.5f+(i-2)*.105f,.47f),new Vector2(88,128),false));
            statusText=MakeText(feltPanel,"Preparando mesa…",new Vector2(.5f,.34f),new Vector2(720,60),18,Color.white,FontStyle.Bold);

            var controls=MakePanel(root,"Controles",new Vector2(.5f,.105f),new Vector2(1010,330),new Color(.07f,.085f,.09f));
            chipsText=MakeText(controls,"SUAS FICHAS 5.000",new Vector2(.5f,.85f),new Vector2(500,45),20,gold,FontStyle.Bold);
            betInfoText=MakeText(controls,"BLINDS 10 / 20",new Vector2(.5f,.68f),new Vector2(500,38),14,Color.white,FontStyle.Normal);
            foldButton=MakeButton(controls,"DESISTIR",new Vector2(.12f,.25f),new Color(.62f,.12f,.15f),OnFold);
            checkCallButton=MakeButton(controls,"PASSAR",new Vector2(.37f,.25f),new Color(.12f,.34f,.68f),OnCheckCall);
            raiseButton=MakeButton(controls,"AUMENTAR",new Vector2(.62f,.25f),new Color(.08f,.48f,.25f),OnRaise);
            allInButton=MakeButton(controls,"ALL-IN",new Vector2(.87f,.25f),new Color(.48f,.25f,.08f),OnAllIn);
            nextButton=MakeButton(root,"NOVA MÃO",new Vector2(.5f,.025f),gold,StartHand);nextButton.gameObject.SetActive(false);
            MakeText(root,"FICHAS FICTÍCIAS • PROTÓTIPO LOCAL",new Vector2(.5f,.002f),new Vector2(700,28),10,new Color(.65f,.68f,.68f),FontStyle.Normal);
        }

        private void CreatePlayers()
        {
            players.Clear();
            players.Add(new PokerPlayer("human","VOCÊ",StartChips));
            for(int i=1;i<6;i++)players.Add(new PokerPlayer("bot"+i,"JOGADOR "+i,StartChips));
            table=new PokerTable(players,10,20);
        }

        private RectTransform MakePanel(RectTransform parent,string name,Vector2 anchor,Vector2 size,Color color)
        {
            var go=new GameObject(name,typeof(RectTransform),typeof(Image));go.transform.SetParent(parent,false);
            var rt=go.GetComponent<RectTransform>();rt.anchorMin=rt.anchorMax=anchor;rt.sizeDelta=size;go.GetComponent<Image>().color=color;return rt;
        }
        private Text MakeText(RectTransform parent,string value,Vector2 anchor,Vector2 size,int fontSize,Color color,FontStyle style)
        {
            var go=new GameObject("Text "+value,typeof(RectTransform),typeof(Text));go.transform.SetParent(parent,false);
            var rt=go.GetComponent<RectTransform>();rt.anchorMin=rt.anchorMax=anchor;rt.sizeDelta=size;
            var t=go.GetComponent<Text>();t.font=Resources.GetBuiltinResource<Font>("Arial.ttf");t.text=value;t.fontSize=fontSize;t.color=color;t.fontStyle=style;t.alignment=TextAnchor.MiddleCenter;t.horizontalOverflow=HorizontalWrapMode.Wrap;t.verticalOverflow=VerticalWrapMode.Overflow;return t;
        }
        private Text MakeCard(RectTransform parent,string value,Vector2 anchor,Vector2 size,bool face)
        {
            var panel=MakePanel(parent,"Carta",anchor,size,face?Color.white:new Color(.07f,.12f,.20f));
            var t=MakeText(panel,value,new Vector2(.5f,.5f),size,27,face?CardColor(value):gold,FontStyle.Bold);return t;
        }
        private Color CardColor(string value)=>value.Contains("♥")||value.Contains("♦")?new Color(.78f,.08f,.10f):new Color(.08f,.08f,.09f);
        private Button MakeButton(RectTransform parent,string label,Vector2 anchor,Color color,UnityEngine.Events.UnityAction action)
        {
            var go=new GameObject(label,typeof(RectTransform),typeof(Image),typeof(Button));go.transform.SetParent(parent,false);
            var rt=go.GetComponent<RectTransform>();rt.anchorMin=rt.anchorMax=anchor;rt.sizeDelta=new Vector2(220,88);
            go.GetComponent<Image>().color=color;var b=go.GetComponent<Button>();b.onClick.AddListener(action);
            var t=MakeText(rt,label,new Vector2(.5f,.5f),new Vector2(210,76),15,Color.white,FontStyle.Bold);return b;
        }

        private void StartHand()
        {
            StopAllCoroutines();busy=false;
            if(tournamentOver)
            {
                foreach(var player in players)player.Chips=StartChips;
                handNumber=0;smallBlind=10;bigBlind=20;dealerSeat=-1;tournamentOver=false;
            }
            if(players.Count(p=>p.Chips>0)<2 || players[0].Chips<=0)
            {
                tournamentOver=true;
                statusText.text=players[0].Chips<=0?"FIM DE JOGO • VOCÊ FICOU SEM FICHAS":"TORNEIO ENCERRADO";
                nextButton.GetComponentInChildren<Text>().text="NOVA PARTIDA";
                nextButton.gameObject.SetActive(true);
                SetActions(false);
                return;
            }
            if(handNumber>0 && handNumber%5==0){smallBlind*=2;bigBlind*=2;}
            handNumber++;
            dealerSeat=NextLiveSeat(dealerSeat);
            table=new PokerTable(players,smallBlind,bigBlind);
            table.StartHand(dealerSeat);
            for(int i=0;i<5;i++)ShowCard(board[i],"?");
            for(int s=0;s<6;s++)
            {
                seatLabels[s].text=players[s].DisplayName+"  •  "+players[s].Chips.ToString("N0")+(s==dealerSeat?"  (D)":"");
                for(int c=0;c<2;c++)ShowCard(seatCards[s,c],s==0?"?":"■");
            }
            for(int c=0;c<2;c++)ShowCard(seatCards[0,c],players[0].HoleCards[c].ToString());
            nextButton.GetComponentInChildren<Text>().text="NOVA MÃO";
            nextButton.gameObject.SetActive(false);SetActions(false);UpdateTableUI();
            statusText.text="Cartas distribuídas • Pré-flop";
            ContinueTurns();
        }

        private int NextLiveSeat(int from)
        {
            for(int offset=1;offset<=players.Count;offset++)
            {
                int seat=(from+offset)%players.Count;
                if(players[seat].Chips>0)return seat;
            }
            return 0;
        }

        private void ContinueTurns()
        {
            if(table.IsHandComplete){FinishHand();return;}
            if(table.CurrentPlayerIndex==0){SetActions(true);UpdateActionLabels();statusText.text="Sua vez • "+StreetName();return;}
            if(!busy)StartCoroutine(BotTurnLoop());
        }

        private IEnumerator BotTurnLoop()
        {
            busy=true;SetActions(false);
            while(!table.IsHandComplete && table.CurrentPlayerIndex!=0)
            {
                int index=table.CurrentPlayerIndex;PokerPlayer p=players[index];
                statusText.text=p.DisplayName+" está pensando…";yield return new WaitForSeconds(Random.Range(.65f,1.25f));
                PlayerActionType action;int raiseTo;
                DecideBotAction(index,out action,out raiseTo);
                try{table.ApplyAction(index,action,raiseTo);}
                catch(System.Exception)
                {
                    int call=table.GetCallAmount(index);
                    PlayerActionType safeAction=call==0?PlayerActionType.Check:(p.Chips<=call?PlayerActionType.AllIn:PlayerActionType.Call);
                    table.ApplyAction(index,safeAction);
                }
                UpdateTableUI();
                yield return new WaitForSeconds(.35f);
            }
            busy=false;
            if(table.IsHandComplete)FinishHand();
            else if(table.CurrentPlayerIndex==0){SetActions(true);UpdateActionLabels();statusText.text="Sua vez • "+StreetName();}
            else ContinueTurns();
        }

        private void DecideBotAction(int index,out PlayerActionType action,out int raiseTo)
        {
            PokerPlayer p=players[index];int call=table.GetCallAmount(index);raiseTo=0;
            float strength=EstimateStrength(p);
            if(call==0)
            {
                if(strength>.82f && table.CanRaise(index) && p.Chips>table.GetMinimumRaiseTo()-p.CurrentBet && Random.value<.28f)
                {action=PlayerActionType.Raise;raiseTo=table.GetMinimumRaiseTo();}
                else action=PlayerActionType.Check;
                return;
            }
            float price=(float)call/Mathf.Max(1,p.Chips+call);
            if(price>.42f && strength<.62f){action=PlayerActionType.Fold;return;}
            if(p.Chips<=call){action=PlayerActionType.AllIn;return;}
            if(strength>.88f && table.CanRaise(index) && p.Chips>table.GetMinimumRaiseTo()-p.CurrentBet && Random.value<.22f)
            {action=PlayerActionType.Raise;raiseTo=table.GetMinimumRaiseTo();return;}
            action=PlayerActionType.Call;
        }

        private float EstimateStrength(PokerPlayer p)
        {
            int a=(int)p.HoleCards[0].Rank,b=(int)p.HoleCards[1].Rank;
            float value=(a+b)/28f;
            if(a==b)value+=.32f;
            if(p.HoleCards[0].Suit==p.HoleCards[1].Suit)value+=.08f;
            if(Mathf.Abs(a-b)<=2)value+=.06f;
            if(table.CommunityCards.Count>=3)
            {
                var all=p.HoleCards.Concat(table.CommunityCards).ToList();
                try{value=Mathf.Max(value,(int)PokerHandEvaluator.EvaluateBest(all).Category/8f+.25f);}catch{}
            }
            return Mathf.Clamp01(value);
        }

        private void OnFold(){if(busy||table.IsHandComplete||table.CurrentPlayerIndex!=0)return;ApplyHumanAction(PlayerActionType.Fold);}
        private void OnCheckCall()
        {
            if(busy||table.IsHandComplete||table.CurrentPlayerIndex!=0)return;
            int call=table.GetCallAmount(0);ApplyHumanAction(call==0?PlayerActionType.Check:players[0].Chips<=call?PlayerActionType.AllIn:PlayerActionType.Call);
        }
        private void OnAllIn(){if(busy||table.IsHandComplete||table.CurrentPlayerIndex!=0||players[0].Chips<=0)return;ApplyHumanAction(PlayerActionType.AllIn);}
        private void OnRaise()
        {
            if(busy||table.IsHandComplete||table.CurrentPlayerIndex!=0)return;
            int call=table.GetCallAmount(0);
            if(players[0].Chips<=call){ApplyHumanAction(PlayerActionType.AllIn);return;}
            if(!table.CanRaise(0)){statusText.text="Não há adversário com fichas para pagar um aumento.";return;}
            int to=table.GetMinimumRaiseTo();int needed=to-players[0].CurrentBet;
            if(needed>players[0].Chips)ApplyHumanAction(PlayerActionType.AllIn);
            else ApplyHumanAction(PlayerActionType.Raise,to);
        }
        private void ApplyHumanAction(PlayerActionType action,int raiseTo=0)
        {
            SetActions(false);
            try{table.ApplyAction(0,action,raiseTo);}
            catch(System.Exception ex){statusText.text=ex.Message;SetActions(true);return;}
            UpdateTableUI();
            if(table.IsHandComplete)FinishHand();else ContinueTurns();
        }

        private void FinishHand()
        {
            busy=false;SetActions(false);
            for(int s=1;s<6;s++)for(int c=0;c<2;c++)ShowCard(seatCards[s,c],players[s].Folded?"■":players[s].HoleCards[c].ToString());
            for(int i=0;i<table.CommunityCards.Count;i++)ShowCard(board[i],table.CommunityCards[i].ToString());
            var winners=players.Where(p=>!p.Folded).ToList();
            if(winners.Count==1)
                statusText.text=(winners[0].Id=="human"?"VOCÊ VENCEU":"VENCEDOR: "+winners[0].DisplayName)+" • adversários desistiram";
            else if(winners.Count>1 && table.CommunityCards.Count==5)
            {
                var ranked=winners.Select(p=>new{Player=p,Value=PokerHandEvaluator.EvaluateBest(p.HoleCards.Concat(table.CommunityCards))}).OrderByDescending(x=>x.Value).ToList();
                var best=ranked[0].Value;
                var tied=ranked.Where(x=>x.Value.CompareTo(best)==0).Select(x=>x.Player.DisplayName).ToArray();
                statusText.text=(tied.Contains("VOCÊ")?"VOCÊ VENCEU":"VENCEDOR: "+string.Join(" / ",tied))+" • "+best.Category;
            }
            else statusText.text="Mão encerrada.";
            UpdateTableUI();nextButton.gameObject.SetActive(true);
        }

        private void UpdateActionLabels()
        {
            int call=table.GetCallAmount(0);
            checkCallButton.GetComponentInChildren<Text>().text=call==0?"PASSAR":"PAGAR "+call.ToString("N0");
            raiseButton.GetComponentInChildren<Text>().text=table.CanRaise(0)?"AUMENTAR "+table.GetMinimumRaiseTo().ToString("N0"):"AUMENTAR";
            allInButton.GetComponentInChildren<Text>().text="ALL-IN "+players[0].Chips.ToString("N0");
        }
        private void UpdateTableUI()
        {
            potText.text="POTE  "+table.Pot.ToString("N0");
            chipsText.text="SUAS FICHAS  "+players[0].Chips.ToString("N0");
            betInfoText.text="BLINDS "+smallBlind.ToString("N0")+" / "+bigBlind.ToString("N0")+"   •   MÃO "+handNumber+" • "+StreetName();
            for(int s=0;s<6;s++)
            {
                var p=players[s];seatLabels[s].text=p.DisplayName+"  •  "+p.Chips.ToString("N0")+(s==dealerSeat?"  (D)":"")+(p.Chips==0&&!p.AllIn?"  •  OUT":p.Folded?"  •  FOLD":p.AllIn?"  •  ALL-IN": "");
                seatLabels[s].color=s==table.CurrentPlayerIndex?gold:Color.white;
                if(s==0)for(int c=0;c<2;c++)ShowCard(seatCards[s,c],p.HoleCards[c].ToString());
            }
            for(int i=0;i<table.CommunityCards.Count;i++)ShowCard(board[i],table.CommunityCards[i].ToString());
        }
        private string StreetName()
        {
            switch(table.Street){case BettingStreet.PreFlop:return "PRÉ-FLOP";case BettingStreet.Flop:return "FLOP";case BettingStreet.Turn:return "TURN";case BettingStreet.River:return "RIVER";default:return "SHOWDOWN";}
        }
        private void SetActions(bool enabled){foldButton.interactable=enabled;checkCallButton.interactable=enabled;raiseButton.interactable=enabled;allInButton.interactable=enabled&&players[0].Chips>0;}
        private void ShowCard(Text target,string value)
        {
            target.text=value;target.color=value=="?"||value=="■"?gold:CardColor(value);
            target.transform.localScale=Vector3.zero;StartCoroutine(Flip(target));
        }
        private IEnumerator Flip(Text target)
        {
            float t=0;while(t<.14f){t+=Time.deltaTime;target.transform.localScale=Vector3.Lerp(Vector3.zero,Vector3.one,Mathf.Clamp01(t/.14f));yield return null;}
            target.transform.localScale=Vector3.one;
        }
    }
}