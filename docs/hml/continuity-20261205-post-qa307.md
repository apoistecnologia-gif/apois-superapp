# Continuidade HML — checkpoint de 2026-12-05 (pós-QA307)

## Regras de continuidade
- Trabalhar remotamente pelos repositórios GitHub e GitHub Actions, não pelo notebook do usuário. Não solicitar PowerShell, checkout ou build local.
- Consultar HEAD e workflows atuais antes de qualquer alteração. Não reconstruir do zero, não reverter baselines, não resetar/force-push nem substituir branches oficiais.
- Somente HML. Não alterar produção, APOIS Entregas, financeiro, manifesto, ou ampliar permissões. Não gerar APK, publicar deploy ou acionar Codemagic a partir deste checkpoint sem a autorização correspondente.
- Preservar os overlays acumulados, os pins, guards de segurança e as funcionalidades existentes. Manter GPS e overlay do Entregador; bolha nativa do Motorista desativada. Não confundir compilação com homologação física.
- O próximo chat deve ler este arquivo e os HEADs atuais, retomar somente as pendências, e verificar os gates em GitHub Actions.

## Referências confirmadas
- Superapp: `apoistecnologia-gif/apois-superapp`, branch `hml/vps-cartography-apps-20261201`, HEAD antes deste checkpoint `29b92d5d5e769b59ba7cad9f83dd6c65b40f0489`.
- Infra: `apoistecnologia-gif/apois-openshift-hml`, branch `hml/vps-cartography-restore-20261201`, HEAD observado `df79e0dfcb5c00001f9ed9469c394a229d3fbe58`.
- Baseline oficial Motorista QA307: `328172f7a14101300de6adba8159436899c2ddd9`; submódulo Motorista `9fc171050d8b5703540c49d19a8f1e9f5162775f`; laboratório `3a5b96747a233103ac6d352fc802d051e4236ef2`.
- Baseline oficial Cliente: `c96395de164e78109c0153d33b1276560a506771`; submódulo Passageiro `7b047f75a1a919a5336c0df6e0d60b14b02f2618`; transporte Passageiro `81ba01c1fc82f40b7129cd22c4c66c2ab725655b`.
- Fluxo de montagem: `scripts/hml-navigation/prepare-qa307-official-web.mjs`, `scripts/hml-navigation/prepare-qa307-official-shell.mjs`, `scripts/cartography-only/apply-public-auth-touch.mjs`, `qa-visual/hml-public-composition.mjs`. Preservar a ordem dos overlays.

## Evidências verificadas diretamente nos logs
- [Compilação nativa oficial QA307](https://github.com/apoistecnologia-gif/apois-superapp/actions/runs/47477170531): success; `QA307_REAL_PARTNER_HOST_COMPOSED_ONLY_CONFIRMED_PLUGIN_NO_COURIER_OR_MANIFEST_CHANGE`; `DRIVER_NATIVE_BUBBLE_DISABLED_COURIER_OVERLAY_AND_GPS_PRESERVED`; `BUILD SUCCESSFUL`; `QA307_OFFICIAL_NATIVE_COMPILE_ONLY_NO_APK_NO_DEPLOY`. Sem artefato APK.
- [Motorista web e visual](https://github.com/apoistecnologia-gif/apois-superapp/actions/runs/47477460539): 9 cenários públicos e 9 privados sintéticos, zero falhas dos gates, 3 alvos corrigidos públicos e 3 privados alcançáveis, zero falhas de contraste nos alvos monitorados.
- [Passageiro integrado e visual](https://github.com/apoistecnologia-gif/apois-superapp/actions/runs/47477460543): 9 públicos e 9 privados sintéticos, zero falhas dos gates, 15 alvos públicos e 12 privados alcançáveis, zero falhas de contraste nos alvos monitorados.
- Total: 36 cenários Chromium em 320/390/430 px; 33 verificações de alvos corrigidos sem falhas. Sessões privadas sintéticas e tráfego controlado; nenhum teste físico comprovado; não tratar como homologação operacional.

## Pendências observadas, não corrigidas neste checkpoint
1. Passageiro /perfil: texto “Versão web” com contraste 3,01:1 em 320/390/430 px; limite 4,5:1. Identificar fonte exata na montagem oficial e corrigir somente estilo; incluir o texto no gate direcionado e repetir o workflow.
2. Passageiro 320 px: nome do perfil e link Notificações sinalizados como texto recortado. Distinguir elipse intencional de perda de informação; labels E-mail/Senha sinalizados nas três larguras, verificar se são labels visualmente ocultos.
3. Motorista: select de categoria e input de foto de 1 px sinalizados; verificar controles substitutos e acessibilidade antes de alterar. Label da busca de corridas sinalizada em três larguras, verificar se é sr-only.
4. Perfil sintético Motorista bloqueou RPC get_driver_public_profile e GET drivers; não autorizar chamadas reais. Verificar se fixtures read-only adicionais são necessárias para ampliar a cobertura sem inventar contrato.
5. Shell nativo HML elevou minSdk de 24 para 25 somente no workspace descartável por requisito Ferrostar. Não promover alteração para produção sem decisão explícita. Homologação física, geração/assinatura de APK e deploy continuam não comprovados/não autorizados por este checkpoint.

Este arquivo é registro de continuidade, não alteração funcional nem aprovação de release.
