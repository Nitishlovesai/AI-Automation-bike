import { ChevronDown } from "lucide-react";
import { ENUMS } from "@shared/constants";
import { display, filters, type PageProps } from "@/lib/filters";
import { bookings } from "@/lib/queries/records";
import { requireStaff } from "@/lib/queries/access";
import { List, Badge, Contact } from "@/components/workspace/List";
import { Mutation } from "@/components/workspace/Mutation";
import { cancelBooking, saveBooking, saveJob, deliver } from "../actions";

export default async function Bookings({ searchParams }: PageProps) {
  const f = filters.parse(await searchParams);
  const { staff } = await requireStaff();
  const writable = staff.role !== "sales";
  const { data, count } = await bookings(f);
  return (
    <List
      path="/bookings"
      f={f}
      count={count ?? 0}
      statuses={ENUMS.booking_status}
      title="Service bookings"
      subtitle={
        writable
          ? "Track workshop progress and update job cards."
          : "View workshop appointments. Service staff manage updates."
      }
    >
      <section className="records">
        <div className="gridRow labels">
          <span>Customer</span>
          <span>Vehicle</span>
          <span>Status</span>
          <span>Appointment · IST</span>
        </div>
        {data.map((row) => (
          <details key={row.id} className="record">
            <summary className="gridRow">
              <Contact person={row.customer} />
              <span>
                {row.vehicle.registration_no ||
                  row.vehicle.model_name_text ||
                  "—"}
                <small>{display(row.service_type)}</small>
              </span>
              <Badge status={row.status} />
              <span>
                {row.slot.slot_date.split("-").reverse().join("-")} ·{" "}
                {row.slot.start_time.slice(0, 5)}
              </span>
              <ChevronDown size={16} />
            </summary>
            <div className="expanded">
              <div className="facts">
                <span>
                  Job card · {row.external_job_card_no || "Unassigned"}
                </span>
                {row.customer_complaint && (
                  <span>Complaint · {row.customer_complaint}</span>
                )}
                {row.km_at_service !== null && (
                  <span>{row.km_at_service.toLocaleString("en-IN")} km</span>
                )}
              </div>
              {writable &&
                !["delivered", "cancelled", "no_show"].includes(row.status) && (
                  <>
                    <Mutation
                      action={saveJob}
                      id={row.id}
                      label="Save job card"
                      outline
                    >
                      <label>
                        External job card number
                        <input
                          name="job"
                          maxLength={100}
                          defaultValue={row.external_job_card_no ?? ""}
                        />
                      </label>
                    </Mutation>
                    <Mutation
                      action={saveBooking}
                      id={row.id}
                      label="Update status"
                    >
                      <label>
                        Service status
                        <select
                          name="status"
                          required
                          defaultValue={
                            row.status === "booked" ? "" : row.status
                          }
                        >
                          <option value="">Select status</option>
                          {ENUMS.booking_status
                            .filter(
                              (s) =>
                                !["booked", "cancelled", "delivered"].includes(
                                  s,
                                ),
                            )
                            .map((s) => (
                              <option key={s} value={s}>
                                {display(s)}
                              </option>
                            ))}
                        </select>
                      </label>
                    </Mutation>
                    <details className="sub">
                      <summary>Complete delivery</summary>
                      <Mutation
                        action={deliver}
                        id={row.id}
                        label="Mark delivered"
                        confirm="Close the booking and create a service record?"
                      >
                        <label>
                          Odometer (km)
                          <input
                            required
                            type="number"
                            name="km"
                            min="0"
                            max="999999999"
                          />
                        </label>
                      </Mutation>
                    </details>
                    {["booked", "confirmed"].includes(row.status) && (
                      <Mutation
                        action={cancelBooking}
                        id={row.id}
                        label="Cancel booking"
                        confirm="Cancel this booking and release its place?"
                        outline
                      />
                    )}
                  </>
                )}
            </div>
          </details>
        ))}
      </section>
    </List>
  );
}
