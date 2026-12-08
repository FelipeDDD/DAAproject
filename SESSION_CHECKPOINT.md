# Checkpoint de continuidade — 08/12/2026

## Encerramento no computador da escola

- **Lich Lord, fase 5.** Depois da fase 4, o Lich descobre o *Safe Mode* e invoca a Giant Spider com energia no cajado, portal e impacto. A aranha dourada se transforma em vermelha aos 40% de HP. O Lich flutua e lança orbes espectrais entre os ataques da aranha. Os atalhos DEV são **TP Lich — Phase 5**, **Test Enraged Spider** e **Restart Phase 5**.
- **Interceptação nas colunas.** A aranha reposiciona para lançar Web adiante por uma linha livre e pode seguir com Jump se houver pouso válido. Funciona nas duas colunas, nos dois sentidos e nas duas formas. As voltas fechadas usam os limites reais da colisão. A detecção começa a 146 px e mantém uma volta já acompanhada até 176 px. A IA recalcula após cada tentativa, com cooldown de 2,5 s. Inverter o sentido pode cancelar a teia em preparação. O `^^` aparece uma vez por combate. No Chrome, as voltas largas com WASD produziram 4–5 teias armadas por teste após a primeira, com HP de Felipe fixo e Slow ativo.
- **Indicadores.** As barras flutuantes de Felipe e da aranha ficam acima das colunas. Os corpos continuam com a ordenação de profundidade do mapa.
- **Death From Above (somente DEV).** Em **Lich Lord DEV → Test giant spider walk → Death From Above**, a aranha vermelha se agacha, sobe para fora da câmera, lança até seis teias com aviso e Slow, acompanha Felipe com uma sombra e trava o pouso antes de cair. O impacto causa 30 HP em 50 px, com tempo extra de esquiva sob Slow. O salto reaproveita os quadros de preparação, voo e aterrissagem, com posição, escala e profundidade animadas no Phaser. A versão vermelha usa recoloração em runtime. Poeira, energia PixelFX e tremor reforçam o impacto. Os arquivos de imagem permanecem como estavam.
- **Validação.** Aprovação visual no playtest da escola. No Chrome, foram verificados acerto e esquiva, as duas colunas, a esquiva após pisar numa teia e a limpeza em morte, restart e **Return to run**. Passaram 90 testes focados, `npm run build` e `git diff --check`. O build manteve o aviso de bundle acima de 500 kB.
- **Próximo passo.** Integrar Death From Above à rotação da fase 5 e testar a convivência com as orbes e a interceptação. As falas “WAIT... WHERE DID THE SPIDER GO?!” e “OH! THERE SHE IS!” estão registradas em `src/swamp/SpiderDeathFromAbove.js` para essa integração.

## Registro anterior — 07/12/2026, encerramento no PC de casa

- **Oclusão nas Forgotten Ruins.** As colunas usam profundidade por posição dos pés. A base da coluna esquerda tem faixas de profundidade para acompanhar a borda oblíqua. O bloco central usa ordenação própria nos testes de Stephen e da aranha. A arte e a geometria do Tiled permanecem como estavam.
- **Colisão e salto da Giant Spider.** O corpo no chão bloqueia Felipe, incluindo parte do abdômen. Durante o voo, Felipe pode passar por baixo. O salto valida o pouso separadamente do voo, pode cruzar o muro baixo e respeita as colunas. Um obstáculo temporário no caminho pode fazê-la retornar ao ponto de partida.
- **Teias e combos.** Web cria uma armadilha de 10 s com aviso de 460 ms e slow de 72% sem acúmulo. Web Barrage trava oito tiros em duas levas adaptativas. A IA pode usar Barrage → Jump, Jump → Bite e Web → Jump → Bite, conforme a posição de Felipe e a rota disponível.
- **IA e mordida.** A aranha dourada tem 140 HP e persegue a 160 px/s, incluindo durante as recargas. A Web viaja a 420 px/s e o Barrage a 600 px/s. A IA antecipa a corrida de Felipe no salto, procura um flanco para morder e usa Jump ou Web quando o flanco está bloqueado. Bite trava a faixa horizontal e a direção do sprite, com 380 ms de preparo e 12 HP de dano. A perseguição filtra viradas com 14 px de deslocamento no sentido oposto e intervalo mínimo de 160 ms.
- **Como testar na escola.** Abra **Lich Lord DEV → Test giant spider walk → Enable spider AI**. Os botões de ataque individual continuam disponíveis. Use **Restart spider walk** para reiniciar e **Return to run** para sair. Os 52 px/s da prévia são independentes da perseguição. Os três spritesheets usados no jogo estão versionados em `src/swamp/dev-art/` desde `95f967b`. A IA e os parâmetros de perseguição ficam em `src/swamp/GiantSpiderAI.js`, e os parâmetros dos ataques em `src/swamp/GiantSpiderAttacks.js`.
- **Validação final.** Passaram 162 testes focados, `npm run build` e `git diff --check`. No Chrome desktop, foram verificados acertos contra movimento previsível, esquiva durante o aviso, aproximação a partir dos quatro lados, borda, contorno das duas colunas e estabilidade da direção. O build emitiu o aviso de tamanho de bundles.

## Pendências registradas em 07/12/2026

