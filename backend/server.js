import express from 'express';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const PORT = process.env.PORT || 4000;
const API_KEY = process.env.API_KEY || 'change_me_for_prod';

const app = express();
app.use(express.json());
app.use(cors());

function apiKeyMiddleware(req, res, next) {
  const key = req.headers['x-api-key'] || req.query.api_key;
  if (!key || key !== API_KEY) return res.status(401).json({ error: 'Missing or invalid API key' });
  next();
}
app.use(apiKeyMiddleware);

let db;
async function initDB() {
  db = await open({ filename: './accounting_full.db', driver: sqlite3.Database });

  await db.exec(`CREATE TABLE IF NOT EXISTS accounts(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE,
    name TEXT,
    type TEXT,
    parent_id INTEGER NULL
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS journal_entries(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT,
    description TEXT,
    reference TEXT
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS journal_lines(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_id INTEGER,
    account_id INTEGER,
    debit REAL DEFAULT 0,
    credit REAL DEFAULT 0,
    narration TEXT
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS customers(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT,
    phone TEXT,
    balance REAL DEFAULT 0
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS suppliers(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT,
    phone TEXT,
    balance REAL DEFAULT 0
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS items(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT UNIQUE,
    name TEXT,
    cost REAL DEFAULT 0,
    price REAL DEFAULT 0,
    qty_on_hand REAL DEFAULT 0
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS invoices(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT UNIQUE,
    type TEXT,
    date TEXT,
    due_date TEXT,
    contact_id INTEGER,
    contact_type TEXT,
    total REAL DEFAULT 0,
    status TEXT DEFAULT 'draft'
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS invoice_lines(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER,
    item_id INTEGER,
    description TEXT,
    qty REAL DEFAULT 1,
    unit_price REAL DEFAULT 0,
    line_total REAL DEFAULT 0
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS payments(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT,
    amount REAL,
    invoice_id INTEGER,
    contact_type TEXT,
    contact_id INTEGER,
    type TEXT
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS stock_movements(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER,
    type TEXT,
    qty REAL,
    date TEXT,
    reference TEXT
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS settings(
    key TEXT PRIMARY KEY,
    value TEXT
  );`);

  const accountCountRow = await db.get('SELECT COUNT(*) as c FROM accounts');
  const accountCount = accountCountRow ? accountCountRow.c : 0;
  if (accountCount === 0) {
    const defaults = [
      ['1000','Cash','asset'],
      ['1100','Accounts Receivable','asset'],
      ['1200','Inventory','asset'],
      ['2000','Accounts Payable','liability'],
      ['3000','Owner Equity','equity'],
      ['4000','Sales Revenue','income'],
      ['5000','COGS','expense'],
      ['6000','Expenses','expense']
    ];
    for (const a of defaults) {
      await db.run('INSERT INTO accounts(code,name,type) VALUES (?,?,?)', a);
    }
    await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('accounts_receivable','1100')");
    await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('sales_revenue','4000')");
    await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('cogs','5000')");
    await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('inventory_account','1200')");
    await db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('accounts_payable','2000')");
  }
}

async function postJournalEntry(date, description, reference, lines, tdb) {
  const conn = tdb || db;
  const totalDebit = lines.reduce((s,l) => s + (parseFloat(l.debit)||0), 0);
  const totalCredit = lines.reduce((s,l) => s + (parseFloat(l.credit)||0), 0);
  if (Math.abs(totalDebit - totalCredit) > 0.01) throw new Error('Entry not balanced');

  const res = await conn.run('INSERT INTO journal_entries(date,description,reference) VALUES (?,?,?)', [date,description,reference]);
  const entryId = res.lastID;
  for (const l of lines) {
    let accountId = l.account_id || null;
    if (!accountId && l.account_code) {
      const acc = await conn.get('SELECT id FROM accounts WHERE code = ?', [l.account_code]);
      if (!acc) throw new Error('Account code not found: ' + l.account_code);
      accountId = acc.id;
    }
    await conn.run('INSERT INTO journal_lines(entry_id,account_id,debit,credit,narration) VALUES (?,?,?,?,?)', [entryId, accountId, l.debit || 0, l.credit || 0, l.narration || null]);
  }
  return entryId;
}

app.get('/accounts', async (req,res) => {
  const rows = await db.all('SELECT * FROM accounts ORDER BY code');
  res.json(rows);
});

