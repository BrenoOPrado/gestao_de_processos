import { Process, User, UserPermissions, EMPTY_USER_PERMISSIONS } from '../types';

export function resolveUserPermissions(user: Pick<User, 'role' | 'permissions'>): UserPermissions {
  if (user.role === 'manager') {
    return { createProcesses: true, editOwnProcesses: true, deleteOwnProcesses: true };
  }
  return { ...EMPTY_USER_PERMISSIONS, ...user.permissions };
}

export function processCreatorId(process: Pick<Process, 'createdBy' | 'managerId'>): string {
  return process.createdBy ?? process.managerId;
}

export function canCreateProcesses(user: Pick<User, 'role' | 'permissions'>): boolean {
  return resolveUserPermissions(user).createProcesses;
}

export function canEditProcess(
  user: Pick<User, 'id' | 'role' | 'permissions'>,
  process: Pick<Process, 'createdBy' | 'managerId'>,
): boolean {
  if (user.role === 'manager') return true;
  return resolveUserPermissions(user).editOwnProcesses && processCreatorId(process) === user.id;
}

export function canDeleteProcess(
  user: Pick<User, 'id' | 'role' | 'permissions'>,
  process: Pick<Process, 'createdBy' | 'managerId'>,
): boolean {
  if (user.role === 'manager') return true;
  return resolveUserPermissions(user).deleteOwnProcesses && processCreatorId(process) === user.id;
}

export function canManageOwnProcesses(user: Pick<User, 'role' | 'permissions'>): boolean {
  const permissions = resolveUserPermissions(user);
  return permissions.createProcesses || permissions.editOwnProcesses || permissions.deleteOwnProcesses;
}

export function describeGrantedProcessAccess(permissions: UserPermissions): string | null {
  if (permissions.editOwnProcesses && permissions.deleteOwnProcesses) {
    return 'Na Gestão você edita, distribui e exclui os processos que criou.';
  }
  if (permissions.editOwnProcesses) {
    return 'Na Gestão você edita e distribui os processos que criou.';
  }
  if (permissions.deleteOwnProcesses) {
    return 'Na Gestão você exclui os processos que criou.';
  }
  return null;
}
