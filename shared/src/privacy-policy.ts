export type PrivacyLanguage = 'pt' | 'en';

export interface PrivacySection {
  heading: string;
  paragraphs: string[];
}

export interface PrivacyPolicyDocument {
  title: string;
  updatedAt: string;
  intro: string;
  sections: PrivacySection[];
}

const UPDATED_AT = '2026-09-18';

const PT: PrivacyPolicyDocument = {
  title: 'Política de privacidade',
  updatedAt: UPDATED_AT,
  intro:
    'O Ascendra é um aplicativo de gestão de processos e tarefas usado por organizações. Esta política descreve os dados tratados na instância em que você se cadastrou. O responsável pelo tratamento é a organização que opera o servidor (e a conta de gestor que criou a organização no app).',
  sections: [
    {
      heading: 'Dados que coletamos',
      paragraphs: [
        'Conta: nome, e-mail e senha. A senha é guardada só como hash (não em texto). Você também pode informar cargo e preferências de tema, tamanho da letra e idioma.',
        'Organização: nome da empresa, cores da marca e unidade de esforço definida pelo gestor.',
        'Trabalho: processos, etapas, prazos, responsáveis, comentários, impedimentos, avaliações de atividade, avaliações coletivas da gestão, carga de trabalho e histórico mensal de eficiência.',
        'Convites: e-mail da pessoa convidada, papel e validade do link.',
        'Notificações internas do app (avisos da equipe). Não usamos notificações push da Google nem identificadores de publicidade.',
      ],
    },
    {
      heading: 'Como usamos',
      paragraphs: [
        'Operar o login, a organização e as funcionalidades de gestão (distribuição de etapas, feedback, gráficos, exportação de PDF pelo próprio usuário).',
        'Enviar o e-mail de convite e o código de redefinição de senha quando a instância estiver com SMTP configurado.',
        'Não vendemos dados, não exibimos anúncios e não usamos os dados para treinar modelos de terceiros.',
      ],
    },
    {
      heading: 'Compartilhamento',
      paragraphs: [
        'Os dados de uma organização ficam visíveis só para as pessoas daquela organização, no limite dos papéis (gestor e colaborador) e das permissões que o gestor conceder.',
        'O servidor pode ser hospedado pela própria organização ou por um operador técnico que ela escolher. Textos sensíveis de feedback e justificativas são cifrados em disco (AES-GCM).',
      ],
    },
    {
      heading: 'Retenção e exclusão',
      paragraphs: [
        'Os dados permanecem enquanto a conta e a organização existirem neste servidor.',
        'Você pode excluir sua conta em Configurações → Privacidade. Se você for o último gestor da organização, a exclusão apaga também a organização e os dados da equipe nesta instância.',
        'Pedidos adicionais podem ser feitos ao gestor da organização ou ao e-mail de suporte informado pelo operador da instância.',
      ],
    },
    {
      heading: 'Segurança',
      paragraphs: [
        'Sessão por JWT, senha com hash scrypt, isolamento por organização e tráfego HTTPS na publicação em loja. Em desenvolvimento local o app pode usar HTTP na rede da máquina.',
      ],
    },
    {
      heading: 'Crianças',
      paragraphs: [
        'O Ascendra destina-se a uso profissional por maiores de 18 anos. Não é dirigido a crianças.',
      ],
    },
    {
      heading: 'Alterações',
      paragraphs: [
        'Se esta política mudar, a data de atualização no topo da página será revista. O uso continuado após a alteração indica ciência da nova versão.',
      ],
    },
  ],
};

const EN: PrivacyPolicyDocument = {
  title: 'Privacy policy',
  updatedAt: UPDATED_AT,
  intro:
    'Ascendra is a process and task management app used by organizations. This policy describes the data processed on the instance where you created an account. The controller is the organization that runs the server (and the manager account that created the organization in the app).',
  sections: [
    {
      heading: 'Data we collect',
      paragraphs: [
        'Account: name, email and password. The password is stored only as a hash. You may also set a job title and theme, font-size and language preferences.',
        'Organization: company name, brand colors and the effort unit set by the manager.',
        'Work: processes, steps, deadlines, assignees, comments, blockers, activity reviews, collective management reviews, workload and monthly efficiency history.',
        'Invites: invitee email, role and link expiry.',
        'In-app notifications (team alerts). We do not use Google push notifications or advertising identifiers.',
      ],
    },
    {
      heading: 'How we use data',
      paragraphs: [
        'To operate sign-in, the organization and management features (step assignment, feedback, charts, PDF export by the user).',
        'To send invite email and password-reset codes when SMTP is configured on the instance.',
        'We do not sell data, show ads, or use the data to train third-party models.',
      ],
    },
    {
      heading: 'Sharing',
      paragraphs: [
        'Organization data is visible only to people in that organization, according to roles (manager and employee) and permissions granted by the manager.',
        'The server may be hosted by the organization or by a technical operator it chooses. Sensitive feedback and justification text is encrypted at rest (AES-GCM).',
      ],
    },
    {
      heading: 'Retention and deletion',
      paragraphs: [
        'Data remains while the account and organization exist on this server.',
        'You can delete your account in Settings → Privacy. If you are the last manager of the organization, deletion also removes the organization and team data on this instance.',
        'Further requests can be made to the organization manager or the support email provided by the instance operator.',
      ],
    },
    {
      heading: 'Security',
      paragraphs: [
        'JWT sessions, scrypt password hashing, organization isolation, and HTTPS for store builds. Local development may use HTTP on the machine network.',
      ],
    },
    {
      heading: 'Children',
      paragraphs: [
        'Ascendra is intended for professional use by people aged 18 or over. It is not directed at children.',
      ],
    },
    {
      heading: 'Changes',
      paragraphs: [
        'If this policy changes, the update date at the top of the page will change. Continued use after a change means you are aware of the new version.',
      ],
    },
  ],
};

export function getPrivacyPolicy(language: PrivacyLanguage = 'pt'): PrivacyPolicyDocument {
  return language === 'en' ? EN : PT;
}
