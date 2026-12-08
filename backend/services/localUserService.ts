
import { dbPromise } from "../database";

export async function saveLocalUser(user: {
  id: string;
  email: string;
  displayName?: string | null;
}) {
  const db = await dbPromise;
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO local_users (
      id,
      email,
      display_name,
      last_login,
      created_at
    )
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      email = excluded.email,
      display_name = excluded.display_name,
      last_login = excluded.last_login`,
    [
      user.id,
      user.email,
      user.displayName ?? null,
      now,
      now
    ]
  );
}
