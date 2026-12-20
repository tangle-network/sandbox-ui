import * as primitives from "@tangle-network/ui/primitives";

// UI 11 also satisfies the peer range and has no ProductMark export.
export const SharedProductMark = (primitives as Partial<typeof primitives>).ProductMark;
