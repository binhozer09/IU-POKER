using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.EventSystems;

namespace IUPoker.UI
{
    /// <summary>
    /// Creates the first playable table layout at runtime.
    /// Add this component to an empty GameObject in a Unity scene.
    /// Uses Unity's built-in UI system so no external assets are required.
    /// </summary>
    public sealed class PokerTableScene : MonoBehaviour
    {
        private readonly Color background = new Color(0.035f, 0.047f, 0.06f);
        private readonly Color felt = new Color(0.025f, 0.31f, 0.16f);
        private readonly Color gold = new Color(0.72f, 0.55f, 0.23f);
        private readonly Color panel = new Color(0.075f, 0.095f, 0.115f);
        private readonly List<Text> communityCards = new List<Text>();
        private Text status;
        private int virtualPot = 150;
        private int virtualChips = 5000;

        private void Start()
        {
            Build();
        }

        private void Build()
        {
            Canvas canvas = CreateCanvas();
            RectTransform root = canvas.GetComponent<RectTransform>();
            Image bg = canvas.gameObject.AddComponent<Image>();
            bg.color = background;

            Label(root, "IU POKER", new Vector2(0.5f, 0.96f), new Vector2(0.5f, 0.96f),
                new Vector2(0, 0), new Vector2(0, 0), 34, Color.white, FontStyle.Bold, TextAnchor.MiddleCenter);
            Label(root, "TEXAS HOLD'EM  •  MESA PRIVADA", new Vector2(0.5f, 0.915f), new Vector2(0.5f, 0.915f),
                new Vector2(0, 0), new Vector2(0, 0), 13, gold, FontStyle.Bold, TextAnchor.MiddleCenter);

            RectTransform table = Panel(root, "Mesa", new Vector2(0.5f, 0.51f), new Vector2(0.5f, 0.51f),
                new Vector2(0.82f, 0.48f), new Vector2(0.82f, 0.48f), gold, 0);
            table.GetComponent<Image>().color = gold;
            RectTransform inner = Panel(table, "Feltro", new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(0.975f, 0.94f), new Vector2(0.975f, 0.94f), felt, 22);
            inner.sizeDelta = new Vector2(800, 450);
            inner.GetComponent<Image>().color = felt;

            Label(inner, "POTE  " + virtualPot, new Vector2(0.5f, 0.64f), new Vector2(0.5f, 0.64f),
                new Vector2(0, 0), new Vector2(0, 0), 20, Color.white, FontStyle.Bold, TextAnchor.MiddleCenter);

            for (int i = 0; i < 5; i++)
            {
                float x = 0.5f + (i - 2) * 0.105f;
                Text card = Card(inner, "—", new Vector2(x, 0.49f), new Vector2(0.085f, 0.23f));
                communityCards.Add(card);
            }

            Label(inner, "BLINDS  10 / 20", new Vector2(0.5f, 0.30f), new Vector2(0.5f, 0.30f),
                new Vector2(0, 0), new Vector2(0, 0), 12, new Color(0.88f, 0.91f, 0.88f),
                FontStyle.Normal, TextAnchor.MiddleCenter);

            // Six fixed seat positions; later matchmaking can populate only 3–6 seats.
            Vector2[] seats =
            {
                new Vector2(0.5f, 0.91f), new Vector2(0.83f, 0.76f),
                new Vector2(0.83f, 0.22f), new Vector2(0.5f, 0.08f),
                new Vector2(0.17f, 0.22f), new Vector2(0.17f, 0.76f)
            };

            for (int i = 0; i < seats.Length; i++)
                Seat(inner, seats[i], i + 1, i < 3);

            RectTransform bottom = Panel(root, "Painel do jogador", new Vector2(0.5f, 0.105f),
                new Vector2(0.5f, 0.105f), new Vector2(0.92f, 0.16f), new Vector2(0.92f, 0.16f), panel, 12);
            bottom.GetComponent<Image>().color = panel;

            Label(bottom, "SUAS CARTAS", new Vector2(0.16f, 0.76f), new Vector2(0.16f, 0.76f),
                new Vector2(0, 0), new Vector2(0, 0), 11, gold, FontStyle.Bold, TextAnchor.MiddleCenter);
            Card(bottom, "A♠", new Vector2(0.105f, 0.38f), new Vector2(0.10f, 0.53f));
            Card(bottom, "K♠", new Vector2(0.22f, 0.38f), new Vector2(0.10f, 0.53f));

            Label(bottom, "FICHAS  " + virtualChips, new Vector2(0.48f, 0.70f), new Vector2(0.48f, 0.70f),
                new Vector2(0, 0), new Vector2(0, 0), 13, Color.white, FontStyle.Bold, TextAnchor.MiddleCenter);
            status = Label(bottom, "Sua vez de jogar (prévia)", new Vector2(0.48f, 0.28f), new Vector2(0.48f, 0.28f),
                new Vector2(0, 0), new Vector2(0, 0), 11, new Color(0.76f, 0.82f, 0.79f),
                FontStyle.Normal, TextAnchor.MiddleCenter);

            Button(bottom, "DESISTIR", new Vector2(0.69f, 0.5f), new Color(0.63f, 0.12f, 0.15f), OnFold);
            Button(bottom, "PAGAR", new Vector2(0.82f, 0.5f), new Color(0.10f, 0.34f, 0.68f), OnCall);
            Button(bottom, "AUMENTAR", new Vector2(0.95f, 0.5f), new Color(0.08f, 0.48f, 0.25f), OnRaise);

            Label(root, "Prévia local • fichas fictícias • multiplayer ainda não conectado",
                new Vector2(0.5f, 0.012f), new Vector2(0.5f, 0.012f), new Vector2(0, 0), new Vector2(0, 0),
                10, new Color(0.55f, 0.59f, 0.62f), FontStyle.Normal, TextAnchor.MiddleCenter);
        }

