import { NextResponse } from 'next/server';
import { verifyAdminRequest, setAdminClaim, assertAdminStepUp } from '@/lib/firebase-admin';
import { logger, errMessage } from '@/lib/logger';
import { readBoundedRequestJson, SMALL_REQUEST_BODY_LIMITS } from '@/lib/url-validation';
import { isFirestoreId } from '@/lib/firestore-id';

/**
 * POST /api/admin/set-admin-claim
 *
 * Admin-only. Sets or revokes the `admin` custom claim on a target user, and
 * mirrors the boolean to users/{uid}.isAdmin for UI display.
 *
 * Body: { uid: string, isAdmin: boolean }   // both required: true grants, false revokes
 *
 * Note: after a grant the target user must refresh their ID token (re-login or
 * getIdToken(true)) before the new claim takes effect in the Firestore rules
 * and on subsequent server requests. A withdrawal needs no cooperation: it
 * revokes the account's refresh tokens, so the tokens that still carry the
 * claim are refused from then on (see `setAdminClaim`).
 */
export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json(
      { error: 'Forbidden: administrator privileges required.' },
      { status: 403 },
    );
  }

  try {
    await assertAdminStepUp(req, admin);
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || 'Recent administrator step-up verification required.' },
      { status: e?.status || 403 },
    );
  }

  const read = await readBoundedRequestJson(req, SMALL_REQUEST_BODY_LIMITS);
  if (read.tooLarge) return NextResponse.json({ error: 'The request is too large.', code: 'too-large' }, { status: 413 });
  const body = (read.body && typeof read.body === 'object' ? read.body : {}) as Record<string, unknown>;
  const { uid, isAdmin } = body as { uid?: string; isAdmin?: boolean };

  if (!uid || typeof uid !== 'string') {
    return NextResponse.json({ error: 'Missing required field: uid.' }, { status: 400 });
  }
  // Checked before the id forms any document path.
  if (!isFirestoreId(uid)) {
    return NextResponse.json({ error: 'Invalid uid.' }, { status: 400 });
  }

  // This used to grant the claim for every value that was not the boolean false
  // — including the STRING "false" and the string "0". Privilege changes have to
  // be explicit, so the payload must say which way it means.
  if (typeof isAdmin !== 'boolean') {
    return NextResponse.json(
      { error: 'Field "isAdmin" must be a boolean — true to grant, false to revoke.' },
      { status: 400 },
    );
  }
  const grant = isAdmin;
  try {
    await setAdminClaim(uid, grant, admin.uid);
    return NextResponse.json({ ok: true, uid, isAdmin: grant });
  } catch (e: any) {
    // `setAdminClaim` touches Firebase Auth and the profile mirror; its errors
    // name the target uid, the claim payload and the token revocation. The
    // caller gets the outcome, the log gets the reason.
    logger.error('set-admin-claim failed', { route: 'api/admin/set-admin-claim', error: errMessage(e) });
    return NextResponse.json(
      { error: 'Failed to set admin claim.' },
      { status: 500 },
    );
  }
}
