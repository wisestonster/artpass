import "server-only";

export const PUBLICLY_VISIBLE_STATUSES = ["REGISTERED", "SUSPENDED", "LOST", "DESTROYED"];

export function truncateAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** Whitelist-only serializer for anything returned from an unauthenticated /api/verify route. */
export function toPublicArtworkView(artwork: {
  publicId: string;
  title: string;
  artistName: string;
  creationYear: number | null;
  medium: string | null;
  styleCategory: string | null;
  widthCm: number | null;
  heightCm: number | null;
  depthCm: number | null;
  dimensionUnit: string | null;
  editionInfo: string | null;
  status: string;
}) {
  return {
    publicId: artwork.publicId,
    title: artwork.title,
    artistName: artwork.artistName,
    creationYear: artwork.creationYear,
    medium: artwork.medium,
    styleCategory: artwork.styleCategory,
    dimensions: {
      widthCm: artwork.widthCm,
      heightCm: artwork.heightCm,
      depthCm: artwork.depthCm,
      unit: artwork.dimensionUnit,
    },
    editionInfo: artwork.editionInfo,
    status: artwork.status,
  };
}
