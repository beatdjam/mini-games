// A member's face, a portrait or an enemy's picture as one <img>. The same element says "not draggable" everywhere, so a
// card drag does not take the picture instead of the card.

export interface FaceImageOptions {
  src: string;
  className?: string;
  alt?: string;
  title?: string;
  hidden?: boolean;
}

export function faceImage({ src, className, alt = '', title, hidden = false }: FaceImageOptions): HTMLImageElement {
  const image = document.createElement('img');
  if (className) image.className = className;
  image.src = src;
  image.alt = alt;
  if (title !== undefined) image.title = title;
  image.draggable = false;
  if (hidden) image.setAttribute('aria-hidden', 'true');
  return image;
}
