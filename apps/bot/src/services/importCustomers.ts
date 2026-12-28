import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type {
  ImportRow,
  ImportSheet,
} from "../../../../packages/shared/src/schemas.js";

type Customer = {
  id: string;
  phone: string;
  name: string | null;
  area: string | null;
  city: string | null;
  address: string | null;
  active: boolean;
};
type Bike = {
  id: string;
  customer_id: string;
  registration_no: string | null;
  chassis_no: string | null;
  model_name_text: string | null;
  purchase_date: string | null;
  active: boolean;
};
const fields = ["name", "area", "city", "address"] as const;
const cleanId = (value: string) => value.toUpperCase().replace(/[ -]/g, "");
const conflict = (a?: string | null, b?: string | null) =>
  a && b && a.trim().toLowerCase() !== b.trim().toLowerCase();

async function load(client: PoolClient, rows: ImportRow[]) {
  const customers = await client.query<Customer>(
    `
select id,phone,name,area,city,address,(is_active and deleted_at is null) active
from public.customers where phone=any($1::text[]) `,
    [rows.map((r) => r.phone)],
  );
  const bikes = await client.query<Bike>(
    `
select id,customer_id,registration_no,chassis_no,model_name_text,to_char(purchase_date,'YYYY-MM-DD') purchase_date,is_active active
from public.customer_vehicles
where translate(upper(registration_no),' -','')=any($1::text[])
or translate(upper(chassis_no),' -','')=any($2::text[])`,
    [
      rows.map((r) => r.registration_no).filter(Boolean),
      rows.map((r) => r.chassis_no).filter(Boolean),
    ],
  );
  return { customers: customers.rows, bikes: bikes.rows };
}

function plan(sheet: ImportSheet, existing: Awaited<ReturnType<typeof load>>) {
  const customers = new Map(existing.customers.map((c) => [c.phone, c]));
  const index = new Map<string, Bike | null>();
  function remember(key: string, bike: Bike) {
    const other = index.get(key);
    index.set(key, other === undefined || other?.id === bike.id ? bike : null);
  }
  function register(bike: Bike) {
    if (bike.registration_no)
      remember("r" + cleanId(bike.registration_no), bike);
    if (bike.chassis_no) remember("c" + cleanId(bike.chassis_no), bike);
  }
  existing.bikes.forEach(register);
  const rejected = [...sheet.rejected];
  const changedCustomers = new Map<string, Customer>();
  const changedBikes = new Map<string, Bike>();
  let unchanged = 0;
  for (const { row, cells, data } of sheet.accepted) {
    const reject = (reason: string) => rejected.push({ row, cells, reason });
    const old = customers.get(data.phone);
    if (old && !old.active) {
      reject("Inactive customer");
      continue;
    }
    const customer: Customer = old
      ? { ...old }
      : {
          id: "new:" + row,
          phone: data.phone,
          name: null,
          area: null,
          city: null,
          address: null,
          active: true,
        };
    const field = fields.find((k) => conflict(customer[k], data[k]));
    if (field) {
      reject("Conflicting customer " + field);
      continue;
    }
    for (const k of fields) customer[k] ??= data[k] ?? null;
    let changed = false;
    if (data.model) {
      const reg = data.registration_no
        ? index.get("r" + data.registration_no)
        : undefined;
      const chassis = data.chassis_no
        ? index.get("c" + data.chassis_no)
        : undefined;
      if (
        reg === null ||
        chassis === null ||
        (reg && chassis && reg.id !== chassis.id)
      ) {
        reject("Ambiguous bike identifiers");
        continue;
      }
      const prior = reg ?? chassis;
      if (prior && prior.customer_id !== customer.id) {
        reject("Bike belongs to another customer");
        continue;
      }
      if (
        prior &&
        (!prior.active ||
          conflict(prior.model_name_text, data.model) ||
          conflict(prior.purchase_date, data.purchase_date) ||
          (prior.registration_no &&
            data.registration_no &&
            cleanId(prior.registration_no) !== data.registration_no) ||
          (prior.chassis_no &&
            data.chassis_no &&
            cleanId(prior.chassis_no) !== data.chassis_no))
      ) {
        reject("Inactive bike or conflicting vehicle details");
        continue;
      }
      const bike: Bike = {
        id: prior?.id ?? "new:" + row,
        customer_id: customer.id,
        registration_no: prior?.registration_no ?? data.registration_no ?? null,
        chassis_no: prior?.chassis_no ?? data.chassis_no ?? null,
        model_name_text: prior?.model_name_text ?? data.model,
        purchase_date: prior?.purchase_date ?? data.purchase_date ?? null,
        active: true,
      };
      if (
        !prior ||
        bike.registration_no !== prior.registration_no ||
        bike.chassis_no !== prior.chassis_no ||
        bike.model_name_text !== prior.model_name_text ||
        bike.purchase_date !== prior.purchase_date
      ) {
        register(bike);
        changedBikes.set(bike.id, bike);
        changed = true;
      }
    }
    if (!old || fields.some((k) => customer[k] !== old[k])) {
      customers.set(customer.phone, customer);
      changedCustomers.set(customer.id, customer);
      changed = true;
    }
    if (!changed) unchanged++;
  }
  return {
    customers: [...changedCustomers.values()],
    bikes: [...changedBikes.values()],
    unchanged,
    rejected: rejected.sort((a, b) => a.row - b.row),
  };
}

