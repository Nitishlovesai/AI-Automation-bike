import * as XLSX from "xlsx";
import { importCustomers } from "./apps/bot/src/services/importCustomers.js";
import {
  HEADERS,
  readSheet,
  rejectionCsv,
} from "./scripts/import-excel/workbook.js";
import { randomInt, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { beforeAll, afterAll, test, expect } from "vitest";

const config = {
  port: randomInt(49000, 62000),
  user: "postgres",
  password: randomUUID(),
};
const db = new EmbeddedPostgres({
  ...config,
  databaseDir: mkdtempSync(join(tmpdir(), "showroom-")),
  persistent: false,
  authMethod: "scram-sha-256",
  onLog: () => undefined,
});
const pool = new Pool({ ...config, host: "127.0.0.1", database: "postgres" });
const migrations = "supabase/migrations";
beforeAll(async () => {
  await db.initialise();
  await db.start();
  await pool.query(`
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
create function auth.jwt() returns jsonb language sql as 'select current_setting(''request.jwt.claims'',true)::jsonb';
grant usage on schema auth to authenticated,service_role;
alter default privileges in schema public grant all on tables to authenticated,service_role;
`);
  for (const file of readdirSync(migrations)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await pool.query(readFileSync(join(migrations, file), "utf8"));
  }
  await pool.query(readFileSync("supabase/seed.sql", "utf8"));
}, 60000);
afterAll(async () => {
  await pool.end();
  await db.stop();
}, 30000);

async function run(
  role: "service_role" | "authenticated" | "anon",
  sql: string,
  sub?: string,
) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("set local role " + role);
    await client.query(
      "select set_config('request.jwt.claims',$1,true),set_config('request.jwt.claim.sub',$2,true)",
      [JSON.stringify({ role }), sub ?? ""],
    );
    const result = await client.query(sql);
    await client.query("commit");
    return result.rows;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

test("all 24 public tables have RLS", async () => {
  const result = await pool.query(
    "select * from pg_tables where schemaname='public' and rowsecurity",
  );
  expect(result.rowCount).toBe(24);
});

test("duplicate first contact commits exactly once", async () => {
  const phone = readFileSync("supabase/seed.sql", "utf8").match(
    /inbound tests: (91\d{10})/,
  )?.[1];
  expect(phone).toBeDefined();
  const sql = `select public.accept_inbound_message('test-id','${phone}', 'text',now()) as id`;
  const results = await Promise.all([
    run("service_role", sql),
    run("service_role", sql),
  ]);
  expect(results.flat().filter((row) => row.id)).toHaveLength(1);
  expect(
    (
      await pool.query(
        "select c.id from customers c join conversations v on v.customer_id=c.id join leads l on l.customer_id=c.id join messages m on m.conversation_id=v.id where c.phone=$1 and v.unread_count=1",
        [phone],
      )
    ).rowCount,
  ).toBe(1);
  await expect(run("authenticated", sql)).rejects.toThrow(/permission denied/);
});

test("direct workflow edits are denied", async () => {
  for (const role of ["authenticated", "service_role"] as const) {
    for (const sql of [
      "update service_slots set booked_count=0",
      "update sales set lead_id=null",
      "delete from bike_models",
      "insert into service_bookings default values",
    ]) {
      await expect(run(role, sql)).rejects.toThrow(/permission denied/);
    }
  }
  await expect(
    run("authenticated", "select generate_service_slots(1)"),
  ).rejects.toThrow("NOT_ALLOWED");
});

test("competing customers cannot overbook, cancellation releases capacity once", async () => {
  const {
    rows: [slot],
  } = await pool.query(
    "update service_slots set capacity=1 where id=(select id from service_slots where slot_date>current_date+1 limit 1) returning id",
  );
  await pool.query(
    "insert into customer_vehicles(customer_id,variant_id) select c.id,v.variant_id from customers c cross join customer_vehicles v where c.id<>v.customer_id limit 1",
  );
  const bikes = await pool.query(
    "select id,customer_id from customer_vehicles limit 2",
  );
  const attempts = await Promise.allSettled(
    bikes.rows.map((bike) =>
      run(
        "service_role",
        `select book_service_slot('${bike.customer_id}','${bike.id}','${slot.id}','free')`,
      ),
    ),
  );
  expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1);
  expect(attempts.find((a) => a.status === "rejected")?.reason.message).toBe(
    "SLOT_FULL",
  );
  const booking = (await pool.query("select id from service_bookings")).rows[0];
  await expect(
    run("service_role", "update service_bookings set status='cancelled'"),
  ).rejects.toThrow("USE_BOOKING_RPC");
  const cancel = `select cancel_service_booking('${booking.id}')`;
  await run("service_role", cancel);
  await expect(run("service_role", cancel)).rejects.toThrow(
    "BOOKING_NOT_CANCELLABLE",
  );
  expect(
    (
      await pool.query("select booked_count from service_slots where id=$1", [
        slot.id,
      ])
    ).rows[0].booked_count,
  ).toBe(0);
});

