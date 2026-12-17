const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

async function main() {
  const cmd = process.argv[2] || 'inspect';
  const uri = process.env.DATABASE_URL;
  if (!uri) {
    console.error('Missing DATABASE_URL');
    process.exit(1);
  }
  const client = new Client({
    connectionString: uri,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();

  if (cmd === 'inspect') {
    const tables = await client.query(
      `SELECT schemaname, tablename, rowsecurity FROM pg_tables WHERE schemaname IN ('public','supabase_migrations','storage') ORDER BY 1,2`,
    );
    const roles = await client.query(
      `SELECT rolname, rolsuper, rolbypassrls, rolcanlogin FROM pg_roles WHERE rolname IN ('postgres','workpulse_app','anon','authenticated','service_role') ORDER BY 1`,
    );
    const funcs = await client.query(
      `SELECT n.nspname AS schema, p.proname AS name FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' ORDER BY 2`,
    );
    const triggers = await client.query(
      `SELECT event_object_table AS table_name, trigger_name FROM information_schema.triggers WHERE trigger_schema = 'public' ORDER BY 1,2`,
    );
    const policies = await client.query(
      `SELECT tablename, policyname, cmd FROM pg_policies WHERE schemaname = 'public' ORDER BY 1,2`,
    );
    const fks = await client.query(
      `SELECT COUNT(*)::int AS count FROM information_schema.table_constraints WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY'`,
    );
    const indexes = await client.query(
      `SELECT COUNT(*)::int AS count FROM pg_indexes WHERE schemaname = 'public'`,
    );
    const buckets = await client.query(
      `SELECT id, name, public FROM storage.buckets ORDER BY id`,
    ).catch(() => ({ rows: [] }));

    console.log(JSON.stringify({
      tables: tables.rows,
      roles: roles.rows,
      functions: funcs.rows,
      triggers: triggers.rows,
      policiesCount: policies.rows.length,
      foreignKeysCount: fks.rows[0]?.count ?? 0,
      indexesCount: indexes.rows[0]?.count ?? 0,
      storageBuckets: buckets.rows,
    }, null, 2));
  } else if (cmd === 'apply') {
    const file = process.argv[3];
    const sql = fs.readFileSync(path.resolve(file), 'utf8');
    await client.query(sql);
    console.log('APPLIED:', path.basename(file));
  }

  await client.end();
}

main().catch((err) => {
  console.error('DB_ERROR:', err.message);
  process.exit(1);
});
