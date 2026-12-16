import { THE_DIGITAL_YES_MAP } from '../lib/theDigitalYesCatalog';
import { useNativeScrollbarWidth } from '../lib/iframeScrollbar';

export function TheDigitalYesThemeView({
  presetId,
}: {
  presetId: string;
  groomName?: string;
  brideName?: string;
  weddingDate?: string;
  weddingTime?: string;
  venueName?: string;
  city?: string;
  heroImageUrl?: string;
}) {
  const sbWidth = useNativeScrollbarWidth();
  const item = THE_DIGITAL_YES_MAP[presetId];
  if (!item) return null;

  const src = `${item.demoUrl}${item.demoUrl.includes('?') ? '&' : '?'}embed=1`;
  const is3d = item.category.startsWith('tdy-3d-');

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black">
      <iframe
        key={presetId}
        src={src}
        title={item.name}
        style={{
          width: sbWidth > 0 ? `calc(100% + ${sbWidth}px)` : '100%',
        }}
        className={`block border-0 bg-black ${is3d ? 'h-[calc(100dvh+52px)]' : 'h-[100dvh]'}`}
        allow="autoplay; fullscreen"
        allowFullScreen
        referrerPolicy="no-referrer-when-downgrade"
      />
    </div>
  );
}
