import {eq} from 'drizzle-orm';
import {db, formatSqlError, withSqlRetry} from './index.ts';
import {users} from './schema.ts';

function sanitizeText(value: string | undefined, maxLength: number): string {
  if (!value) return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLength);
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  accountType?: string;
  workplaceOrArea?: string;
  phone?: string;
}) {
  const cleanUid = sanitizeText(params.uid, 128);
  if (!cleanUid) {
    throw new Error('Missing user UID for database synchronization.');
  }

  const cleanEmail = sanitizeText(params.email, 255);
  const cleanDisplayName = sanitizeText(params.displayName, 100);
  const cleanAccountType =
    params.accountType === 'owner'
      ? 'owner'
      : params.accountType === 'tenant'
        ? 'tenant'
        : undefined;
  const cleanWorkplace =
    params.workplaceOrArea !== undefined
      ? sanitizeText(params.workplaceOrArea, 120)
      : undefined;
  const cleanPhone =
    params.phone !== undefined ? sanitizeText(params.phone, 24) : undefined;

  try {
    return await withSqlRetry(async () => {
      const result = await db
        .insert(users)
        .values({
          uid: cleanUid,
          email: cleanEmail,
          displayName: cleanDisplayName || 'Kamrago User',
          accountType: cleanAccountType || 'tenant',
          workplaceOrArea: cleanWorkplace || 'India',
          phone: cleanPhone || '',
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            ...(cleanEmail ? {email: cleanEmail} : {}),
            ...(cleanDisplayName ? {displayName: cleanDisplayName} : {}),
            ...(cleanAccountType ? {accountType: cleanAccountType} : {}),
            ...(cleanWorkplace !== undefined ? {workplaceOrArea: cleanWorkplace} : {}),
            ...(cleanPhone !== undefined ? {phone: cleanPhone} : {}),
            updatedAt: new Date(),
          },
        })
        .returning();

      return result[0];
    });
  } catch (error) {
    console.error('Database user upsert failed:', formatSqlError(error));
    throw new Error('Failed to synchronize user account.', {cause: error});
  }
}

export async function getUserByUid(uid: string) {
  const cleanUid = sanitizeText(uid, 128);
  if (!cleanUid) return null;

  try {
    return await withSqlRetry(async () => {
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.uid, cleanUid))
        .limit(1);
      return rows[0] || null;
    });
  } catch (error) {
    console.error('Database user lookup failed:', formatSqlError(error));
    throw new Error('Failed to load user account.', {cause: error});
  }
}
