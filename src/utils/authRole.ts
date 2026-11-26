import {
  ADMIN_OWNER_EMAIL,
  ADMIN_OWNER_PHONE,
  isRiyasOwnerAdmin,
  isValidTenDigitPhone,
  normalizePersonName,
  normalizeTenDigitPhone,
  type LikeUser,
  type UserRole,
} from './likeAppCore';
import {
  executeOrderedLogout,
  registerCallEngineCleanup,
  releaseAllCallEngines,
} from './logoutLifecycle';

export function resolveUserRoleLabel(user: Pick<LikeUser, 'role'> | null): string {
  if (!user) return 'GUEST';
  if (user.role === 'admin') return 'ADMIN';
  if (user.role === 'listener') return 'LISTENER';
  return 'USER';
}

export function canAccessAdminDashboard(
  user: (Pick<LikeUser, 'role' | 'phone'> & { googleEmail?: string | null }) | null,
): boolean {
  if (!user) return false;
  return (
    user.role === 'admin' &&
    isRiyasOwnerAdmin({ phone: user.phone, googleEmail: user.googleEmail })
  );
}

export function isListenerAccount(
  user: Pick<LikeUser, 'role'> | null | undefined,
): boolean {
  return user?.role === 'listener';
}

export function isCallerAccount(
  user: Pick<LikeUser, 'role'> | null | undefined,
): boolean {
  return user?.role === 'user';
}

export {
  ADMIN_OWNER_EMAIL,
  ADMIN_OWNER_PHONE,
  isRiyasOwnerAdmin,
  isValidTenDigitPhone,
  normalizePersonName,
  normalizeTenDigitPhone,
  executeOrderedLogout,
  registerCallEngineCleanup,
  releaseAllCallEngines,
  type LikeUser,
  type UserRole,
};
