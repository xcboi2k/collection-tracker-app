
export const INITIAL_SCHEMA = `
  -- Cached authenticated users
  CREATE TABLE IF NOT EXISTS local_users (
    id TEXT PRIMARY KEY NOT NULL,
    email TEXT NOT NULL,
    display_name TEXT,
    last_login TEXT,
    created_at TEXT NOT NULL
  );

  -- Predefined and custom categories
  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT,
    category_name TEXT NOT NULL,
    category_icon TEXT NOT NULL,
    category_color TEXT NOT NULL,
    source_pre_made_id TEXT,
    origin TEXT NOT NULL DEFAULT 'custom'
      CHECK (origin IN ('predefined', 'custom')),
    created_at TEXT,
    updated_at TEXT,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'synced'
      CHECK (sync_status IN ('pending', 'synced', 'error')),

    FOREIGN KEY (user_id)
      REFERENCES local_users(id)
  );

  -- Collection items
  CREATE TABLE IF NOT EXISTS collection_items (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    collectionitem_name TEXT NOT NULL,
    collectionitem_amount REAL NOT NULL DEFAULT 0,
    category_id TEXT,
    category_name TEXT,
    comments TEXT,
    collectionitem_icon TEXT,
    collectionitem_color TEXT,
    created_at TEXT,
    updated_at TEXT,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'synced'
      CHECK (sync_status IN ('pending', 'synced', 'error')),

    FOREIGN KEY (user_id)
      REFERENCES local_users(id)
  );

  -- Wishlist items
  CREATE TABLE IF NOT EXISTS wishlist_items (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    wishlist_name TEXT NOT NULL,
    wishlist_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    acquired_at TEXT,
    created_at TEXT,
    updated_at TEXT,
    deleted_at TEXT,
    sync_status TEXT NOT NULL DEFAULT 'synced'
      CHECK (sync_status IN ('pending', 'synced', 'error')),

    FOREIGN KEY (user_id)
      REFERENCES local_users(id)
  );

  -- Pending changes waiting for synchronization
  CREATE TABLE IF NOT EXISTS sync_queue (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    table_name TEXT NOT NULL,
    record_id TEXT NOT NULL,
    operation TEXT NOT NULL
      CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
    payload TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'processing', 'synced', 'error')),
    retry_count INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    FOREIGN KEY (user_id)
      REFERENCES local_users(id)
  );

  -- Per-user synchronization tracking
  CREATE TABLE IF NOT EXISTS sync_metadata (
    user_id TEXT PRIMARY KEY NOT NULL,
    last_pull_at TEXT,
    last_full_sync_at TEXT,
    initial_migration_completed INTEGER NOT NULL DEFAULT 0,

    FOREIGN KEY (user_id)
      REFERENCES local_users(id)
  );

  -- Indexes
  CREATE INDEX IF NOT EXISTS idx_categories_user
    ON categories(user_id);

  CREATE INDEX IF NOT EXISTS idx_collection_user
    ON collection_items(user_id);

  CREATE INDEX IF NOT EXISTS idx_wishlist_user
    ON wishlist_items(user_id);

  CREATE INDEX IF NOT EXISTS idx_sync_queue_status
  ON sync_queue(user_id, status, created_at);

  CREATE INDEX IF NOT EXISTS idx_sync_queue_record
  ON sync_queue(user_id, table_name, record_id);

  CREATE INDEX IF NOT EXISTS idx_collection_updated
    ON collection_items(user_id, updated_at);

  CREATE INDEX IF NOT EXISTS idx_wishlist_updated
    ON wishlist_items(user_id, updated_at);
`;
