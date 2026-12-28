import Link from "next/link";
import { Search, ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { type Filters, link, PAGE_SIZE, display } from "@/lib/filters";
import { Button } from "../ui/button";
import { Refresh } from "./Refresh";
type Listing = {
  title: string;
  subtitle: string;
  path: string;
  f: Filters;
  statuses: readonly string[];
  count: number;
  children: React.ReactNode;
};
export function List({
  title,
  subtitle,
  path,
  f,
  statuses,
  count,
  children,
}: Listing) {
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  return (
    <>
      <header className="heading">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <Refresh />
      </header>
      <form className="filters" action={path} key={JSON.stringify(f)}>
        <label className="search">
          <Search size={17} />
          <input
            aria-label="Search by name or phone"
            placeholder="Search name or phone"
            name="q"
            maxLength={80}
            defaultValue={f.q}
          />
        </label>
        <select
          aria-label="Filter by status"
          name="status"
          defaultValue={f.status}
        >
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {display(s)}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Filter by date"
          name="date"
          defaultValue={f.date}
        />
        <Button>Apply</Button>
        {(f.status || f.date || f.q) && <Link href={path}>Clear</Link>}
      </form>
      {count && f.p <= pages ? (
        children
      ) : (
        <div className="empty">
          <Inbox />
          <h2>
            {f.q || f.status || f.date || f.p > 1
              ? "No matches found"
              : "No records yet"}
          </h2>
          <p>
            {f.q || f.status || f.date || f.p > 1 ? (
              <Link href={path}>Show all records</Link>
            ) : (
              "New records will appear here."
            )}
          </p>
        </div>
      )}
      <footer className="pagination">
        <span>
          {count} {count === 1 ? "record" : "records"}
        </span>
        <span>
          Page {f.p} of {pages}
        </span>
        {[f.p - 1, f.p + 1].map((p) => {
          const icon = p < f.p ? <ChevronLeft /> : <ChevronRight />;
          return p > 0 && p <= pages ? (
            <Link
              aria-label={p < f.p ? "Previous page" : "Next page"}
              key={p}
              href={link(path, f, { p, id: "", messages: 1 })}
            >
              {icon}
            </Link>
          ) : (
            <button disabled key={p} aria-label="Unavailable">
              {icon}
            </button>
          );
        })}
      </footer>
    </>
  );
}
export function Contact({
  person,
}: {
  person: { name: string | null; phone: string };
}) {
  return (
    <span className="contact">
      <strong>{person.name || "WhatsApp customer"}</strong>
      <small>
        +91 {person.phone.slice(2, 7)} {person.phone.slice(7)}
      </small>
    </span>
  );
}
export function Badge({ status }: { status: string }) {
  return <span className={"badge " + status}>{display(status)}</span>;
}
