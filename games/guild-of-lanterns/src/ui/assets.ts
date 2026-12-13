// The pictures the screens ask for by address: one picture per URL, read once and reused by every place that draws
// it. A picture drawn in code keeps the same address too. Everything here is provisional (仮).
const images = new Map<string, HTMLImageElement>();

export function imageFor(url: string): HTMLImageElement {
  let image = images.get(url);
  if (!image) {
    image = new Image();
    image.src = url;
    images.set(url, image);
  }
  return image;
}

export function imageReady(url: string): boolean {
  const image = images.get(url);
  return !!image && image.complete && image.naturalWidth > 0;
}

const cachedUrls = new Map<string, string>();

// A picture drawn on a canvas keeps its address per key, so the next draw reuses it.
export function cachedUrl(key: string, make: () => string): string {
  let url = cachedUrls.get(key);
  if (!url) {
    url = make();
    cachedUrls.set(key, url);
  }
  return url;
}
