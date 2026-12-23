"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { ApiError, unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { time, when } from "@/lib/format";
import { useBusiness } from "@/components/dashboard/BusinessContext";
import { PageTitle } from "@/components/dashboard/Shell";
import { Avatar, Empty, ErrorState, ListSkeleton } from "@/components/ui";

const CHANNEL: Record<string, string> = { whatsapp: "WhatsApp", sms: "Text", app: "Kerbstall" };

export default function InboxPage() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["inbox", business.id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/conversations", { params: { path: { businessId: business.id! } } })), refetchInterval: 15_000 });
  return (
    <>
      <PageTitle title="Inbox" sub="Kerbstall messages, texts and WhatsApp in one place" />
      <div className="grid-2" style={{ gridTemplateColumns: "minmax(260px, 340px) 1fr", alignItems: "start" }}>
        <div className="card list" style={{ padding: 0 }}>
          {list.isLoading && <div style={{ padding: 16 }}><ListSkeleton /></div>}
          {list.isError && <ErrorState retry={() => list.refetch()} />}
          {list.data?.length === 0 && <Empty title="No messages yet" />}
          {list.data?.map((c) => (
            <button key={c.id} onClick={() => setOpen(c.id!)} className="list-row" style={{ width: "100%", padding: "12px 14px", background: open === c.id ? "var(--bg)" : "transparent", border: 0, textAlign: "left", cursor: "pointer" }} aria-current={open === c.id}>
              <Avatar name={c.contact?.name} size={36} />
              <div className="grow stack">
                <span className="row between"><strong className="body">{c.contact?.name}</strong><span className="caption faint">{time(c.lastMessageAt)}</span></span>
                <span className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.preview}</span>
              </div>
              {c.unread ? <span className="badge">{c.unread}</span> : null}
            </button>
          ))}
        </div>
        {open ? <Thread id={open} /> : <div className="card"><Empty title="Pick a conversation" /></div>}
      </div>
    </>
  );
}

function Thread({ id }: { id: string }) {
  const { api } = useAuth();
  const { business } = useBusiness();
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const params = { path: { businessId: business.id!, id } };
  const t = useQuery({ queryKey: ["thread", id], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/conversations/{id}", { params })), refetchInterval: 10_000 });
  const send = useMutation({
    mutationFn: (text: string) => unwrap(api.POST("/v1/business/{businessId}/conversations/{id}/messages", { params, body: { body: text } })),
    onSuccess: (r) => {
      setBody("");
      setNote(r.sentAsTemplate ? "Sent as a WhatsApp template because their 24-hour window has closed." : null);
      void qc.invalidateQueries({ queryKey: ["thread", id] });
      void qc.invalidateQueries({ queryKey: ["inbox", business.id] });
    },
  });
  const draft = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/assistant/reply-draft", { params: { path: { businessId: business.id! } }, body: { conversationId: id } })),
    onSuccess: (a) => setBody(a.text ?? ""),
    onError: (e) => setNote(e instanceof ApiError ? e.message : "No draft right now"),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (body.trim()) send.mutate(body.trim());
  }
  if (t.isLoading) return <div className="card"><ListSkeleton /></div>;
  if (t.isError || !t.data) return <ErrorState retry={() => t.refetch()} />;
  const c = t.data.conversation;
  return (
    <section className="card stack gap-12" aria-label={`Conversation with ${c?.contact?.name}`}>
      <div className="row between">
        <h2 className="heading">{c?.contact?.name}</h2>
        <span className="badge neutral">{CHANNEL[c?.channel ?? ""] ?? c?.channel}</span>
      </div>
      <ol className="stack gap-8" style={{ listStyle: "none", padding: 0, margin: 0, maxHeight: 460, overflowY: "auto" }} aria-live="polite">
        {[...(t.data.messages ?? [])].reverse().map((m) => (
          <li key={m.id} style={{ alignSelf: m.mine ? "flex-end" : "flex-start", maxWidth: "78%", background: m.mine ? "var(--accent)" : "var(--bg)", color: m.mine ? "var(--white)" : "var(--ink)", padding: "10px 14px", borderRadius: 14 }}>
            <p className="body" style={{ whiteSpace: "pre-wrap" }}>{m.body}</p>
            <p className="caption" style={{ opacity: 0.7, marginTop: 4 }}>{when(m.createdAt)}</p>
          </li>
        ))}
      </ol>
      {c?.channel === "whatsapp" && !c.windowOpen && <p className="note">Their 24-hour WhatsApp window is closed. Your message goes out as an approved template.</p>}
      {note && <p className="small muted" role="status">{note}</p>}
      <form className="stack gap-8" onSubmit={submit}>
        <label htmlFor="reply" className="sr-only">Reply</label>
        <textarea id="reply" className="textarea" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a reply" maxLength={2000} />
        <div className="row gap-8">
          <button type="button" className="btn btn-quiet btn-small" onClick={() => draft.mutate()} disabled={draft.isPending}>
            <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" /> {draft.isPending ? "Drafting" : "Draft a reply"}
          </button>
          <span className="spacer" />
          <button className="btn btn-primary btn-small" disabled={send.isPending || !body.trim()}>Send</button>
        </div>
      </form>
    </section>
  );
}
