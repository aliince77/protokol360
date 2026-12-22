"use client";

import axios from "axios";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCheck,
  Megaphone,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Send,
  Settings2,
  Smile,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useCurrentUser } from "@/components/layout/current-user-context";
import { useStatusBar } from "@/components/layout/status-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { isAuthenticated } from "@/lib/auth";
import {
  createChatTemplate,
  deleteChatTemplate,
  getChatMessages,
  getChatPeers,
  getChatTemplates,
  seedDefaultChatTemplates,
  sendChatMessage,
  updateChatTemplate,
  type ChatMessage,
  type ChatPeer,
  type ChatTemplateItem,
} from "@/services/chat";

type ActiveTarget =
  | { type: "broadcast" }
  | { type: "peer"; peer: ChatPeer };

const QUICK_TEMPLATES = [
  "Şu an neredesiniz, makama ne zaman gelirsiniz? Bekleyen imzalar var.",
  "Bu mesajı Kaymakam/Müdür beye acil iletebilir misiniz?",
  "Anlaşıldı, teşekkürler.",
] as const;

const CHAT_EMOJIS = ["👍", "👏", "✅", "🙏", "👌", "🚀", "⏳", "⚠️", "📌", "😊"] as const;

function formatDateDivider(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMsg = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfMsg.getTime()) / 86_400_000
  );
  if (diffDays === 0) return "Bugün";
  if (diffDays === 1) return "Dün";
  return date.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function ChatPage() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const { setStatusMessage } = useStatusBar();

  const [peers, setPeers] = useState<ChatPeer[]>([]);
  const [broadcastPreview, setBroadcastPreview] = useState("");
  const [activeTarget, setActiveTarget] = useState<ActiveTarget>({
    type: "broadcast",
  });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [search, setSearch] = useState("");
  const [messageText, setMessageText] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [bulkRecipientIds, setBulkRecipientIds] = useState<number[]>([]);
  const [bulkBody, setBulkBody] = useState("");
  const [bulkUrgent, setBulkUrgent] = useState(false);
  const [isBulkSending, setIsBulkSending] = useState(false);

  const [templates, setTemplates] = useState<ChatTemplateItem[]>([]);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [newTemplateText, setNewTemplateText] = useState("");
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null);
  const [editingTemplateText, setEditingTemplateText] = useState("");
  const [isTemplateBusy, setIsTemplateBusy] = useState(false);
  const [templateError, setTemplateError] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadPeers = useCallback(async () => {
    try {
      const res = await getChatPeers();
      setPeers(res.peers);
      setBroadcastPreview(res.broadcast.last_message);
    } catch (error: unknown) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        router.replace("/auth/login");
        return;
      }
      if (axios.isAxiosError(error) && error.response?.status === 403) {
        setErrorMessage(
          "Kurum içi mesajlaşma için hesabınıza bir kurum tanımlanmış olmalıdır."
        );
      }
    }
  }, [router]);

  useEffect(() => {
    if (!isAuthenticated()) return;
    getChatTemplates()
      .then((list) => setTemplates(list))
      .catch(() => {
        // Ignore silent template load errors
      });
  }, []);

  const visibleQuickTemplates = useMemo(
    () =>
      templates.length > 0
        ? templates.map((t) => ({ id: t.id, text: t.text }))
        : QUICK_TEMPLATES.map((text, idx) => ({ id: -(idx + 1), text })),
    [templates]
  );

  async function handleAddTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = newTemplateText.trim();
    if (!cleaned) {
      setTemplateError("Hazır mesaj metni boş olamaz.");
      return;
    }
    setIsTemplateBusy(true);
    setTemplateError("");
    try {
      const created = await createChatTemplate(cleaned);
      setTemplates((prev) => [...prev, created]);
      setNewTemplateText("");
    } catch {
      setTemplateError("Hazır mesaj eklenemedi.");
    } finally {
      setIsTemplateBusy(false);
    }
  }

  async function handleSaveTemplateEdit(id: number) {
    const cleaned = editingTemplateText.trim();
    if (!cleaned) {
      setTemplateError("Hazır mesaj metni boş olamaz.");
      return;
    }
    setIsTemplateBusy(true);
    setTemplateError("");
    try {
      const updated = await updateChatTemplate(id, cleaned);
      setTemplates((prev) => prev.map((t) => (t.id === id ? updated : t)));
      setEditingTemplateId(null);
      setEditingTemplateText("");
    } catch {
      setTemplateError("Hazır mesaj güncellenemedi.");
    } finally {
      setIsTemplateBusy(false);
    }
  }

  async function handleDeleteTemplate(id: number) {
    setIsTemplateBusy(true);
    setTemplateError("");
    try {
      await deleteChatTemplate(id);
      setTemplates((prev) => prev.filter((t) => t.id !== id));
    } catch {
      setTemplateError("Hazır mesaj silinemedi.");
    } finally {
      setIsTemplateBusy(false);
    }
  }

  async function handleSeedDefaults() {
    setIsTemplateBusy(true);
    setTemplateError("");
    try {
      const list = await seedDefaultChatTemplates();
      setTemplates(list);
    } catch {
      setTemplateError("Varsayılan mesajlar yüklenemedi.");
    } finally {
      setIsTemplateBusy(false);
    }
  }

  const loadMessages = useCallback(async (target: ActiveTarget) => {
    try {
      const data =
        target.type === "broadcast"
          ? await getChatMessages({ channel: "broadcast" })
          : await getChatMessages({ peerId: target.peer.id });
      setMessages(data);
    } catch {
      // Ignore silent polling errors
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/auth/login");
      return;
    }

    let isMounted = true;

    function syncChat() {
      getChatPeers()
        .then((res) => {
          if (!isMounted) return;
          setPeers(res.peers);
          setBroadcastPreview(res.broadcast.last_message);
        })
        .catch((error: unknown) => {
          if (!isMounted) return;
          if (axios.isAxiosError(error) && error.response?.status === 401) {
            router.replace("/auth/login");
            return;
          }
          if (axios.isAxiosError(error) && error.response?.status === 403) {
            setErrorMessage(
              "Kurum içi mesajlaşma için hesabınıza bir kurum tanımlanmış olmalıdır."
            );
          }
        });

      const req =
        activeTarget.type === "broadcast"
          ? getChatMessages({ channel: "broadcast" })
          : getChatMessages({ peerId: activeTarget.peer.id });
      req
        .then((data) => {
          if (isMounted) {
            setMessages(data);
          }
        })
        .catch(() => {
          // Ignore silent polling errors
        });
    }

    syncChat();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        syncChat();
      }
    }, 3_000);

    function handleWake() {
      if (document.visibilityState === "visible") {
        syncChat();
      }
    }
    document.addEventListener("visibilitychange", handleWake);
    return () => {
      isMounted = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleWake);
    };
  }, [router, activeTarget]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const filteredPeers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return peers;
    return peers.filter(
      (p) =>
        (p.full_name ?? "").toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        (p.title ?? "").toLowerCase().includes(q) ||
        (p.role ?? "").toLowerCase().includes(q)
    );
  }, [peers, search]);

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = messageText.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);
    setErrorMessage("");
    try {
      await sendChatMessage(
        activeTarget.type === "broadcast"
          ? { body: trimmed, is_broadcast: true, is_urgent: isUrgent }
          : {
              body: trimmed,
              recipient: activeTarget.peer.id,
              is_urgent: isUrgent,
            }
      );
      setMessageText("");
      setIsUrgent(false);
      setShowEmojis(false);
      await Promise.all([loadMessages(activeTarget), loadPeers()]);
    } catch {
      setErrorMessage("Mesaj gönderilemedi.");
    } finally {
      setIsSending(false);
    }
  }

  async function handleBulkSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bulkBody.trim() || bulkRecipientIds.length === 0 || isBulkSending) return;
    setIsBulkSending(true);
    try {
      await sendChatMessage({
        body: bulkBody.trim(),
        recipient_ids: bulkRecipientIds,
        is_urgent: bulkUrgent,
      });
      setIsBulkOpen(false);
      setBulkBody("");
      setBulkRecipientIds([]);
      setBulkUrgent(false);
      setStatusMessage("Toplu özel mesaj seçili kullanıcılara gönderildi.", "success");
      await loadPeers();
    } catch {
      setErrorMessage("Toplu mesaj gönderilemedi.");
    } finally {
      setIsBulkSending(false);
    }
  }

  function selectTarget(target: ActiveTarget) {
    setActiveTarget(target);
    setMobileShowThread(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Kurum İçi Mesajlaşma
          </h1>
          <p className="text-sm text-slate-600">
            Özel mesajlar yalnızca iki kullanıcı arasında kalır; ortak kanal ise tüm kurumla paylaşılır.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="gap-2 self-start sm:self-auto"
          onClick={() => setIsBulkOpen(true)}
        >
          <Users className="size-4" />
          Toplu Özel Mesaj
        </Button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMessage}
        </div>
      )}

      <Card className="grid h-[calc(100dvh-210px)] min-h-[480px] overflow-hidden md:grid-cols-[320px_1fr]">
        {/* Left: Peers & Broadcast list */}
        <div
          className={`flex flex-col border-r border-slate-200 ${
            mobileShowThread ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="border-b border-slate-200 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Kişi veya ünvan ara..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            <button
              type="button"
              onClick={() => selectTarget({ type: "broadcast" })}
              className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${
                activeTarget.type === "broadcast"
                  ? "bg-teal-50/80"
                  : "hover:bg-slate-50"
              }`}
            >
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[#10243A] text-white">
                <Megaphone className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">
                  Tüm Kurum (Ortak Kanal)
                </p>
                <p className="truncate text-xs text-slate-500">
                  {broadcastPreview || "Kurum geneli duyuru ve mesajlar"}
                </p>
              </div>
            </button>

            {filteredPeers.map((peer) => {
              const isSelected =
                activeTarget.type === "peer" && activeTarget.peer.id === peer.id;
              return (
                <button
                  key={peer.id}
                  type="button"
                  onClick={() => selectTarget({ type: "peer", peer })}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${
                    isSelected ? "bg-teal-50/80" : "hover:bg-slate-50"
                  }`}
                >
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
                    {(peer.full_name || peer.username).charAt(0).toLocaleUpperCase("tr-TR")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {peer.full_name || peer.username}
                      </p>
                      {peer.unread_count > 0 && (
                        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#16877F] px-1.5 text-[11px] font-bold text-white">
                          {peer.unread_count}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] font-medium text-[#16877F]">
                      {peer.title || peer.role || "Kurum Kullanıcısı"}
                    </p>
                    {peer.last_message && (
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {peer.last_message}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}

            {filteredPeers.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">
                Kurumunuzda eşleşen kullanıcı bulunamadı.
              </div>
            )}
          </div>
        </div>

        {/* Right: Active conversation */}
        <div
          className={`flex flex-col ${
            mobileShowThread ? "flex" : "hidden md:flex"
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/60 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="md:hidden"
                onClick={() => setMobileShowThread(false)}
                aria-label="Kişilere dön"
              >
                <ArrowLeft className="size-4" />
              </Button>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {activeTarget.type === "broadcast"
                    ? "Tüm Kurum (Ortak Kanal)"
                    : activeTarget.peer.full_name || activeTarget.peer.username}
                </h2>
                <p className="text-xs text-slate-500">
                  {activeTarget.type === "broadcast"
                    ? "Bu kanaldaki mesajları kurumunuzdaki tüm kullanıcılar görür."
                    : `${activeTarget.peer.title || activeTarget.peer.role || "Kurum Kullanıcısı"} • Yalnızca ikiniz görebilirsiniz`}
                </p>
              </div>
            </div>
            <MessageCircle className="size-4 text-slate-400" />
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2]/65 p-4 dark:bg-[#0b141a]">
            {messages.length === 0 ? (
              <div className="flex h-full items-center justify-center">
                <span className="rounded-xl bg-white/90 px-4 py-2 text-xs text-slate-600 shadow-xs">
                  Henüz mesaj yok. İlk mesajı gönderebilirsiniz.
                </span>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isMine = msg.sender === user?.id;
                const currentDay = new Date(msg.created_at).toDateString();
                const prevDay =
                  idx > 0
                    ? new Date(messages[idx - 1].created_at).toDateString()
                    : null;
                const showDateDivider = currentDay !== prevDay;
                const showSenderHeader =
                  (activeTarget.type === "broadcast" && !isMine) || msg.is_urgent;

                return (
                  <div key={msg.id} className="space-y-2">
                    {showDateDivider && (
                      <div className="my-2 flex justify-center">
                        <span className="rounded-lg bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-xs">
                          {formatDateDivider(msg.created_at)}
                        </span>
                      </div>
                    )}
                    <div
                      className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`min-w-[140px] max-w-[82%] border px-3.5 py-2 text-sm shadow-xs sm:min-w-[180px] sm:max-w-[68%] ${
                          isMine
                            ? "rounded-2xl rounded-tr-sm"
                            : "rounded-2xl rounded-tl-sm"
                        } ${
                          msg.is_urgent
                            ? "border-red-300 bg-red-50 text-slate-900"
                            : isMine
                              ? "border-emerald-200/80 bg-[#d9fdd3] text-slate-900 dark:border-emerald-800/60 dark:bg-[#005c4b] dark:text-slate-100"
                              : "border-slate-200/80 bg-white text-slate-900"
                        }`}
                      >
                        {showSenderHeader && (
                          <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                            {!isMine && activeTarget.type === "broadcast" && (
                              <span className="font-semibold text-[#16877F]">
                                {msg.sender_name || "Kullanıcı"}
                              </span>
                            )}
                            {!isMine &&
                              activeTarget.type === "broadcast" &&
                              msg.sender_role && (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
                                  {msg.sender_role}
                                </span>
                              )}
                            {msg.is_urgent && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                                <AlertTriangle className="size-3" />
                                Acil
                              </span>
                            )}
                          </div>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">
                          {msg.body}
                        </p>
                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-500">
                          <span>
                            {new Date(msg.created_at).toLocaleTimeString("tr-TR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          {isMine &&
                            !msg.is_broadcast &&
                            (msg.is_read ? (
                              <CheckCheck className="size-3.5 text-sky-600" />
                            ) : (
                              <Check className="size-3.5 text-slate-400" />
                            ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={(e) => void handleSend(e)}
            className="space-y-2.5 border-t border-slate-200 bg-slate-50/50 p-3"
          >
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
              {visibleQuickTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setMessageText(tpl.text)}
                  className="shrink-0 cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 hover:border-slate-300"
                >
                  {tpl.text}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setTemplateError("");
                  setEditingTemplateId(null);
                  setIsTemplateModalOpen(true);
                }}
                title="Hazır mesajları ekle, düzenle veya sil"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-dashed border-teal-300 bg-teal-50/70 px-2.5 py-1 text-[11px] font-medium text-[#16877F] hover:bg-teal-100/70"
              >
                <Settings2 className="size-3" />
                Hazır Mesajlarım
              </button>
            </div>

            {showEmojis && (
              <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-200 bg-white p-2">
                {CHAT_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() =>
                      setMessageText((prev) =>
                        prev ? `${prev}${prev.endsWith(" ") ? "" : " "}${emoji}` : emoji
                      )
                    }
                    className="rounded px-1.5 py-0.5 text-base hover:bg-slate-100"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            <textarea
              rows={2}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (messageText.trim() && !isSending) {
                    e.currentTarget.form?.requestSubmit();
                  }
                }
              }}
              placeholder="Mesajınızı yazın... (Göndermek için Enter)"
              className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#16877F]"
            />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowEmojis((prev) => !prev)}
                  title="Emoji ekle"
                  className="gap-1.5"
                >
                  <Smile className="size-4" />
                  <span className="hidden sm:inline">Emoji</span>
                </Button>
                <Button
                  type="button"
                  variant={isUrgent ? "destructive" : "outline"}
                  size="sm"
                  onClick={() => setIsUrgent((prev) => !prev)}
                  className="shrink-0 gap-1"
                  title="Acil mesaj olarak işaretle"
                >
                  <AlertTriangle className="size-3.5" />
                  Acil
                </Button>
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={isSending || !messageText.trim()}
                className="shrink-0 gap-1.5 px-4"
              >
                <Send className="size-4" />
                Gönder
              </Button>
            </div>
          </form>
        </div>
      </Card>

      <Dialog open={isBulkOpen} onOpenChange={setIsBulkOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Toplu Özel Mesaj Gönder</DialogTitle>
            <DialogDescription>
              Seçeceğiniz kurum kullanıcılarına aynı anda ayrı ayrı özel mesaj gönderin.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleBulkSend(e)} className="space-y-4">
            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
              {peers.map((peer) => {
                const checked = bulkRecipientIds.includes(peer.id);
                return (
                  <label
                    key={peer.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setBulkRecipientIds((prev) =>
                          checked
                            ? prev.filter((id) => id !== peer.id)
                            : [...prev, peer.id]
                        )
                      }
                    />
                    <span className="font-medium text-slate-800">
                      {peer.full_name || peer.username}
                    </span>
                    <span className="text-xs text-slate-500">
                      ({peer.title || peer.role || "Kullanıcı"})
                    </span>
                  </label>
                );
              })}
            </div>

            <textarea
              rows={3}
              required
              value={bulkBody}
              onChange={(e) => setBulkBody(e.target.value)}
              placeholder="Mesaj metnini yazın..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
            />

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={bulkUrgent}
                onChange={(e) => setBulkUrgent(e.target.checked)}
              />
              Acil mesaj olarak işaretle
            </label>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsBulkOpen(false)}
              >
                Vazgeç
              </Button>
              <Button
                type="submit"
                disabled={
                  isBulkSending ||
                  bulkRecipientIds.length === 0 ||
                  !bulkBody.trim()
                }
              >
                {isBulkSending
                  ? "Gönderiliyor..."
                  : `Gönder (${bulkRecipientIds.length} kişi)`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isTemplateModalOpen} onOpenChange={setIsTemplateModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="size-5 text-[#16877F]" />
              Hazır Mesajlarım
            </DialogTitle>
            <DialogDescription>
              Sık kullandığınız mesajları ekleyin, düzenleyin veya silin. Bu
              liste yalnızca sizin hesabınıza özeldir.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddTemplate} className="flex items-center gap-2">
            <Input
              aria-label="Yeni hazır mesaj"
              maxLength={300}
              placeholder="Yeni hazır mesaj yazın..."
              value={newTemplateText}
              disabled={isTemplateBusy}
              onChange={(e) => {
                setNewTemplateText(e.target.value);
                setTemplateError("");
              }}
            />
            <Button
              type="submit"
              disabled={isTemplateBusy || !newTemplateText.trim()}
              className="shrink-0 gap-1"
            >
              <Plus className="size-4" />
              Ekle
            </Button>
          </form>

          {templateError && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {templateError}
            </p>
          )}

          <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white">
            {templates.length === 0 ? (
              <div className="space-y-3 p-4 text-center">
                <p className="text-xs text-slate-500">
                  Henüz özel hazır mesajınız yok. Yukarıdan yeni ekleyebilir veya
                  varsayılan şablonları listenize aktarabilirsiniz.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isTemplateBusy}
                  onClick={() => void handleSeedDefaults()}
                >
                  Varsayılan Şablonları Ekle
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {templates.map((tpl) => {
                  const isEditing = editingTemplateId === tpl.id;
                  return (
                    <li
                      key={tpl.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50/70"
                    >
                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-1.5">
                          <Input
                            aria-label="Hazır mesajı düzenle"
                            className="h-8 text-xs"
                            maxLength={300}
                            value={editingTemplateText}
                            disabled={isTemplateBusy}
                            autoFocus
                            onChange={(e) =>
                              setEditingTemplateText(e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleSaveTemplateEdit(tpl.id);
                              } else if (e.key === "Escape") {
                                setEditingTemplateId(null);
                                setEditingTemplateText("");
                              }
                            }}
                          />
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={isTemplateBusy}
                            onClick={() => void handleSaveTemplateEdit(tpl.id)}
                            title="Kaydet"
                          >
                            <Check className="size-4 text-emerald-600" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={isTemplateBusy}
                            onClick={() => {
                              setEditingTemplateId(null);
                              setEditingTemplateText("");
                            }}
                            title="İptal"
                          >
                            <X className="size-4 text-slate-500" />
                          </Button>
                        </div>
                      ) : (
                        <>
                          <span className="min-w-0 flex-1 text-xs text-slate-800">
                            {tpl.text}
                          </span>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              disabled={isTemplateBusy}
                              onClick={() => {
                                setEditingTemplateId(tpl.id);
                                setEditingTemplateText(tpl.text);
                                setTemplateError("");
                              }}
                              title="Düzenle"
                            >
                              <Pencil className="size-3.5 text-slate-600" />
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              disabled={isTemplateBusy}
                              onClick={() => void handleDeleteTemplate(tpl.id)}
                              title="Sil"
                            >
                              <Trash2 className="size-3.5 text-red-600" />
                            </Button>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsTemplateModalOpen(false)}
            >
              Kapat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
