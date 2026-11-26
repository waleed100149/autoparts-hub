"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, Icon, SectionHeader, btnGhost, btnPrimary, formatDate, inputCls, labelCls, panelCls, textareaCls } from "./ui";
import { SUPPORT_CATEGORIES } from "@/lib/support-categories";

type Notify = (msg: string, type?: "success" | "error" | "info") => void;
type TicketStatus = "open" | "answered" | "closed";

export interface SupportTicket {
  id: number;
  user_id: number | null;
  requester_role: "guest" | "client" | "merchant";
  name: string;
  email: string;
  phone: string | null;
  category: string;
  subject: string;
  status: TicketStatus;
  store_name: string | null;
  messages_count?: number;
  created_at: string;
  updated_at: string;
}
interface SupportMessage {
  id: number;
  sender: "user" | "admin";
  sender_name: string;
  body: string;
  created_at: string;
}

const STATUS_META: Record<TicketStatus, { label: string; cls: string }> = {
  open: { label: "بانتظار الرد", cls: "bg-amber-500/10 text-amber-300 ring-amber-500/25" },
  answered: { label: "تم الرد", cls: "bg-sky-500/10 text-sky-300 ring-sky-500/25" },
  closed: { label: "مغلقة", cls: "bg-zinc-500/10 text-zinc-400 ring-zinc-500/25" },
};
const ROLE_META: Record<SupportTicket["requester_role"], { label: string; cls: string }> = {
  guest: { label: "زائر", cls: "bg-white/5 text-zinc-300" },
  client: { label: "عميل", cls: "bg-sky-500/10 text-sky-300" },
  merchant: { label: "تاجر", cls: "bg-violet-500/10 text-violet-300" },
};

