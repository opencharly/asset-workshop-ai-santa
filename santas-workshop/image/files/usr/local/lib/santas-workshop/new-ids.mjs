// Node makes 128 random IDs in advance and keeps them in memory. The sleeping machine holds a running OpenClaw, so every
// visit woke up with the same IDs. The chats kept in the browser had already used them, and OpenClaw refused its own new
// messages. Node's own option makes each ID when it is asked for.
import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
const { randomUUID } = crypto;
crypto.randomUUID = () => randomUUID({ disableEntropyCache: true });
globalThis.Crypto.prototype.randomUUID = crypto.randomUUID;
syncBuiltinESMExports(); // for "import { randomUUID }"
