const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SRC = path.join(process.env.TEMP, 'tg2-final-extract');
const WORK = __dirname;
const OUT_DOCX = path.join(WORK, 'atualizado.docx');

function escapeXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function unescapeXml(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}
const WT = /<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
function paragraphText(pXml) {
  return [...pXml.matchAll(new RegExp(WT, 'g'))].map((m) => unescapeXml(m[2])).join('');
}
function setParagraphText(pXml, newText) {
  const delRe = /<w:del\b[\s\S]*?<\/w:del>|<w:moveFrom\b[\s\S]*?<\/w:moveFrom>/g;
  const segments = [];
  let last = 0;
  let m;
  while ((m = delRe.exec(pXml))) {
    if (m.index > last) segments.push({ visible: true, xml: pXml.slice(last, m.index) });
    segments.push({ visible: false, xml: m[0] });
    last = m.index + m[0].length;
  }
  if (last < pXml.length) segments.push({ visible: true, xml: pXml.slice(last) });

  const visibleXml = segments.filter((s) => s.visible).map((s) => s.xml).join('');
  const visibleRuns = [...visibleXml.matchAll(new RegExp(WT, 'g'))];
  const filledIndex = visibleRuns.findIndex((r) => unescapeXml(r[2]).length > 0);
  let seenFilled = 0;
  let used = false;
  const next = segments.map((seg) => {
    if (!seg.visible) return seg.xml;
    return seg.xml.replace(new RegExp(WT, 'g'), (full, attrs, old) => {
      const current = unescapeXml(old);
      const isFilled = current.length > 0;
      if (isFilled) seenFilled += 1;
      const take = filledIndex < 0 ? !used : isFilled && seenFilled === 1;
      if (take && !used) {
        used = true;
        const needsPreserve = /^\s|\s$/.test(newText) || / {2}/.test(newText);
        let a = attrs || '';
        if (needsPreserve && !/xml:space=/.test(a)) a += ' xml:space="preserve"';
        return `<w:t${a}>${escapeXml(newText)}</w:t>`;
      }
      if (isFilled && used) return `<w:t${attrs || ''}></w:t>`;
      return full;
    });
  });
  return next.join('');
}

