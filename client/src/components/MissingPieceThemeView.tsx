import { MISSING_PIECE_MAP } from '../lib/missingPieceCatalog';

export function MissingPieceThemeView({ presetId }: { presetId: string }) {
  const item = MISSING_PIECE_MAP[presetId];
  if (!item) return null;

  const rawSlug = presetId.replace(/^mp-/, '');

  return (
    <iframe
      key={presetId}
      src={`/missingpiece/${rawSlug}/index.html`}
      title={item.name}
      className="fixed inset-0 h-[100dvh] w-screen border-0 bg-black z-50"
      allow="autoplay; fullscreen"
      allowFullScreen
    />
  );
}
