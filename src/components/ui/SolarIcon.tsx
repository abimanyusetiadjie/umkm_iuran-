import { memo } from 'react';
import { SOLAR_ICON_BODIES, type SolarIconName } from '../../lib/solarIconsSubset';

export type { SolarIconName };

export interface SolarIconProps {
  name: SolarIconName;
  size?: number;
  className?: string;
}

/**
 * Komponen Ikon Ringan Solar Bold-Duotone / Linear (0 dependensi runtime, 0 network request).
 * Merender SVG inline secara langsung agar hemat CPU & memori di HP Android spek rendah.
 */
export const SolarIcon = memo(function SolarIcon({
  name,
  size = 22,
  className = '',
}: SolarIconProps) {
  const body = SOLAR_ICON_BODIES[name];
  if (!body) return null;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: body }}
    />
  );
});
