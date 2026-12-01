import { THE_DIGITAL_YES_MAP } from '../data/theDigitalYesCatalog';

export function TheDigitalYesThemeView({ presetId }: { presetId: string }) {
  const item = THE_DIGITAL_YES_MAP[presetId];
  if (!item) return null;

  const src = `${item.demoUrl}${item.demoUrl.includes('?') ? '&' : '?'}embed=1`;

  return (
    <iframe
      key={presetId}
      src={src}
      title={item.name}
      className="fixed inset-0 h-[100dvh] w-screen border-0 bg-black z-50"
      allow="autoplay; fullscreen"
      allowFullScreen
      referrerPolicy="no-referrer-when-downgrade"
    />
  );
}
