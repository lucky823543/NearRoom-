import {eq} from 'drizzle-orm';
import {db} from './index.ts';
import {users} from './schema.ts';

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  accountType?: string;
  workplaceOrArea?: string;
  phone?: string;
}) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        displayName: params.displayName || 'NearRoom User',
        accountType: params.accountType || 'tenant',
        workplaceOrArea: params.workplaceOrArea || 'India',
        phone: params.phone || '',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email,
          ...(params.displayName ? {displayName: params.displayName} : {}),
          ...(params.accountType ? {accountType: params.accountType} : {}),
          ...(params.workplaceOrArea !== undefined
            ? {workplaceOrArea: params.workplaceOrArea}
            : {}),
          ...(params.phone !== undefined ? {phone: params.phone} : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user account.', {cause: error});
  }
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Database user lookup failed:', error);
    throw new Error('Failed to load user account.', {cause: error});
  }
}