app.post('/accounts', async (req,res) => {
  const { code, name, type, parent_id } = req.body;
  await db.run('INSERT INTO accounts(code,name,type,parent_id) VALUES (?,?,?,?)', [code,name,type,parent_id||null]);
  res.json({ success: true });
});

app.get('/customers', async (req,res) => {
  const rows = await db.all('SELECT * FROM customers');
  res.json(rows);
});
app.post('/customers', async (req,res) => {
  const { name, email, phone } = req.body;
  await db.run('INSERT INTO customers(name,email,phone) VALUES (?,?,?)', [name,email,phone]);
  res.json({ success: true });
});

app.get('/suppliers', async (req,res) => {
  const rows = await db.all('SELECT * FROM suppliers');
  res.json(rows);
});
app.post('/suppliers', async (req,res) => {
  const { name, email, phone } = req.body;
  await db.run('INSERT INTO suppliers(name,email,phone) VALUES (?,?,?)', [name,email,phone]);
  res.json({ success: true });
});

app.get('/items', async (req,res) => {
  const rows = await db.all('SELECT * FROM items');
  res.json(rows);
});
app.post('/items', async (req,res) => {
  const { sku, name, cost, price, qty_on_hand } = req.body;
  await db.run('INSERT INTO items(sku,name,cost,price,qty_on_hand) VALUES (?,?,?,?,?)', [sku,name,cost||0,price||0,qty_on_hand||0]);
  res.json({ success: true });
});

app.post('/stock/move', async (req,res) => {
  const { item_id, type, qty, date, reference } = req.body;
  try {
    await db.exec('BEGIN TRANSACTION');
    await db.run('INSERT INTO stock_movements(item_id,type,qty,date,reference) VALUES (?,?,?,?,?)', [item_id,type,qty,date,reference]);
    const item = await db.get('SELECT * FROM items WHERE id = ?', [item_id]);
    if (!item) throw new Error('Item not found');
    let newQty = item.qty_on_hand;
    if (type === 'in') newQty = parseFloat(item.qty_on_hand) + parseFloat(qty);
    else if (type === 'out') newQty = parseFloat(item.qty_on_hand) - parseFloat(qty);
    else newQty = parseFloat(item.qty_on_hand) + parseFloat(qty);
    await db.run('UPDATE items SET qty_on_hand = ? WHERE id = ?', [newQty, item_id]);
    await db.exec('COMMIT');
    res.json({ success: true, newQty });
  } catch (e) {
    await db.exec('ROLLBACK');
    res.status(500).json({ error: e.message });
  }
});

app.post('/invoices', async (req,res) => {
  const payload = req.body;
  try {
    await db.exec('BEGIN TRANSACTION');
    let total = 0;
    const r = await db.run('INSERT INTO invoices(invoice_number,type,date,due_date,contact_id,contact_type,status,total) VALUES (?,?,?,?,?,?,?,?)', [payload.invoice_number,payload.type,payload.date,payload.due_date,payload.contact_id,payload.contact_type,'issued',0]);
    const invoiceId = r.lastID;
    for (const ln of payload.lines) {
      const lineTotal = (parseFloat(ln.qty)||0) * (parseFloat(ln.unit_price)||0);
      total += lineTotal;
      await db.run('INSERT INTO invoice_lines(invoice_id,item_id,description,qty,unit_price,line_total) VALUES (?,?,?,?,?,?)', [invoiceId, ln.item_id, ln.description, ln.qty, ln.unit_price, lineTotal]);
      if (ln.item_id) {
        const item = await db.get('SELECT * FROM items WHERE id = ?', [ln.item_id]);
        if (item) {
          let newQty = item.qty_on_hand;
          if (payload.type === 'sale') newQty = parseFloat(item.qty_on_hand) - parseFloat(ln.qty || 0);
          else if (payload.type === 'purchase') newQty = parseFloat(item.qty_on_hand) + parseFloat(ln.qty || 0);
          await db.run('UPDATE items SET qty_on_hand = ? WHERE id = ?', [newQty, ln.item_id]);
          await db.run('INSERT INTO stock_movements(item_id,type,qty,date,reference) VALUES (?,?,?,?,?)', [ln.item_id, payload.type === 'sale' ? 'out' : 'in', ln.qty, payload.date, payload.invoice_number]);
        }
      }
    }
    await db.run('UPDATE invoices SET total = ? WHERE id = ?', [total, invoiceId]);

    const arSetting = await db.get("SELECT value FROM settings WHERE key='accounts_receivable'");
    const salesSetting = await db.get("SELECT value FROM settings WHERE key='sales_revenue'");
    const apSetting = await db.get("SELECT value FROM settings WHERE key='accounts_payable'");
    const cogsSetting = await db.get("SELECT value FROM settings WHERE key='cogs'");
    const inventorySetting = await db.get("SELECT value FROM settings WHERE key='inventory_account'");

    if (payload.type === 'sale') {
      const lines = [
        { account_code: arSetting.value, debit: total, credit: 0, narration: 'Sale ' + payload.invoice_number },
        { account_code: salesSetting.value, debit: 0, credit: total, narration: 'Sale ' + payload.invoice_number }
      ];
      await postJournalEntry(payload.date, 'Sale ' + payload.invoice_number, payload.invoice_number, lines);
    } else if (payload.type === 'purchase') {
      const lines = [
        { account_code: inventorySetting.value, debit: total, credit: 0, narration: 'Purchase ' + payload.invoice_number },
        { account_code: apSetting.value, debit: 0, credit: total, narration: 'Purchase ' + payload.invoice_number }
      ];
      await postJournalEntry(payload.date, 'Purchase ' + payload.invoice_number, payload.invoice_number, lines);
    }

    await db.exec('COMMIT');
    res.json({ success: true, invoiceId });
  } catch (e) {
    await db.exec('ROLLBACK');
    res.status(500).json({ error: e.message });
  }
});

