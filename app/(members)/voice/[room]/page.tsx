"use client";

import { useParams } from "next/navigation";
import { VoiceFrame } from "@/components/voice-frame";

export default function VoiceRoomPage() {
  const params = useParams<{ room: string }>();
  return <VoiceFrame active={String(params.room ?? "")} />;
}
