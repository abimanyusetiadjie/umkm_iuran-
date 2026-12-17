import { addCollection, Icon } from '@iconify/react';
import { SOLAR_ICONS_SUBSET, type SolarIconName } from '../../lib/solarIconsSubset';

// Registrasi koleksi Solar Bold-Duotone secara lokal 100% offline (0 network request, 0 flicker)
addCollection(SOLAR_ICONS_SUBSET);

export type { SolarIconName };

export interface SolarIconProps {
  name: SolarIconName;
  size?: number;
  className?: string;
}

/**
 * Komponen Ikon Premium Solar Bold-Duotone / Linear (@iconify/react + subset lokal offline).
 * Memberikan karakter bulat, berisi, dan dua lapis warna lembut bergaya Grab / iOS modern.
 */
export function SolarIcon({ name, size = 22, className = '' }: SolarIconProps) {
  return (
    <Icon
      icon={`solar:${name}`}
      width={size}
      height={size}
      aria-hidden="true"
      className={`shrink-0 ${className}`.trim()}
    />
  );
}