test("profile visibility follows active role", async () => {
  const staff = ["owner", "sales", "service", "sales"].map(() => randomUUID());
  for (const [i, role] of ["owner", "sales", "service", "sales"].entries()) {
    await pool.query("insert into auth.users values ($1)", [staff[i]]);
    await pool.query(
      "insert into staff_profiles(id,full_name,role,is_active) values ($1,$2,$2::text::staff_role,$3)",
      [staff[i], role, i !== 3],
    );
  }
  for (const [i, id] of staff.entries()) {
    expect(
      await run("authenticated", "select * from staff_profiles", id),
    ).toHaveLength([4, 1, 1, 0][i]);
  }
  await expect(run("anon", "select * from staff_profiles")).rejects.toThrow(
    /permission denied/,
  );
  await expect(
    run("authenticated", "select generate_service_slots(1)", staff[1]),
  ).rejects.toThrow("NOT_ALLOWED");
  await run("authenticated", "select generate_service_slots(1)", staff[2]);
});

test("sale requires a matching lead and creates its vehicle", async () => {
  const record = `select record_sale(l.customer_id,v.id,gen_random_uuid()::text,current_date,l.id)
from leads l cross join bike_variants v where l.status='new' limit 1`;
  await expect(
    run("service_role", "update leads set status='won'"),
  ).rejects.toThrow("LEAD_WON_REQUIRES_SALE");
  await expect(
    run("service_role", "update leads set status='lost'"),
  ).rejects.toThrow(/check constraint/);
  await expect(
    run("service_role", record.replace("l.customer_id", "gen_random_uuid()")),
  ).rejects.toThrow("LEAD_CUSTOMER_MISMATCH");
  await run("service_role", record);
  expect(
    (
      await pool.query(
        "select s.id from sales s join leads l on l.id=s.lead_id join customer_vehicles v on v.id=s.vehicle_id where l.status='won' and v.customer_id=l.customer_id",
      )
    ).rowCount,
  ).toBe(1);
});

test("delivery creates one service record and recalculates due data", async () => {
  const [booking] = await run(
    "service_role",
    `select book_service_slot(v.customer_id,v.id,s.id,'paid') as id from customer_vehicles v cross join service_slots s where s.slot_date>current_date+1 and v.services_done_count>0 limit 1`,
  );
  const deliver = `select record_service_delivery('${booking.id}',(select max(km) from vehicle_service_records))`;
  await run("service_role", deliver);
  await expect(run("service_role", deliver)).rejects.toThrow("BOOKING_CLOSED");
  expect(
    (
      await pool.query(
        "select r.id from vehicle_service_records r join customer_vehicles v on r.vehicle_id=v.id where r.booking_id=$1 and v.services_done_count=2 and v.next_service_due_date is not null",
        [booking.id],
      )
    ).rowCount,
  ).toBe(1);
});

