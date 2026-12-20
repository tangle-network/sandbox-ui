import * as primitives from "@tangle-network/ui/primitives";

// UI 11 also satisfies the peer range and has no ProductMark export.
export const SharedProductMark: typeof primitives.ProductMark | undefined =
  Reflect.get(primitives, "ProductMark");
