export const RECOVERY_SAFE_WINDOW_MS: number;
export const RECOVERY_MAX_ATTEMPTS: number;
export const RECOVERY_BACKOFF_MS: number[];
export type RecoverySnapshot = {
  phase: "idle" | "checking" | "waiting" | "opened" | "released" | "failed";
  failure: string | null;
  note: string | null;
  retryInMs: number;
  blocked: boolean;
  safeWindow: boolean;
  message: string | null;
};
export function recoveryMessage(code: unknown): { message: string; retry: boolean };
export function createRecoveryController(deps: {
  makeGuard: () => {
    recover: () => Promise<{ state: string; rideId?: string; cents?: number; requestKey?: string }>;
    abandon: () => Promise<{ state: string; rideId?: string; cents?: number; requestKey?: string }>;
    acknowledge: (verified: { requestKey: string; rideId: string; cents: number }) => Promise<unknown>;
    pendingMeta: () => Promise<{ at: number; settled: boolean } | null>;
    notePendingSeen: () => Promise<number>;
  };
  getRide: (rideId: string, passengerId: string) => Promise<unknown>;
  navigate: (rideId: string) => Promise<unknown> | unknown;
  classifyReceipt: (receipt: unknown, row: unknown, passengerId: string, key: string) => string;
  hasPending: () => boolean;
  isEnabled: () => boolean;
  getOwner: () => string | null;
  getPassengerId: () => string | null;
  notify: (snapshot: RecoverySnapshot) => void;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  maxAttempts?: number;
  backoffMs?: number[];
}): {
  snapshot: () => RecoverySnapshot;
  update: (submitting: boolean) => Promise<void>;
  dispose: () => void;
};
