"use client";

type SignalData = {
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};

type Slot = {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  queue: RTCIceCandidateInit[];
  polite: boolean;
  audio: HTMLAudioElement;
};

type Meter = {
  id: string;
  analyser: AnalyserNode;
  data: Uint8Array;
};

const ICE = [{ urls: "stun:stun.l.google.com:19302" }];

export class VoiceSession {
  private slots = new Map<string, Slot>();
  private meters: Meter[] = [];
  private local: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private timer = 0;
  private lastSpoken = "";

  constructor(
    private selfId: string,
    private send: (toId: string, data: SignalData) => Promise<void>,
    private onSpeaking: (ids: string[]) => void,
  ) {}

  attachLocal(stream: MediaStream | null) {
    this.local = stream;
    if (stream) this.watch(this.selfId, stream);
  }

  setMuted(muted: boolean) {
    this.local?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    if (muted) this.dropSpeaking(this.selfId);
  }

  sync(peerIds: string[]) {
    const want = new Set(peerIds.filter((id) => id !== this.selfId));
    for (const id of this.slots.keys()) {
      if (!want.has(id)) this.close(id);
    }
    for (const id of want) this.ensure(id);
  }

  async accept(fromId: string, data: SignalData) {
    if (!fromId || fromId === this.selfId) return;
    const slot = this.ensure(fromId);
    const pc = slot.pc;
    try {
      if (data.description) {
        const offerCollision = data.description.type === "offer" && (slot.makingOffer || pc.signalingState !== "stable");
        slot.ignoreOffer = !slot.polite && offerCollision;
        if (slot.ignoreOffer) return;
        await pc.setRemoteDescription(data.description);
        if (data.description.type === "offer") {
          await pc.setLocalDescription();
          if (pc.localDescription) await this.send(fromId, { description: pc.localDescription });
        }
        const queued = slot.queue;
        slot.queue = [];
        for (const candidate of queued) {
          try {
            await pc.addIceCandidate(candidate);
          } catch {
            // A late candidate can miss the description. The call still connects on the next offer.
          }
        }
      } else if (data.candidate) {
        if (!pc.remoteDescription) slot.queue.push(data.candidate);
        else await pc.addIceCandidate(data.candidate);
      }
    } catch {
      // A bad signal should not tear the channel down for everyone else.
    }
  }

  stop() {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.local?.getTracks().forEach((track) => track.stop());
    this.local = null;
    for (const id of [...this.slots.keys()]) this.close(id);
    void this.ctx?.close();
    this.ctx = null;
    this.meters = [];
    this.onSpeaking([]);
  }

  private ensure(peerId: string) {
    const existing = this.slots.get(peerId);
    if (existing) return existing;
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = new Audio();
    audio.autoplay = true;
    const slot: Slot = {
      pc,
      makingOffer: false,
      ignoreOffer: false,
      queue: [],
      polite: this.selfId > peerId,
      audio,
    };
    this.slots.set(peerId, slot);
    if (this.local) {
      for (const track of this.local.getTracks()) pc.addTrack(track, this.local);
    } else {
      pc.addTransceiver("audio", { direction: "recvonly" });
    }
    pc.onicecandidate = (event) => {
      if (event.candidate) void this.send(peerId, { candidate: event.candidate.toJSON() });
    };
    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      audio.srcObject = stream;
      void audio.play().catch(() => undefined);
      this.watch(peerId, stream);
    };
    pc.onnegotiationneeded = async () => {
      try {
        slot.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription) await this.send(peerId, { description: pc.localDescription });
      } catch {
        // The other side can still offer if this negotiation fails.
      } finally {
        slot.makingOffer = false;
      }
    };
    return slot;
  }

  private close(peerId: string) {
    const slot = this.slots.get(peerId);
    if (!slot) return;
    slot.pc.onicecandidate = null;
    slot.pc.ontrack = null;
    slot.pc.onnegotiationneeded = null;
    slot.pc.close();
    slot.audio.srcObject = null;
    this.slots.delete(peerId);
    this.meters = this.meters.filter((meter) => meter.id !== peerId);
    this.dropSpeaking(peerId);
  }

  private watch(id: string, stream: MediaStream) {
    if (!stream.getAudioTracks().length) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) this.ctx = new AudioCtx();
    const source = this.ctx.createMediaStreamSource(stream);
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    this.meters = this.meters.filter((meter) => meter.id !== id);
    this.meters.push({ id, analyser, data: new Uint8Array(analyser.fftSize) });
    if (!this.timer) this.timer = window.setInterval(() => this.sample(), 200);
  }

  private sample() {
    const speaking: string[] = [];
    for (const meter of this.meters) {
      meter.analyser.getByteTimeDomainData(meter.data as unknown as Uint8Array<ArrayBuffer>);
      let sum = 0;
      for (const value of meter.data) {
        const delta = value - 128;
        sum += delta * delta;
      }
      if (Math.sqrt(sum / meter.data.length) > 8) speaking.push(meter.id);
    }
    const key = speaking.slice().sort().join(",");
    if (key === this.lastSpoken) return;
    this.lastSpoken = key;
    this.onSpeaking(speaking);
  }

  private dropSpeaking(id: string) {
    if (!this.lastSpoken.split(",").includes(id)) return;
    const next = this.lastSpoken.split(",").filter((item) => item && item !== id);
    this.lastSpoken = next.join(",");
    this.onSpeaking(next);
  }
}
