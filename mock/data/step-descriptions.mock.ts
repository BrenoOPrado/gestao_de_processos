/** Instruções de execução por etapa — TechVance / VarejoPro. */
export const STEP_DESCRIPTIONS: Record<string, string> = {
  'step-r24-01':
    'Conduzir reunião com produto para validar escopo do estoque multiloja. Documentar regras de saldo negativo, transferência entre lojas e CD. Registrar decisões no Confluence e obter aceite formal do PO.',
  'step-r24-02':
    'Elaborar ADR com modelo de dados, fluxos de movimentação e contratos de API. Incluir diagrama de sequência PDV ↔ estoque. Revisar impacto em performance e multi-tenant antes de liberar para desenvolvimento.',
  'step-r24-03':
    'Implementar endpoints REST de entrada, saída, ajuste e consulta de saldo por loja. Garantir idempotência nas movimentações. Cobrir com testes unitários e documentar no Swagger interno.',
  'step-r24-03b':
    'Criar suite Cypress para cenários de transferência, inventário e concorrência de saldo. Integrar ao pipeline CI. Manter dados de teste isolados por tenant.',
  'step-r24-04':
    'Conectar módulo PDV aos novos endpoints de estoque. Tratar offline parcial e sincronização em lote. Validar latência máxima de 300ms em homologação.',
  'step-r24-05':
    'Revisar ADR, padrões de resiliência e limites de API com arquitetura. Checklist: observabilidade, rollback e compatibilidade com release 2.3.',
  'step-r24-06':
    'Publicar build em homologação, executar smoke tests e obter aceite QA. Monitorar logs por 24h antes de liberar para produção.',
  'step-sb-01':
    'Realizar kick-off com cliente SuperBom. Levantar CNPJ, IE e regime fiscal das 48 lojas. Preencher planilha padrão de implantação e validar cronograma de go-live.',
  'step-sb-02':
    'Parametrizar CFOP, alíquotas e regras de ST por UF no VarejoPro. Conferir com contador do cliente antes de ativar em homologação.',
  'step-sb-03':
    'Provisionar ambiente dedicado (RDS, ECS, DNS). Configurar backup diário e monitoramento. Entregar credenciais ao cliente via canal seguro.',
  'step-sb-03b':
    'Desenvolver relatório de vendas por loja conforme layout aprovado. Validar totais com amostra de 7 dias do sistema legado.',
  'step-sb-04':
    'Importar 45 mil SKUs via planilha padronizada. Validar categorias, NCM e códigos de barras. Corrigir inconsistências com área comercial do cliente.',
  'step-sb-05':
    'Ministrar treinamento presencial ou remoto para equipe SuperBom (caixa, estoque e gerência). Entregar material e gravar sessão para consulta posterior.',
  'step-sb-06':
    'Executar go-live no horário combinado. Acompanhar primeiras vendas e estoque em D+7. Escalar incidentes via canal P1 se necessário.',
  'step-inc-01':
    'Abrir war room, classificar severidade P1 e notificar clientes afetados por e-mail e status page. Registrar timeline no ticket principal.',
  'step-inc-02':
    'Analisar logs CloudWatch, traces APM e métricas do API Gateway. Identificar correlação com deploy recente e documentar hipóteses.',
  'step-inc-03':
    'Ajustar timeout e limites do API Gateway. Aplicar configuração em staging, validar e promover para produção com janela controlada.',
  'step-inc-03b':
    'Corrigir validação de carrinho B2B que rejeitava pedidos válidos. Incluir teste de regressão e deploy via hotfix branch.',
  'step-inc-04':
    'Executar testes em produção com usuários piloto. Confirmar normalização de latência e taxa de erro. Manter monitoramento reforçado por 48h.',
  'step-inc-05':
    'Conduzir post-mortem blameless. Listar ações preventivas com dono e prazo. Compartilhar resumo com clientes impactados.',
  'step-jad-01':
    'Documentar endpoints Jadlog, autenticação e códigos de rastreio. Alinhar com suporte Jadlog e validar ambiente sandbox.',
  'step-jad-02':
    'Implementar webhooks de atualização de status de entrega. Persistir eventos e atualizar pedido no VarejoPro. Tratar retentativas e duplicidade.',
  'step-jad-03':
    'Homologar fluxo completo no sandbox Jadlog com pedidos de teste. Obter aprovação formal do parceiro antes de produção.',
  'step-jad-04':
    'Testar ponta a ponta: expedição no VarejoPro até rastreio no portal Jadlog. Registrar evidências e bugs no Jira.',
  'step-jad-05':
    'Redigir runbook para suporte N1/N2 com FAQs, códigos de erro e escalação. Publicar na base interna de conhecimento.',
  'step-jad-06':
    'Ativar integração em produção em horário de baixo volume. Monitorar fila de webhooks nas primeiras 72h.',
  'step-aws-01':
    'Levantar inventário de EC2, RDS, ECS e serviços auxiliares via Cost Explorer e Terraform. Consolidar custo mensal por ambiente.',
  'step-aws-02':
    'Propor rightsizing de instâncias subutilizadas e reservas para cargas estáveis. Estimar economia e risco de cada mudança.',
  'step-aws-03':
    'Revisar proposta com arquitetura: impacto em disponibilidade, DR e multi-tenant. Aprovar plano antes de executar mudanças.',
  'step-aws-04':
    'Migrar ou redimensionar instâncias conforme plano aprovado. Executar em janelas de manutenção e validar métricas pós-mudança.',
  'step-aws-05':
    'Configurar dashboard FinOps com alertas de custo anormal. Revisar mensalmente com gestão.',
  'step-lgpd-01':
    'Mapear fluxos de dados pessoais no VarejoPro (clientes, colaboradores, logs). Atualizar diagrama de tratamento e bases legais.',
  'step-lgpd-02':
    'Atualizar ROPA com finalidades, retenção e compartilhamento com operadores. Validar com jurídico interno.',
  'step-lgpd-03':
    'Revisar contratos com AWS, Jadlog e demais operadores. Garantir cláusulas de DPA e subprocessadores.',
  'step-lgpd-04':
    'Executar teste do fluxo de exclusão de dados: solicitação → anonimização → confirmação ao titular. Documentar evidências.',
  'step-lgpd-05':
    'Aplicar treinamento de privacidade para toda equipe. Coletar lista de presença e quiz de compreensão.',
  'step-lgpd-06':
    'Submeter documentação ao DPO externo. Tratar apontamentos e obter sign-off do ciclo 2026-S2.',
  'step-tpl-inc-01':
    'Classificar severidade do incidente e abrir war room. Notificar stakeholders e registrar timeline no ticket principal.',
  'step-tpl-inc-02':
    'Investigar causa raiz com logs e métricas. Documentar hipóteses e propor correção com plano de rollback.',
  'step-tpl-rec-01':
    'Registrar reclamação com dados do cliente e canal de origem. Classificar tipo e prioridade conforme SLA.',
  'step-tpl-rec-02':
    'Contatar cliente, apresentar solução ou compensação acordada e registrar aceite. Encerrar ticket com resumo.',
  'step-fb-01':
    'Levantar tabelas e campos do ERP legado da loja piloto. Documentar mapeamento produto, estoque e categorias no Confluence.',
  'step-fb-02a':
    'Extrair cadastro de produtos, normalizar NCM e códigos de barras. Gerar relatório de inconsistências para revisão comercial.',
  'step-fb-02b':
    'Extrair saldos de estoque por depósito, validar totais com inventário físico parcial e corrigir divergências acima de 2%.',
  'step-fb-03':
    'Importar dados no VarejoPro via API de carga em lote. Executar reconciliação automática e corrigir registros rejeitados.',
  'step-fb-04':
    'Apresentar resultado à equipe SuperBom na loja piloto. Coletar aceite formal e registrar ata de homologação.',
  'step-nfe-01':
    'Levantar regras de emissão em lote, rejeições SEFAZ e layout 2.3. Documentar casos de contingência e obter aceite do produto.',
  'step-nfe-02':
    'Elaborar ADR do serviço de NF-e: filas, retentativas e contratos de API. Revisar impacto em multi-tenant e observabilidade.',
  'step-nfe-03':
    'Implementar endpoints de emissão, consulta e reprocessamento de rejeições. Cobrir com testes e publicar no Swagger interno.',
  'step-nfe-04':
    'Provisionar ambiente de homologação com certificado de teste SEFAZ. Validar conectividade e backups antes da suíte de QA.',
  'step-nfe-05':
    'Executar regressão da emissão em lote com massa fiscal real. Registrar evidências e bugs bloqueantes no Jira.',
  'step-pix-01':
    'Abrir war room, classificar P2 e avisar as 9 redes afetadas. Registrar timeline e impacto estimado em transações.',
  'step-pix-02':
    'Correlacionar timeouts com o adquirente, logs do API Gateway e deploy recente. Documentar a causa mais provável.',
  'step-pix-03':
    'Ajustar timeout e retentativas na autorização PIX. Publicar hotfix com plano de rollback e teste de fumaça.',
  'step-pix-03b':
    'Avaliar se a falha PIX derruba o checkout do PDV. Propor mitigação de degradação e comunicar risco residual.',
  'step-pix-04':
    'Validar transações PIX em produção com lojas piloto. Confirmar normalização da taxa de erro e encerrar o incidente.',
  'step-ata-01':
    'Realizar kick-off com o Atacadão Norte. Levantar CNPJ, IE e regime das 12 lojas. Congelar cronograma de go-live.',
  'step-ata-02':
    'Provisionar ambiente dedicado (RDS, ECS, DNS). Entregar credenciais e monitoramento básico ao cliente.',
  'step-ata-02b':
    'Revisar isolamento de tenant, limites de API e estratégia de backup do ambiente dedicado antes do go-live.',
  'step-ata-03':
    'Implementar relatórios de vendas por loja no layout aprovado. Validar totais com amostra de 7 dias do legado.',
  'step-ata-04':
    'Executar go-live no horário combinado e acompanhar as primeiras vendas. Escalar incidentes P1 se necessário.',
  'step-ata-05':
    'Coletar aceite formal de qualidade com o cliente. Registrar pendências menores e prazo de correção.',
  'step-cw-01':
    'Inventariar métricas CloudWatch, custos e alarmes atuais. Destacar ruído, lacunas e serviços sem dono.',
  'step-cw-02':
    'Revisar limites, SLOs e cardinalidade dos traces. Aprovar o desenho dos novos alertas com arquitetura.',
  'step-cw-03':
    'Instrumentar traces nas APIs críticas de estoque e checkout. Validar amostragem e correlação com logs.',
  'step-cw-04':
    'Testar disparo e silenciamento dos alertas. Garantir que não há falso positivo em horário comercial.',
  'step-cw-05':
    'Redigir runbook FinOps para N1/N2: o que fazer quando o custo ou o erro sair da faixa. Publicar na wiki.',
  'step-tef-01':
    'Documentar fluxos de autorização TEF, códigos de retorno e responsabilidades do adquirente. Alinhar com produto.',
  'step-tef-02':
    'Desenhar o conector TEF, filas e estratégia de fallback offline. Registrar ADR e riscos de certificação.',
  'step-tef-03':
    'Provisionar sandbox TEF, certificados de teste e rede. Entregar acesso ao time de desenvolvimento.',
  'step-tef-04':
    'Implementar spike das APIs de autorização e cancelamento. Medir latência e documentar limitações encontradas.',
  'step-tef-05':
    'Montar plano de testes ponta a ponta do PDV ao autorizador. Incluir casos de timeout, queda de rede e estorno.',
  'step-pdv-01':
    'Abrir war room P1, avisar as 14 lojas e registrar timeline. Manter status page atualizada a cada 30 minutos.',
  'step-pdv-02':
    'Investigar falha de autenticação no serviço de sessão. Isolar causa raiz e impacto em filas de checkout.',
  'step-pdv-03':
    'Aplicar hotfix no serviço de autenticação com rollback documentado. Validar login em homologação antes da produção.',
  'step-pdv-04':
    'Executar mitigação de infraestrutura (scale-out e cache). Preparar rollback de DNS se o hotfix falhar.',
  'step-pdv-05':
    'Validar PDV em loja piloto, confirmar filas zeradas e manter monitoramento reforçado por 24h.',
};
