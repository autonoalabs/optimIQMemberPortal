import { route } from '@/lib/api.js';
import { endSession } from '@/lib/auth/session.js';

export const POST = route({ publicRoute: true }, async () => {
  await endSession();
  return { ok: true };
});
