import * as primitives from "@tangle-network/ui/primitives";

// UI 11 also satisfies the peer range and has no ProductMark export, so a named import would break there.
// Keep the name written out: a computed read makes a bundler keep every product logo.
export const SharedProductMark: typeof primitives.ProductMark | undefined = primitives.ProductMark;

// The one list of integration logos. UI has it from 12.0.41.
export const sharedIntegrationArtwork: typeof primitives.integrationArtwork | undefined = primitives.integrationArtwork;
