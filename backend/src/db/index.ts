/**
 * Camada de acesso a dados (repositório).
 *
 * Hoje usa um banco em memória (seed a partir dos dados de demonstração), mas
 * este é o único ponto que precisaria mudar para plugar Firestore/Postgres no
 * futuro — os serviços dependem apenas destas funções, não da implementação.
 */
export {
  MOCK_DATABASE as database,
  getMockUsers as listUsers,
  getMockEmployees as listEmployees,
  getMockUserById as findUserById,
  getMockUserByCredentials as findUserByCredentials,
  getMockTeamAsUsers as listTeam,
  toPublicUser,
  getMockProcesses as listProcesses,
  getMockProcessById as findProcessById,
  getMockProcessWithSteps as findProcessWithSteps,
  getAllMockProcessesWithSteps as listProcessesWithSteps,
  getMockSteps as listSteps,
  getMockActiveStepsByAssignee as listActiveStepsByAssignee,
  getMockUserWorkloadByProcess as listUserWorkloadByProcess,
  insertMockProcess as insertProcess,
  replaceMockProcess as replaceProcess,
  updateMockStep as updateStep,
  pushMockNotification as pushNotification,
  getMockNotifications as listNotifications,
  markAllMockNotificationsRead as markAllNotificationsRead,
  dismissMockNotification as dismissNotification,
  clearMockNotificationsForUser as clearNotificationsForUser,
  getMockInheritedProblems as listInheritedProblems,
  getMockPendingInheritedProblems as listPendingInheritedProblems,
  addMockInheritedProblem as addInheritedProblem,
  resolveMockInheritedProblem as resolveInheritedProblemRecord,
  addMockActivityFeedback as addActivityFeedback,
  getMockActivityFeedbacks as listActivityFeedbacks,
  getProcessesAwaitingFeedback as listProcessesAwaitingFeedback,
  getMockEfficiencyByCategory as efficiencyByCategory,
  getMockMonthlyHistory as listMonthlyHistory,
  getMockIndividualRecords as listIndividualRecords,
  getMockFeedbackAuditRecords as listFeedbackAuditRecords,
  deleteMockProcess as deleteProcess,
  restoreMockProcess as restoreProcess,
  getMockDeletionConsentsForUser as listDeletionConsentsForUser,
  getMockDeletionConsentsForProcess as listDeletionConsentsForProcess,
  respondMockDeletionConsent as respondDeletionConsent,
  expireDeletionConsents,
} from '@mock';