const replacements = new Map([
  [
    'A gestão eficiente de pessoas e processos é um dos maiores desafios enfrentados por organizações de diferentes portes e segmentos. Em ambientes onde múltiplos colaboradores atuam simultaneamente em tarefas interdependentes, a ausência de controle sobre a carga de trabalho individual gera consequências diretas: sobrecarga silenciosa de alguns profissionais, ociosidade de outros, decisões de alocação baseadas em percepção subjetiva e dificuldade de rastrear responsabilidades ao longo do tempo.',
    'A gestão eficiente de pessoas e processos é um dos maiores desafios enfrentados por organizações de diferentes portes e segmentos. Em ambientes onde múltiplos colaboradores atuam simultaneamente em tarefas interdependentes, a ausência de controle sobre a carga de trabalho individual gera consequências diretas: sobrecarga silenciosa de alguns profissionais, ociosidade de outros, decisões de alocação baseadas em percepção subjetiva e dificuldade de rastrear responsabilidades ao longo do tempo (SOMMERVILLE, 2011; GALLUP, 2020).',
  ],
  [
    'As ferramentas de gestão de tarefas disponíveis no mercado — como Trello, Asana e Monday — concentram-se na organização visual das atividades, mas raramente oferecem mecanismos objetivos para medir a carga real de trabalho de cada colaborador, categorizar as atividades pelo tipo de demanda que geram ou construir um histórico de competências baseado em desempenho real.',
    'As ferramentas de gestão de tarefas disponíveis no mercado — como Trello, Asana e Monday — concentram-se na organização visual das atividades, mas raramente oferecem mecanismos objetivos para medir a carga real de trabalho de cada colaborador, categorizar as atividades pelo tipo de demanda que geram ou construir um histórico de competências baseado em desempenho real (LAUDON; LAUDON, 2014; CHIAVENATO, 2014).',
  ],
  [
    'Organizações de pequeno e médio porte frequentemente gerenciam equipes por meio de planilhas, aplicativos de mensagens ou ferramentas de gestão visual que não consideram a carga de trabalho individual dos colaboradores. Esse cenário resulta em problemas recorrentes: alguns funcionários acumulam responsabilidades além de sua capacidade, enquanto outros permanecem subutilizados; gestores tomam decisões de alocação sem dados objetivos; tarefas são distribuídas por disponibilidade aparente, não por capacidade real; e não há histórico estruturado de competências para orientar promoções, remanejamentos ou processos seletivos.',
    'Organizações de pequeno e médio porte frequentemente gerenciam equipes por meio de planilhas, aplicativos de mensagens ou ferramentas de gestão visual que não consideram a carga de trabalho individual dos colaboradores. Esse cenário resulta em problemas recorrentes: alguns funcionários acumulam responsabilidades além de sua capacidade, enquanto outros permanecem subutilizados; gestores tomam decisões de alocação sem dados objetivos; tarefas são distribuídas por disponibilidade aparente, não por capacidade real; e não há histórico estruturado de competências para orientar promoções, remanejamentos ou processos seletivos (CHIAVENATO, 2014; GALLUP, 2020).',
  ],
  [
    'Adicionalmente, a maioria das ferramentas existentes trata todas as tarefas da mesma forma, sem distinguir se uma atividade demanda iniciativa própria do profissional (ativa), resposta a uma demanda externa (reativa) ou antecipação de problemas (preventiva). Essa distinção é relevante porque profissionais com perfis diferentes respondem de forma distinta a cada tipo de demanda, e a alocação compatível com o perfil natural aumenta a eficiência e reduz o desgaste.',
    'Adicionalmente, a maioria das ferramentas existentes trata todas as tarefas da mesma forma, sem distinguir se uma atividade demanda iniciativa própria do profissional (ativa), resposta a uma demanda externa (reativa) ou antecipação de problemas (preventiva). Essa distinção é relevante porque profissionais com perfis diferentes respondem de forma distinta a cada tipo de demanda, e a alocação compatível com o perfil natural aumenta a eficiência e reduz o desgaste (COVEY, 2017; SLACK; CHAMBERS; JOHNSTON, 2009).',
  ],
  [
    'A relevância deste trabalho está fundamentada em três dimensões complementares. Do ponto de vista organizacional, a distribuição desequilibrada de tarefas é causa identificada de burnout, rotatividade e queda de produtividade. Uma ferramenta que operacionalize o controle de carga com base em dados representa ganho direto de eficiência e qualidade de vida.',
    'A relevância deste trabalho está fundamentada em três dimensões complementares. Do ponto de vista organizacional, a distribuição desequilibrada de tarefas é causa identificada de burnout, rotatividade e queda de produtividade (WORLD HEALTH ORGANIZATION, 2019; GALLUP, 2020; BRUGGEN, 2015). Uma ferramenta que operacionalize o controle de carga com base em dados representa ganho direto de eficiência e qualidade de vida (BLOOM et al., 2011).',
  ],
  [
    'Do ponto de vista tecnológico, o projeto explora um conjunto de competências centrais do curso de Análise e Desenvolvimento de Sistemas: desenvolvimento mobile com React Native e Expo, API REST com Fastify, modelagem relacional em PostgreSQL, pacote compartilhado de regras de domínio, lógica de negócio com cálculo de carga (capacidade diária, semanal ou mensal), perfil de eficiência e segurança com autenticação JWT, hash de senha e cifragem em repouso.',
    'Do ponto de vista tecnológico, o projeto explora um conjunto de competências centrais do curso de Análise e Desenvolvimento de Sistemas: desenvolvimento mobile com React Native e Expo, API REST com Fastify, modelagem relacional em PostgreSQL, pacote compartilhado de regras de domínio, lógica de negócio com cálculo de carga (capacidade diária, semanal ou mensal), perfil de eficiência e segurança com autenticação JWT, hash de senha e cifragem em repouso (PRESSMAN; MAXIM, 2016; FIELDING, 2000; JONES; BRADLEY; SAKIMURA, 2015).',
  ],
  [
    'Do ponto de vista profissional, o mecanismo de exportação de perfil de eficiência representa um diferencial relevante para o mercado de trabalho. O profissional que utiliza o sistema acumula um histórico comprovado de competências categorizadas, que pode apresentar em processos seletivos e que auxilia novas empresas a alocá-lo de forma adequada desde o primeiro dia de trabalho.',
    'Do ponto de vista profissional, o mecanismo de exportação de perfil de eficiência representa um diferencial relevante para o mercado de trabalho. O profissional que utiliza o sistema acumula um histórico comprovado de competências categorizadas, que pode apresentar em processos seletivos e que auxilia novas empresas a alocá-lo de forma adequada desde o primeiro dia de trabalho, em alinhamento ao direito de portabilidade previsto na Lei Geral de Proteção de Dados Pessoais (BRASIL, 2018; CHIAVENATO, 2014).',
  ],
  [
    'A metodologia adotada é iterativa e incremental, inspirada no Rational Unified Process (RUP). O sistema é composto por módulos com diferentes graus de dependência, o que torna o desenvolvimento incremental a abordagem mais adequada: cada módulo é especificado, implementado, testado e integrado antes da evolução para o próximo.',
    'A metodologia adotada é iterativa e incremental, inspirada no Rational Unified Process (RUP) (KRUCHTEN, 2004). O sistema é composto por módulos com diferentes graus de dependência, o que torna o desenvolvimento incremental a abordagem mais adequada: cada módulo é especificado, implementado, testado e integrado antes da evolução para o próximo (PRESSMAN; MAXIM, 2016). A apresentação deste relatório, as citações no texto e a lista de referências seguem as normas ABNT NBR 14724, NBR 10520 e NBR 6023 (ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS, 2011, 2018, 2023).',
  ],
  [
    'As fases consideradas foram: Concepção, para definição do problema, objetivos e escopo; Elaboração, para definição de requisitos, arquitetura e modelagem; Construção, para implementação das funcionalidades; e Transição/Testes, para validação, ajustes e preparação da entrega.',
    'As fases consideradas foram: Concepção, para definição do problema, objetivos e escopo; Elaboração, para definição de requisitos, arquitetura e modelagem; Construção, para implementação das funcionalidades; e Transição/Testes, para validação, ajustes e preparação da entrega (KRUCHTEN, 2004).',
  ],
  [
    'No contexto de gestão de pessoas e processos, sistemas de informação bem projetados permitem que gestores tomem decisões de alocação com base em dados objetivos, substituindo critérios subjetivos por métricas mensuráveis de carga, desempenho e perfil.',
    'No contexto de gestão de pessoas e processos, sistemas de informação bem projetados permitem que gestores tomem decisões de alocação com base em dados objetivos, substituindo critérios subjetivos por métricas mensuráveis de carga, desempenho e perfil (LAUDON; LAUDON, 2014; CHIAVENATO, 2014).',
  ],
  [
    'No ASCENDRA - SOLUÇÃO DE GESTÃO, os princípios de Engenharia de Software se materializam na organização modular do sistema, na separação entre frontend e backend por serviços, na definição formal de requisitos, na modelagem de dados e na adoção de um ciclo iterativo que permite ajustes contínuos.',
    'No ASCENDRA - SOLUÇÃO DE GESTÃO, os princípios de Engenharia de Software se materializam na organização modular do sistema, na separação entre frontend e backend por serviços, na definição formal de requisitos, na modelagem de dados e na adoção de um ciclo iterativo que permite ajustes contínuos (PRESSMAN; MAXIM, 2016; SOMMERVILLE, 2011).',
  ],
  [
    'A sobrecarga de trabalho é reconhecida como fator de risco para saúde mental, redução de qualidade das entregas e aumento de rotatividade (SOMMERVILLE, 2011). A Organização Mundial da Saúde classifica o burnout como fenômeno ocupacional, com redução da eficácia profissional (WHO, 2019). Evidências empíricas descrevem relação em U invertido entre carga e desempenho: a produtividade sobe até um ponto e cai após a sobrecarga (BRUGGEN, 2015). A Gallup associa carga ingerenciável a risco 2,2 vezes maior de burnout frequente e, entre quem já o experimenta, 63% mais chance de afastamento e 13% menos confiança no próprio desempenho (GALLUP, 2020). Ferramentas de gestão que não consideram a capacidade individual dos colaboradores contribuem para a perpetuação desse cenário, pois atribuem tarefas com base em disponibilidade aparente, não em carga real.',
    'A sobrecarga de trabalho é reconhecida como fator de risco para saúde mental, redução de qualidade das entregas e aumento de rotatividade (SOMMERVILLE, 2011). A World Health Organization classifica o burnout como fenômeno ocupacional, com redução da eficácia profissional (WORLD HEALTH ORGANIZATION, 2019). Evidências empíricas descrevem relação em U invertido entre carga e desempenho: a produtividade sobe até um ponto e cai após a sobrecarga (BRUGGEN, 2015). Gallup (2020) associa carga ingerenciável a risco 2,2 vezes maior de burnout frequente e, entre quem já o experimenta, 63% mais chance de afastamento e 13% menos confiança no próprio desempenho. Ferramentas de gestão que não consideram a capacidade individual dos colaboradores contribuem para a perpetuação desse cenário, pois atribuem tarefas com base em disponibilidade aparente, não em carga real (CHIAVENATO, 2014).',
  ],
  [
    'O ASCENDRA - SOLUÇÃO DE GESTÃO aborda esse problema por meio de um motor de carga que soma o esforço das etapas ativas atribuídas a um colaborador. Quando a organização mede esforço por tempo, esse somatório é ponderado pela urgência do prazo, com horas disponíveis derivadas da capacidade cadastrada e do período (dia, semana ou mês); quando a métrica é “outro” (cliques, atendimentos etc.), entra o número puro, sem urgência. A capacidade de cada pessoa é informada pelo gestor no convite, juntamente com o cargo e o período de medição. Acima de 75% a interface alerta; acima de 95% o processo continua a ser criado e a atribuição fica pendente: o destinatário aceita sem justificativa ou recusa com mensagem obrigatória, e o gestor é notificado. Gestores assumem carga extra sem pedido de aceite. A sobrecarga torna-se visível e tratável antes de se consolidar como rotina.',
    'O ASCENDRA - SOLUÇÃO DE GESTÃO aborda esse problema por meio de um motor de carga que soma o esforço das etapas ativas atribuídas a um colaborador. Quando a organização mede esforço por tempo, esse somatório é ponderado pela urgência do prazo, com horas disponíveis derivadas da capacidade cadastrada e do período (dia, semana ou mês); quando a métrica é “outro” (cliques, atendimentos etc.), entra o número puro, sem urgência. A capacidade de cada pessoa é informada pelo gestor no convite, juntamente com o cargo e o período de medição. Acima de 75% a interface alerta; acima de 95% o processo continua a ser criado e a atribuição fica pendente: o destinatário aceita sem justificativa ou recusa com mensagem obrigatória, e o gestor é notificado. Gestores assumem carga extra sem pedido de aceite. A sobrecarga torna-se visível e tratável antes de se consolidar como rotina, em conformidade com a evidência de que a carga ingerenciável precede a queda de desempenho (BRUGGEN, 2015; GALLUP, 2020).',
  ],
  [
    'A literatura de gestão organizacional diferencia tipos de demanda conforme sua origem e natureza. Tarefas ativas são aquelas iniciadas por decisão própria do profissional, como melhorias de processo ou iniciativas de desenvolvimento. Tarefas reativas surgem em resposta a demandas externas, como atendimento a solicitações ou resolução de incidentes. Tarefas preventivas visam antecipar problemas, como manutenções programadas ou revisões de qualidade.',
    'A literatura de gestão organizacional diferencia tipos de demanda conforme sua origem e natureza. Tarefas ativas correspondem à iniciativa planejada do profissional, em linha com o comportamento proativo descrito por Covey (2017). Tarefas reativas surgem em resposta a demandas externas, como atendimento a solicitações ou resolução de incidentes. Tarefas preventivas visam antecipar problemas, como manutenções programadas ou revisões de qualidade, distinção clássica da administração da produção entre ação reativa e preventiva (SLACK; CHAMBERS; JOHNSTON, 2009).',
  ],
  [
    'Essa distinção é relevante para a gestão porque o desempenho em cada tipo de demanda pode ser acompanhado ao longo do tempo. No ASCENDRA - SOLUÇÃO DE GESTÃO, a categoria pertence ao processo e alimenta o perfil de eficiência; a atribuição continua a cargo do gestor, apoiada pelos indicadores de carga e de desempenho, e não por um algoritmo de alocação automática.',
    'Essa distinção é relevante para a gestão porque o desempenho em cada tipo de demanda pode ser acompanhado ao longo do tempo (CHIAVENATO, 2014). No ASCENDRA - SOLUÇÃO DE GESTÃO, a categoria pertence ao processo e alimenta o perfil de eficiência; a atribuição continua a cargo do gestor, apoiada pelos indicadores de carga e de desempenho, e não por um algoritmo de alocação automática.',
  ],
  [
    'O conceito de perfil profissional refere-se ao conjunto de padrões de desempenho que um indivíduo demonstra ao longo do tempo em diferentes tipos de atividades. No ASCENDRA - SOLUÇÃO DE GESTÃO, o perfil é gerado no servidor com base nas notas derivadas da avaliação do gestor sobre processos concluídos, ponderadas pelo peso das etapas (estimativa) e segmentadas por categoria (ativa, reativa, preventiva). Há mínimo de dez etapas avaliadas para o perfil ser considerado disponível. O colaborador visualiza faixas em texto e cor; o gestor consulta os percentuais da equipe.',
    'O conceito de perfil profissional refere-se ao conjunto de padrões de desempenho que um indivíduo demonstra ao longo do tempo em diferentes tipos de atividades (CHIAVENATO, 2014). No ASCENDRA - SOLUÇÃO DE GESTÃO, o perfil é gerado no servidor com base nas notas derivadas da avaliação do gestor sobre processos concluídos, ponderadas pelo peso das etapas (estimativa) e segmentadas por categoria (ativa, reativa, preventiva). Há mínimo de dez etapas avaliadas para o perfil ser considerado disponível, de modo a reduzir o risco de inferência com amostra insuficiente (PRESSMAN; MAXIM, 2016). O colaborador visualiza faixas em texto e cor; o gestor consulta os percentuais da equipe.',
  ],
  [
    'Esse perfil, ao ser consolidado mensalmente, permite ao gestor identificar os tipos de tarefa para os quais cada colaborador é naturalmente mais eficiente, orientando futuras atribuições. Para o próprio colaborador, o perfil exportável serve como comprovante objetivo de competências, com valor tanto para desenvolvimento pessoal quanto para transições de carreira.',
    'Esse perfil, ao ser consolidado mensalmente, permite ao gestor identificar os tipos de tarefa para os quais cada colaborador é naturalmente mais eficiente, orientando futuras atribuições (CHIAVENATO, 2014). Para o próprio colaborador, o perfil exportável serve como comprovante objetivo de competências, com valor tanto para desenvolvimento pessoal quanto para transições de carreira, e observa o direito à portabilidade de dados pessoais (BRASIL, 2018).',
  ],
  [
    'React Native é um framework de código aberto desenvolvido pela Meta que permite criar aplicações mobile nativas para Android e iOS a partir de uma única base de código em JavaScript/TypeScript. Sua adoção reduz custos de desenvolvimento sem sacrificar a experiência nativa do usuário.',
    'React Native é um framework de código aberto desenvolvido pela Meta que permite criar aplicações mobile nativas para Android e iOS a partir de uma única base de código em JavaScript/TypeScript (REACT NATIVE, 2026). Sua adoção reduz custos de desenvolvimento sem sacrificar a experiência nativa do usuário (PRESSMAN; MAXIM, 2016).',
  ],
  [
    'O Expo é um conjunto de ferramentas e serviços construídos sobre o React Native que simplifica o ciclo de desenvolvimento, fornecendo abstrações para sistema de arquivos, impressão e geração de PDFs, sem a necessidade de configuração nativa complexa. No ASCENDRA - SOLUÇÃO DE GESTÃO, adota-se o Expo SDK 56 como toolchain principal do aplicativo, com Expo Router para navegação e expo-print para o PDF portátil do perfil.',
    'O Expo é um conjunto de ferramentas e serviços construídos sobre o React Native que simplifica o ciclo de desenvolvimento, fornecendo abstrações para sistema de arquivos, impressão e geração de PDFs, sem a necessidade de configuração nativa complexa (EXPO, 2026). No ASCENDRA - SOLUÇÃO DE GESTÃO, adota-se o Expo SDK 56 como toolchain principal do aplicativo, com Expo Router para navegação e expo-print para o PDF portátil do perfil.',
  ],
  [
    'A API do ASCENDRA - SOLUÇÃO DE GESTÃO é um serviço HTTP em Fastify e TypeScript. O Fastify oferece roteamento, validação e um modelo de plugins adequado a APIs REST. A persistência durável é o PostgreSQL: o esquema relacional isola organizações (organization_id) e armazena o domínio em JSONB; um working set em memória, no próprio backend, aplica as mutações e grava o snapshot após cada resposta. Tipos e regras puras — carga com normalização de capacidade por período, consentimento de sobrecarga, feedback, eficiência, datas e permissões — vivem no pacote @ascendra/shared, consumido igualmente pela API e pelo aplicativo, sem duplicação e sem acoplar o mobile ao Fastify ou o servidor ao React Native.',
    'A API do ASCENDRA - SOLUÇÃO DE GESTÃO é um serviço HTTP em Fastify e TypeScript (FASTIFY, 2026; TYPESCRIPT, 2026). O Fastify oferece roteamento, validação e um modelo de plugins adequado a APIs REST (FIELDING, 2000). A persistência durável é o PostgreSQL: o esquema relacional isola organizações (organization_id) e armazena o domínio em JSONB (POSTGRESQL, 2026). Um working set em memória, no próprio backend, aplica as mutações e grava o snapshot após cada resposta. Tipos e regras puras — carga com normalização de capacidade por período, consentimento de sobrecarga, feedback, eficiência, datas e permissões — vivem no pacote @ascendra/shared, consumido igualmente pela API e pelo aplicativo, sem duplicação e sem acoplar o mobile ao Fastify ou o servidor ao React Native, em linha com a separação de domínio proposta por Evans (2004).',
  ],
  [
    'No contexto do ASCENDRA - SOLUÇÃO DE GESTÃO, o PostgreSQL persiste organizações, usuários, processos, etapas, comentários, consentimentos, histórico mensal, feedbacks e notificações. A API é a autoridade: recalcula eficiência, assina registros individuais (HMAC) e recusa gravações conflitantes com HTTP 409 quando o expectedUpdatedAt diverge.',
    'No contexto do ASCENDRA - SOLUÇÃO DE GESTÃO, o PostgreSQL persiste organizações, usuários, processos, etapas, comentários, consentimentos, histórico mensal, feedbacks e notificações (POSTGRESQL, 2026). A API é a autoridade: recalcula eficiência, assina registros individuais (HMAC) e recusa gravações conflitantes com HTTP 409 quando o expectedUpdatedAt diverge (FIELDING et al., 2022; KUNG; ROBINSON, 1981).',
  ],
  [
    'As notificações do ASCENDRA - SOLUÇÃO DE GESTÃO são registros persistidos na API e exibidos no painel do aplicativo, filtrados pelo destinatário. Há tipos para sobrecarga, conclusão, impedimento, exclusão, feedback, avaliação coletiva da gestão, comentário de etapa e conclusão em nome de outro responsável. O conflito de edição simultânea não depende de push externo: o cliente envia o instante conhecido do registro (expectedUpdatedAt); se outra gravação ocorreu, a API responde 409 e o aplicativo solicita recarga. Sem rede, o aplicativo permanece em modo consulta e bloqueia alterações.',
    'As notificações do ASCENDRA - SOLUÇÃO DE GESTÃO são registros persistidos na API e exibidos no painel do aplicativo, filtrados pelo destinatário. Há tipos para sobrecarga, conclusão, impedimento, exclusão, feedback, avaliação coletiva da gestão, comentário de etapa e conclusão em nome de outro responsável. O conflito de edição simultânea não depende de push externo: o cliente envia o instante conhecido do registro (expectedUpdatedAt); se outra gravação ocorreu, a API responde 409 (Conflict) e o aplicativo solicita recarga (FIELDING et al., 2022). Esse mecanismo corresponde ao controle de concorrência otimista, no qual o conflito é detectado na gravação e não por bloqueio prévio (KUNG; ROBINSON, 1981; FOWLER, 2003). Sem rede, o aplicativo permanece em modo consulta e bloqueia alterações.',
  ],
  [
    'A portabilidade de dados profissionais é um conceito emergente no mercado de trabalho, relacionado à capacidade do profissional de apresentar evidências objetivas de suas competências independentemente da empresa em que atuou. No ASCENDRA - SOLUÇÃO DE GESTÃO, essa portabilidade é operacionalizada pela exportação de perfil: o próprio usuário gera um PDF com identidade, período em atividade, faixas de eficiência por categoria (texto e cor, sem percentual) e evolução mensal.',
    'A portabilidade de dados pessoais é direito do titular previsto na Lei nº 13.709/2018, a Lei Geral de Proteção de Dados Pessoais (BRASIL, 2018). No mercado de trabalho, essa portabilidade relaciona-se à capacidade do profissional de apresentar evidências objetivas de suas competências independentemente da empresa em que atuou (CHIAVENATO, 2014). No ASCENDRA - SOLUÇÃO DE GESTÃO, ela é operacionalizada pela exportação de perfil: o próprio usuário gera um PDF com identidade, período em atividade, faixas de eficiência por categoria (texto e cor, sem percentual) e evolução mensal.',
  ],
  [
    'Esse documento não contém avaliações internas do gestor nem informações organizacionais sensíveis, preservando tanto a privacidade da empresa quanto a autonomia do colaborador. Para empresas que recebem novos funcionários com esse perfil, a informação disponível permite alocação mais assertiva desde o início do vínculo, reduzindo o tempo de adaptação e aumentando a probabilidade de sucesso da integração.',
    'Esse documento não contém avaliações internas do gestor nem informações organizacionais sensíveis, preservando tanto a privacidade da empresa quanto a autonomia do colaborador, em observância aos princípios da LGPD (BRASIL, 2018). Para empresas que recebem novos funcionários com esse perfil, a informação disponível permite alocação mais assertiva desde o início do vínculo, reduzindo o tempo de adaptação e aumentando a probabilidade de sucesso da integração (CHIAVENATO, 2014).',
  ],
  [
    'O ciclo de vida adotado é iterativo e incremental, inspirado no RUP. O sistema possui módulos com dependências cruzadas — o perfil depende do histórico de tarefas; o histórico depende das atribuições; as atribuições dependem do motor de cálculo de peso —, o que torna o desenvolvimento incremental a abordagem mais adequada.',
    'O ciclo de vida adotado é iterativo e incremental, inspirado no RUP (KRUCHTEN, 2004). O sistema possui módulos com dependências cruzadas — o perfil depende do histórico de tarefas; o histórico depende das atribuições; as atribuições dependem do motor de cálculo de peso —, o que torna o desenvolvimento incremental a abordagem mais adequada (PRESSMAN; MAXIM, 2016).',
  ],
  [
    'A linguagem principal é TypeScript, adotada no aplicativo, na API e no pacote compartilhado, com tipagem estática e testes de domínio em Vitest. No frontend, a aplicação utiliza React Native com Expo SDK 56, Expo Router, Zustand e React Native Paper; os estilos ficam centralizados em um módulo de configuração, com alvos de toque mínimos de 44 px, temas claro e escuro e contraste ajustado para faixas de alerta. No backend, Fastify, PostgreSQL, JWT, nodemailer (SMTP) e um working set em memória constituem a infraestrutura. Para geração de PDF, utiliza-se expo-print. O controle de versão é realizado com Git. O ambiente local sobe com Docker (PostgreSQL) e o script npm run dev.',
    'A linguagem principal é TypeScript, adotada no aplicativo, na API e no pacote compartilhado, com tipagem estática e testes de domínio em Vitest (TYPESCRIPT, 2026). No frontend, a aplicação utiliza React Native com Expo SDK 56, Expo Router, Zustand e React Native Paper (REACT NATIVE, 2026; EXPO, 2026; ZUSTAND, 2026); os estilos ficam centralizados em um módulo de configuração, com alvos de toque mínimos de 44 px, recomendação das diretrizes de interface da Apple (APPLE, 2024), temas claro e escuro e contraste ajustado para faixas de alerta (NIELSEN, 1993). No backend, Fastify, PostgreSQL, JWT, nodemailer (SMTP) e um working set em memória constituem a infraestrutura (FASTIFY, 2026; POSTGRESQL, 2026; JONES; BRADLEY; SAKIMURA, 2015). Para geração de PDF, utiliza-se expo-print (EXPO, 2026). O controle de versão é realizado com Git (GIT, 2026). O ambiente local sobe com Docker (PostgreSQL) e o script npm run dev (DOCKER, 2026).',
  ],
  [
    'Para elaboração deste trabalho, foram analisados os requisitos das fases de concepção e elaboração, as regras do motor de carga e do feedback, o tipo de métrica (Tempo ou Outro), a capacidade por dia, semana ou mês, o esquema PostgreSQL, os módulos de @ascendra/shared, os fluxos de conflito 409, comentários, convites com cargo e capacidade, o cálculo de eficiência apenas sobre categorias com dados e os critérios de exportação de perfil. A análise buscou identificar aderência aos objetivos, pontos de risco técnico e lacunas entre a especificação inicial e a implementação efetivamente entregue.',
    'Para elaboração deste trabalho, foram analisados os requisitos das fases de concepção e elaboração, as regras do motor de carga e do feedback, o tipo de métrica (Tempo ou Outro), a capacidade por dia, semana ou mês, o esquema PostgreSQL, os módulos de @ascendra/shared, os fluxos de conflito 409, comentários, convites com cargo e capacidade, o cálculo de eficiência apenas sobre categorias com dados e os critérios de exportação de perfil (KRUCHTEN, 2004; PRESSMAN; MAXIM, 2016). A análise buscou identificar aderência aos objetivos, pontos de risco técnico e lacunas entre a especificação inicial e a implementação efetivamente entregue. Citações e referências observam a NBR 10520:2023 e a NBR 6023:2018 (ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS, 2018, 2023).',
  ],
  [
    'A visão de casos de uso identifica as interações principais. O gestor cria e edita processos, distribui etapas, consulta carga, avalia processos concluídos (sem nota pré-selecionada), configura tópicos da avaliação coletiva, convida membros informando cargo, capacidade e período (dia, semana ou mês) e restaura exclusões em sete dias. O colaborador conclui etapas (todos os responsáveis devem concluir), reporta impedimentos, comenta na linha do tempo, responde a sobrecarga ou conclusão em seu nome, consulta o perfil e exporta o PDF. O primeiro gestor cria a organização; demais contas entram por convite, com cargo, capacidade e período definidos pelo gestor.',
    'A visão de casos de uso identifica as interações principais, conforme a técnica de modelagem de requisitos (SOMMERVILLE, 2011; PRESSMAN; MAXIM, 2016). O gestor cria e edita processos, distribui etapas, consulta carga, avalia processos concluídos (sem nota pré-selecionada), configura tópicos da avaliação coletiva, convida membros informando cargo, capacidade e período (dia, semana ou mês) e restaura exclusões em sete dias. O colaborador conclui etapas (todos os responsáveis devem concluir), reporta impedimentos, comenta na linha do tempo, responde a sobrecarga ou conclusão em seu nome, consulta o perfil e exporta o PDF. O primeiro gestor cria a organização; demais contas entram por convite, com cargo, capacidade e período definidos pelo gestor.',
  ],
  [
    'A persistência utiliza PostgreSQL. As tabelas de negócio têm organization_id; o payload de domínio é JSONB. As entidades principais são:',
    'A persistência utiliza PostgreSQL (POSTGRESQL, 2026). As tabelas de negócio têm organization_id; o payload de domínio é JSONB. As entidades principais são:',
  ],
  [
    'A arquitetura do ASCENDRA - SOLUÇÃO DE GESTÃO é em camadas, em monorepo com três pacotes: mobile (Expo), backend (Fastify) e shared (TypeScript puro). O aplicativo não acessa o banco: consome a API REST por um cliente HTTP tipado. A API é a autoridade das regras, persiste no PostgreSQL e mantém o working set em memória. O shared concentra tipos e fórmulas usados pelos dois lados e permanece sem Fastify, sem React Native e sem banco. Páginas públicas (privacidade e convite) ficam na API, fora do prefixo autenticado.',
    'A arquitetura do ASCENDRA - SOLUÇÃO DE GESTÃO é em camadas, em monorepo com três pacotes: mobile (Expo), backend (Fastify) e shared (TypeScript puro), conforme o estilo em camadas descrito por Fowler (2003). O aplicativo não acessa o banco: consome a API REST por um cliente HTTP tipado (FIELDING, 2000). A API é a autoridade das regras, persiste no PostgreSQL e mantém o working set em memória. O shared concentra tipos e fórmulas usados pelos dois lados e permanece sem Fastify, sem React Native e sem banco, isolando o domínio da infraestrutura (EVANS, 2004). Páginas públicas (privacidade e convite) ficam na API, fora do prefixo autenticado.',
  ],
  [
    'O motor de carga é o diferencial central do ASCENDRA - SOLUÇÃO DE GESTÃO. Para cada colaborador, o sistema mantém o somatório do esforço das etapas ativas. Se a organização usa métrica Tempo, o valor é ponderado pela urgência do processo (horas restantes frente às horas disponíveis até o prazo). As horas disponíveis por dia derivam da capacidade cadastrada e do período: dia (1), semana (7) ou mês (30). Se a métrica é Outro, a urgência não se aplica e entra o número puro. A capacidade individual vem do convite, junto com o cargo e o período. Etapas compartilhadas dividem o esforço; etapas sem estimativa não entram na conta.',
    'O motor de carga é o diferencial central do ASCENDRA - SOLUÇÃO DE GESTÃO. Para cada colaborador, o sistema mantém o somatório do esforço das etapas ativas. Se a organização usa métrica Tempo, o valor é ponderado pela urgência do processo (horas restantes frente às horas disponíveis até o prazo). As horas disponíveis por dia derivam da capacidade cadastrada e do período: dia (1), semana (7) ou mês (30). Se a métrica é Outro, a urgência não se aplica e entra o número puro. A capacidade individual vem do convite, junto com o cargo e o período. Etapas compartilhadas dividem o esforço; etapas sem estimativa não entram na conta. O desenho operacionaliza a evidência de que a carga deve ser visível antes de ultrapassar o ponto em que o desempenho cai (BRUGGEN, 2015; GALLUP, 2020).',
  ],
  [
    'Quando a distribuição projeta um colaborador acima de 95%, o processo é gravado e a etapa fica pendente de aceite. O colaborador aceita sem informar motivo ou recusa com justificativa de no mínimo dez caracteres. Se recusar, deixa a etapa e o gestor é avisado. Gestores não passam por esse fluxo. A sobrecarga deixa de ser silenciosa sem impedir a criação do processo nem a operação da equipe.',
    'Quando a distribuição projeta um colaborador acima de 95%, o processo é gravado e a etapa fica pendente de aceite. O colaborador aceita sem informar motivo ou recusa com justificativa de no mínimo dez caracteres. Se recusar, deixa a etapa e o gestor é avisado. Gestores não passam por esse fluxo. A sobrecarga deixa de ser silenciosa sem impedir a criação do processo nem a operação da equipe, coerente com a classificação do burnout como fenômeno ocupacional evitável por gestão da demanda (WORLD HEALTH ORGANIZATION, 2019).',
  ],
  [
    'Todo processo recebe uma categoria: ativa (iniciativa planejada), reativa (resposta a demanda externa) ou preventiva (antecipação). A categoria é informada na criação do processo, não por etapa. Processos reativos ficam dormantes até a ativação.',
    'Todo processo recebe uma categoria: ativa (iniciativa planejada), reativa (resposta a demanda externa) ou preventiva (antecipação) (COVEY, 2017; SLACK; CHAMBERS; JOHNSTON, 2009). A categoria é informada na criação do processo, não por etapa. Processos reativos ficam dormantes até a ativação.',
  ],
  [
    'O sistema detecta edições simultâneas por concorrência otimista. O cliente envia expectedUpdatedAt nas mutações de processo, distribuição e conclusão. Se o valor no servidor for outro, a API responde 409 com mensagem para recarregar. Não há “último grava ganha” nem resolução automática opaca.',
    'O sistema detecta edições simultâneas por concorrência otimista (KUNG; ROBINSON, 1981; FOWLER, 2003). O cliente envia expectedUpdatedAt nas mutações de processo, distribuição e conclusão. Se o valor no servidor for outro, a API responde 409 Conflict com mensagem para recarregar (FIELDING et al., 2022). Não há “último grava ganha” nem resolução automática opaca.',
  ],
  [
    'O documento não contém notas de avaliação do gestor, informações organizacionais internas, detalhes de processos específicos ou qualquer dado que possa comprometer a confidencialidade da empresa. Para empresas que recebem esse perfil de um novo colaborador, a informação disponível permite alocação assertiva desde o início, reduzindo o período de adaptação e aumentando a probabilidade de sucesso da integração.',
    'O documento não contém notas de avaliação do gestor, informações organizacionais internas, detalhes de processos específicos ou qualquer dado que possa comprometer a confidencialidade da empresa (BRASIL, 2018). Para empresas que recebem esse perfil de um novo colaborador, a informação disponível permite alocação assertiva desde o início, reduzindo o período de adaptação e aumentando a probabilidade de sucesso da integração (CHIAVENATO, 2014).',
  ],
  [
    'A autenticação é JWT HMAC-SHA256 emitido pela API; a senha é armazenada com scrypt. O organizationId do token isola o tenant: recurso de outra empresa retorna 404. Rotas exigem Bearer, salvo login, cadastro, convite, reset de senha e prévia de convite. Após cinco logins falhos o e-mail é bloqueado por 15 minutos. AUTH_SECRET e DATA_SECRET, se vazios, são gerados com entropia e guardados no cofre do sistema operacional, fora do repositório. Textos sensíveis usam AES-GCM; registros de eficiência levam HMAC.',
    'A autenticação é JWT HMAC-SHA256 emitido pela API (JONES; BRADLEY; SAKIMURA, 2015); a senha é armazenada com scrypt (PERCIVAL; JOSEFSSON, 2016), em linha com a recomendação de funções de derivação de senha (OWASP, 2023). O organizationId do token isola o tenant: recurso de outra empresa retorna 404. Rotas exigem Bearer, salvo login, cadastro, convite, reset de senha e prévia de convite. Após cinco logins falhos o e-mail é bloqueado por 15 minutos. AUTH_SECRET e DATA_SECRET, se vazios, são gerados com entropia e guardados no cofre do sistema operacional, fora do repositório. Textos sensíveis usam AES-GCM; registros de eficiência levam HMAC. O isolamento por organização e a minimização de dados no PDF observam a LGPD (BRASIL, 2018).',
  ],
  [
    'O projeto partiu da constatação de que as ferramentas existentes organizam tarefas sem considerar a capacidade real dos colaboradores, sem distinguir tipos de demanda e sem gerar evidências objetivas de competência. O ASCENDRA - SOLUÇÃO DE GESTÃO aborda essas lacunas de forma integrada: o motor de carga normaliza capacidade por dia, semana ou mês e torna a sobrecarga visível e negociável, sem impedir a criação do processo; a categorização e o perfil derivado da avaliação — calculado só sobre categorias com dados — orientam a gestão; o histórico mensal cria série de desempenho; e a exportação de perfil pelo próprio usuário viabiliza portabilidade de competências.',
    'O projeto partiu da constatação de que as ferramentas existentes organizam tarefas sem considerar a capacidade real dos colaboradores, sem distinguir tipos de demanda e sem gerar evidências objetivas de competência (SOMMERVILLE, 2011; CHIAVENATO, 2014). O ASCENDRA - SOLUÇÃO DE GESTÃO aborda essas lacunas de forma integrada: o motor de carga normaliza capacidade por dia, semana ou mês e torna a sobrecarga visível e negociável, sem impedir a criação do processo (BRUGGEN, 2015; GALLUP, 2020); a categorização e o perfil derivado da avaliação — calculado só sobre categorias com dados — orientam a gestão (SLACK; CHAMBERS; JOHNSTON, 2009); o histórico mensal cria série de desempenho; e a exportação de perfil pelo próprio usuário viabiliza portabilidade de competências (BRASIL, 2018).',
  ],
  [
    'A solução demonstra aderência ao objetivo geral e aos objetivos específicos, após o ajuste da especificação inicial ao que foi efetivamente construído (API própria, PostgreSQL, aceite de sobrecarga, capacidade por período e avaliação por processo). A arquitetura em camadas — React Native, Expo, Fastify, PostgreSQL e @ascendra/shared — mostrou-se adequada ao porte do projeto e à publicação futura em loja, sem dependência de BaaS proprietário.',
    'A solução demonstra aderência ao objetivo geral e aos objetivos específicos, após o ajuste da especificação inicial ao que foi efetivamente construído (API própria, PostgreSQL, aceite de sobrecarga, capacidade por período e avaliação por processo). A arquitetura em camadas — React Native, Expo, Fastify, PostgreSQL e @ascendra/shared — mostrou-se adequada ao porte do projeto e à publicação futura em loja, sem dependência de BaaS proprietário (FOWLER, 2003; FIELDING, 2000; EVANS, 2004).',
  ],
  [
    'Do ponto de vista acadêmico, o projeto integra conhecimentos de Engenharia de Software, desenvolvimento mobile, API REST, banco de dados relacional, domínio compartilhado, segurança e experiência do usuário, demonstrando a aplicação prática das competências do curso de Análise e Desenvolvimento de Sistemas.',
    'Do ponto de vista acadêmico, o projeto integra conhecimentos de Engenharia de Software, desenvolvimento mobile, API REST, banco de dados relacional, domínio compartilhado, segurança e experiência do usuário (PRESSMAN; MAXIM, 2016; SOMMERVILLE, 2011), demonstrando a aplicação prática das competências do curso de Análise e Desenvolvimento de Sistemas.',
  ],
  [
    'UX/UI – User Experience / User Interface',
    'UX/UI – User Experience / User Interface',
  ],
  [
    'O presente Trabalho de Graduação apresenta o desenvolvimento do ASCENDRA - SOLUÇÃO DE GESTÃO, uma aplicação mobile que aborda esse problema de forma integrada. O diferencial central do sistema está no controle de sobrecarga funcional: a carga é calculada em tempo real a partir das etapas ativas; quando a métrica da organização é por tempo, o valor é ponderado pela urgência do prazo; quando é “outro”, entra o número puro. A capacidade e o cargo de cada pessoa são informados pelo gestor no convite, com período de medição por dia, semana ou mês, normalizado no motor de carga. O processo é criado mesmo quando a atribuição projeta sobrecarga; somente a etapa permanece pendente de confirmação. Acima de 95% da capacidade de um colaborador, a nova atribuição exige aceite ou recusa: a justificativa é obrigatória apenas na recusa. Processos com aceite pendente são destacados na lista. Esse controle é combinado à categorização de processos, à geração de perfil de eficiência a partir da avaliação do gestor — a eficiência global considera somente categorias com dados —, ao histórico mensal e à exportação de perfil pelo próprio usuário, criando um ciclo de gestão orientado tanto à produtividade organizacional quanto ao bem-estar do colaborador.',
    'O presente Trabalho de Graduação apresenta o desenvolvimento do ASCENDRA - SOLUÇÃO DE GESTÃO, uma aplicação mobile que aborda esse problema de forma integrada. O diferencial central do sistema está no controle de sobrecarga funcional: a carga é calculada em tempo real a partir das etapas ativas; quando a métrica da organização é por tempo, o valor é ponderado pela urgência do prazo; quando é “outro”, entra o número puro. A capacidade e o cargo de cada pessoa são informados pelo gestor no convite, com período de medição por dia, semana ou mês, normalizado no motor de carga. O processo é criado mesmo quando a atribuição projeta sobrecarga; somente a etapa permanece pendente de confirmação. Acima de 95% da capacidade de um colaborador, a nova atribuição exige aceite ou recusa: a justificativa é obrigatória apenas na recusa. Processos com aceite pendente são destacados na lista. Esse controle é combinado à categorização de processos, à geração de perfil de eficiência a partir da avaliação do gestor — a eficiência global considera somente categorias com dados —, ao histórico mensal e à exportação de perfil pelo próprio usuário, criando um ciclo de gestão orientado tanto à produtividade organizacional quanto ao bem-estar do colaborador (BRUGGEN, 2015; GALLUP, 2020; CHIAVENATO, 2014; BRASIL, 2018).',
  ],
  [
    'A questão norteadora deste trabalho é: como um sistema mobile pode integrar controle de sobrecarga, categorização de tarefas, geração de perfil de eficiência e avaliação periódica, de modo a promover distribuição justa de trabalho, bem-estar dos colaboradores e gestão baseada em dados objetivos?',
    'A questão norteadora deste trabalho é: como um sistema mobile pode integrar controle de sobrecarga, categorização de tarefas, geração de perfil de eficiência e avaliação periódica, de modo a promover distribuição justa de trabalho, bem-estar dos colaboradores e gestão baseada em dados objetivos (CHIAVENATO, 2014; GALLUP, 2020; LAUDON; LAUDON, 2014)?',
  ],
  [
    'Documentar o desenvolvimento conforme estrutura do Trabalho de Graduação e normas técnicas aplicáveis.',
    'Documentar o desenvolvimento conforme estrutura do Trabalho de Graduação e normas técnicas aplicáveis (ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS, 2011, 2018, 2023).',
  ],
  [
    'Este documento está organizado em sete capítulos. O primeiro apresenta a introdução, o problema, os objetivos, a justificativa e a metodologia. O segundo reúne a fundamentação teórica. O terceiro detalha a metodologia e o planejamento. O quarto apresenta a análise, os requisitos e a modelagem. O quinto descreve o desenvolvimento do sistema. O sexto discute resultados, riscos, benefícios e melhorias. O sétimo apresenta as considerações finais, seguido pelas referências e apêndices.',
    'Este documento está organizado em sete capítulos, conforme a estrutura recomendada para trabalhos acadêmicos (ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS, 2011). O primeiro apresenta a introdução, o problema, os objetivos, a justificativa e a metodologia. O segundo reúne a fundamentação teórica. O terceiro detalha a metodologia e o planejamento. O quarto apresenta a análise, os requisitos e a modelagem. O quinto descreve o desenvolvimento do sistema. O sexto discute resultados, riscos, benefícios e melhorias. O sétimo apresenta as considerações finais, seguido pelas referências e apêndices (ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS, 2018, 2023).',
  ],
  [
    'O perfil de eficiência é calculado somente após o colaborador ter concluído no mínimo 10 tarefas, garantindo relevância estatística.',
    'O perfil de eficiência é calculado somente após o colaborador ter concluído no mínimo 10 tarefas, garantindo relevância estatística da amostra (PRESSMAN; MAXIM, 2016).',
  ],
  [
    'O módulo de gestão permite criar, editar e excluir processos (restauração em sete dias). A categoria (ativa, reativa ou preventiva) é do processo; reativos nascem como modelo dormante e são ativados sob demanda, com descrição da ocorrência. Etapas formam um grafo (dependsOn), com numeração visual de paralelismo. Na tela do processo, cada etapa expande a linha do tempo de comentários e, se concluída, exibe data e hora da conclusão. A lista do gestor separa em andamento, aguardando ativação, histórico e excluídos recentes, destaca processos com aceite pendente e atualiza automaticamente após a criação de um novo processo.',
    'O módulo de gestão permite criar, editar e excluir processos (restauração em sete dias). A categoria (ativa, reativa ou preventiva) é do processo, em linha com a distinção entre iniciativa, reação e prevenção (COVEY, 2017; SLACK; CHAMBERS; JOHNSTON, 2009); reativos nascem como modelo dormante e são ativados sob demanda, com descrição da ocorrência. Etapas formam um grafo (dependsOn), com numeração visual de paralelismo. Na tela do processo, cada etapa expande a linha do tempo de comentários e, se concluída, exibe data e hora da conclusão. A lista do gestor separa em andamento, aguardando ativação, histórico e excluídos recentes, destaca processos com aceite pendente e atualiza automaticamente após a criação de um novo processo.',
  ],
  [
    'Ao concluir, cada responsável informa a quantidade realizada na unidade da organização. A etapa só fica concluída quando todos os assignees registram conclusão; a interface exibe data e hora dessa conclusão. O gestor pode concluir em nome de alguém, sujeito a concordância. A eficiência não usa a razão estimativa/real como nota: o gestor avalia o processo (0 a 10), sem nota pré-selecionada, e marca causa por etapa; o servidor deriva notas, assina os registros e atualiza o perfil e o histórico mensal. A eficiência global média ignora categorias sem avaliação.',
    'Ao concluir, cada responsável informa a quantidade realizada na unidade da organização. A etapa só fica concluída quando todos os assignees registram conclusão; a interface exibe data e hora dessa conclusão. O gestor pode concluir em nome de alguém, sujeito a concordância. A eficiência não usa a razão estimativa/real como nota: o gestor avalia o processo (0 a 10), sem nota pré-selecionada, e marca causa por etapa, conforme a avaliação de desempenho baseada em evidências (CHIAVENATO, 2014); o servidor deriva notas, assina os registros e atualiza o perfil e o histórico mensal. A eficiência global média ignora categorias sem avaliação, reduzindo inferência sobre categorias sem amostra (PRESSMAN; MAXIM, 2016).',
  ],
  [
    'Comentários internos e justificativas ficam cifrados em repouso (AES-256-GCM). O colaborador vê o histórico derivado das próprias etapas, sem a nota bruta global na notificação. O PDF não inclui avaliações internas. O gestor acompanha percentuais da equipe no dashboard e em Equipe.',
    'Comentários internos e justificativas ficam cifrados em repouso (AES-256-GCM), em observância à proteção de dados pessoais (BRASIL, 2018; OWASP, 2023). O colaborador vê o histórico derivado das próprias etapas, sem a nota bruta global na notificação. O PDF não inclui avaliações internas. O gestor acompanha percentuais da equipe no dashboard e em Equipe (CHIAVENATO, 2014).',
  ],
  [
    'A exportação é acessível pelo próprio usuário, no perfil. O PDF contém símbolo do ASCENDRA - SOLUÇÃO DE GESTÃO, nome, cargo, período em atividade, faixas de eficiência (geral, ativa, reativa, preventiva) em texto e cor — sem percentual — e evolução mensal. Não há notas internas do gestor nem dados de outros colaboradores.',
    'A exportação é acessível pelo próprio usuário, no perfil, em alinhamento ao direito de portabilidade (BRASIL, 2018). O PDF contém símbolo do ASCENDRA - SOLUÇÃO DE GESTÃO, nome, cargo, período em atividade, faixas de eficiência (geral, ativa, reativa, preventiva) em texto e cor — sem percentual — e evolução mensal. Não há notas internas do gestor nem dados de outros colaboradores.',
  ],
  [
    'Controle de sobrecarga com capacidade por dia, semana ou mês, alerta e aceite acima de 95%, sem bloquear a criação do processo — diferencial central do sistema.',
    'Controle de sobrecarga com capacidade por dia, semana ou mês, alerta e aceite acima de 95%, sem bloquear a criação do processo — diferencial central do sistema (BRUGGEN, 2015; GALLUP, 2020).',
  ],
  [
    'Categorização de processos em ativos, reativos e preventivos, com eficiência segmentada por categoria.',
    'Categorização de processos em ativos, reativos e preventivos, com eficiência segmentada por categoria (COVEY, 2017; SLACK; CHAMBERS; JOHNSTON, 2009).',
  ],
  [
    'Perfil de eficiência recalculado no servidor após no mínimo 10 etapas avaliadas.',
    'Perfil de eficiência recalculado no servidor após no mínimo 10 etapas avaliadas (CHIAVENATO, 2014; PRESSMAN; MAXIM, 2016).',
  ],
  [
    'Conflito otimista (HTTP 409) e painel de notificações por destinatário.',
    'Conflito otimista (HTTP 409) e painel de notificações por destinatário (KUNG; ROBINSON, 1981; FIELDING et al., 2022).',
  ],
  [
    'Histórico mensal imutável de atribuições e desempenho por colaborador.',
    'Histórico mensal imutável de atribuições e desempenho por colaborador (FOWLER, 2003; CHIAVENATO, 2014).',
  ],
  [
    'Avaliação de processo (0–10) com causa por etapa e avaliação coletiva anônima da gestão.',
    'Avaliação de processo (0–10) com causa por etapa e avaliação coletiva anônima da gestão (CHIAVENATO, 2014).',
  ],
  [
    'Exportação de perfil de eficiência pelo próprio usuário, com portabilidade para outros contextos de trabalho.',
    'Exportação de perfil de eficiência pelo próprio usuário, com portabilidade para outros contextos de trabalho (BRASIL, 2018).',
  ],
  [
    'Torna a sobrecarga visível e negociável antes de se tornar rotina, diferentemente de ferramentas que apenas registram o excesso.',
    'Torna a sobrecarga visível e negociável antes de se tornar rotina, diferentemente de ferramentas que apenas registram o excesso (GALLUP, 2020; WORLD HEALTH ORGANIZATION, 2019).',
  ],
  [
    'Comunicar que o perfil é ferramenta de desenvolvimento, não punição.',
    'Comunicar que o perfil é ferramenta de desenvolvimento, não punição (CHIAVENATO, 2014).',
  ],
  [
    'O perfil exportado mostra apenas eficiência; sem notas ou críticas internas.',
    'O perfil exportado mostra apenas eficiência; sem notas ou críticas internas (BRASIL, 2018).',
  ],
  [
    'Distribuição justa e objetiva de carga de trabalho, eliminando sobrecarga silenciosa e ociosidade.',
    'Distribuição justa e objetiva de carga de trabalho, eliminando sobrecarga silenciosa e ociosidade (GALLUP, 2020; BRUGGEN, 2015).',
  ],
  [
    'Decisões de alocação baseadas em dados de perfil e eficiência real, não em percepção subjetiva.',
    'Decisões de alocação baseadas em dados de perfil e eficiência real, não em percepção subjetiva (LAUDON; LAUDON, 2014; CHIAVENATO, 2014; BLOOM et al., 2012).',
  ],
  [
    'Rastreabilidade completa de atribuições com histórico mensal auditável.',
    'Rastreabilidade completa de atribuições com histórico mensal auditável (FOWLER, 2003).',
  ],
  [
    'Visibilidade imediata de conflitos de edição antes que causem inconsistências.',
    'Visibilidade imediata de conflitos de edição antes que causem inconsistências (KUNG; ROBINSON, 1981; FIELDING et al., 2022).',
  ],
  [
    'Onboarding acelerado de novos colaboradores: o perfil exportável permite alocação assertiva desde o primeiro dia.',
    'Onboarding acelerado de novos colaboradores: o perfil exportável permite alocação assertiva desde o primeiro dia (CHIAVENATO, 2014; BRASIL, 2018).',
  ],
  [
    'Retenção de talentos: colaboradores alocados em tarefas compatíveis com seu perfil natural têm maior satisfação e menor desgaste.',
    'Retenção de talentos: colaboradores alocados em tarefas compatíveis com seu perfil natural têm maior satisfação e menor desgaste (CHIAVENATO, 2014; GALLUP, 2020).',
  ],
  [
    'Gestão de riscos humanos: identifica precocemente tendências de sobrecarga ou queda de desempenho antes de se tornarem problemas críticos.',
    'Gestão de riscos humanos: identifica precocemente tendências de sobrecarga ou queda de desempenho antes de se tornarem problemas críticos (WORLD HEALTH ORGANIZATION, 2019; BRUGGEN, 2015).',
  ],
  [
    'Base objetiva para decisões de promoção, remanejamento e desenvolvimento profissional.',
    'Base objetiva para decisões de promoção, remanejamento e desenvolvimento profissional (CHIAVENATO, 2014; BLOOM et al., 2011).',
  ],
  [
    'Reconhecimento objetivo baseado em dados de desempenho real, não em percepção subjetiva do gestor.',
    'Reconhecimento objetivo baseado em dados de desempenho real, não em percepção subjetiva do gestor (CHIAVENATO, 2014).',
  ],
  [
    'Proteção contra sobrecarga silenciosa: acima de 95% o colaborador aceita sem justificativa ou recusa com registro do motivo.',
    'Proteção contra sobrecarga silenciosa: acima de 95% o colaborador aceita sem justificativa ou recusa com registro do motivo (GALLUP, 2020; WORLD HEALTH ORGANIZATION, 2019).',
  ],
  [
    'Portabilidade de carreira: perfil exportável com eficiência comprovada por categoria funciona como diferencial em processos seletivos.',
    'Portabilidade de carreira: perfil exportável com eficiência comprovada por categoria funciona como diferencial em processos seletivos (BRASIL, 2018).',
  ],
  [
    'Desenvolvimento direcionado: clareza sobre pontos fortes e oportunidades de melhoria com base em métricas concretas.',
    'Desenvolvimento direcionado: clareza sobre pontos fortes e oportunidades de melhoria com base em métricas concretas (CHIAVENATO, 2014).',
  ],
  [
    'Este Trabalho de Graduação apresentou o desenvolvimento do ASCENDRA - SOLUÇÃO DE GESTÃO, uma aplicação mobile voltada à gestão organizacional com foco na prevenção de sobrecarga funcional e no desenvolvimento de perfil profissional baseado em dados.',
    'Este Trabalho de Graduação apresentou o desenvolvimento do ASCENDRA - SOLUÇÃO DE GESTÃO, uma aplicação mobile voltada à gestão organizacional com foco na prevenção de sobrecarga funcional e no desenvolvimento de perfil profissional baseado em dados (SOMMERVILLE, 2011; CHIAVENATO, 2014; GALLUP, 2020).',
  ],
]);

