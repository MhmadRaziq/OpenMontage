type EventName =
  | "lesson_selected"
  | "task_selected"
  | "generation_started"
  | "generation_succeeded"
  | "generation_failed"
  | "artifact_edited"
  | "artifact_printed"
  | "artifact_saved"
  | "artifact_reopened"
  | "paywall_seen"
  | "screen_view";
export type PilotEvent = {
  name: EventName;
  at: string;
  sessionId: string;
  data: Record<string, string | number | boolean>;
};
export interface PilotEventSink {
  record(event: PilotEvent): void;
}
const key = "teacher-pilot-events-v1";
const sessionId =
  typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const localSink: PilotEventSink = {
  record(event) {
    try {
      const previous: PilotEvent[] = JSON.parse(
        localStorage.getItem(key) ?? "[]",
      );
      localStorage.setItem(
        key,
        JSON.stringify([...previous.slice(-299), event]),
      );
    } catch {
      /* Recording must never block a teacher action. */
    }
  },
};
export function track(name: EventName, data: PilotEvent["data"] = {}) {
  localSink.record({ name, at: new Date().toISOString(), sessionId, data });
}