        private Canvas CreateCanvas()
        {
            GameObject go = new GameObject("IU Poker Canvas", typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            if (EventSystem.current == null)
            {
                GameObject eventSystem = new GameObject("EventSystem", typeof(EventSystem), typeof(StandaloneInputModule));
                DontDestroyOnLoad(eventSystem);
            }

            Canvas canvas = go.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            CanvasScaler scaler = go.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1080, 1920);
            scaler.matchWidthOrHeight = 0.5f;
            return canvas;
        }

        private RectTransform Panel(RectTransform parent, string name, Vector2 anchorMin, Vector2 anchorMax,
            Vector2 sizeMin, Vector2 sizeMax, Color color, float radius)
        {
            GameObject go = new GameObject(name, typeof(RectTransform), typeof(Image));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchorMin = anchorMin;
            rt.anchorMax = anchorMax;
            rt.sizeDelta = new Vector2(sizeMax.x * 1000f, sizeMax.y * 1000f);
            rt.anchoredPosition = Vector2.zero;
            go.GetComponent<Image>().color = color;
            return rt;
        }

        private Text Label(RectTransform parent, string value, Vector2 anchorMin, Vector2 anchorMax,
            Vector2 offsetMin, Vector2 offsetMax, int size, Color color, FontStyle style, TextAnchor alignment)
        {
            GameObject go = new GameObject("Text " + value, typeof(RectTransform), typeof(Text));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchorMin = anchorMin;
            rt.anchorMax = anchorMax;
            rt.offsetMin = offsetMin + new Vector2(-170, -28);
            rt.offsetMax = offsetMax + new Vector2(170, 28);
            Text text = go.GetComponent<Text>();
            text.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            text.text = value;
            text.fontSize = size;
            text.color = color;
            text.fontStyle = style;
            text.alignment = alignment;
            text.horizontalOverflow = HorizontalWrapMode.Overflow;
            text.verticalOverflow = VerticalWrapMode.Overflow;
            return text;
        }

        private Text Card(RectTransform parent, string value, Vector2 anchor, Vector2 size)
        {
            RectTransform card = Panel(parent, "Carta " + value, anchor, anchor, size, size, Color.white, 5);
            card.sizeDelta = new Vector2(size.x * 1000f, size.y * parent.rect.height);
            Text label = Label(card, value, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, 28, value.Contains("♥") || value.Contains("♦") ? Color.red : Color.black,
                FontStyle.Bold, TextAnchor.MiddleCenter);
            return label;
        }

        private void Seat(RectTransform table, Vector2 anchor, int number, bool occupied)
        {
            RectTransform seat = Panel(table, "Assento " + number, anchor, anchor,
                new Vector2(0.18f, 0.12f), new Vector2(0.18f, 0.12f), panel, 8);
            seat.sizeDelta = new Vector2(145, 62);
            Label(seat, occupied ? "●" : "＋", new Vector2(0.5f, 0.70f), new Vector2(0.5f, 0.70f),
                Vector2.zero, Vector2.zero, 26, gold, FontStyle.Bold, TextAnchor.MiddleCenter);
            Label(seat, occupied ? "JOGADOR " + number : "LUGAR LIVRE",
                new Vector2(0.5f, 0.30f), new Vector2(0.5f, 0.30f),
                Vector2.zero, Vector2.zero, 11, Color.white, FontStyle.Bold, TextAnchor.MiddleCenter);
            Label(seat, occupied ? "5.000 fichas" : "—",
                new Vector2(0.5f, 0.02f), new Vector2(0.5f, 0.02f),
                Vector2.zero, Vector2.zero, 10, new Color(0.95f, 0.81f, 0.40f), FontStyle.Normal, TextAnchor.MiddleCenter);
        }

        private void Button(RectTransform parent, string caption, Vector2 anchor, Color color, UnityEngine.Events.UnityAction action)
        {
            GameObject go = new GameObject(caption, typeof(RectTransform), typeof(Image), typeof(Button));
            go.transform.SetParent(parent, false);
            RectTransform rt = go.GetComponent<RectTransform>();
            rt.anchorMin = anchor;
            rt.anchorMax = anchor;
            rt.sizeDelta = new Vector2(125, 66);
            go.GetComponent<Image>().color = color;
            Button button = go.GetComponent<Button>();
            button.onClick.AddListener(action);
            Text label = Label(rt, caption, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, 13, Color.white, FontStyle.Bold, TextAnchor.MiddleCenter);
            label.rectTransform.offsetMin = new Vector2(-60, -20);
            label.rectTransform.offsetMax = new Vector2(60, 20);
        }

        private void OnFold() => status.text = "Desistir: aguardando integração das regras da rodada.";
        private void OnCall() => status.text = "Pagar: aguardando integração das regras da rodada.";
        private void OnRaise() => status.text = "Aumentar: aguardando integração das regras da rodada.";
    }
}