const extraAbbreviations = [
  'ABNT – Associação Brasileira de Normas Técnicas',
  'HMAC – Hash-based Message Authentication Code',
  'HTTP – Hypertext Transfer Protocol',
  'OMS – Organização Mundial da Saúde',
  'RFC – Request for Comments',
];

const references = [
  'APPLE. Human Interface Guidelines. Cupertino: Apple, 2024. Disponível em: https://developer.apple.com/design/human-interface-guidelines/. Acesso em: 6 nov. 2026.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. ABNT NBR 10520: informação e documentação – citações em documentos. Rio de Janeiro: ABNT, 2023.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. ABNT NBR 14724: informação e documentação – trabalhos acadêmicos – apresentação. Rio de Janeiro: ABNT, 2011.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. ABNT NBR 6023: informação e documentação – referências – elaboração. Rio de Janeiro: ABNT, 2018.',
  'BLOOM, N. et al. Does management matter? Evidence from India. The Quarterly Journal of Economics, Oxford, v. 126, n. 1, p. 1-51, 2011.',
  'BLOOM, N. et al. Management practices across firms and countries. Academy of Management Perspectives, Briarcliff Manor, v. 26, n. 1, p. 12-33, 2012.',
  'BRASIL. Lei nº 13.709, de 14 de agosto de 2018. Lei Geral de Proteção de Dados Pessoais (LGPD). Diário Oficial da União: seção 1, Brasília, DF, 15 ago. 2018.',
  'BRUGGEN, A. An empirical investigation of the relationship between workload and performance. Management Decision, Bingley, v. 53, n. 10, p. 2377-2389, 2015.',
  'CHIAVENATO, I. Gestão de pessoas: o novo papel dos recursos humanos nas organizações. 4. ed. Barueri: Manole, 2014.',
  'COVEY, S. R. Os 7 hábitos das pessoas altamente eficazes. 48. ed. Rio de Janeiro: BestSeller, 2017.',
  'DOCKER. Docker documentation. [S. l.]: Docker, 2026. Disponível em: https://docs.docker.com/. Acesso em: 6 nov. 2026.',
  'EVANS, E. Domain-driven design: tackling complexity in the heart of software. Boston: Addison-Wesley, 2004.',
  'EXPO. Expo documentation (SDK 56). [S. l.]: Expo, 2026. Disponível em: https://docs.expo.dev/versions/v56.0.0/. Acesso em: 6 nov. 2026.',
  'FASTIFY. Fastify documentation. [S. l.]: Fastify, 2026. Disponível em: https://fastify.dev/docs/latest/. Acesso em: 6 nov. 2026.',
  'FIELDING, R. T. Architectural styles and the design of network-based software architectures. 2000. Thesis (Ph.D.) – University of California, Irvine, 2000.',
  'FIELDING, R. T. et al. HTTP semantics. RFC 9110. [S. l.]: IETF, 2022. Disponível em: https://www.rfc-editor.org/rfc/rfc9110. Acesso em: 6 nov. 2026.',
  'FOWLER, M. Patterns of enterprise application architecture. Boston: Addison-Wesley, 2003.',
  'GALLUP. Employee burnout: causes and cures. Washington, DC: Gallup, 2020. Disponível em: https://www.gallup.com/workplace/288539/employee-burnout-biggest-myth.aspx. Acesso em: 6 nov. 2026.',
  'GIT. Git documentation. [S. l.]: Software Freedom Conservancy, 2026. Disponível em: https://git-scm.com/doc. Acesso em: 6 nov. 2026.',
  'JONES, M.; BRADLEY, J.; SAKIMURA, N. JSON Web Token (JWT). RFC 7519. [S. l.]: IETF, 2015. Disponível em: https://www.rfc-editor.org/rfc/rfc7519. Acesso em: 6 nov. 2026.',
  'KRUCHTEN, P. The rational unified process: an introduction. 3. ed. Boston: Addison-Wesley, 2004.',
  'KUNG, H. T.; ROBINSON, J. T. On optimistic methods for concurrency control. ACM Transactions on Database Systems, New York, v. 6, n. 2, p. 213-226, 1981.',
  'LAUDON, K. C.; LAUDON, J. P. Sistemas de informação gerenciais. 11. ed. São Paulo: Pearson Prentice Hall, 2014.',
  'NIELSEN, J. Usability engineering. Boston: Academic Press, 1993.',
  'OWASP. Password storage cheat sheet. [S. l.]: OWASP, 2023. Disponível em: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html. Acesso em: 6 nov. 2026.',
  'PERCIVAL, C.; JOSEFSSON, S. The scrypt password-based key derivation function. RFC 7914. [S. l.]: IETF, 2016. Disponível em: https://www.rfc-editor.org/rfc/rfc7914. Acesso em: 6 nov. 2026.',
  'POSTGRESQL. PostgreSQL documentation. [S. l.]: The PostgreSQL Global Development Group, 2026. Disponível em: https://www.postgresql.org/docs/. Acesso em: 6 nov. 2026.',
  'PRESSMAN, R. S.; MAXIM, B. R. Engenharia de software: uma abordagem profissional. 8. ed. Porto Alegre: AMGH, 2016.',
  'REACT NATIVE. React Native documentation. [S. l.]: Meta, 2026. Disponível em: https://reactnative.dev/docs/getting-started. Acesso em: 6 nov. 2026.',
  'SLACK, N.; CHAMBERS, S.; JOHNSTON, R. Administração da produção. 3. ed. São Paulo: Atlas, 2009.',
  'SOMMERVILLE, I. Engenharia de software. 9. ed. São Paulo: Pearson Prentice Hall, 2011.',
  'TYPESCRIPT. TypeScript documentation. [S. l.]: Microsoft, 2026. Disponível em: https://www.typescriptlang.org/docs/. Acesso em: 6 nov. 2026.',
  'WORLD HEALTH ORGANIZATION. Burn-out an “occupational phenomenon”: International Classification of Diseases. Geneva: WHO, 2019. Disponível em: https://www.who.int/news/item/28-05-2019-burn-out-an-occupational-phenomenon-international-classification-of-diseases. Acesso em: 6 nov. 2026.',
  'ZUSTAND. Zustand documentation. [S. l.]: Poimandres, 2026. Disponível em: https://docs.pmnd.rs/zustand. Acesso em: 6 nov. 2026.',
];

