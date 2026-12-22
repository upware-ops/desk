import { VoiceTranscriptionDestination } from "@desk/contracts";
import * as Schema from "effect/Schema";

import { deskPlatform } from "../../platform/native.ts";

const KEY = "desk.voice.audio-grant.v1";
// Both Keychain and cache marker must name the same grant; clearing either revokes it on relaunch.
const MARKER_FILE = "voice-audio-grant-id";

const Grant = Schema.Struct({
  id: Schema.NonEmptyString,
  destination: VoiceTranscriptionDestination,
});
export type VoiceGrant = typeof Grant.Type;
const decodeGrant = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.NullOr(Grant)));

export async function readVoiceGrant(): Promise<VoiceGrant | null> {
  try {
    const raw = deskPlatform().getSecureItem(KEY);
    if (!raw) return null;
    const grant = decodeGrant(raw);
    if (!grant) return null;
    const marker = await deskPlatform().readCacheFile(MARKER_FILE);
    return marker === grant.id ? grant : null;
  } catch {
    return null;
  }
}

export async function writeVoiceGrant(grant: VoiceGrant | null): Promise<void> {
  try {
    await deskPlatform().writeCacheFile(MARKER_FILE, grant?.id ?? "");
  } catch (cause) {
    try {
      deskPlatform().setSecureItem(KEY, "null");
    } catch {}
    if (grant) throw cause;
    return;
  }
  try {
    deskPlatform().setSecureItem(KEY, JSON.stringify(grant));
  } catch (cause) {
    if (grant) throw cause;
  }
}
