import dotenv from 'dotenv';
import path from 'path';

/** Carrega `.env` da pasta da API ou da raiz do monorepo, sem sobrescrever o que já veio do ambiente. */
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'backend/.env') });
