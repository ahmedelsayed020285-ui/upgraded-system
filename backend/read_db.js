import sqlite3 from 'sqlite3';
import { open } from 'sqlite';

async function readDb() {
  const db = await open({ filename: './accounting_full.db', driver: sqlite3.Database });

  const entries = await db.all('SELECT * FROM journal_entries ORDER BY date DESC, id DESC');
  const lines = await db.all(`SELECT jl.*, a.code as account_code, a.name as account_name
    FROM journal_lines jl LEFT JOIN accounts a ON a.id = jl.account_id ORDER BY jl.entry_id, jl.id`);

  console.log(JSON.stringify({ entries, lines }, null, 2));
  await db.close();
}

readDb().catch(e => { console.error('READ_DB_ERROR', e); process.exit(1); });