function splitBody(xml) {
  const open = xml.indexOf('<w:body');
  const close = xml.lastIndexOf('</w:body>');
  if (open < 0 || close < 0) throw new Error('w:body not found');
  const openEnd = xml.indexOf('>', open) + 1;
  return { prefix: xml.slice(0, openEnd), body: xml.slice(openEnd, close), suffix: xml.slice(close) };
}
function splitParagraphs(body) {
  const parts = [];
  const re = /<w:p\b[\s\S]*?<\/w:p>/g;
  let last = 0;
  let m;
  while ((m = re.exec(body))) {
    if (m.index > last) parts.push({ type: 'raw', xml: body.slice(last, m.index) });
    parts.push({ type: 'p', xml: m[0] });
    last = m.index + m[0].length;
  }
  if (last < body.length) parts.push({ type: 'raw', xml: body.slice(last) });
  return parts;
}

let xml = fs.readFileSync(path.join(SRC, 'word', 'document.xml'), 'utf8');
const { prefix, body, suffix } = splitBody(xml);
const parts = splitParagraphs(body);

function normKey(s) {
  return s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}
const replacementIndex = new Map();
for (const [k, v] of replacements) replacementIndex.set(normKey(k), [k, v]);

let matched = 0;
const used = new Set();
for (const part of parts) {
  if (part.type !== 'p') continue;
  const text = paragraphText(part.xml);
  const hit = replacements.has(text)
    ? [text, replacements.get(text)]
    : replacementIndex.get(normKey(text));
  if (hit) {
    const [orig, next] = hit;
    if (next !== text) part.xml = setParagraphText(part.xml, next);
    used.add(orig);
    matched += 1;
  }
}
const missing = [...replacements.keys()].filter((k) => !used.has(k)).map((k) => k.slice(0, 90));

