/* Animação de aparição das cartas (só o visual, nenhuma lógica de jogo).
   As cartas já devem existir na tela, na posição FINAL. */
(function (global) {
  const TEMPO = {
    voo: 270,
    intervalo: 100,
    subida: 200,
    abrir: 170,
    virar: 200
  };
  const SUAVE = 'cubic-bezier(.25,.6,.35,1)';

  const centro = el => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height };
  };
  const xy = (x, y) => `${x}px ${y}px`;
  const fim = anims => Promise.all(anims.map(a => a.finished));

  function distribuir(cartas, origem) {
    if (!origem || !cartas || !cartas.length) return Promise.resolve();
    const o = centro(origem);
    return fim(cartas.filter(Boolean).map((carta, i) => {
      const c = centro(carta);
      return carta.animate([
        { translate: xy(o.x - c.x, o.y - c.y), rotate: '-15deg', opacity: 0 },
        { opacity: 1, offset: 0.4 },
        { translate: xy(0, 0), rotate: '0deg', opacity: 1 }
      ], { duration: TEMPO.voo, delay: i * TEMPO.intervalo, easing: SUAVE, fill: 'backwards' });
    }));
  }

  function partida(carta, mesa) {
    const c = centro(carta);
    return { x: centro(mesa).x - c.x, y: c.h * 2.4 };
  }

  function flop(cartas, mesa) {
    if (!mesa || !cartas || cartas.length !== 3 || cartas.some(c => !c)) return Promise.resolve();
    const pos = cartas.map(centro);
    const p = partida(cartas[0], mesa);
    const total = TEMPO.subida + TEMPO.abrir;
    const meio = TEMPO.subida / total;

    return fim(cartas.map((carta, i) => {
      const dx = pos[0].x - pos[i].x;
      carta.style.zIndex = i + 1;
      const quadros = i === 2
        ? [
            { translate: xy(dx + p.x, p.y), opacity: 1, easing: SUAVE },
            { translate: xy(dx, 0), opacity: 1, offset: meio, easing: SUAVE },
            { translate: xy(0, 0), opacity: 1 }
          ]
        : [
            { translate: xy(dx, 0), opacity: 0 },
            { translate: xy(dx, 0), opacity: 0, offset: meio },
            { translate: xy(dx, 0), opacity: 1, offset: meio, easing: SUAVE },
            { translate: xy(0, 0), opacity: 1 }
          ];
      return carta.animate(quadros, { duration: total, fill: 'backwards' });
    }));
  }

  function turnRiver(carta, mesa) {
    if (!carta || !mesa) return Promise.resolve();
    const p = partida(carta, mesa);
    return fim([carta.animate(
      [{ translate: xy(p.x, p.y) }, { translate: xy(0, 0) }],
      { duration: TEMPO.subida, easing: SUAVE, fill: 'backwards' }
    )]);
  }

  async function virar(carta, mostrarFrente) {
    if (!carta || typeof mostrarFrente !== 'function') return;
    const meia = { duration: TEMPO.virar / 2 };
    const fechar = carta.animate([{ scale: '1 1' }, { scale: '0 1' }],
      { ...meia, easing: 'ease-in', fill: 'forwards' });
    await fechar.finished;
    mostrarFrente(carta);
    const abrir = carta.animate([{ scale: '0 1' }, { scale: '1 1' }],
      { ...meia, easing: 'ease-out' });
    fechar.cancel();
    await abrir.finished;
  }

  global.AnimacaoCartas = { distribuir, flop, turnRiver, virar, TEMPO };
})(window);
