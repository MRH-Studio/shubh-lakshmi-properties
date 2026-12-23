import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Mail, MailOpen, Phone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiDelete, apiGet, apiPatch } from "@/lib/api";
import { errorMessage, mailHref, telHref } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import type { Enquiry, EnquiryList } from "@/lib/types";
import { ConfirmDialog, PageHeader } from "@/components/admin/shared";

export default function AdminEnquiries() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState<Enquiry | null>(null);
  const list = useQuery({
    queryKey: ["admin-enquiries", unreadOnly, page],
    queryFn: () => apiGet<EnquiryList>(`/admin/enquiries?unreadOnly=${unreadOnly}&page=${page}&limit=20`),
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-enquiries"] });
  const mark = useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) => apiPatch<Enquiry>(`/admin/enquiries/${id}`, { read }),
    onSuccess: invalidate,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/admin/enquiries/${id}`),
    onSuccess: () => {
      invalidate();
      setToDelete(null);
      toast.success("Enquiry deleted");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / 20)) : 1;

  return (
    <>
      <PageHeader
        title="Enquiries"
        description={list.data ? `${list.data.unread} unread of ${list.data.total} shown` : undefined}
        actions={
          <div className="inline-flex rounded-md border border-line bg-white p-1">
            {[false, true].map((u) => (
              <button key={String(u)} type="button" onClick={() => { setUnreadOnly(u); setPage(1); }} className={`rounded px-3 py-1.5 text-sm font-medium ${unreadOnly === u ? "bg-maroon text-white" : "text-ink"}`} data-testid={`enquiries-filter-${u ? "unread" : "all"}`}>
                {u ? "Unread" : "All"}
              </button>
            ))}
          </div>
        }
      />
      {list.isError && <p className="text-sm text-destructive">{errorMessage(list.error)}</p>}
      <ul className="space-y-3">
        {(list.data?.items ?? []).map((e) => {
          const tel = telHref(e.phone);
          const mail = mailHref(e.email);
          return (
            <li key={e.id} className={`rounded-xl border bg-white p-4 sm:p-5 ${e.read ? "border-line" : "border-l-4 border-l-maroon border-line"}`} data-testid={`enquiry-item-${e.id}`}>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-semibold">
                    {e.name} {!e.read && <span className="ml-2 rounded bg-maroon px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">New</span>}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {new Date(e.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {e.source === "property" ? `Property: ${e.propertyName || e.propertyId}` : "Contact page"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-sm">
                  {tel && <a href={tel} className="inline-flex items-center gap-1 text-maroon hover:underline" data-testid={`enquiry-call-${e.id}`}><Phone className="size-3.5" /> {e.phone}</a>}
                  {mail && <a href={mail} className="inline-flex items-center gap-1 text-maroon hover:underline" data-testid={`enquiry-email-${e.id}`}><Mail className="size-3.5" /> {e.email}</a>}
                </div>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-ink/90">{e.message}</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="outline" onClick={() => mark.mutate({ id: e.id, read: !e.read })} data-testid={`enquiry-toggle-read-${e.id}`}>
                  {e.read ? <><Mail className="size-3.5" /> Mark unread</> : <><MailOpen className="size-3.5" /> Mark read</>}
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setToDelete(e)} data-testid={`enquiry-delete-${e.id}`}>
                  <Trash2 className="size-3.5" /> Delete
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {list.data && list.data.items.length === 0 && <p className="rounded-xl border border-dashed border-line bg-white p-8 text-center text-ink-muted" data-testid="enquiries-empty">No enquiries yet.</p>}
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page} of {pages}</span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
      <ConfirmDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)} title="Delete this enquiry?" description={`The message from ${toDelete?.name ?? ""} will be permanently deleted.`} onConfirm={() => toDelete && del.mutate(toDelete.id)} pending={del.isPending} />
    </>
  );
}