const uxIdx = parts.findIndex((p) => p.type === 'p' && paragraphText(p.xml) === 'UX/UI – User Experience / User Interface');
if (uxIdx >= 0) {
  const template = parts[uxIdx].xml;
  const inserts = extraAbbreviations.map((t) => ({ type: 'p', xml: setParagraphText(template, t) }));
  parts.splice(uxIdx + 1, 0, ...inserts);
}

function isHeading1(pXml) {
  return /<w:pStyle w:val="Heading1"/.test(pXml) || /<w:pStyle w:val="Titulo1"/.test(pXml);
}
const refHeading = parts.findIndex(
  (p) => p.type === 'p' && paragraphText(p.xml) === 'REFERÊNCIAS' && isHeading1(p.xml),
);
const appendix = parts.findIndex(
  (p) => p.type === 'p' && paragraphText(p.xml).startsWith('APÊNDICE A') && isHeading1(p.xml),
);
if (refHeading < 0 || appendix < 0) {
  throw new Error(`REFERÊNCIAS/APÊNDICE not found heading1 ref=${refHeading} app=${appendix}`);
}
if (appendix - refHeading > 80 || appendix <= refHeading) {
  throw new Error(`unsafe splice window ref=${refHeading} app=${appendix} delta=${appendix - refHeading}`);
}

