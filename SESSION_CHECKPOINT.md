# Checkpoint de continuidade — 06/12/2026

- **Intro do Lich.** A sequência vai até a entrega da staff e o manual alemão, depois retorna à arena. **Continue (Space)** completa a fala em andamento ou avança o card.
- **Encontro em DEV.** O painel permite entrar diretamente nas fases 1 e 2, causar dano real, avançar pelo limite de HP e pular a cena atual. A primeira invocação traz a mini slime funcional. Aos 70% do HP, duas faixas automáticas levam à segunda invocação. O gato é inofensivo, se limpa durante a fala do Lich e alterna caminhada e poses de descanso na arena.
- **Colisões.** O deslizamento em junções de retângulos preserva o movimento tangencial. O checkpoint inclui ajustes de colisão do Office 3 e o carregamento da configuração de oclusão do Swamp pelo Vite.
- **Retomada.** Usar **TP Lich — Phase 2** para testar o cut-in e o gato. As próximas fases do encontro continuam em aberto.

## Registro anterior — 04/12/2026

- **Lich Lord em DEV.** Em uma run nova, use **Teleport to Lich Lord (DEV)** na escolha inicial ou em **Swamp Editor → Advanced**. Perto do Lich, **Start combat test** abre a intro. A prática usa combate e recargas próprios e volta à run sem gravar progresso.
- **Introdução do Lich.** A revelação cinematográfica dura 7,5 s e segue para seis cards ilustrados. Depois dos dois títulos sérios vêm o dragão no tribunal, a ressurreição do cacto, o recorde da parede e o sindicato. O botão **Continue** fica fixo abaixo dos cards. O último card dispara uma descarga ao concluir a segunda fala e revela a greve com zoom, fumaça e crossfade.
- **Save do Swamp.** Guests salvam no navegador. Contas usam Convex por perfil, com recuperação local de alterações pendentes, escolha explícita em conflitos e importação do save antigo da aba. A sincronização agrupa alterações a cada cinco minutos ou após marcos da run. O código do backend está no repositório e precisa estar disponível no deployment usado pelo cliente para sincronizar entre dispositivos.
- **Validação.** Passaram 142 testes focados de intro, combate, Swamp e persistência. A prévia da intro foi conferida no Chrome em 1366×768, 1440×900 e 1920×1080.
- **Próxima sessão.** Fazer o playtest da intro dentro da run e testar recuperação e sincronização entre dois navegadores usando o mesmo deployment Convex. Continuar os próximos cards cômicos e a primeira parte do encontro. Continuam pendentes o playtest do reset dos espinhos após **Restart Run**, Crystal Stasis e Purifying Light.
