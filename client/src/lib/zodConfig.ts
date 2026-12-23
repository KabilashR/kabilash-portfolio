import { config } from "zod";

// The site's CSP forbids eval. Without this, zod probes `new Function()` while building object schemas to
// decide whether to JIT-compile validators; the browser blocks the probe (harmlessly) but reports a CSP
// violation. Side-effect module: import it before anything that imports @kr/shared schemas.
config({ jitless: true });
