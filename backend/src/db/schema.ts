/**
 * Schema relacional do Ascendra (SQLite).
 *
 * Colunas de identidade/tenant servem a isolamento, unicidade e FKs.
 * O documento de domínio fica em `payload` (JSON) para round-trip fiel —
 * as regras de negócio e o seed de demonstração não mudam de forma.
 */
export const SCHEMA_VERSION = 1;

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  email TEXT NOT NULL COLLATE NOCASE,
  role TEXT NOT NULL CHECK (role IN ('manager', 'employee')),
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  UNIQUE (email)
);
CREATE INDEX IF NOT EXISTS idx_users_organization ON users(organization_id);

CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  email TEXT NOT NULL COLLATE NOCASE,
  token_hash TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  UNIQUE (token_hash)
);
CREATE INDEX IF NOT EXISTS idx_invites_organization ON invites(organization_id);

CREATE TABLE IF NOT EXISTS processes (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  manager_id TEXT NOT NULL,
  status TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_processes_organization ON processes(organization_id);
CREATE INDEX IF NOT EXISTS idx_processes_manager ON processes(manager_id);

CREATE TABLE IF NOT EXISTS steps (
  id TEXT PRIMARY KEY,
  process_id TEXT NOT NULL REFERENCES processes(id),
  organization_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_steps_process ON steps(process_id);
CREATE INDEX IF NOT EXISTS idx_steps_organization ON steps(organization_id);

CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  process_id TEXT NOT NULL,
  step_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  assignee_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_assignments_organization ON assignments(organization_id);
CREATE INDEX IF NOT EXISTS idx_assignments_assignee ON assignments(assignee_id);

CREATE TABLE IF NOT EXISTS individual_records (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  process_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_individual_records_user ON individual_records(user_id);
CREATE INDEX IF NOT EXISTS idx_individual_records_organization ON individual_records(organization_id);

CREATE TABLE IF NOT EXISTS task_performances (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_task_performances_user ON task_performances(user_id);

CREATE TABLE IF NOT EXISTS manager_evaluations (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_manager_evaluations_organization ON manager_evaluations(organization_id);

CREATE TABLE IF NOT EXISTS monthly_history (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  month TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_monthly_history_user_month ON monthly_history(user_id, month);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  process_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_comments_process ON comments(process_id);

CREATE TABLE IF NOT EXISTS feedbacks (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_feedbacks_user ON feedbacks(user_id);

CREATE TABLE IF NOT EXISTS conflict_notifications (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_id);
CREATE INDEX IF NOT EXISTS idx_notifications_organization ON notifications(organization_id);

CREATE TABLE IF NOT EXISTS inherited_problems (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  process_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_inherited_problems_process ON inherited_problems(process_id);

CREATE TABLE IF NOT EXISTS activity_feedbacks (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  process_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_activity_feedbacks_process ON activity_feedbacks(process_id);

CREATE TABLE IF NOT EXISTS deletion_consents (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  process_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_deletion_consents_process ON deletion_consents(process_id);

CREATE TABLE IF NOT EXISTS overload_consents (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  process_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_overload_consents_user ON overload_consents(user_id);

CREATE TABLE IF NOT EXISTS management_review_topics (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  manager_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_mr_topics_manager ON management_review_topics(manager_id, sort_order);

CREATE TABLE IF NOT EXISTS management_review_settings (
  manager_id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);

CREATE TABLE IF NOT EXISTS management_review_cycles (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  manager_id TEXT NOT NULL,
  status TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload))
);
CREATE INDEX IF NOT EXISTS idx_mr_cycles_manager ON management_review_cycles(manager_id, status);

CREATE TABLE IF NOT EXISTS management_review_responses (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  cycle_id TEXT NOT NULL,
  respondent_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  UNIQUE (cycle_id, respondent_id)
);
CREATE INDEX IF NOT EXISTS idx_mr_responses_cycle ON management_review_responses(cycle_id);
`;
