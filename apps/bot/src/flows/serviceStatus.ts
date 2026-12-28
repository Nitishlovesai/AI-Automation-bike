import { choice, page, done, type Input } from "./common.js";
export async function selectVehicle(x: Input, flow: "status" | "service") {
  const vehicles = await x.db.vehicles(x.id);
  const vehicle = vehicles.find(
    (v) => v.id === (x.step === "vehicle" ? x.pick : x.data.vehicle),
  );
  if (vehicle) return vehicle.id;
  return page(
    x,
    flow,
    "vehicle",
    {},
    x.t.vehicle,
    vehicles.map((v, i) =>
      choice(v.id, v.registration ?? v.model ?? x.t.vehicle + " " + (i + 1)),
    ),
  );
}
export async function serviceStatus(x: Input) {
  const vehicle = await selectVehicle(x, "status");
  if (typeof vehicle !== "string") return vehicle;
  const status = await x.db.status(x.id, vehicle);
  return done(x.t, status ? x.t.status + " — " + x.t[status] : x.t.empty);
}