function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const m = STATUS_META[status] ?? STATUS_META.open;
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${m.cls}`}>{m.label}</span>;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "حدث خطأ، حاول مرة أخرى");
  return data as T;
}
const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/* =========================================================
   نموذج تذكرة جديدة (للزائر أو المستخدم المسجّل)
   ========================================================= */
function NewTicketForm({ guest, onCreated, onCancel }: { guest: boolean; onCreated: (id: number) => void; onCancel?: () => void }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", category: SUPPORT_CATEGORIES[0], subject: "", message: "", website: "" });
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSending(true);
    try {
      const data = await api<{ ticketId: number }>("/api/support", jsonInit("POST", form));
      onCreated(data.ticketId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3.5">
      {guest && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>الاسم</label>
              <input className={inputCls} value={form.name} onChange={set("name")} required maxLength={100} />
            </div>
            <div>
              <label className={labelCls}>رقم الجوال (اختياري)</label>
              <input className={inputCls} dir="ltr" value={form.phone} onChange={set("phone")} placeholder="05xxxxxxxx" maxLength={16} />
            </div>
          </div>
          <div>
            <label className={labelCls}>البريد الإلكتروني (للتواصل معك)</label>
            <input className={inputCls} dir="ltr" type="email" value={form.email} onChange={set("email")} required maxLength={255} />
          </div>
        </>
      )}
      {/* حقل مخفي لصد البوتات */}
      <input type="text" name="website" value={form.website} onChange={set("website")} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <div>
        <label className={labelCls}>نوع الطلب</label>
        <select className={inputCls} value={form.category} onChange={set("category")}>
          {SUPPORT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={labelCls}>العنوان</label>
        <input className={inputCls} value={form.subject} onChange={set("subject")} required minLength={3} maxLength={150} placeholder="مثال: ما وصلني الطلب" />
      </div>
      <div>
        <label className={labelCls}>تفاصيل المشكلة أو الاستفسار</label>
        <textarea className={textareaCls} rows={5} value={form.message} onChange={set("message")} required minLength={5} maxLength={3000} />
      </div>
      {error && <p className="text-sm text-red-300">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={sending} className={`${btnPrimary} flex-1`}>
          <Icon name={sending ? "spinner" : "send"} className={`w-4 h-4 ${sending ? "animate-spin" : ""}`} />
          إرسال
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={`${btnGhost} h-11`}>
            إلغاء
          </button>
        )}
      </div>
    </form>
  );
}

/* =========================================================
   محادثة التذكرة
   ========================================================= */
function TicketThread({ ticketId, isAdmin, onBack, onChanged, notify }: { ticketId: number; isAdmin: boolean; onBack: () => void; onChanged: () => void; notify: Notify }) {
  const [data, setData] = useState<{ ticket: SupportTicket; messages: SupportMessage[] } | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      api<{ ticket: SupportTicket; messages: SupportMessage[] }>(`/api/support/${ticketId}`)
        .then(setData)
        .catch((e) => notify(e.message, "error")),
    [ticketId, notify]
  );
  useEffect(() => {
    load();
  }, [load]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim()) return;
    setBusy(true);
    try {
      await api(`/api/support/${ticketId}`, jsonInit("POST", { message: reply }));
      setReply("");
      await load();
      onChanged();
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (status: TicketStatus) => {
    setBusy(true);
    try {
      await api(`/api/support/${ticketId}`, jsonInit("PUT", { status }));
      notify(status === "closed" ? "تم إغلاق التذكرة" : "تم إعادة فتح التذكرة");
      await load();
      onChanged();
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return (
      <div className="py-12 flex justify-center">
        <Icon name="spinner" className="w-7 h-7 animate-spin text-orange-500" />
      </div>
    );
  }
  const { ticket, messages } = data;
  const role = ROLE_META[ticket.requester_role];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <button onClick={onBack} className="text-xs font-semibold text-zinc-400 hover:text-white flex items-center gap-1 mb-2">
            <Icon name="chevronRight" className="w-4 h-4" />
            كل التذاكر
          </button>
          <h3 className="text-lg font-extrabold text-white break-words">{ticket.subject}</h3>
          <p className="text-xs text-zinc-500 mt-1">
            تذكرة #{ticket.id} · {ticket.category} · {formatDate(ticket.created_at)}
          </p>
        </div>
        <TicketStatusBadge status={ticket.status} />
      </div>

      {isAdmin && (
        <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-sm flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${role.cls}`}>{role.label}</span>
          <span className="font-bold text-zinc-100">{ticket.name}</span>
          {ticket.store_name && <span className="text-violet-300">{ticket.store_name}</span>}
          <a href={`mailto:${ticket.email}`} dir="ltr" className="text-sky-300 hover:underline">
            {ticket.email}
          </a>
          {ticket.phone && (
            <a href={`tel:${ticket.phone}`} dir="ltr" className="text-zinc-300">
              {ticket.phone}
            </a>
          )}
          {ticket.requester_role === "guest" && (
            <p className="w-full text-xs text-amber-300/90">الزائر ما يقدر يشوف الرد داخل الموقع — تواصل معه على بريده أو جواله.</p>
          )}
        </div>
      )}

      <div className="space-y-3 max-h-[45vh] overflow-y-auto aph-scroll pl-1">
        {messages.map((m) => {
          const mine = isAdmin ? m.sender === "admin" : m.sender === "user";
          return (
            <div key={m.id} className={`flex ${mine ? "justify-start" : "justify-end"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 border ${
                  m.sender === "admin" ? "bg-orange-500/10 border-orange-500/20" : "bg-white/[0.04] border-white/[0.08]"
                }`}
              >
                <p className="text-[11px] font-bold text-zinc-400 mb-1">
                  {m.sender === "admin" ? "الدعم الفني" : m.sender_name} · {formatDate(m.created_at)}
                </p>
                <p className="text-sm text-zinc-100 whitespace-pre-wrap break-words leading-7">{m.body}</p>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={send} className="space-y-2">
        <textarea
          className={textareaCls}
          rows={3}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          maxLength={3000}
          placeholder={isAdmin ? "اكتب ردك على صاحب التذكرة..." : ticket.status === "closed" ? "التذكرة مغلقة — ردّك بيعيد فتحها" : "اكتب ردك..."}
        />
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy || !reply.trim()} className={btnPrimary}>
            <Icon name="send" className="w-4 h-4" />
            إرسال الرد
          </button>
          {isAdmin &&
            (ticket.status === "closed" ? (
              <button type="button" disabled={busy} onClick={() => setStatus("open")} className={`${btnGhost} h-11`}>
                <Icon name="refresh" className="w-4 h-4" />
                إعادة فتح
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => setStatus("closed")} className={`${btnGhost} h-11`}>
                <Icon name="check" className="w-4 h-4" />
                إغلاق التذكرة
              </button>
            ))}
        </div>
      </form>
    </div>
  );
}