app.get('/invoices/:id', async (req,res) => {
  const id = req.params.id;
  const inv = await db.get('SELECT * FROM invoices WHERE id = ?', [id]);
  if (!inv) return res.status(404).json({ error: 'Not found' });
  const lines = await db.all('SELECT * FROM invoice_lines WHERE invoice_id = ?', [id]);
  res.json({ invoice: inv, lines });
});

app.post('/payments', async (req,res) => {
  const p = req.body;
  try {
    await db.exec('BEGIN TRANSACTION');
    const r = await db.run('INSERT INTO payments(date,amount,invoice_id,contact_type,contact_id,type) VALUES (?,?,?,?,?,?)', [p.date,p.amount,p.invoice_id,p.contact_type,p.contact_id,p.type]);
    const paymentId = r.lastID;

    if (p.invoice_id) {
      const inv = await db.get('SELECT * FROM invoices WHERE id = ?', [p.invoice_id]);
      if (inv) {
        const sumPayments = await db.get('SELECT SUM(amount) as paid FROM payments WHERE invoice_id = ?', [p.invoice_id]);
        const paid = sumPayments.paid || 0;
        if (paid >= inv.total - 0.001) {
          await db.run("UPDATE invoices SET status='paid' WHERE id = ?", [p.invoice_id]);
        }
      }
    }

    const cashAcc = await db.get("SELECT value FROM settings WHERE key='cash_account'");
    const arAcc = await db.get("SELECT value FROM settings WHERE key='accounts_receivable'");
    const apAcc = await db.get("SELECT value FROM settings WHERE key='accounts_payable'");
    const cashCode = cashAcc ? cashAcc.value : '1000';
    const arCode = arAcc ? arAcc.value : '1100';
    const apCode = apAcc ? apAcc.value : '2000';

    if (p.type === 'receive') {
      const lines = [
        { account_code: cashCode, debit: p.amount, credit: 0, narration: 'Receive ' + (p.invoice_id||'') },
        { account_code: arCode, debit: 0, credit: p.amount, narration: 'Receive ' + (p.invoice_id||'') }
      ];
      await postJournalEntry(p.date, 'Receive ' + (p.invoice_id||''), 'PAY' + paymentId, lines);
    } else if (p.type === 'pay') {
      const lines = [
        { account_code: apCode, debit: p.amount, credit: 0, narration: 'Pay ' + (p.invoice_id||'') },
        { account_code: cashCode, debit: 0, credit: p.amount, narration: 'Pay ' + (p.invoice_id||'') }
      ];
      await postJournalEntry(p.date, 'Pay ' + (p.invoice_id||''), 'PAY' + paymentId, lines);
    }

    await db.exec('COMMIT');
    res.json({ success: true, paymentId });
  } catch (e) {
    await db.exec('ROLLBACK');
    res.status(500).json({ error: e.message });
  }
});

