"use client";

import axios from "axios";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Pencil,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PaginationControls } from "@/components/ui/pagination-controls";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { clearAuthTokens, isAuthenticated } from "@/lib/auth";
import {
  completeCallLog,
  createCallLog,
  deleteCallLog,
  getCallsPage,
  updateCallLog,
  type CallLog,
  type CallLogPayload,
  type CallStatus,
  type CallType,
} from "@/services/calls";
import { getContacts, type Contact } from "@/services/contacts";

function toLocalInputValue(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function getStatusLabel(status: CallStatus) {
  switch (status) {
    case "callback":
      return "Geri Aranacak";
    case "pending":
      return "Bekliyor";
    case "completed":
      return "Tamamlandı";
  }
}

function getStatusClass(status: CallStatus) {
  switch (status) {
    case "callback":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "pending":
      return "bg-sky-50 text-sky-800 border-sky-200";
    case "completed":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
  }
}

export default function CallsPage() {
  const router = useRouter();
  const { user } = useCurrentUser();

  const [calls, setCalls] = useState<CallLog[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionId, setActionId] = useState<number | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCall, setEditingCall] = useState<CallLog | null>(null);
  const [contactId, setContactId] = useState("");
  const [callType, setCallType] = useState<CallType>("incoming");
  const [callStatus, setCallStatus] = useState<CallStatus>("callback");
  const [subject, setSubject] = useState("");
  const [note, setNote] = useState("");
  const [callbackAt, setCallbackAt] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const canManage =
    user?.role === "Sistem Yöneticisi" ||
    user?.role === "Kurum Yöneticisi" ||
    user?.role === "Kurum Sistem Admini" ||
    user?.role === "Özel Kalem";

  const refreshCalls = useCallback(async () => {
    const res = await getCallsPage({
      page,
      search: search.trim() || undefined,
      call_type: typeFilter !== "all" ? (typeFilter as CallType) : undefined,
      status: statusFilter !== "all" ? (statusFilter as CallStatus) : undefined,
    });
    setCalls(res.results);
    setTotalCount(res.count);
  }, [page, search, typeFilter, statusFilter]);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }

    let isMounted = true;
    Promise.all([
      getCallsPage({
        page,
        search: search.trim() || undefined,
        call_type: typeFilter !== "all" ? (typeFilter as CallType) : undefined,
        status:
          statusFilter !== "all" ? (statusFilter as CallStatus) : undefined,
      }),
      getContacts(),
    ])
      .then(([callsRes, contactsRes]) => {
        if (!isMounted) return;
        setCalls(callsRes.results);
        setTotalCount(callsRes.count);
        setContacts(contactsRes);
        setErrorMessage("");
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          clearAuthTokens();
          router.replace("/auth/login");
          return;
        }
        setErrorMessage("Arama kayıtları yüklenemedi.");
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [page, search, typeFilter, statusFilter, router]);

  function openCreate() {
    setEditingCall(null);
    setContactId(contacts[0]?.id ? String(contacts[0].id) : "");
    setCallType("incoming");
    setCallStatus("callback");
    setSubject("");
    setNote("");
    setCallbackAt("");
    setFormError("");
    setIsFormOpen(true);
  }

  function openEdit(call: CallLog) {
    setEditingCall(call);
    setContactId(String(call.contact));
    setCallType(call.call_type);
    setCallStatus(call.status);
    setSubject(call.subject ?? "");
    setNote(call.note ?? "");
    setCallbackAt(toLocalInputValue(call.callback_at));
    setFormError("");
    setIsFormOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contactId) {
      setFormError("Rehberden bir kişi seçmelisiniz.");
      return;
    }
    setIsSaving(true);
    setFormError("");

    const payload: CallLogPayload = {
      contact: Number(contactId),
      call_type: callType,
      status: callStatus,
      subject: subject.trim() || null,
      note: note.trim() || null,
      callback_at:
        callStatus === "callback" && callbackAt
          ? new Date(callbackAt).toISOString()
          : null,
    };

    try {
      if (editingCall) {
        await updateCallLog(editingCall.id, payload);
      } else {
        await createCallLog(payload);
      }
      setIsFormOpen(false);
      await refreshCalls();
    } catch {
      setFormError("Arama kaydı kaydedilemedi.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleComplete(call: CallLog) {
    setActionId(call.id);
    try {
      await completeCallLog(call.id);
      await refreshCalls();
    } finally {
      setActionId(null);
    }
  }

  async function handleDelete(call: CallLog) {
    setActionId(call.id);
    try {
      await deleteCallLog(call.id);
      await refreshCalls();
    } finally {
      setActionId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Arama Kayıtları
          </h1>
          <p className="text-sm text-slate-600">
            Gelen/giden telefon trafiği, arama notları ve geri arama takibi.
          </p>
        </div>

        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="mr-2 size-4" />
            Yeni Arama Kaydı
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Phone className="size-4 text-[#16877F]" />
                Çağrı Geçmişi
              </CardTitle>
              <CardDescription>
                Toplam {totalCount.toLocaleString("tr-TR")} kayıt
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-slate-400" />
                <Input
                  className="pl-8"
                  placeholder="Kişi, konu veya not ara..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <select
                aria-label="Arama türü"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700"
              >
                <option value="all">Tüm Aramalar</option>
                <option value="incoming">Gelen Arama</option>
                <option value="outgoing">Giden Arama</option>
              </select>

              <select
                aria-label="Arama durumu"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700"
              >
                <option value="all">Tüm Durumlar</option>
                <option value="callback">Geri Aranacak</option>
                <option value="pending">Bekliyor</option>
                <option value="completed">Tamamlandı</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {errorMessage && (
            <div
              className="mx-6 mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Arama kayıtları yükleniyor...
            </p>
          ) : calls.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Kriterlere uygun arama kaydı bulunamadı.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-6">Kişi</TableHead>
                  <TableHead>Tür</TableHead>
                  <TableHead>Konu / Not</TableHead>
                  <TableHead>Tarih / Geri Arama</TableHead>
                  <TableHead>Durum</TableHead>
                  {canManage && (
                    <TableHead className="px-6 text-right">İşlemler</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {calls.map((call) => (
                  <TableRow key={call.id}>
                    <TableCell className="px-6">
                      <div className="font-medium text-slate-900">
                        {call.contact_name ?? "Kişi"}
                      </div>
                      {call.contact_phone && (
                        <p className="text-xs text-slate-500">
                          {call.contact_phone}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                        {call.call_type === "incoming" ? (
                          <>
                            <PhoneIncoming className="size-3.5 text-[#16877F]" />
                            Gelen
                          </>
                        ) : (
                          <>
                            <PhoneOutgoing className="size-3.5 text-slate-500" />
                            Giden
                          </>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <div className="font-medium text-slate-800">
                        {call.subject || "—"}
                      </div>
                      {call.note && (
                        <p className="line-clamp-1 text-xs text-slate-500">
                          {call.note}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      <div>
                        {new Date(call.created_at).toLocaleString("tr-TR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </div>
                      {call.callback_at && (
                        <div className="mt-0.5 font-medium text-amber-700">
                          Geri ara:{" "}
                          {new Date(call.callback_at).toLocaleString("tr-TR", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${getStatusClass(
                          call.status
                        )}`}
                      >
                        {getStatusLabel(call.status)}
                      </span>
                    </TableCell>
                    {canManage && (
                      <TableCell className="px-6 text-right">
                        <div className="inline-flex items-center gap-1">
                          {call.status !== "completed" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={actionId === call.id}
                              onClick={() => void handleComplete(call)}
                              title="Tamamlandı olarak işaretle"
                            >
                              <CheckCircle2 className="size-4 text-emerald-700" />
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={actionId === call.id}
                            onClick={() => openEdit(call)}
                            title="Düzenle"
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:text-red-700"
                            disabled={actionId === call.id}
                            onClick={() => void handleDelete(call)}
                            title="Sil"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <PaginationControls
            page={page}
            pageSize={20}
            totalCount={totalCount}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => !isSaving && setIsFormOpen(open)}
      >
        <DialogContent className="sm:max-w-lg" showCloseButton={!isSaving}>
          <DialogHeader>
            <DialogTitle>
              {editingCall ? "Arama Kaydını Düzenle" : "Yeni Arama Kaydı"}
            </DialogTitle>
            <DialogDescription>
              Rehberdeki kişiyle yapılan telefon görüşmesi bilgilerini kaydedin.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
            <div className="space-y-1.5">
              <label
                htmlFor="call-contact"
                className="text-sm font-medium text-slate-800"
              >
                Kişi
              </label>
              <select
                id="call-contact"
                required
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
              >
                <option value="">Kişi seçin</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                    {c.title ? ` (${c.title})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="call-type"
                  className="text-sm font-medium text-slate-800"
                >
                  Arama Türü
                </label>
                <select
                  id="call-type"
                  value={callType}
                  onChange={(e) => setCallType(e.target.value as CallType)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                >
                  <option value="incoming">Gelen Arama</option>
                  <option value="outgoing">Giden Arama</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="call-status"
                  className="text-sm font-medium text-slate-800"
                >
                  Durum
                </label>
                <select
                  id="call-status"
                  value={callStatus}
                  onChange={(e) => {
                    const nextStatus = e.target.value as CallStatus;
                    setCallStatus(nextStatus);
                    if (nextStatus !== "callback") {
                      setCallbackAt("");
                    }
                  }}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
                >
                  <option value="callback">Geri Aranacak</option>
                  <option value="pending">Bekliyor</option>
                  <option value="completed">Tamamlandı</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="call-subject"
                className="text-sm font-medium text-slate-800"
              >
                Konu
              </label>
              <Input
                id="call-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Örn: Randevu talebi"
              />
            </div>

            {callStatus === "callback" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="call-callback"
                  className="text-sm font-medium text-slate-800"
                >
                  Geri Arama Zamanı
                </label>
                <Input
                  id="call-callback"
                  type="datetime-local"
                  value={callbackAt}
                  onChange={(e) => setCallbackAt(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="call-note"
                className="text-sm font-medium text-slate-800"
              >
                Not
              </label>
              <textarea
                id="call-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Görüşme notları..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
              />
            </div>

            {formError && (
              <p className="text-sm text-red-700" role="alert">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => setIsFormOpen(false)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving
                  ? "Kaydediliyor..."
                  : editingCall
                    ? "Güncelle"
                    : "Kaydet"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
