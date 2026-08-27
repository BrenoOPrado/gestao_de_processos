import { AuthActor } from '../security/tokens';

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthActor;
  }

  interface FastifyContextConfig {
    public?: boolean;
  }
}

export {};