type Plan = ReturnType<typeof plan>;
const isNew = (row: { id: string }) => row.id.startsWith("new:");

async function save(client: PoolClient, changes: Plan) {
  const ids = new Map<string, string>();
  for (const c of changes.customers) {
    const values = [c.name, c.area, c.city, c.address];
    const result = isNew(c)
      ? await client.query<{ id: string }>(
          `insert into public.customers(name,area,city,address,phone,source,opted_in)
values ($1,$2,$3,$4,$5,'excel_import',false) returning id`,
          [...values, c.phone],
        )
      : await client.query<{ id: string }>(
          "update public.customers set name=$1,area=$2,city=$3,address=$4 where id=$5 returning id",
          [...values, c.id],
        );
    if (result.rowCount !== 1) throw Error("Customer write failed");
    ids.set(c.id, result.rows[0].id);
  }
  for (const b of changes.bikes) {
    const values = [
      b.registration_no,
      b.chassis_no,
      b.model_name_text,
      b.purchase_date,
    ];
    const result = isNew(b)
      ? await client.query<{ id: string }>(
          `insert into public.customer_vehicles(registration_no,chassis_no,model_name_text,purchase_date,customer_id)
values ($1,$2,$3,$4,$5) returning id`,
          [...values, ids.get(b.customer_id) ?? b.customer_id],
        )
      : await client.query<{ id: string }>(
          `update public.customer_vehicles set registration_no=$1,chassis_no=$2,model_name_text=$3,purchase_date=$4 where id=$5 returning id`,
          [...values, b.id],
        );
    if (result.rowCount !== 1) throw Error("Bike write failed");
  }
}

export async function importCustomers(
  pool: Pool,
  sheet: ImportSheet,
  approval?: string,
) {
  const client = await pool.connect();
  try {
    await client.query(
      approval === undefined
        ? "begin isolation level repeatable read read only"
        : "begin isolation level serializable",
    );
    const changes = plan(
      sheet,
      await load(
        client,
        sheet.accepted.map((r) => r.data),
      ),
    );
    const { host, port, database, user } = pool.options;
    const token = createHash("sha256")
      .update(JSON.stringify([host, port, database, user, sheet, changes]))
      .digest("hex");
    const { customers, bikes, rejected, unchanged } = changes;
    const newCustomers = customers.filter(isNew).length;
    const newBikes = bikes.filter(isNew).length;
    const summary = {
      total: sheet.accepted.length + sheet.rejected.length,
      newCustomers,
      updatedCustomers: customers.length - newCustomers,
      newBikes,
      updatedBikes: bikes.length - newBikes,
      unchanged,
      rejected: rejected.length,
    };
    if (approval !== undefined) {
      if (approval !== token) throw Error("Review changed");
      await save(client, changes);
    }
    await client.query("commit");
    return { summary, rejected, token };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
