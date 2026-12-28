import { ChevronDown } from "lucide-react";
import { ENUMS } from "@shared/constants";
import { display, filters, timestamp, type PageProps } from "@/lib/filters";
import { leads, variants } from "@/lib/queries/records";
import { List, Badge, Contact } from "@/components/workspace/List";
import { Mutation } from "@/components/workspace/Mutation";
import { saveLead, recordSale } from "../actions";

export default async function Leads({ searchParams }: PageProps) {
  const f = filters.parse(await searchParams);
  const { data, count } = await leads(f);
  const options = data.length ? await variants() : [];
  return (
    <List
      path="/leads"
      f={f}
      count={count ?? 0}
      statuses={ENUMS.lead_status}
      title="Leads"
      subtitle="Manage enquiries and record sales."
    >
      <section className="records">
        <div className="gridRow labels">
          <span>Customer</span>
          <span>Bike interest</span>
          <span>Stage</span>
          <span>Received · IST</span>
        </div>
        {data.map((row) => {
          const closed = ["won", "lost"].includes(row.status);
          return (
            <details key={row.id} className="record">
              <summary className="gridRow">
                <Contact person={row.customer} />
                <span>
                  {row.model?.name ?? "Unspecified"}
                  <small>
                    {[row.variant?.variant_name, row.preferred_color]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                <Badge status={row.status} />
                <span>{timestamp(row.created_at)}</span>
                <ChevronDown size={16} />
              </summary>
              <div className="expanded">
                <div className="facts">
                  <span>Source · {display(row.source)}</span>
                  {row.budget_inr && (
                    <span>
                      Budget · ₹{row.budget_inr.toLocaleString("en-IN")}
                    </span>
                  )}
                  {row.finance_needed && (
                    <span>
                      Finance requested ·{" "}
                      {row.finance_notes || "Payment undecided"}
                    </span>
                  )}
                  {row.exchange_needed && (
                    <span>
                      Exchange ·{" "}
                      {row.exchange_details &&
                      typeof row.exchange_details === "object"
                        ? Object.entries(row.exchange_details)
                            .map(([k, v]) => display(k) + " " + String(v))
                            .join(" · ")
                        : "Requested"}
                    </span>
                  )}
                  {row.lost_reason && (
                    <span>Lost · {display(row.lost_reason)}</span>
                  )}
                </div>
                {!closed && (
                  <>
                    <Mutation action={saveLead} label="Save stage" id={row.id}>
                      <label>
                        Stage
                        <select name="status" defaultValue={row.status}>
                          {ENUMS.lead_status
                            .filter((s) => s !== "won")
                            .map((s) => (
                              <option value={s} key={s}>
                                {display(s)}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Loss reason
                        <select name="reason">
                          <option value="">If lost</option>
                          {ENUMS.lost_reason.map((s) => (
                            <option key={s} value={s}>
                              {display(s)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </Mutation>
                    <details className="sub">
                      <summary>Record sale & mark won</summary>
                      {options.length ? (
                        <Mutation
                          id={row.id}
                          action={recordSale}
                          label="Record sale"
                          confirm="Create the customer vehicle and mark this lead won?"
                        >
                          <label>
                            Variant
                            <select
                              name="variant"
                              required
                              defaultValue={row.interested_variant_id ?? ""}
                            >
                              <option value="">Choose variant</option>
                              {options.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.model.name} · {o.variant_name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Chassis number
                            <input name="chassis" maxLength={80} required />
                          </label>
                          <label>
                            Sale date
                            <input name="date" type="date" required />
                          </label>
                        </Mutation>
                      ) : (
                        <p>
                          Add an active bike variant to the catalog before
                          recording a sale.
                        </p>
                      )}
                    </details>
                  </>
                )}
              </div>
            </details>
          );
        })}
      </section>
    </List>
  );
}
