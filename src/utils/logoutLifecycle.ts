export type CallEngineCleanupFn = () => Promise<void> | void;

const activeEngineCleanups = new Set<CallEngineCleanupFn>();

export function registerCallEngineCleanup(fn: CallEngineCleanupFn): () => void {
  activeEngineCleanups.add(fn);
  return () => {
    activeEngineCleanups.delete(fn);
  };
}

export async function releaseAllCallEngines(): Promise<void> {
  const fns = Array.from(activeEngineCleanups);
  activeEngineCleanups.clear();
  for (const fn of fns) {
    try {
      await fn();
    } catch {
      // Best-effort engine release
    }
  }
}

export interface OrderedLogoutDeps {
  leaveAndReleaseEngine: () => Promise<void>;
  updatePresenceOffline: () => Promise<void>;
  clearLocalCallState: () => void;
  firebaseSignOut: () => Promise<void>;
  navigateToLogin: () => void;
}

/**
 * Executes strict 4-step ordered logout:
 * 1. Leave Agora / WebRTC channel and release engine
 * 2. Update Firestore & backend users/{uid}: isOnline=false, isLive=false, activeCallId=null, lastSeen=serverTimestamp
 * 3. Clear local call state / provider
 * 4. Call FirebaseAuth signOut and navigate to Login page
 */
export async function executeOrderedLogout(deps: OrderedLogoutDeps): Promise<void> {
  try {
    await deps.leaveAndReleaseEngine();
  } catch {
    // Continue teardown even if engine already released
  }

  try {
    await deps.updatePresenceOffline();
  } catch {
    // Continue teardown
  }

  try {
    deps.clearLocalCallState();
  } catch {
    // Ignore storage failures
  }

  try {
    await deps.firebaseSignOut();
  } catch {
    // Ignore Firebase signOut errors when authenticated via Phone OTP
  }

  deps.navigateToLogin();
}
