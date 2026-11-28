import { registerRoot } from "remotion";
import { Root } from "./Root";
(globalThis as any).__NOPOST = process.env.REMOTION_NOPOST === "1";
(globalThis as any).__NOVIDEO = process.env.REMOTION_NOVIDEO === "1";
registerRoot(Root);