- Remover a seta e a faixa que avisam a direção de Bite. Preservar animação, hitbox e timing.
- Reavaliar a dificuldade da aranha dourada, que ainda parece relativamente fácil no playtest. Considerar aumentar os 140 HP atuais e ajustar o balanceamento.
- Avaliar se o Lich deve lançar bolinhas espectrais em paralelo durante a luta contra a aranha.
- Experimentar futuramente a variante vermelha, mais rápida, com salto fora da tela e possíveis novos ataques.
- Integrar a Giant Spider à fase 5 do Lich com a piada do cajado em *Safe Mode*. O combate da aranha ainda é exclusivo de DEV.
- Na fase 4, deixar as caveiras já lançadas completarem o voo antes da fala de encerramento.
- Polir futuramente os avisos visuais dos outros ataques.

## Registro anterior — 07/12/2026, até a fase 4

- **Flying Skulls V2.** 48 caveiras em 12 levas dinâmicas. Cada leva trava as trajetórias ao mostrar o aviso. A fase 4 repete o ciclo com pausa de 1,5 s.
- **Lich, fase 4.** Começa após a saída de Stephen, com diálogos e 23 s de sobrevivência. Até cinco morcegos vivos acompanham as caveiras. O encerramento limpa as ameaças, apresenta a fala final e deixa o gancho para a fase 5. Atalho **TP Lich — Phase 4**.
- **Giant Spider dourada.** A caminhada original de 8 quadros é a preferida e permanece como padrão. A variante Refined fica disponível no seletor DEV. **Lich Lord DEV → Test giant spider walk** abre a arena isolada com **Bite**, **Jump** e **Web**. Os sprites usados pelo jogo estão em `src/swamp/dev-art/`. As fontes, poses e prévias para revisão estão em `assets-drafts/`.
- **Validação.** Passaram 107 testes focados, `npm run build` e `git diff --check`. No Chrome, o teste automatizado confirmou os ataques, o bloqueio pelo pilar, a expiração do Slow e a limpeza em **Return to run** e no reset.

## Registro anterior — 07/12/2026, até a fase 3

- **Intro do Lich.** **Continue (Space)** completa a fala ou avança o card. Após concluir a intro uma vez no navegador, **Skip to fight** reabre a última fala, que ainda precisa ser confirmada. A primeira invocação traz a mini slime funcional.
- **Fase 2.** Aos 90% de HP, os cut-ins automáticos levam à invocação do gato. Ele fica na arena como personagem inofensivo. Depois das reações, dois cut-ins introduzem as ondas de caveiras, que se repetem junto dos ataques normais até os 80%.
- **Fase 3.** Aos 80%, cut-ins e conjuração apresentam Stephen. Ele contorna paredes, pilares e o bloco central com a colisão real da cadeira. Começa com seis placas, perde uma por batida forte ou golpe direto durante reparo e deixa duas trilhas de fogo no chão durante o turbo com duas placas ou menos. As faixas contínuas de Campfire são visuais entre as áreas de dano existentes. Os propulsores usam o Flamethrower da PixelFX nas últimas placas.
- **Fim da fase 3.** O Lich flutua visualmente a 26 px com duas placas ou mais e desce quando resta uma. Continua invulnerável a Felipe durante a luta com Stephen. Com a blindagem zerada, alinhe uma investida para Stephen atropelar o Lich. Após a saída pelo portal, o Lich retoma o combate e pode receber dano.
- **Colisões.** O deslizamento em junções de retângulos preserva o movimento tangencial. O checkpoint inclui ajustes de colisão do Office 3 e o carregamento da configuração de oclusão do Swamp pelo Vite.
- **Retomada.** Use os atalhos **TP Lich — Phase 1/2/3**, **Next Phase (DEV)** e **Skip Scene (DEV)** no painel do Lich. A prática possui HP e recargas próprios e **Return to run** restaura a exploração. A luta depois de Stephen ainda precisa ser expandida. Os próximos parâmetros de balanceamento ficam em `lichCombat.js` e `lichStephen.js`.
- **Validação do checkpoint.** Chrome desktop com intro completa, Skip to fight, gato e caveiras, cenário de Stephen e saída pelo portal. Verificados também TP, Skip Scene, Return to run, End combat test e Restart Run. Passaram 187 testes focados, build e `git diff --check`.

## Registro anterior — 04/12/2026

- **Lich Lord em DEV.** Em uma run nova, use **Teleport to Lich Lord (DEV)** na escolha inicial ou em **Swamp Editor → Advanced**. Perto do Lich, **Start combat test** abre a intro. A prática usa combate e recargas próprios e volta à run sem gravar progresso.
- **Introdução do Lich.** A revelação cinematográfica dura 7,5 s e segue para seis cards ilustrados. Depois dos dois títulos sérios vêm o dragão no tribunal, a ressurreição do cacto, o recorde da parede e o sindicato. O botão **Continue** fica fixo abaixo dos cards. O último card dispara uma descarga ao concluir a segunda fala e revela a greve com zoom, fumaça e crossfade.
- **Save do Swamp.** Guests salvam no navegador. Contas usam Convex por perfil, com recuperação local de alterações pendentes, escolha explícita em conflitos e importação do save antigo da aba. A sincronização agrupa alterações a cada cinco minutos ou após marcos da run. O código do backend está no repositório e precisa estar disponível no deployment usado pelo cliente para sincronizar entre dispositivos.
- **Validação.** Passaram 142 testes focados de intro, combate, Swamp e persistência. A prévia da intro foi conferida no Chrome em 1366×768, 1440×900 e 1920×1080.
- **Próxima sessão.** Fazer o playtest da intro dentro da run e testar recuperação e sincronização entre dois navegadores usando o mesmo deployment Convex. Continuar os próximos cards cômicos e a primeira parte do encontro. Continuam pendentes o playtest do reset dos espinhos após **Restart Run**, Crystal Stasis e Purifying Light.
