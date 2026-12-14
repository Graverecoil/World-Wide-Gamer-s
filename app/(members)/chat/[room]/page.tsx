"use client";

import { useParams } from "next/navigation";
import { ChatFrame } from "@/components/chat-frame";

export default function ChatRoomPage() {
  const params = useParams<{ room: string }>();
  return <ChatFrame active={String(params.room ?? "")} />;
}
