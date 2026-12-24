// Small tools for the HUD: it is drawn every frame, so an element is touched only when its value changed.
import * as THREE from 'three';
import { clamp } from '../../logic/math.ts';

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
  if (changed(e, 'class', name)) e.className = name;
}
export const show = (e: HTMLElement, on: boolean): void => setStyle(e, 'opacity', on ? 1 : 0);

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
// puts an element at a place of the field, kept inside the screen
export function pin(e: HTMLElement, at: OnScreen, edge = { x: 5, top: 9, bottom: 70 }): void {
  setStyle(e, 'left', `${clamp(at.x, edge.x, 100 - edge.x).toFixed(2)}%`);
  setStyle(e, 'top', `${clamp(at.y, edge.top, edge.bottom).toFixed(2)}%`);
}
