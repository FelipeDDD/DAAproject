# Checkpoint de continuidade — 03/12/2026

## Estado atual

- Forgotten Ruins tem um combate experimental com o Lich Lord em DEV. Perto do Lich, abra **Swamp Editor → Advanced → Start combat test**. O protótipo tem golpes de cajado, projétil espectral, impacto no chão e duas formações de caveiras lançadas pelo botão **Test skull formation**.
- A intro escurece a arena e revela o retrato sombrio com fumaça roxa, brilho ciano e raios ramificados. **Continue** passa do retrato aos cinco cards. **Begin fight** retorna à arena, exibe a fala provisória em alemão e inicia o combate. **Esc** cancela a intro e restaura os controles. O PNG usado pelo jogo está em `tools/lich-preview/lich_lord_intro_sombrio.png`.
- Swamp V3 registra o toque rápido de **E** do Life Steal mesmo se Phaser perdeu a soltura anterior. O respawn verifica o espaço dos pés e o acesso ao caminho, incluindo saves antigos, a prática DEV do Mushroom Boss e o checkpoint das Forgotten Ruins.
- A Big Slime roxa dispara a 147 px/s no tiro normal e 221 px/s na rajada, com aproximação 10% mais rápida. A passagem sul da arena fica fechada até o Mushroom Boss começar a se mover na fuga. O bloqueio vale para o jogador e os mobs.

## Validação e próxima sessão

- Os testes automatizados cobrem avanço e cancelamento da intro, início do combate, formação de caveiras e colisões, Life Steal, checkpoints, Big Slime e abertura da barreira. O teste automatizado no Chrome também percorreu a abertura, os cinco cards e a volta ao combate em 1440×900, 390×844 e 844×390.
- Em casa, fazer o playtest visual da abertura dentro da run, continuar os diálogos cômicos e desenvolver a primeira parte do encontro. Confirmar também a restauração dos espinhos em um Restart Run completo e conferir o brilho das barrinhas de recarga em jogo.
- Crystal Stasis e Purifying Light seguem pendentes.
