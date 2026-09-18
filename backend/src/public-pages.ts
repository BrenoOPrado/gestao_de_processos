import { getPrivacyPolicy, PrivacyLanguage } from '@ascendra/shared';
import { FastifyInstance } from 'fastify';
import { config } from './config';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function layout(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 720px; margin: 32px auto; padding: 0 20px 64px; color: #1b1f24; line-height: 1.55; }
    h1 { font-size: 1.6rem; }
    h2 { font-size: 1.1rem; margin-top: 1.6rem; }
    a.button { display: inline-block; margin-top: 16px; padding: 12px 18px; background: #3F51B5; color: #fff; text-decoration: none; border-radius: 8px; font-weight: 700; }
    .muted { color: #667085; font-size: 0.9rem; }
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

export function registerPublicPages(app: FastifyInstance): void {
  app.get('/privacy', async (request, reply) => {
    const query = request.query as { lang?: string };
    const language: PrivacyLanguage = query.lang === 'en' ? 'en' : 'pt';
    const policy = getPrivacyPolicy(language);
    const support = config.supportEmail
      ? `<p>Contato: <a href="mailto:${escapeHtml(config.supportEmail)}">${escapeHtml(config.supportEmail)}</a></p>`
      : '';
    const sections = policy.sections
      .map(
        (section) =>
          `<h2>${escapeHtml(section.heading)}</h2>${section.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}`,
      )
      .join('');
    reply.type('text/html; charset=utf-8').send(
      layout(
        policy.title,
        `<h1>${escapeHtml(policy.title)}</h1>
         <p class="muted">${language === 'en' ? 'Updated' : 'Atualizado em'} ${escapeHtml(policy.updatedAt)}</p>
         <p><a href="/privacy?lang=pt">Português</a> · <a href="/privacy?lang=en">English</a></p>
         <p>${escapeHtml(policy.intro)}</p>
         ${sections}
         ${support}`,
      ),
    );
  });

  app.get('/invite', async (request, reply) => {
    const query = request.query as { invite?: string; token?: string };
    const inviteId = (query.invite ?? '').trim();
    const token = (query.token ?? '').trim();
    if (!inviteId || !token) {
      reply.code(400).type('text/html; charset=utf-8').send(
        layout(
          'Convite inválido',
          '<h1>Convite inválido</h1><p>Este link está incompleto. Peça ao gestor que envie o convite novamente.</p>',
        ),
      );
      return;
    }
    const params = new URLSearchParams({ invite: inviteId, token });
    const appLink = `${config.appScheme}://register?${params.toString()}`;
    reply.type('text/html; charset=utf-8').send(
      layout(
        'Convite Ascendra',
        `<h1>Abrir convite no Ascendra</h1>
         <p>Se o aplicativo já estiver instalado, toque no botão abaixo.</p>
         <p><a class="button" href="${escapeHtml(appLink)}">Abrir no Ascendra</a></p>
         <p class="muted">Não tem o app? Instale o Ascendra na Google Play e abra este link de novo.</p>
         <script>window.location.replace(${JSON.stringify(appLink)});</script>`,
      ),
    );
  });
}
