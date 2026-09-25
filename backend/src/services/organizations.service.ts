import {
  Organization,
  User,
  EffortMetricKind,
  canEditOrganizationEffortUnit,
  canEditOrganizationTheme,
  normalizeEffortMetricKind,
  normalizeEffortUnitLabel,
  validateBrandColors,
  validateEffortUnitLabel,
} from '@ascendra/shared';
import * as db from '../db';
import { badRequest, forbidden, notFound } from '../errors';

export function toPublicOrganization(organization: Organization): Organization {
  return {
    ...organization,
    effortUnitLabel: normalizeEffortUnitLabel(organization.effortUnitLabel),
    effortMetricKind: normalizeEffortMetricKind(organization.effortMetricKind),
  };
}

export function getOrganization(organizationId: string): Organization {
  const organization = db.findOrganizationById(organizationId);
  if (!organization) throw notFound('Organização não encontrada.');
  return toPublicOrganization(organization);
}

export function updateOrganization(
  actor: Pick<User, 'id' | 'role' | 'organizationId'>,
  input: {
    effortUnitLabel?: string;
    effortMetricKind?: EffortMetricKind;
    brandColors?: { primary?: string; secondary?: string; accent?: string } | null;
  },
): Organization {
  const organization = db.findOrganizationById(actor.organizationId);
  if (!organization) throw notFound('Organização não encontrada.');

  const publicOrganization = toPublicOrganization(organization);
  const next: Organization = { ...organization };

  if (input.effortUnitLabel !== undefined) {
    if (!canEditOrganizationEffortUnit(actor, publicOrganization)) {
      throw forbidden('Somente o gestor que criou a organização pode alterar a unidade de esforço.');
    }
    try {
      next.effortUnitLabel = validateEffortUnitLabel(input.effortUnitLabel);
    } catch (error) {
      throw badRequest(error instanceof Error ? error.message : 'Unidade inválida.');
    }
  }

  if (input.effortMetricKind !== undefined) {
    if (!canEditOrganizationEffortUnit(actor, publicOrganization)) {
      throw forbidden('Somente o gestor que criou a organização pode alterar a unidade de esforço.');
    }
    next.effortMetricKind = normalizeEffortMetricKind(input.effortMetricKind);
  }

  if (input.brandColors !== undefined) {
    if (!canEditOrganizationTheme(actor, publicOrganization)) {
      throw forbidden('Somente o gestor que criou a organização pode alterar o tema.');
    }
    if (input.brandColors === null) {
      next.brandColors = undefined;
    } else {
      try {
        next.brandColors = validateBrandColors(input.brandColors);
      } catch (error) {
        throw badRequest(error instanceof Error ? error.message : 'Cores inválidas.');
      }
    }
  }

  return toPublicOrganization(db.replaceOrganization(next));
}

export function updateEffortUnitLabel(
  actor: Pick<User, 'id' | 'role' | 'organizationId'>,
  rawLabel: string,
): Organization {
  return updateOrganization(actor, { effortUnitLabel: rawLabel });
}
