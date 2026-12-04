/**
 * Decide whether a polled page version should be pulled into the editor.
 * Pulling is only safe when the local editor has nothing unsynced and no
 * manual conflict is waiting on the user.
 */
export function shouldPullRemoteSync(input: {
  remoteAt: string | null;
  baseAt: string | null;
  dirty: boolean;
  saving: boolean;
  conflicted: boolean;
}): boolean {
  if (!input.remoteAt) return false;
  if (input.remoteAt === input.baseAt) return false;
  if (input.dirty || input.saving || input.conflicted) return false;
  return true;
}