function TicketRow({ t, showRequester, onOpen }: { t: SupportTicket; showRequester: boolean; onOpen: () => void }) {
  return (
    <button onClick={onOpen} className="w-full text-right p-4 flex items-center gap-3 hover:bg-white/[0.03] transition">
      <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-300 flex items-center justify-center shrink-0">
        <Icon name="message" className="w-5 h-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-zinc-100 truncate">{t.subject}</p>
        <p className="text-xs text-zinc-500 mt-0.5 truncate">
          #{t.id} · {t.category}
          {showRequester && ` · ${ROLE_META[t.requester_role].label}: ${t.store_name || t.name}`} · {formatDate(t.updated_at)}
        </p>
      </div>
      <TicketStatusBadge status={t.status} />
    </button>
  );
}

/* =========================================================
   صندوق الدعم للعميل والتاجر: تذاكري + تذكرة جديدة
   ========================================================= */
export function SupportInbox({ notify, compact = false }: { notify: Notify; compact?: boolean }) {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [view, setView] = useState<"list" | "new" | number>("list");

  const load = useCallback(
    () =>
      api<SupportTicket[]>("/api/support")
        .then(setTickets)
        .catch((e) => notify(e.message, "error")),
    [notify]
  );
  useEffect(() => {
    load();
  }, [load]);

  const body =
    view === "new" ? (
      <NewTicketForm
        guest={false}
        onCancel={() => setView("list")}
        onCreated={(id) => {
          notify(`تم إرسال طلبك (تذكرة #${id})، وبيرد عليك فريق الدعم قريباً`);
          load();
          setView(id);
        }}
      />
    ) : typeof view === "number" ? (
      <TicketThread ticketId={view} isAdmin={false} onBack={() => setView("list")} onChanged={load} notify={notify} />
    ) : !tickets ? (
      <div className="py-12 flex justify-center">
        <Icon name="spinner" className="w-7 h-7 animate-spin text-orange-500" />
      </div>
    ) : tickets.length === 0 ? (
      <EmptyState icon="message" title="ما عندك تذاكر دعم" hint="لو واجهتك مشكلة أو عندك استفسار، افتح تذكرة وبيرد عليك فريق الدعم." />
    ) : (
      <div className={`${panelCls} divide-y divide-white/[0.05] overflow-hidden`}>
        {tickets.map((t) => (
          <TicketRow key={t.id} t={t} showRequester={false} onOpen={() => setView(t.id)} />
        ))}
      </div>
    );

  return (
    <div className="aph-in">
      {!compact && (
        <SectionHeader
          icon="message"
          title="الدعم الفني"
          subtitle="تواصل مع إدارة المنصة بخصوص أي مشكلة أو استفسار"
          actions={
            view === "list" && (
              <button onClick={() => setView("new")} className={btnPrimary}>
                <Icon name="plus" className="w-4 h-4" />
                تذكرة جديدة
              </button>
            )
          }
        />
      )}
      {compact && view === "list" && (
        <button onClick={() => setView("new")} className={`${btnPrimary} w-full mb-4`}>
          <Icon name="plus" className="w-4 h-4" />
          تذكرة جديدة
        </button>
      )}
      {body}
    </div>
  );
}

/* =========================================================
   زر الدعم العائم (للزوار والعملاء والتاجر غير المعتمد)
   ========================================================= */
