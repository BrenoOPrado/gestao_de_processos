import {
  ManagementReviewAnswer,
  ManagementReviewFrequency,
} from '@/types';
import { api } from '@/services/api';

export const getManagementReviewDashboard = () => api.managementReviews.dashboard();
export const listPendingManagementReviews = () => api.managementReviews.pending();
export const listManagementTeamEfficiency = () => api.managementReviews.teamEfficiency();
export const updateManagementReviewFrequency = (frequency: ManagementReviewFrequency) =>
  api.managementReviews.updateSettings(frequency);
export const addManagementReviewTopic = (prompt: string) => api.managementReviews.addTopic(prompt);
export const updateManagementReviewTopic = (id: string, prompt: string) =>
  api.managementReviews.updateTopic(id, prompt);
export const removeManagementReviewTopic = (id: string) => api.managementReviews.removeTopic(id);
export const requestManagementReview = () => api.managementReviews.request();
export const submitManagementReview = (cycleId: string, answers: ManagementReviewAnswer[]) =>
  api.managementReviews.respond(cycleId, answers);
