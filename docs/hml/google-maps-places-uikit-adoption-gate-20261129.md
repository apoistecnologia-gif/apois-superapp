# APOIS Corridas — gate de adoção do Places UI Kit (29/11/2026)

Status: investigação e homologação, sem ativação. Referência passageiro original c96395de164e78109c0153d33b1276560a506771; otimização ETA b05b740249d1cc6f49451d317d20018a6fa3c6fb. Não autoriza produção, chamadas pagas, novo provedor, alterações de tarifas, criação de corrida ou migração.

## Evidências

- [Documentação Basic Place Autocomplete](https://developers.google.com/maps/documentation/javascript/places-ui-kit/basic-autocomplete): gmp-select entrega Place ID; o campo de busca é limpo na seleção; o ID pode alimentar o componente de detalhes.
- [Migração de Places API para UI Kit](https://developers.google.com/maps/documentation/javascript/adopt-places-ui-kit): Place Details / Place Search expõem ID, coordenadas e viewport; os demais dados não são acessíveis programaticamente. Evento de falha documentado gmp-requesterror. Não extrair conteúdo do DOM interno.
- [Termos específicos Google](https://cloud.google.com/maps-platform/terms/maps-service-terms), consultados 29/11/2026: seção 16.1 autoriza UI Kit junto de mapa não Google; 16.2 limita cache de coordenadas a 30 dias; 16.3 mantém restrições de exportação e de criação de conteúdo; 16.4 exige preservar avisos e atribuição. A seção 15.2 não concede a mesma exceção para Places API.
- Código efetivo do passageiro: scripts/harden-corridas-destination-search-runtime.mjs gera PlacesService com edge google-maps-address; funções de token vazias; contrato DestinationAddress inclui nome, endereço formatado, componentes, tipo e coordenadas. A função versionada supabase/functions/google-maps-address/index.ts usa Legacy e fields address_components,geometry. Estado implantado não confirmado nesta rodada.
- Testes prévios: recuperação original 46311776000; ETA simulado 46312546890; recompilação 46312565726. UI Kit não validado ao vivo: runner privado sem ensurepip e bibliotecas Chromium. Nenhum segredo deve ser colocado em repo público.

## Fronteira proposta (a validar)

1. Pesquisa e detalhes renderizados pelo próprio Google, com atribuição intacta. Nenhum scraping, Place.fetchFields paralelo ou cópia de texto do widget.
2. Separar coordenada de navegação, rótulo digitado explicitamente pelo usuário, proveniência e identificador do local. Não reclassificar dado obtido do Google como dado independente por mera confirmação do usuário.
3. Na fase atual, manter seleção do UI Kit isolada, apenas em memória e sem exportar coordenadas para Valhalla, Supabase, logs, favoritos ou histórico. Não criar corridas a partir do protótipo.
4. Exigir resposta contratual escrita do Google sobre transmissão transitória de coordenadas ao Valhalla/Ferrostar, uso em aplicativo motorista distinto, recálculo e retenção em registros obrigatórios da operação. Não presumir permissão de uso a partir da autorização geral de exibição com mapas terceiros.
5. Identificar origem independente de endereço/coordenação caso a combinação seja inviável: entrada própria do usuário ou GPS, fonte independente licenciada, com validação de cobertura. Não modificar origem de dados silenciosamente.
6. A versão original de pesquisa permanece como referência de lançamento até teste comparativo. O eventual ajuste de sessões Legacy deve ter medição de SKU e teste de ciclo de vida; não pressupor economia sem medir taxa de abandono e requisições por sessão.

## Gates de aprovação

- Teste browser com chave demo, sem cobrança: selecionar local público, confirmar eventos e coordenadas válidas, testar erros e pesquisas repetidas. Testar via ambiente isolado compatível, sem instalar dependências globais no runner.
- Contrato de proveniência para embarque e destino, favoritos, paradas, histórico, comprovantes, LGPD e atribuição; nenhuma alteração de schema até revisão.
- Validação de cobertura Rua Raul Lins (Dom Avelar/Petrolina) e localidades operacionais; coordenada dentro da região não comprova correspondência exata.
- MapLibre/Valhalla com coordenadas independentes autorizadas e simulação de desvio/sem malha; teste separado do UI Kit.
- Teste no aplicativo instalado e regressão de login, busca, cotação, despacho, cancelamento e avaliações. Nenhum deploy nesta fase.

Decisão técnica provisória: manter a busca original e preservar o laboratório. Não habilitar o UI Kit para corridas reais sem os gates acima.
