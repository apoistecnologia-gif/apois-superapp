# BHO1193 — Menu e cartão do perfil do APOIS Motorista

Redesign restrito ao Motorista, na branch `codex/bho1193-driver-menu`, [implementação 6ffffac](https://github.com/apoistecnologia-gif/apois-superapp/commit/6ffffacad21c27c7b0007016b3a362a9bf98af6c). Sem emissão de APK/AAB, mudança de versão, assinatura, deploy ou merge. O aplicativo instalado não recebeu esta mudança.

## Fonte e recuperação

- **Aplicativo funcional:** `br.com.apois.parceiro`, 14052 / 1.0.32. O `versionCode`, o `versionName` e o SHA-256 do APK instalado foram lidos no Android conectado; o SHA-256 coincide com o recibo de entrega: `1122a045b3a18260b4f875330fd2ee40d99886311a42d80892e77003ae354876`. Não foi necessário copiar ou instalar um APK.
- **Origem da emissão:** [executor a4c8625](https://github.com/apoistecnologia-gif/apois-superapp/commit/a4c862558683969fd4c8c03b12b52332043d43ad), filho da [receita 8ff4e84](https://github.com/apoistecnologia-gif/apois-superapp/commit/8ff4e8407ceeeec28cf9f7c97074756189015dc2), [execução 50720218638](https://github.com/apoistecnologia-gif/apois-superapp/actions/runs/50720218638/job/156510476299). O executor oficial usa `scripts/channel-production-private/driver.py` e a composição `.work/partner-motorista`, não uma cópia antiga do app.
- **Base e ponto de recuperação:** [`e46fb83c1b7fdd0e699529a80e4fc12e4e38e8c1`](https://github.com/apoistecnologia-gif/apois-superapp/commit/e46fb83c1b7fdd0e699529a80e4fc12e4e38e8c1), ponta conferida de `hml/superapp-driver-public-build-20261209` antes do redesign. `git merge-base --is-ancestor` confirmou a descendência do executor 14052. Partir desta revisão preserva as correções posteriores das PRs [#116](https://github.com/apoistecnologia-gif/apois-superapp/pull/116), [#117](https://github.com/apoistecnologia-gif/apois-superapp/pull/117) e [#118](https://github.com/apoistecnologia-gif/apois-superapp/pull/118); não se restaurou o código antigo.

## O que mudou

O menu continua sendo o `DriverSideMenu` existente: mantém o diálogo Radix, o botão fechar, o foco, a tabela de rotas e os dois painéis da tela operacional. São quatro itens em Operação, quatro em Conta e aplicativo e três em Segurança e suporte. A foto abre o perfil completo existente. Não há novo destino, seletor de parceiro ou acesso ao Entregas no menu. Nenhum código histórico do Entregas foi apagado.

| Área | Comportamento e fonte |
| --- | --- |
| Identificação | Nome do perfil do próprio motorista; foto canônica da conta e, na ausência dela, foto de perfil existente. Sem foto, exibe ícone neutro. Não usa selfie de documento. Cadastro aprovado depende do estado real, com precedência para bloqueio/suspensão. A nota exige avaliações registradas. |
| Hoje | Contagem exata de `rides` finalizadas pelo motorista, delimitada pelo dia local. Ganhos em centavos **liquidados**, vindos do período de `get_driver_financial_dashboard` para o mesmo motorista (não é a soma de tarifas estimadas). Zero confirmado continua zero; falha ou ausência resulta em **Indisponível** no indicador afetado. |
| Sessão | Usa a situação do motorista e o relógio nativo já existentes. Sem duração disponível, mostra a situação conhecida. Ao ocultar o app, o menu descarta dados pessoais; ao voltar, revalida a conta antes de reexibir foto e indicadores. Não liga ou desliga disponibilidade, GPS ou push. |
| Saída | O menu revalida sessão, presença e corrida. Não desloga se há operação ativa, se está online, se o menu foi fechado durante a verificação ou se os dados necessários não puderam ser confirmados. A desconexão autorizada usa a função local existente. O ícone duplicado do cabeçalho secundário, que a chamava diretamente, foi retirado; a saída continua disponível no menu, inclusive em Ganhos. |
| Corrida recebida | Uma nova oferta, uma corrida ativa ou a avaliação fecha o menu da tela operacional para que a ação existente volte a ficar visível. O botão Voltar nessa tela fecha primeiro o menu e mantém os bloqueios da operação. |

## Comparação visual

A imagem aprovada orientou a faixa vermelha no topo, o logo original, o cartão de perfil com avatar, selo e estrelas, os três grupos de cartões, o resumo em três colunas e a ação inferior. Foram usados `#F51D2A`, `#BB071D`, `#15191D` e `#686F79`. A marca vem do ativo oficial `APOIS_LOGO_DATA_URL`. A foto, o nome e os números da referência **não** fazem parte do código do aplicativo.

Há duas diferenças deliberadas: a ação “Trocar perfil de parceiro” não aparece e os itens têm pelo menos 44 px de área de toque. Em telas menores o conteúdo rola, sem comprimir os textos para caber na mesma altura da imagem. Cabeçalho fixo de 50 px no teste sem recorte do sistema; as margens de segurança Android são adicionais.

Capturas de **interface executada, não maquetes**. Chromium em configuração móvel com o componente, os estilos e a navegação reais; nome, avatar QA, corrida e ganhos abaixo são exclusivamente dados sintéticos. Não são capturas do aplicativo instalado. O arquivo original com a identidade do usuário não foi versionado.

| Largura × altura testada | Acesso ao conteúdo | Capturas |
| --- | --- | --- |
| 360 × 640 | Rolagem interna; zero transbordamento horizontal | [Topo](360x640-topo.png) · [Rodapé](360x640-rodape.png) · [Sem dados](360x640-indisponivel.png) · [Conteúdo inteiro](360x896-inteiro.png) |
| 390 × 844 | Rolagem interna; zero transbordamento horizontal | [Topo](390x844-topo.png) · [Rodapé](390x844-rodape.png) · [Conteúdo inteiro](390x903-inteiro.png) |
| 430 × 932 | Menu inteiro visível, com o botão Sair | [Tela](430x932-topo.png) · [Após gesto de rolagem](430x932-rodape.png) |

As duas capturas “conteúdo inteiro” usam uma janela mais alta, preservando a largura, sem colagem de imagens. [Resultados e hashes das nove capturas](qa.json); SHA-256 do relatório: `0c96c678ff5db1ac5f1296196675ffb7b3f2f801c83d9e67ddbb5aa6c88cb008`.

## Validação executada

| Prova | Resultado e limites |
| --- | --- |
| Interação e layout | **13 grupos aprovados / 8 contextos**, 9 PNGs, 0 exceções e 0 requisições inesperadas. Logo, foto e nota, X e restauração de foco, Escape, 9 links, 2 painéis por callback ou intenção, alerta/repetição, oferta durante o menu, online/offline de serviço, saída em andamento, troca de conta, segundo plano simulado e texto ampliado a 150%. Nos cliques dos 9 links foram usados destinos de teste; o registro e os handlers efetivos foram verificados separadamente. |
| Pontos de entrada reais | Em 360 × 800, cabeçalho secundário `MovviHeader` → link Ganhos → tela real `motorista.ganhos.tsx` → novo menu. Nos dois pontos: abrir e fechar, recusar saída online e em corrida, chamar exatamente uma vez a saída offline confirmada. Teste sem rede: a fronteira de autenticação foi simulada e nenhum pagamento foi feito. |
| Fonte e dados | **9/9** testes de fonte/navegação (incluindo as 9 rotas registradas, controles, retorno e vínculo operacional); **5/5** testes de dados (incluindo virada do ano, microssegundos, ganho de outra conta, zeros e campos ausentes). Metadados e contratos do banco conferidos sem consultar registros de pessoas nem modificar Supabase. |
| Receita efetiva | **9/9** testes de perfil/receita. Os controles de fonte extraídos dos modos `qa` e `issue` passaram sem executar a emissão. Controle de marcadores também passou no JS compilado **do componente**. A verificação do APK completo só acontece numa futura emissão. Uma segunda aplicação da transformação em cópia descartável foi corretamente rejeitada. |
| Regressão | **44/44** de menu, câmera/zoom, foto, navegação e watchdog históricos; **44/44** de câmera, navegação, término antecipado, Pix e chat do canal; **40/40** de escopo/política de push com transporte simulado. **9/9** de GPS com entradas anteriores à respectiva transformação: os três arquivos resultantes coincidiram com a composição usada no teste. Uma tentativa no estágio já transformado foi rejeitada pelo contrato, como esperado. |
| Tipagem e escopo | `tsc --noEmit -p tsconfig.json --pretty false` na árvore completa do módulo: **0 diagnósticos**. Dos 314 arquivos TypeScript preexistentes comparados, 309 ficaram idênticos e apenas os cinco listados abaixo mudaram. |

**Compatibilidade de montagem.** O script fixado em [QA307](https://github.com/apoistecnologia-gif/apois-superapp/blob/328172f7a14101300de6adba8159436899c2ddd9/superapp/partner-shell/build.mjs#L162) ainda exigia o aviso que sugeria trocar de perfil. A receita exclusiva produz um verificador temporário no mesmo diretório, exigindo o aviso de ficar offline e recusando o seletor no Motorista. A transformação do arquivo real passou nos controles de entrada e saída: `b6b42a83b29be2ce210abcc795129960ccabb59b6c826c1d1eaeaa3c1044b41e` → `870654c74594a55f21b64bcb5b703774eaa425ac6ca685b8ac5521353348dcfd` (SHA-256). `node --check` passou. Na comparação linha a linha, saiu uma exigência do Motorista e entraram duas. O arquivo original, as exigências do Entregador e os recursos não pertencentes ao Motorista ficam intactos.

**Não executado:** instalação/abertura do redesign no WebView do APK, uso de conta operacional real, calibração do GPS, FCM real, transação financeira ou corrida real. O Android conectado estava bloqueado e continha o 14052, anterior à mudança; a leitura de versão e hash não substitui homologação de interface, barras nativas ou segundo plano do sistema. O comportamento documentado como offline é estar **fora de serviço**; sem conexão suficiente para comprovar o estado, o menu não força saída. Não foram alteradas as ações de conta e segurança dentro das páginas de Perfil/Configurações.

## Arquivos e reprodução

Em `scripts/channel-production-private/`:

- `driver.py`, `driver-menu93.mjs`: aplicam as mudanças exclusivamente ao módulo em `.work/partner-motorista`, depois de chat e Pix, e conferem fontes e marcadores JS. Os testes de fonte/dados foram ligados à etapa de **QA**, não à emissão.
- `DriverMenu93.tsx`, `driver-menu93-data.ts`, `driver-menu93.css`: apresentação, consultas de leitura, bloqueios do menu e estilos restritos ao diálogo. No módulo composto, os cinco arquivos existentes alterados são `src/components/DriverSideMenu.tsx`, `src/components/MovviHeader.tsx`, `src/routes/motorista.app.tsx`, `src/routes/motorista.ganhos.tsx` e `src/mobile.tsx`. Entraram três arquivos novos em `src/`: `components/DriverMenu93.tsx`, `lib/driver-menu93-data.ts` e `driver-menu93.css`.
- `test_profile.py`, `driver-menu93-data.test.mjs`, `driver-menu93-source.test.mjs`, `driver-menu93.browser.mjs`, `driver-menu93.fixture.tsx`, `driver-menu93-entrypoints.test.mjs`: receita, contratos, navegador e pontos de entrada. A fixture e os testes não são copiados para o app.
- `docs/BHO1193-menu-motorista/`: este relatório, JSON e nove PNGs de teste. Não há alterações no Android, mapas, serviços de localização, notificações, autenticação, financeiro, Passageiro nem Entregas.

Para repetir em **cópia de QA** do módulo final, com as dependências fixadas e TypeScript já instalados (não usar a árvore histórica nem aplicar o overlay pela segunda vez):

```powershell
$scripts = 'scripts/channel-production-private'
# $modulo é um caminho absoluto que termina em .work/partner-motorista.
node "$scripts/driver-menu93-data.test.mjs" $modulo
node "$scripts/driver-menu93-source.test.mjs" $modulo
node "$modulo/node_modules/typescript/bin/tsc" --noEmit -p "$modulo/tsconfig.json" --pretty false
node "$scripts/driver-menu93.browser.mjs" $modulo $novaPastaEvidenciasNoD $pastaPlaywright $chrome
node "$scripts/driver-menu93-entrypoints.test.mjs" $modulo $pastaPlaywright $chrome $pastaTemporariaNoD
node --test scripts/hml-navigation/driver-push-scope.test.mjs scripts/hml-navigation/ride-push-policy.test.mjs scripts/qa/ride-push-edge-offline.test.mjs
```

O ensaio de navegador usa Node 24 e Chrome/Chromium, sem servidor HTTP, perfil de usuário, login ou tráfego externo. No checkout de auditoria com os bytes LF originais, `python -I -B scripts/channel-production-private/test_profile.py driver` valida os contratos e a sintaxe das receitas sem chamar Gradle ou emissão. Não converter os arquivos fixados para CRLF nem relaxar os hashes para executar a prova.
