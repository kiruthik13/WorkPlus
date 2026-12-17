/**
 * Idempotent Development Auth User Provisioning Script
 * Creates/updates Supabase Auth users for all active seeded profiles using SUPABASE_SERVICE_ROLE_KEY
 * with each employee's employee_code (e.g. WP-001) as their default initial password.
 *
 * Usage:
 *   node backend/scripts/provision-auth-users.js --sync-default-passwords
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { createClient } = require('@supabase/supabase-js');

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (!process.env[k] && v) process.env[k] = v;
    }
  }
}

async function main() {
  loadEnv(path.resolve(__dirname, '../.env'));
  const syncDefaultPasswords = process.argv.includes('--sync-default-passwords');

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const dbUrl = process.env.DATABASE_URL;

  if (!supabaseUrl || !serviceKey || !dbUrl) {
    console.error('Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or DATABASE_URL in backend/.env');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const caPath = process.env.DATABASE_SSL_CA_PATH
    ? path.resolve(__dirname, '..', process.env.DATABASE_SSL_CA_PATH)
    : null;
  const ca = caPath && fs.existsSync(caPath) ? fs.readFileSync(caPath, 'utf8') : undefined;

  const pg = new Client({
    connectionString: dbUrl,
    ssl: process.env.DATABASE_SSL === 'true'
      ? {
          rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
          ...(ca ? { ca } : {}),
        }
      : false,
  });
  await pg.connect();

  const profiles = await pg.query(
    `SELECT id, employee_code, email, name, role, auth_user_id FROM profiles WHERE is_active = true ORDER BY role, email`,
  );

  const { data: existingList, error: listErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listErr) {
    throw new Error(`Failed to list Supabase Auth users: ${listErr.message}`);
  }

  const byEmail = new Map(
    (existingList?.users ?? []).map((u) => [String(u.email).toLowerCase(), u]),
  );

  let createdCount = 0;
  let linkedCount = 0;
  let passwordSyncedCount = 0;

  for (const profile of profiles.rows) {
    const email = String(profile.email).toLowerCase();
    const defaultPassword = String(profile.employee_code).trim().toUpperCase();
    let authUser = profile.auth_user_id
      ? (existingList?.users ?? []).find((u) => u.id === profile.auth_user_id)
      : byEmail.get(email);

    if (!authUser) {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password: defaultPassword,
        email_confirm: true,
        user_metadata: { name: profile.name, workpulse_role: profile.role },
      });
      if (error || !data.user) {
        throw new Error(`Failed to create auth user for ${email}: ${error?.message}`);
      }
      authUser = data.user;
      createdCount++;
    } else if (syncDefaultPasswords || String(authUser.email).toLowerCase() !== email) {
      const { error } = await supabase.auth.admin.updateUserById(authUser.id, {
        email,
        email_confirm: true,
        password: defaultPassword,
        user_metadata: { name: profile.name, workpulse_role: profile.role },
      });
      if (error) {
        throw new Error(`Failed to sync auth user for ${email}: ${error.message}`);
      }
      passwordSyncedCount++;
    }

    if (profile.auth_user_id !== authUser.id) {
      await pg.query(`UPDATE profiles SET auth_user_id = $1 WHERE id = $2`, [
        authUser.id,
        profile.id,
      ]);
      linkedCount++;
    }
  }

  console.log(
    JSON.stringify({
      activeProfiles: profiles.rowCount,
      createdAuthUsers: createdCount,
      linkedProfiles: linkedCount,
      passwordSyncedCount,
    }),
  );

  await pg.end();
}

main().catch((err) => {
  console.error('PROVISION_ERROR:', err.message);
  process.exit(1);
});