export function SupportWidget({ guest, notify }: { guest: boolean; notify: Notify }) {
  const [open, setOpen] = useState(false);
  const [sentId, setSentId] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        onClick={() => {
          setSentId(null);
          setOpen(true);
        }}
        className="fixed bottom-5 left-5 z-50 h-12 pl-4 pr-3.5 rounded-full bg-orange-500 hover:bg-orange-400 text-white text-sm font-bold shadow-2xl shadow-orange-500/30 flex items-center gap-2 transition"
        title="الدعم الفني"
      >
        <Icon name="message" className="w-5 h-5" />
        دعم فني
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-5" onClick={() => setOpen(false)}>
          <div
            className={`${panelCls} aph-in w-full sm:max-w-lg max-h-[92vh] overflow-y-auto aph-scroll rounded-b-none sm:rounded-2xl p-5 sm:p-6`}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="الدعم الفني"
          >
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-300 flex items-center justify-center">
                  <Icon name="message" className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-extrabold text-white">الدعم الفني</h2>
                  <p className="text-xs text-zinc-500">نرد على استفساراتك في أقرب وقت</p>
                </div>
              </div>
              <button onClick={() => setOpen(false)} className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-zinc-400" title="إغلاق">
                <Icon name="x" className="w-5 h-5" />
              </button>
            </div>

            {!guest ? (
              <SupportInbox notify={notify} compact />
            ) : sentId ? (
              <div className="text-center py-6">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-300 flex items-center justify-center mb-4">
                  <Icon name="check" className="w-7 h-7" />
                </div>
                <h3 className="text-lg font-extrabold text-white">وصلنا طلبك</h3>
                <p className="text-sm text-zinc-400 mt-2 leading-7">
                  رقم تذكرتك <span className="font-bold text-white">#{sentId}</span>، وبيتواصل معك فريق الدعم على بريدك الإلكتروني.
                </p>
                <button onClick={() => setOpen(false)} className={`${btnGhost} mt-5`}>
                  تمام
                </button>
              </div>
            ) : (
              <NewTicketForm guest onCreated={setSentId} onCancel={() => setOpen(false)} />
            )}
          </div>
        </div>
      )}
    </>
  );
}

/* =========================================================
   الإدارة: كل التذاكر
   ========================================================= */
const FILTERS: { key: "all" | TicketStatus; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "open", label: "بانتظار الرد" },
  { key: "answered", label: "تم الرد" },
  { key: "closed", label: "مغلقة" },
];

export function AdminSupport({ notify, onChanged }: { notify: Notify; onChanged: () => void }) {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [filter, setFilter] = useState<"all" | TicketStatus>("all");
  const [selected, setSelected] = useState<number | null>(null);

  const load = useCallback(
    () =>
      api<SupportTicket[]>("/api/support")
        .then(setTickets)
        .catch((e) => notify(e.message, "error")),
    [notify]
  );
  useEffect(() => {
    load();
  }, [load]);

  const refresh = () => {
    load();
    onChanged();
  };
  const visible = (tickets ?? []).filter((t) => filter === "all" || t.status === filter);
  const count = (k: "all" | TicketStatus) => (tickets ?? []).filter((t) => k === "all" || t.status === k).length;

  return (
    <div className="aph-in">
      <SectionHeader
        icon="message"
        title="الدعم الفني"
        subtitle="تذاكر الزوار والعملاء والتجار"
        actions={
          <button onClick={refresh} className={btnGhost}>
            <Icon name="refresh" className="w-4 h-4" />
            تحديث
          </button>
        }
      />

      {selected ? (
        <div className={`${panelCls} p-5`}>
          <TicketThread ticketId={selected} isAdmin onBack={() => setSelected(null)} onChanged={refresh} notify={notify} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-4">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`h-9 px-3.5 rounded-lg text-sm font-semibold border transition flex items-center gap-2 ${
                  filter === f.key ? "bg-white text-black border-white" : "border-white/10 text-zinc-400 hover:text-white"
                }`}
              >
                {f.label}
                <span className={`text-[11px] rounded-md px-1.5 ${filter === f.key ? "bg-black/10" : "bg-white/10"}`}>{count(f.key)}</span>
              </button>
            ))}
          </div>
          {!tickets ? (
            <div className="py-12 flex justify-center">
              <Icon name="spinner" className="w-7 h-7 animate-spin text-orange-500" />
            </div>
          ) : visible.length === 0 ? (
            <EmptyState icon="message" title="ما فيه تذاكر" hint="أي طلب دعم من الزوار أو العملاء أو التجار بيظهر هنا." />
          ) : (
            <div className={`${panelCls} divide-y divide-white/[0.05] overflow-hidden`}>
              {visible.map((t) => (
                <TicketRow key={t.id} t={t} showRequester onOpen={() => setSelected(t.id)} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
