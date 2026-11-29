# APOIS Corridas — gate de ativação do Motorista (29/11/2026)

## Evidência verificável

- Referência restaurada: 328172f7a14101300de6adba8159436899c2ddd9; fonte Motorista 9fc171050d8b5703540c49d19a8f1e9f5162775f.
- Laboratório fixado: 16359f9bf096d1c277f36a16446353744c34191d.
- Web: run 46313216778, recuperação QA290 sem duplicar login; chamadas originais e flag false.
- Paridade nativa: run 46313480348.
- Host original Android, nove plugins e GPS original: run 46314487977.
- Host original com voz compartilhada: run 46315241454, commit ef6820a3112002e4aff4cf6df4130a364f439fac. Gradle sucesso e teste Java VoiceGeneration aprovado. Seis arquivos protegidos mantidos por SHA-256. Voz, mapa e GPS físicos não testados. Firebase e versão fictícios. Não é artefato distribuível; não houve assemble/bundle, assinatura, deploy, conta real ou chamadas a serviços pagos.

## Bloqueios que compilação não resolve

1. Autoridade de destino. NativeDriverControlClient.kt exige POST /functions/v1/apois-navigation-driver-control com ação target, identidade, evidência independente INDEPENDENT_OSM e validade; não aceita destino Google ou origem desconhecida. O endpoint não aparece na árvore da referência restaurada. Candidato está em labs/apois-navigation/driver-broker/candidate-driver-control-edge.ts, com feature flags, allowlist, verificação Auth/session e RPC apois_nav_lab_driver_target_limited_v21. Estado implantado não foi consultado nesta rodada. Não copiar funções/SQL para produção nem conceder leitura de auth.sessions. O contrato PostgreSQL v21 descartável anterior não prova RLS/dispatch real. Não inventar origem independente.
2. Áudio. ValeNativeHostLifecycle.kt chama installValeLocalDriverControlCandidate com audioAuthorization=null deliberadamente. A presença de SharedGuidanceAudio no DriverVoice não é autorização para emitir orientações. Falta prova exclusiva de cancelamento Web Speech, preferência do motorista e sessão nativa atual. Manter callback nulo enquanto não houver mecanismo revisado; nunca trocar por { true }.
3. Controles. O host gerado escuta confirmedRideIntent exclusivamente para onNativeClosed. O dispatcher MotoristaIntentDispatcher existe no laboratório com verificação e bloqueio de duplicidade de FINISH; não está ligado aos handlers reais. A Activity confirmada não substitui ainda PIN, finalização, avaliação, cancelamento, chat e SOS. Não simular confirmação de backend nem avançar automaticamente fases.
4. Compatibilidade Android. minSdk original 24; biblioteca 25. Alteração para 25 somente na cópia de compilação. Definir política de compatibilidade antes de distribuir, sem tools:overrideLibrary.
5. Cobertura. Pacote Vale de teste, não cobertura nacional, não prova adequação à categoria motos, paradas, agendamento ou demais cidades. Artefato CI 15085461650 expira 26/12/2026. Nenhum canal durável de mapas aprovado.
6. Empacotamento oficial. O ensaio usa módulo real do Motorista como fixture de WebView; não é o shell distribuível completo nem foi construído Entregador. Chaves, Firebase, identidade de assinatura e mecanismos oficiais ficam intocados.

## Ordem de avanço

- Preparar autoridade de destino em ambiente sintético isolado e revisão do contrato de proveniência, sem alterar criador ordinário de corridas, tarifas, despacho ou pagamentos.
- Ensaio de sessão/audio em que autorização nativa é revogável, nunca persistida nem controlada por preferência remota.
- Conectar somente intenções tipadas e verificadas aos handlers existentes; exigir confirmação explícita e reconciliação após falha ambígua. Não alterar PIN, fare ou settlement.
- Verificar fluxos em emulador/telefone com pacote autorizado pelo responsável. Sem gerar APK até autorização explícita.
- Preservar Google original como contingência e manter flags web e nativa false até os gates. Places UI Kit não é substituição direta do contrato de endereço; ver documento HML passageiro.

Decisão provisória: preservar referência Google funcional como opção de lançamento, e navegação Ferrostar como integração HML inativa. Não se declara pronta para produção.

## Atualização de homologação — 29/11/2026

As observações acima registram o estado inicial; esta seção atualiza a evidência sem transformar compilação em aprovação operacional.

| Componente | Evidência CI | Limite |
|---|---|---|
| Finalização compartilhada | 46317711805 — sucesso | Trava em processo, sem provar idempotência de backend em dispositivos distintos. |
| Controle nativo FINISH | 46318253455 — sucesso | Emissão tipada, gesto + confirmação; ainda sem teste físico. |
| Alternativa original API 24 | 46318402672 — sucesso | Compilação do módulo Motorista, sem APK e sem build completo Entregador. |
| Voz exclusiva candidata | 46319292267 — sucesso | Leitura da WebView local, sessão e fase exatas; latência, segundo plano e áudio real não comprovados. |
| Handoff PIN original | 46319805475 — sucesso | Abre formulário original após fechamento reconhecido; não é PIN em Compose. Corrida não inicia sem validação existente. |
| Handoff avaliação original | 46320516915 — execução pendente no momento do registro | Prova terminal separada; não amplia autoridade de rota após conclusão. |

A interface original de avaliação, incluindo comentário e pular, permanece intacta. Não se introduziu um segundo RPC de avaliação. As duas flags de ativação permanecem false; backend do ensaio permanece fixture.invalid. O pacote regional temporário ainda não é um canal de distribuição permanente. A aprovação de destino independente, sincronização em celular, compatibilidade/distribuição e política de lançamento permanecem gates separados. PIN/avaliação diretamente sobre o mapa nativo não estão completos; o handoff interno constitui uma alternativa conservadora, sem necessidade de aplicativo externo quando a navegação interna estiver efetivamente disponível. Nenhum APK/AAB, deploy ou mudança de produção autorizado nesta rodada.
