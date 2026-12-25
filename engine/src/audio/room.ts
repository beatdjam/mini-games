import { actx, onRoomChange, roomSend, setMixOut, setMusicRoomSend, setRoomSend, sfxMaster } from './audioCore.ts';
// engine: a small room for a game's whole sound: a reverb made from a synthesized impulse and a compressor.
// A game asks for it once, before its first gesture as a rule; games that do not are left exactly as they were.
export interface RoomSpec {
  seconds: number; // length of the impulse (s)
  decay: number; // how fast the impulse dies away (higher is shorter)
  damping: number; // lowpass cutoff on the wet return (Hz)
  wet: number; // level of the wet return
  musicSend: number; // how much of the music bus goes to the room
}
export const DEFAULT_SFX_SEND = 0.06; // a sound that names no send still gets a little of the room
let spec: RoomSpec | null = null;
let out: AudioNode | null = null;
let roomNodes: AudioNode[] = [];
// ask for a room (or null to remove it). Called before audioInit it is made when the audio starts; a later call rebuilds
// it at once, and the music moves into it.
export function setRoom(next: RoomSpec | null) {
  spec = next;
  applyRoom();
  onRoomChange?.();
}
// the master chain's outlet (the compressor) that the wet return joins
export function attachRoomOut(node: AudioNode) {
  out = node;
  applyRoom();
}
// a dark, noisy impulse: white noise that dies away quickly and is smoothed so the tail has no bright edge
export function impulseResponse(ac: AudioContext, seconds: number, decay: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buf = ac.createBuffer(2, length, ac.sampleRate);
  const smooth = 0.18; // one-pole coefficient of the darkening filter
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < length; i++) {
      const n = Math.random() * 2 - 1;
      y += smooth * (n - y);
      d[i] = y * Math.pow(1 - i / length, decay);
    }
  }
  return buf;
}
function applyRoom() {
  const ac = actx;
  roomNodes.forEach(node => node.disconnect());
  roomNodes = [];
  setRoomSend(null);
  setMusicRoomSend(0);
  if (!ac || !out || !spec) {
    setMixOut(null);
    return;
  }
  const send = ac.createGain();
  const conv = ac.createConvolver();
  conv.buffer = impulseResponse(ac, spec.seconds, spec.decay);
  const damp = ac.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = spec.damping;
  const wet = ac.createGain();
  wet.gain.value = spec.wet;
  send.connect(conv);
  conv.connect(damp);
  damp.connect(wet);
  wet.connect(out);
  roomNodes = [send, conv, damp, wet];
  setRoomSend(send);
  setMusicRoomSend(spec.musicSend);
  // the music bus joins the same compressor through mixOut
  setMixOut(out);
}
// send an already connected voice to the room by `amount` (0..1); returns the send gain it added (for cleanup)
export function connectRoom(node: AudioNode, amount?: number): GainNode | null {
  const ac = actx;
  if (!ac || !roomSend || !amount) return null;
  const g = ac.createGain();
  g.gain.value = amount;
  node.connect(g);
  g.connect(roomSend);
  return g;
}
// connect a sound's output to the effects bus, panned if asked, and to the room's send.
// Returns a cleanup that disconnects the nodes this added, so a short recipe layer leaves no silence behind.
export function connectSfx(node: AudioNode, pan?: number, send?: number): () => void {
  const ac = actx;
  if (!ac || !sfxMaster) return () => {};
  let panner: StereoPannerNode | null = null;
  if (!pan || typeof ac.createStereoPanner !== 'function') {
    node.connect(sfxMaster);
  } else {
    const p = ac.createStereoPanner();
    // the middle goes straight to the bus: a panner at 0 plays a mono source about 3 dB quieter
    p.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(p);
    p.connect(sfxMaster);
    panner = p;
  }
  const room = connectRoom(node, send);
  return () => {
    node.disconnect();
    panner?.disconnect();
    room?.disconnect();
  };
}