test("Excel preview, reviewed merge and repeat import preserve consent and ownership", async () => {
  const seed = readFileSync("supabase/seed.sql", "utf8");
  const phone = seed.match(/Excel phone: (\d+)/)?.[1];
  const registrations = seed.match(/Excel registrations: (\w+) (\w+)/);
  if (!phone || !registrations) throw Error("Missing fake input");
  const {
    rows: [existing],
  } = await pool.query(
    "select phone,name from customers where opted_in limit 1",
  );
  const {
    rows: [model],
  } = await pool.query("select name from bike_models limit 1");
  const book = XLSX.read(readFileSync("docs/import-template.xlsx"), {
    type: "buffer",
  });
  const sheet = book.Sheets[book.SheetNames[0]];
  const first = {
    phone: Number(phone.slice(2)),
    model: model.name,
    registration_no: registrations[1].toLowerCase(),
    purchase_date: "29-02-2024",
  };
  XLSX.utils.sheet_add_json(
    sheet,
    [
      first,
      { ...first, phone: "+" + phone },
      { ...first, registration_no: registrations[2], purchase_date: 45351 },
      { phone: existing.phone, area: existing.name },
      { ...first, phone: existing.phone },
      { phone: "bad", name: "=1+1" },
      { ...first, purchase_date: "31-02-2024" },
      { phone, model: model.name },
      { phone: existing.phone, name: "!" + existing.name },
    ],
    { header: [...HEADERS], skipHeader: true, origin: "A2" },
  );
  const workbook = readSheet(
    XLSX.write(book, { type: "buffer", bookType: "xlsx" }),
  );
  const preview = await importCustomers(pool, workbook);
  expect(preview.summary).toEqual({
    total: 9,
    newCustomers: 1,
    updatedCustomers: 1,
    newBikes: 2,
    updatedBikes: 0,
    unchanged: 1,
    rejected: 5,
  });
  expect(preview.rejected.map((r) => r.row)).toEqual([6, 7, 8, 9, 10]);
  const csv = rejectionCsv(preview.rejected);
  expect(csv).toContain("Bike belongs to another customer");
  expect(csv).toContain("'=1+1");
  expect(csv).toContain("Invalid date");
  await expect(
    importCustomers(
      pool,
      { ...workbook, accepted: workbook.accepted.slice(1) },
      preview.token,
    ),
  ).rejects.toThrow("Review changed");
  // Simulate a vehicle write failure after the customer inserts and updates.
  await pool.query(`
    create function pg_temp.refuse_vehicle() returns trigger language plpgsql as $$
    begin raise exception 'SIMULATED_FAILURE'; end $$;
    create trigger refuse_vehicle before insert on customer_vehicles
    for each row execute function pg_temp.refuse_vehicle();
  `);
  try {
    await expect(
      importCustomers(pool, workbook, preview.token),
    ).rejects.toThrow("SIMULATED_FAILURE");
  } finally {
    await pool.query("drop trigger refuse_vehicle on customer_vehicles");
  }
  expect(
    (await pool.query("select id from customers where phone=$1", [phone]))
      .rowCount,
  ).toBe(0);
  await importCustomers(pool, workbook, preview.token);
  const linked = await pool.query(
    "select c.opted_in,c.source,v.registration_no,v.purchase_date::text as purchased from customers c join customer_vehicles v on c.id=v.customer_id where c.phone=$1 order by v.registration_no",
    [phone],
  );
  expect(linked.rows).toEqual(
    registrations.slice(1).map((registration_no) => ({
      registration_no,
      source: "excel_import",
      opted_in: false,
      purchased: "2024-02-29",
    })),
  );
  expect(
    (
      await pool.query("select opted_in,area from customers where phone=$1", [
        existing.phone,
      ])
    ).rows[0],
  ).toEqual({ opted_in: true, area: existing.name });
  await expect(importCustomers(pool, workbook, preview.token)).rejects.toThrow(
    "Review changed",
  );
  const repeat = await importCustomers(pool, workbook);
  expect(repeat.summary).toEqual({
    ...preview.summary,
    newCustomers: 0,
    updatedCustomers: 0,
    newBikes: 0,
    unchanged: 4,
  });
});
