"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Mail, Phone, Trash2 } from "lucide-react";
import { unwrap, type Schemas } from "@plug/api-client";
import { useAuth } from "@/lib/auth";
import { when } from "@/lib/format";
import { useBusiness } from "@/components/dashboard/BusinessContext";
import { Empty, ErrorState, ListSkeleton } from "@/components/ui";

type Inbox = Schemas["SiteMessageServiceInbox"];
type Message = Schemas["SiteMessageServiceMessageView"];

/** Messages and sign-ups from the site's forms. Shared with the tab's unread count. */
export function useSiteMessages() {
  const { api } = useAuth();
  const { business } = useBusiness();
  return useQuery({
    queryKey: ["site-messages", business.id],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/site/messages", { params: { path: { businessId: business.id! } } })),
    refetchInterval: 60_000,
    // Opening the tab always shows what came in since, whatever the app-wide cache time.
    refetchOnMount: "always",
  });
}

function csv(rows: Message[]) {
  const cell = (v?: string | null) => `"${(v ?? "").replace(/"/g, '""')}"`;
  return ["email,signed up", ...rows.map((m) => `${cell(m.email)},${cell(m.createdAt)}`)].join("\n");
}

export function SiteMessages() {
  const { api } = useAuth();
  const { business } = useBusiness();
  const qc = useQueryClient();
  const q = useSiteMessages();
  const [filter, setFilter] = useState<"all" | "contact" | "signup">("all");
  const [open, setOpen] = useState<string | null>(null);
  const path = (id: string) => ({ params: { path: { businessId: business.id!, id } } });
  const set = (data: Inbox) => qc.setQueryData(["site-messages", business.id], data);
  const read = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) =>
      unwrap(api.POST("/v1/business/{businessId}/site/messages/{id}/read", { params: { path: { businessId: business.id!, id }, query: { read: value } } })),
    onSuccess: set,
  });
  const remove = useMutation({ mutationFn: (id: string) => unwrap(api.DELETE("/v1/business/{businessId}/site/messages/{id}", path(id))), onSuccess: set });

  if (q.isLoading) return <ListSkeleton />;
  if (q.isError || !q.data) return <ErrorState retry={() => q.refetch()} />;
  const all = q.data.messages ?? [];
  const shown = all.filter((m) => filter === "all" || m.kind === filter);
  const signups = all.filter((m) => m.kind === "signup");

  const download = () => {
    const url = URL.createObjectURL(new Blob([csv(signups)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${business.slug}-sign-ups.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="stack gap-20">
      <div className="row gap-12" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <div className="segmented" role="group" aria-label="Show">
          {([["all", `All (${all.length})`], ["contact", `Messages (${q.data.contacts ?? 0})`], ["signup", `Sign-ups (${q.data.signups ?? 0})`]] as const).map(([k, label]) => (
            <button key={k} className={filter === k ? "on" : ""} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
          ))}
        </div>
        {signups.length > 0 && (
          <button className="btn btn-secondary btn-small" onClick={download}><Download size={15} strokeWidth={1.6} aria-hidden="true" /> Download sign-ups</button>
        )}
      </div>

      {shown.length === 0 ? (
        <Empty
          title={filter === "signup" ? "No sign-ups yet" : "No messages yet"}
          body="Add a Contact form or Email sign-up section to your site. What people send shows here."
        />
      ) : (
        <ul className="site-messages">
          {shown.map((m) => {
            const isOpen = open === m.id;
            return (
              <li key={m.id} className={`site-message ${m.read ? "" : "unread"}`}>
                <button
                  className="site-message-head"
                  aria-expanded={m.kind === "contact" ? isOpen : undefined}
                  onClick={() => {
                    if (m.kind !== "contact") return;
                    setOpen(isOpen ? null : m.id!);
                    if (!m.read) read.mutate({ id: m.id!, value: true });
                  }}
                >
                  <span className="stack gap-2" style={{ minWidth: 0 }}>
                    <strong className="row gap-8">
                      {!m.read && <span className="dot" aria-label="Unread" />}
                      {m.kind === "signup" ? m.email : m.name}
                    </strong>
                    <span className="caption muted truncate">
                      {m.kind === "signup" ? "Signed up for emails" : m.message}
                    </span>
                  </span>
                  <span className="caption muted" style={{ whiteSpace: "nowrap" }}>{when(m.createdAt!)}</span>
                </button>
                {isOpen && (
                  <div className="site-message-body stack gap-12">
                    <p className="body" style={{ whiteSpace: "pre-line" }}>{m.message}</p>
                    <div className="row gap-8" style={{ flexWrap: "wrap" }}>
                      {m.email && <a className="btn btn-primary btn-small" href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: your message to ${business.name}`)}`}><Mail size={15} strokeWidth={1.6} aria-hidden="true" /> Reply by email</a>}
                      {m.phone && <a className="btn btn-secondary btn-small" href={`tel:${m.phone}`}><Phone size={15} strokeWidth={1.6} aria-hidden="true" /> {m.phone}</a>}
                      <button className="btn btn-ghost btn-small" onClick={() => read.mutate({ id: m.id!, value: false })}>Mark unread</button>
                      <button className="btn btn-ghost btn-small danger" onClick={() => window.confirm("Delete this message?") && remove.mutate(m.id!)}>
                        <Trash2 size={14} strokeWidth={1.6} aria-hidden="true" /> Delete
                      </button>
                    </div>
                    {m.page && <p className="caption faint">Sent from /{business.slug}/{m.page}</p>}
                  </div>
                )}
                {m.kind === "signup" && (
                  <button className="icon-btn site-message-remove" aria-label={`Remove ${m.email}`} onClick={() => window.confirm(`Remove ${m.email} from your list?`) && remove.mutate(m.id!)}>
                    <Trash2 size={15} strokeWidth={1.6} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
