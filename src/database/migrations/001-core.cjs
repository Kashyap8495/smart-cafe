const { table, run, drop } = require('../sql-helpers.cjs');
const names = ['cafes','cafe_settings','business_hours','holidays','roles','permissions','role_permissions','users','user_permissions','user_sessions'];

module.exports = {
  up: (q) => run(q, [
    table('cafes', `name text NOT NULL, slug text NOT NULL UNIQUE, is_demo boolean NOT NULL DEFAULT false`),
    table('cafe_settings', `
      cafe_id uuid NOT NULL UNIQUE REFERENCES cafes(id) ON DELETE CASCADE,
      tagline text NOT NULL DEFAULT '', description text NOT NULL DEFAULT '', welcome_message text NOT NULL DEFAULT '',
      logo_url text, cover_url text,
      address text NOT NULL DEFAULT '', city text NOT NULL DEFAULT '', state text NOT NULL DEFAULT '',
      phone text NOT NULL DEFAULT '', email text NOT NULL DEFAULT '', support_info text NOT NULL DEFAULT '',
      social jsonb NOT NULL DEFAULT '{}', currency text NOT NULL DEFAULT 'INR', timezone text NOT NULL DEFAULT 'Asia/Kolkata',
      ordering_enabled boolean NOT NULL DEFAULT true, require_session_activation boolean NOT NULL DEFAULT false,
      min_order_amount bigint NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
      default_prep_minutes int NOT NULL DEFAULT 15 CHECK (default_prep_minutes > 0),
      request_cooldown_seconds int NOT NULL DEFAULT 120 CHECK (request_cooldown_seconds >= 0),
      delayed_order_minutes int NOT NULL DEFAULT 20 CHECK (delayed_order_minutes > 0),
      guest_session_hours int NOT NULL DEFAULT 4 CHECK (guest_session_hours BETWEEN 1 AND 24),
      tax_inclusive boolean NOT NULL DEFAULT false,
      cgst_bps int NOT NULL DEFAULT 250 CHECK (cgst_bps BETWEEN 0 AND 5000),
      sgst_bps int NOT NULL DEFAULT 250 CHECK (sgst_bps BETWEEN 0 AND 5000),
      gstin text NOT NULL DEFAULT '', invoice_prefix text NOT NULL DEFAULT 'INV',
      bill_rounding text NOT NULL DEFAULT 'nearest_rupee' CHECK (bill_rounding IN ('none','nearest_rupee')),
      online_payment_enabled boolean NOT NULL DEFAULT true, cash_payment_enabled boolean NOT NULL DEFAULT true,
      split_payment_enabled boolean NOT NULL DEFAULT true,
      kitchen_sound boolean NOT NULL DEFAULT true, staff_notifications boolean NOT NULL DEFAULT true,
      customer_notifications boolean NOT NULL DEFAULT true, low_stock_alerts boolean NOT NULL DEFAULT true,
      auto_menu_availability boolean NOT NULL DEFAULT false, allow_negative_stock boolean NOT NULL DEFAULT false,
      primary_color text NOT NULL DEFAULT '#263A29', secondary_color text NOT NULL DEFAULT '#6B4226',
      accent_color text NOT NULL DEFAULT '#C58B57', background_color text NOT NULL DEFAULT '#FAF7F2',
      menu_layout text NOT NULL DEFAULT 'list' CHECK (menu_layout IN ('grid','list')),
      featured_sections jsonb NOT NULL DEFAULT '["bestsellers","chef","offers","recommended","combos"]',
      banner_text text NOT NULL DEFAULT '', google_review_url text NOT NULL DEFAULT ''`),
    table('business_hours', `
      cafe_id uuid NOT NULL REFERENCES cafes(id) ON DELETE CASCADE,
      day_of_week int NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
      opens_at time NOT NULL, closes_at time NOT NULL, is_closed boolean NOT NULL DEFAULT false,
      UNIQUE (cafe_id, day_of_week)`),
    table('holidays', `cafe_id uuid NOT NULL REFERENCES cafes(id) ON DELETE CASCADE, date date NOT NULL, reason text NOT NULL DEFAULT '', UNIQUE (cafe_id, date)`),
    table('roles', `key text NOT NULL UNIQUE CHECK (key IN ('owner','manager','kitchen','staff')), name text NOT NULL`),
    table('permissions', `key text NOT NULL UNIQUE, description text NOT NULL`),
    table('role_permissions', `
      role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
      UNIQUE (role_id, permission_id)`),
    table('users', `
      cafe_id uuid NOT NULL REFERENCES cafes(id), role_id uuid NOT NULL REFERENCES roles(id),
      name text NOT NULL, email text NOT NULL, mobile text NOT NULL DEFAULT '', password_hash text NOT NULL,
      is_active boolean NOT NULL DEFAULT true, joining_date date,
      failed_logins int NOT NULL DEFAULT 0, locked_until timestamptz, deleted_at timestamptz`),
    'CREATE UNIQUE INDEX users_email_uq ON users (lower(email)) WHERE deleted_at IS NULL;',
    table('user_permissions', `
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
      granted boolean NOT NULL, UNIQUE (user_id, permission_id)`),
    table('user_sessions', `
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at timestamptz NOT NULL,
      revoked_at timestamptz, ip text, user_agent text`),
    'CREATE INDEX user_sessions_user_idx ON user_sessions (user_id);',
  ]),
  down: (q) => drop(q, names),
};
