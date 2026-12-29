import Link from "next/link";
import { MessageSquareText } from "lucide-react";
import {
  display,
  filters,
  link,
  replyAllowed,
  timestamp,
  PAGE_SIZE,
  type PageProps,
  type Filters,
} from "@/lib/filters";
import { inbox, messages } from "@/lib/queries/records";
import { List, Badge, Contact } from "@/components/workspace/List";
import { Mutation } from "@/components/workspace/Mutation";
import { checkBot, sendReply, updateThread } from "../actions";

const path = "/conversations";
type Thread = Awaited<ReturnType<typeof inbox>>["data"][number];
async function Chat({ thread, f }: { thread: Thread; f: Filters }) {
  const { data, count } = await messages(thread.id, f.messages);
  const locked = thread.customer.opted_out_at
    ? "Customer opted out."
    : !replyAllowed(thread.customer.last_inbound_at)
      ? "The 24-hour reply window is closed."
      : !thread.bot_paused
        ? "Pause the bot to reply as staff."
        : null;
  return (
    <article className="chat">
      <div className="chatHead">
        <Contact person={thread.customer} />
        <div className="actions">
          {thread.unread_count > 0 && (
            <Mutation
              action={updateThread}
              label="Mark read"
              id={thread.id}
              outline
            >
              <input type="hidden" name="action" value="read" />
              <input type="hidden" name="unread" value={thread.unread_count} />
            </Mutation>
          )}
          <Mutation
            action={updateThread}
            label={thread.bot_paused ? "Resume bot" : "Pause bot"}
            id={thread.id}
            outline
          >
            <input
              type="hidden"
              name="action"
              value={thread.bot_paused ? "resume" : "pause"}
            />
          </Mutation>
        </div>
      </div>
      {thread.paused_reason && (
        <div className="reason">Paused · {display(thread.paused_reason)}</div>
      )}
      <div className="messages">
        <div>
          {count > f.messages * PAGE_SIZE && (
            <Link
              href={link(path, f, { id: thread.id, messages: f.messages + 1 })}
            >
              Older messages
            </Link>
          )}
          {data.map((m) => (
            <div key={m.id} className={"bubble " + m.sender}>
              <strong>{display(m.sender)}</strong>
              <p>{m.body || "[" + display(m.type) + "]"}</p>
              <small>
                {timestamp(m.created_at)}
                {m.wa_status && " · " + display(m.wa_status)}
              </small>
            </div>
          ))}
          {f.messages > 1 && (
            <Link
              href={link(path, f, { id: thread.id, messages: f.messages - 1 })}
            >
              Newer messages
            </Link>
          )}
        </div>
      </div>
      <div className="composer">
        {thread.bot_paused && (
          <Mutation
            action={checkBot}
            id={thread.id}
            label="Check connection"
            outline
          />
        )}
        {locked ? (
          <p>{locked}</p>
        ) : (
          <Mutation action={sendReply} label="Send reply" id={thread.id}>
            <textarea
              name="text"
              maxLength={4096}
              required
              placeholder="Write a WhatsApp reply…"
              aria-label="Reply"
            />
          </Mutation>
        )}
      </div>
    </article>
  );
}
export default async function Conversations({ searchParams }: PageProps) {
  const f = filters.parse(await searchParams);
  const { data, count } = await inbox(f);
  const thread = data.find((row) => row.id === f.id);
  return (
    <List
      title="Conversations"
      subtitle="WhatsApp inbox and staff handovers."
      path={path}
      f={f}
      count={count ?? 0}
      statuses={["active", "paused", "unread"]}
    >
      <div className={"inbox " + (thread ? "opened" : "")}>
        <div className="threads">
          {data.map((row) => (
            <Link
              key={row.id}
              href={link(path, f, { id: row.id, messages: 1 })}
              className={row.id === f.id ? "selected" : ""}
            >
              <div>
                <Contact person={row.customer} />
                {row.unread_count > 0 && <b>{row.unread_count}</b>}
              </div>
              <div>
                <small>{timestamp(row.last_message_at)}</small>
                <Badge status={row.bot_paused ? "paused" : "active"} />
              </div>
            </Link>
          ))}
        </div>
        {thread ? (
          <div className="threadView">
            <Link
              className="back"
              href={link(path, f, { id: "", messages: 1 })}
            >
              ← All conversations
            </Link>
            <Chat key={thread.id} thread={thread} f={f} />
          </div>
        ) : (
          <div className="empty">
            <MessageSquareText />
            <h2>Select a conversation</h2>
            <p>Open a customer thread to read or reply.</p>
          </div>
        )}
      </div>
    </List>
  );
}
