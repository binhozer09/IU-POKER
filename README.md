# IU POKER

Projeto de jogo de Texas Hold'em para Android, desenvolvido em Unity.

## Escopo inicial

- Visual original inspirado na referência aprovada: feltro verde, acabamento dourado e interface escura.
- Mesas para **3 a 6 jogadores**.
- Texas Hold'em: blinds, distribuição de duas cartas por jogador, flop, turn, river, ações e showdown.
- Fichas exclusivamente virtuais nesta primeira fase.
- Arquitetura preparada para multiplayer online futuro. Nesta etapa, o jogo é local/offline; ainda não há servidor nem partidas online.
- Nenhum depósito, saque ou aposta com dinheiro real nesta versão.

## Tecnologia

- Unity (versão LTS recomendada; projeto Unity completo será configurado quando o editor/versão-alvo forem definidos).
- C# para regras e lógica do jogo.
- Backend multiplayer será escolhido e implementado em etapa separada, com validação autoritativa no servidor.

## Estrutura

- `Assets/Scripts/Core`: cartas, baralho, avaliação de mãos e estado da mesa.
- `Assets/Scripts/UI`: camada de interface Unity (a implementar).
- `Assets/Scenes`: cenas do jogo (a criar no editor Unity).

## Como começar no Unity

1. Instale Unity Hub e uma versão LTS do Unity com suporte Android Build Support.
2. Crie um projeto **2D (URP não é necessário nesta primeira etapa)** chamado `IUPoker`.
3. Copie a pasta `Assets` deste repositório para a raiz do projeto.
4. Abra o projeto no Unity e aguarde a compilação dos scripts.
5. A cena e os componentes visuais serão montados na próxima etapa.

## Estado atual

Base inicial de regras em C# sendo preparada. Ainda não é um APK e ainda não foi compilada ou testada dentro do Unity Editor.
