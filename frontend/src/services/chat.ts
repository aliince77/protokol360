import { api } from "./api";

export interface ChatPeer {
  id: number;
  username: string;
  full_name: string | null;
  title: string;
  role: string | null;
  photo: string | null;
  unread_count: number;
  last_message: string;
  last_message_at: string | null;
}

export interface ChatPeersResponse {
  peers: ChatPeer[];
  broadcast: {
    last_message: string;
    last_message_at: string | null;
  };
  total_unread: number;
}

export interface ChatMessage {
  id: number;
  institution: number;
  sender: number;
  sender_name: string | null;
  sender_role: string | null;
  recipient: number | null;
  recipient_name: string | null;
  is_broadcast: boolean;
  is_urgent: boolean;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface SendChatMessagePayload {
  body: string;
  recipient?: number | null;
  recipient_ids?: number[];
  is_broadcast?: boolean;
  is_urgent?: boolean;
}

export async function getChatPeers(): Promise<ChatPeersResponse> {
  const response = await api.get<ChatPeersResponse>("/chat/peers/");
  return response.data;
}

export async function getChatMessages(params: {
  channel?: "broadcast";
  peerId?: number;
}): Promise<ChatMessage[]> {
  const response = await api.get<ChatMessage[]>("/chat/messages/", {
    params:
      params.channel === "broadcast"
        ? { channel: "broadcast" }
        : { peer_id: params.peerId },
  });
  return response.data;
}

export async function sendChatMessage(
  payload: SendChatMessagePayload
): Promise<ChatMessage | ChatMessage[]> {
  const response = await api.post<ChatMessage | ChatMessage[]>(
    "/chat/messages/",
    payload
  );
  return response.data;
}

export interface ChatTemplateItem {
  id: number;
  text: string;
  created_at: string;
}

export async function getChatTemplates(): Promise<ChatTemplateItem[]> {
  const response = await api.get<ChatTemplateItem[]>("/chat/templates/");
  return response.data;
}

export async function createChatTemplate(
  text: string
): Promise<ChatTemplateItem> {
  const response = await api.post<ChatTemplateItem>("/chat/templates/", {
    text,
  });
  return response.data;
}

export async function updateChatTemplate(
  id: number,
  text: string
): Promise<ChatTemplateItem> {
  const response = await api.patch<ChatTemplateItem>(`/chat/templates/${id}/`, {
    text,
  });
  return response.data;
}

export async function deleteChatTemplate(id: number): Promise<void> {
  await api.delete(`/chat/templates/${id}/`);
}

export async function seedDefaultChatTemplates(): Promise<ChatTemplateItem[]> {
  const response = await api.post<ChatTemplateItem[]>(
    "/chat/templates/seed-defaults/"
  );
  return response.data;
}