app.post('/journals', async (req,res) => {
  try {
    const id = await postJournalEntry(req.body.date, req.body.description, req.body.reference, req.body.lines);
    res.json({ success: true, entryId: id });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// List journal entries with pagination and optional filters
app.get('/journals', async (req, res) => {
  try {
    let { page = 1, pageSize = 20, startDate, endDate, accountCode } = req.query;
    page = parseInt(page) || 1;
    pageSize = Math.min(parseInt(pageSize) || 20, 200);

    const where = [];
    const params = [];
    if (startDate) {
      where.push('date(date) >= date(?)');
      params.push(startDate);
    }
    if (endDate) {
      where.push('date(date) <= date(?)');
      params.push(endDate);
    }
    if (accountCode) {
      where.push(`id IN (SELECT entry_id FROM journal_lines jl JOIN accounts a ON a.id=jl.account_id WHERE a.code = ?)`);
      params.push(accountCode);
    }

    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const totalRow = await db.get(`SELECT COUNT(*) as c FROM journal_entries ${whereSql}`, params);
    const total = totalRow ? totalRow.c : 0;

    const rows = await db.all(`SELECT * FROM journal_entries ${whereSql} ORDER BY date DESC, id DESC LIMIT ? OFFSET ?`, [...params, pageSize, (page - 1) * pageSize]);
    res.json({ page, pageSize, total, data: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Get a single journal entry with its lines
app.get('/journals/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const entry = await db.get('SELECT * FROM journal_entries WHERE id = ?', [id]);
    if (!entry) return res.status(404).json({ error: 'Not found' });
    const lines = await db.all(`SELECT jl.*, a.code as account_code, a.name as account_name
      FROM journal_lines jl LEFT JOIN accounts a ON a.id = jl.account_id
      WHERE jl.entry_id = ?`, [id]);
    res.json({ entry, lines });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/reports/trial-balance', async (req,res) => {
  const rows = await db.all(`
    SELECT a.code,a.name,a.type,
      IFNULL(SUM(jl.debit),0) as debit,
      IFNULL(SUM(jl.credit),0) as credit
    FROM accounts a
    LEFT JOIN journal_lines jl ON jl.account_id = a.id
    GROUP BY a.id ORDER BY a.code
  `);
  res.json(rows);
});

app.get('/reports/balance-sheet', async (req,res) => {
  const rows = await db.all(`
    SELECT type, SUM(IFNULL(debit,0)) as debit, SUM(IFNULL(credit,0)) as credit FROM (
      SELECT a.type, jl.debit, jl.credit FROM accounts a LEFT JOIN journal_lines jl ON jl.account_id = a.id
    ) GROUP BY type
  `);
  res.json({ snapshotDate: new Date().toISOString().slice(0,10), data: rows });
});

app.get('/reports/ar-aging', async (req,res) => {
  const rows = await db.all("SELECT id,invoice_number,date,due_date,total,status,contact_id FROM invoices WHERE type='sale' AND status!='paid'");
  const today = new Date();
  const out = rows.map(r => {
    const due = r.due_date ? new Date(r.due_date) : null;
    const daysOver = due ? Math.floor((today - due)/(1000*60*60*24)) : null;
    return {...r, daysOver};
  });
  res.json(out);
});

app.get('/reports/ap-aging', async (req,res) => {
  const rows = await db.all("SELECT id,invoice_number,date,due_date,total,status,contact_id FROM invoices WHERE type='purchase' AND status!='paid'");
  const today = new Date();
  const out = rows.map(r => {
    const due = r.due_date ? new Date(r.due_date) : null;
    const daysOver = due ? Math.floor((today - due)/(1000*60*60*24)) : null;
    return {...r, daysOver};
  });
  res.json(out);
});

app.get('/settings', async (req,res) => {
  const rows = await db.all('SELECT * FROM settings');
  res.json(rows);
});
app.post('/settings', async (req,res) => {
  const { key, value } = req.body;
  await db.run('INSERT OR REPLACE INTO settings(key,value) VALUES (?,?)', [key,value]);
  res.json({ success: true });
});

initDB().then(() => {
  app.listen(PORT, () => console.log(`KiloCode Full Accounting API Ready on port ${PORT}`));
}).catch(e => console.error('DB init failed', e));
