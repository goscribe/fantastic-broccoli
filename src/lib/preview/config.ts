/**
 * Admin onboarding preview (/admin/onboarding): the real first-run screens in
 * an iframe, as a brand-new student, without touching real data.
 *
 * How it stays safe. The admin page writes a config into this tab's
 * sessionStorage and loads the app in an iframe. A head script
 * (`previewInitScript`, root layout) runs before anything else in that frame
 * and, only when the frame's parent is /admin/onboarding on this origin:
 *
 * - swaps localStorage / sessionStorage for in-memory ones, so the preview
 *   neither reads the admin's own flags nor leaves anything behind;
 * - turns Google's tag off (`ga-disable-…` and a dead `dataLayer`: gtag.js may still
 *   download, but it sends nothing);
 * - replaces `fetch`: every request waits until the preview server
 *   (lib/preview/mock-server.ts) is installed, and then goes through it;
 * - stubs `navigator.sendBeacon` and refuses WebSockets to other hosts.
 *
 * If any of that fails, or the config is missing, `fetch` is replaced by one
 * that always rejects: a frame of the preview page fails closed, it never
 * falls back to the live API.
 *
 * Pure (no framework imports), so it is tested (preview.test.ts).
 */
import type { CatalogBoard } from "../api/courses";

export const PREVIEW_STORAGE_KEY = "scribe.onboardingPreview";
/** The admin page whose frame may run in preview mode. */
export const PREVIEW_PARENT_PATH = "/admin/onboarding";
export const PREVIEW_MESSAGE = "scribe-onboarding-preview";

export type PreviewRegion = "UK" | "US" | "SG" | "other";

/** Where the frame starts. */
export type PreviewStep = "first" | "tap" | "wait" | "question" | "end" | "upload" | "paste" | "topic";

export const PREVIEW_STEPS: { id: PreviewStep; label: string; hint: string }[] = [
  { id: "first", label: "First screen", hint: "Pick your course, as a brand-new student sees it" },
  { id: "tap", label: "After the tap", hint: "The first tile tapped; held on the claim" },
  { id: "wait", label: "Wait screen", hint: "The one wait, with the quick check" },
  { id: "question", label: "First question", hint: "The Quick 5, ready" },
  { id: "end", label: "End screen", hint: "The first session's result" },
  { id: "upload", label: "Upload notes", hint: "Own notes: upload" },
  { id: "paste", label: "Paste text", hint: "Own notes: paste" },
  { id: "topic", label: "Type a topic", hint: "Own notes: a typed topic" },
];

export interface PreviewConfig {
  v: 1;
  /** Changes on every Reset / step jump, so the frame reloads from scratch. */
  nonce: string;
  /** "Use real generation": requests go to the API on the admin's own account (funnel events still dropped). */
  real: boolean;
  name: string;
  region: PreviewRegion;
  /** A board picked directly; wins over the region's guess. */
  board: CatalogBoard | null;
  /** A catalog course the app "already knows" (the note page they signed up from). */
  knownCourse: string | null;
  step: PreviewStep;
  /** Mock mode: how long the Quick 5 takes to write. */
  genSeconds: number;
  /** Mock mode: stay on each wait (the claim, the writing) until "Continue" is pressed. */
  hold: boolean;
  /** Seeded into the frame's in-memory localStorage. */
  local?: Record<string, string>;
}

/** Fixed ids for the steps that open a session directly. */
export const PREVIEW_WORKSPACE_ID = "preview-subject";
export const PREVIEW_SESSION_ID = "preview-session";

/** The frame's first URL for a step. */
export function previewPath(step: PreviewStep): string {
  if (step === "wait" || step === "question" || step === "end") return `/workspace/${PREVIEW_WORKSPACE_ID}/session/${PREVIEW_SESSION_ID}`;
  return "/";
}

/** Time zone and language a student in the region has (what lib/courses reads the board from). */
export const REGION_ENV: Record<PreviewRegion, { timeZone: string; locale: string }> = {
  UK: { timeZone: "Europe/London", locale: "en-GB" },
  US: { timeZone: "America/New_York", locale: "en-US" },
  SG: { timeZone: "Asia/Singapore", locale: "en-SG" },
  other: { timeZone: "UTC", locale: "en" },
};

/** The localStorage key lib/known-course reads a signup's course from (kept in step with it by a test). */
export const SIGNUP_COURSE_STORAGE_KEY = "scribe.signupCourse.v1";

/** Builds the config the admin page stores. */
export function makePreviewConfig(input: Omit<PreviewConfig, "v" | "nonce" | "local">, nonce: string, now: number): PreviewConfig {
  const local: Record<string, string> = {};
  if (input.knownCourse) local[SIGNUP_COURSE_STORAGE_KEY] = JSON.stringify({ courseId: input.knownCourse, at: now });
  return { v: 1, nonce, ...input, name: input.name.trim().slice(0, 40) || "Maya", genSeconds: Math.max(2, Math.min(120, Math.round(input.genSeconds))), local };
}

interface PreviewWindow {
  __scribePreview?: { config: PreviewConfig };
}

/** The frame's preview config, or null outside a preview frame (and on the server). */
export function previewConfig(): PreviewConfig | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as PreviewWindow).__scribePreview?.config ?? null;
}

/** True only inside a preview frame running on mocked data. */
export const isMockPreview = (): boolean => previewConfig()?.real === false;

/**
 * Runs first in <head>. A string (not a module) so it runs before any bundle.
 * See the file comment; preview.test.ts runs it against fake windows.
 */
export const previewInitScript = `(function(){var on=false;try{if(window.top===window.self)return;var p=window.parent;if(p.location.origin!==location.origin)return;if(p.location.pathname.indexOf(${JSON.stringify(PREVIEW_PARENT_PATH)})!==0)return;on=true;var raw=window.sessionStorage.getItem(${JSON.stringify(PREVIEW_STORAGE_KEY)});if(!raw)throw new Error("no config");var cfg=JSON.parse(raw);if(!cfg||cfg.v!==1)throw new Error("bad config");var mem=function(seed){var m={};for(var k in seed)if(Object.prototype.hasOwnProperty.call(seed,k))m[k]=String(seed[k]);return{get length(){return Object.keys(m).length},key:function(i){return Object.keys(m)[i]||null},getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}}}};var ls=mem(cfg.local||{}),ss=mem({});Object.defineProperty(window,"localStorage",{configurable:true,get:function(){return ls}});Object.defineProperty(window,"sessionStorage",{configurable:true,get:function(){return ss}});window["ga-disable-AW-18375140054"]=true;Object.defineProperty(window,"dataLayer",{configurable:false,writable:false,value:{push:function(){return 0}}});window.gtag=function(){};var real=window.fetch.bind(window),queue=[];window.__scribePreview={config:cfg,realFetch:real,queue:queue,handle:null};window.fetch=function(input,init){var h=window.__scribePreview.handle;if(h)return h(input,init);return new Promise(function(res,rej){queue.push([input,init,res,rej])})};if(window.navigator&&window.navigator.sendBeacon)window.navigator.sendBeacon=function(){return true};var WS=window.WebSocket;if(WS){var Guard=function(u,pr){if(new URL(String(u),location.href).host!==location.host)throw new Error("Blocked in the onboarding preview");return new WS(u,pr)};Guard.prototype=WS.prototype;window.WebSocket=Guard}document.documentElement.setAttribute("data-onboarding-preview",cfg.real?"real":"mock")}catch(e){if(on){window.fetch=function(){return Promise.reject(new Error("Onboarding preview failed to start"))}}}})();`;