const refTemplate = parts.slice(refHeading + 1, appendix).find((p) => p.type === 'p' && paragraphText(p.xml).trim());
if (!refTemplate) throw new Error('no reference template');

const kept = [];
for (let i = refHeading + 1; i < appendix; i++) {
  const p = parts[i];
  if (p.type === 'p' && paragraphText(p.xml).trim()) continue;
  kept.push(p);
}
const newRefs = references.map((r) => ({ type: 'p', xml: setParagraphText(refTemplate.xml, r) }));
parts.splice(refHeading + 1, appendix - refHeading - 1, ...newRefs, ...kept.filter((p) => p.type === 'raw'));

xml = prefix + parts.map((p) => p.xml).join('') + suffix;
fs.writeFileSync(path.join(WORK, 'document.xml'), xml, 'utf8');
fs.copyFileSync(path.join(WORK, 'document.xml'), path.join(SRC, 'word', 'document.xml'));

if (fs.existsSync(OUT_DOCX)) fs.unlinkSync(OUT_DOCX);
const srcEsc = SRC.replace(/'/g, "''");
const outEsc = OUT_DOCX.replace(/'/g, "''");
execFileSync('powershell', [
  '-NoProfile',
  '-Command',
  `Add-Type -AssemblyName System.IO.Compression.FileSystem; if (Test-Path -LiteralPath '${outEsc}') { Remove-Item -LiteralPath '${outEsc}' -Force }; [System.IO.Compression.ZipFile]::CreateFromDirectory('${srcEsc}', '${outEsc}')`,
], { stdio: 'inherit' });

console.log(JSON.stringify({ matched, missing, references: references.length, extraAbbreviations: extraAbbreviations.length, out: OUT_DOCX }, null, 2));
