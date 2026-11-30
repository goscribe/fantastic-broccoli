import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanReply, detectSpeakingSupport, joinPhrases, pickVoice, replyMode, typingNote, speechTagFor } from "./speaking";

class Rec {}
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const IPAD_AS_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";

test("support: Chrome listens and speaks", () => {
  const s = detectSpeakingSupport({ webkitSpeechRecognition: Rec, speechSynthesis: {}, navigator: { userAgent: CHROME } });
  assert.deepEqual(s, { canListen: true, canSpeak: true, ios: false, typeReason: null });
  assert.equal(replyMode(s, {}), "voice");
  assert.equal(typingNote(s, {}), null);
});

test("support: Firefox has no recognition, so typing, with a clear note", () => {
  const s = detectSpeakingSupport({ speechSynthesis: {}, navigator: { userAgent: FIREFOX } });
  assert.equal(s.canListen, false);
  assert.equal(replyMode(s, {}), "type");
  assert.match(typingNote(s, {})!, /can't listen yet/);
});

test("support: iPhone and iPad (as a Mac) without recognition fall back to typing", () => {
  const phone = detectSpeakingSupport({ speechSynthesis: {}, navigator: { userAgent: IPHONE, maxTouchPoints: 5 } });
  assert.equal(phone.ios, true);
  assert.equal(phone.typeReason, "ios");
  assert.match(typingNote(phone, {})!, /iPhone or iPad/);
  const ipad = detectSpeakingSupport({ navigator: { userAgent: IPAD_AS_MAC, maxTouchPoints: 5 } });
  assert.equal(ipad.ios, true);
  assert.equal(ipad.canSpeak, false);
  // A Mac with a mouse is not an iPad.
  assert.equal(detectSpeakingSupport({ navigator: { userAgent: IPAD_AS_MAC, maxTouchPoints: 0 } }).ios, false);
});

test("support: iOS with recognition still uses the mic, and falls back when it fails", () => {
  const s = detectSpeakingSupport({ webkitSpeechRecognition: Rec, navigator: { userAgent: IPHONE, maxTouchPoints: 5 } });
  assert.equal(replyMode(s, {}), "voice");
  assert.equal(replyMode(s, { micFailed: true }), "type");
  assert.match(typingNote(s, { micFailed: true })!, /stopped working/);
});

test("a refused microphone, or choosing to type, switches to typing", () => {
  const s = detectSpeakingSupport({ SpeechRecognition: Rec, navigator: { userAgent: CHROME } });
  assert.equal(replyMode(s, { micDenied: true }), "type");
  assert.match(typingNote(s, { micDenied: true })!, /Microphone access is off/);
  assert.equal(replyMode(s, { choseTyping: true }), "type");
});

test("no window (server render): typing", () => {
  assert.equal(replyMode(detectSpeakingSupport(undefined), {}), "type");
});

test("voices: exact tag first, natural voices preferred, Cantonese never for Mandarin", () => {
  const voices = [
    { lang: "en-GB", name: "Daniel" },
    { lang: "es-MX", name: "Paulina" },
    { lang: "es-ES", name: "Monica", localService: true },
    { lang: "es-ES", name: "Google español" },
    { lang: "zh-HK", name: "Sin-ji" },
  ];
  assert.equal(pickVoice(voices, "es-ES")?.name, "Google español");
  assert.equal(pickVoice(voices.filter((v) => v.lang !== "es-ES"), "es-ES")?.name, "Paulina");
  assert.equal(pickVoice(voices, "zh-CN"), null);
  assert.equal(pickVoice([...voices, { lang: "zh_CN", name: "Tingting" }], "zh-CN")?.name, "Tingting");
  assert.equal(pickVoice(voices, "de-DE"), null);
  assert.equal(speechTagFor("fr"), "fr-FR");
});

test("transcript: phrases join into one editable reply", () => {
  assert.equal(joinPhrases("", "me gusta jugar"), "Me gusta jugar");
  assert.equal(joinPhrases("Me gusta jugar", "al fútbol"), "Me gusta jugar al fútbol");
  assert.equal(joinPhrases("Hola", "  "), "Hola");
  assert.equal(cleanReply("  Me   gusta \n jugar "), "Me gusta jugar");
  assert.equal(cleanReply("x".repeat(400)).length, 300);
});
