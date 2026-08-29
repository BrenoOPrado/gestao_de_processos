import {
  Organization,
  User,
  canEditOrganizationEffortUnit,
  normalizeEffortUnitLabel,
  validateEffortUnitLabel,
} from '@ascendra/shared';
import * as db from '../db';
import { badRequest, forbidden, notFound } from '../errors';

export function toPublicOrganization(organization: Organization): Organization {
  return {
    ...organization,
    effortUnitLabel: normalizeEffortUnitLabel(organization.effortUnitLabel),
  };
}

export function getOrganization(organizationId: string): Organization {
  const organization = db.findOrganizationById(organizationId);
  if (!organization) throw notFound('Organização não encontrada.');
  return toPublicOrganization(organization);
}

export function updateEffortUnitLabel(
  actor: Pick<User, 'id' | 'role' | 'organizationId'>,
  rawLabel: string,
): Organization {
  const organization = db.findOrganizationById(actor.organizationId);
  if (!organization) throw notFound('Organização não encontrada.');

  const publicOrganization = toPublicOrganization(organization);
  if (!canEditOrganizationEffortUnit(actor, publicOrganization)) {
    throw forbidden('Somente o gestor que criou a organização pode alterar a unidade de esforço.');
  }

  let effortUnitLabel: string;
  try {
    effortUnitLabel = validateEffortUnitLabel(rawLabel);
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : 'Unidade inválida.');
  }

  return toPublicOrganization(
    db.replaceOrganization({
      ...organization,
      effortUnitLabel,
    }),
  );
}
