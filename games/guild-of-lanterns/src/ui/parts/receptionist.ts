// The receptionist's picture, which the reception tab and the home screen both stand at the left. The file is
// optional: the frame stays empty until it is put in place. Everything here is provisional (仮).
import { faceImage } from './faces.ts';

const pictures = import.meta.glob('../../../assets/ui/receptionist.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const RECEPTIONIST_URL = pictures['../../../assets/ui/receptionist.png'] ?? null;

export function receptionistArt(className: string): HTMLImageElement | null {
  if (!RECEPTIONIST_URL) return null;
  return faceImage({ className, src: RECEPTIONIST_URL });
}

export function paintReceptionist(frame: HTMLElement, className = 'receptionist-art'): void {
  frame.replaceChildren();
  const art = receptionistArt(className);
  if (art) frame.append(art);
}
