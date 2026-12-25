// Small tools for the HUD: it is drawn every frame, so an element is touched only when its value changed.
import { clamp } from '@engine/core/index.ts';
import * as THREE from 'three';

const shown = new WeakMap<Element, Map<string, string>>();
function changed(e: Element, what: string, value: string): boolean {
  let values = shown.get(e);
  if (!values) {
    values = new Map();
    shown.set(e, values);
  }
  if (values.get(what) === value) return false;
  values.set(what, value);
  return true;
}
export function setText(e: Element, text: string): void {
  if (changed(e, 'text', text)) e.textContent = text;
}
export function setStyle(e: HTMLElement, name: string, value: string | number): void {
  if (changed(e, name, String(value))) e.style.setProperty(name, String(value));
}
export function setClass(e: Element, name: string): void {
  if (changed(e, 'class', name)) e.setAttribute('class', name);
}
export const setWidth = (e: HTMLElement, share: number): void =>
  setStyle(e, 'width', `${(clamp(share, 0, 1) * 100).toFixed(1)}%`);
// starts an element's CSS animation over
export function replay(e: HTMLElement, name = 'on'): void {
  e.classList.remove(name);
  void e.offsetWidth;
  e.classList.add(name);
}
// an element with a class and a text, for the lists that are built at once
export function make(tag: string, className = '', text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}

export interface OnScreen {
  x: number; // percent of the screen
  y: number;
  ahead: boolean; // false: behind the camera
}
const p = new THREE.Vector3();
export function project(camera: THREE.Camera, x: number, y: number, z: number): OnScreen {
  p.set(x, y, z).project(camera);
  return { x: (p.x * 0.5 + 0.5) * 100, y: (0.5 - p.y * 0.5) * 100, ahead: p.z < 1 };
}
