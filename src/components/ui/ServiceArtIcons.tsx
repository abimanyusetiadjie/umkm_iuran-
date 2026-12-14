/**
 * Ikon ilustrasi berlapis (duotone custom) khusus 2 menu utama di Pintu Depan:
 * Memberi dimensi, karakter, dan kesan high-class yang berbeda jauh dari ikon garis monokrom biasa.
 */

export function UmkmArtIcon({ className = 'h-14 w-14' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Bayangan alas lembut */}
      <ellipse cx="32" cy="54.5" rx="20" ry="3.5" fill="#065F46" fillOpacity="0.18" />

      {/* Badan gerai UMKM putih bersih */}
      <rect
        x="13"
        y="27"
        width="38"
        height="25"
        rx="4.5"
        fill="#FFFFFF"
        stroke="#064E3B"
        strokeWidth="2.6"
      />

      {/* Jendela etalase & pintu gerai */}
      <rect
        x="18.5"
        y="34"
        width="13"
        height="10.5"
        rx="2.5"
        fill="#A7F3D0"
        stroke="#064E3B"
        strokeWidth="2.2"
      />
      <path
        d="M36.5 52V37C36.5 35.3 37.8 34 39.5 34H43.5C45.2 34 46.5 35.3 46.5 37V52"
        fill="#FDE68A"
        stroke="#064E3B"
        strokeWidth="2.2"
      />
      <circle cx="43.5" cy="43.5" r="1.3" fill="#064E3B" />

      {/* Kanopi atap bergaris (emerald + kuning hangat) */}
      <path
        d="M9 24.5L14.5 12.5H49.5L55 24.5H9Z"
        fill="#059669"
        stroke="#064E3B"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path d="M23.5 12.5L21.5 24.5H32L32 12.5H23.5Z" fill="#FBBF24" />
      <path d="M40.5 12.5L42.5 24.5H54L49.5 12.5H40.5Z" fill="#34D399" />

      {/* Rumbai lengkung kanopi */}
      <path
        d="M9 24.5C9 27.8 11.7 30.2 14.8 30.2C17.9 30.2 20.5 27.8 20.5 24.5C20.5 27.8 23.1 30.2 26.2 30.2C29.3 30.2 32 27.8 32 24.5C32 27.8 34.7 30.2 37.8 30.2C40.9 30.2 43.5 27.8 43.5 24.5C43.5 27.8 46.1 30.2 49.2 30.2C52.3 30.2 55 27.8 55 24.5"
        fill="#059669"
        stroke="#064E3B"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function KasRtArtIcon({ className = 'h-14 w-14' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Bayangan alas lembut */}
      <ellipse cx="32" cy="54.5" rx="20" ry="3.5" fill="#78350F" fillOpacity="0.18" />

      {/* Lembaran uang kas emerald menyembul rapi di atas dompet */}
      <rect
        x="16"
        y="12"
        width="30"
        height="16"
        rx="4"
        transform="rotate(-5 16 12)"
        fill="#10B981"
        stroke="#064E3B"
        strokeWidth="2.5"
      />
      <circle cx="31.5" cy="19.5" r="3.2" fill="#ECFDF5" />

      {/* Koin emas kecil di kanan atas */}
      <circle
        cx="46.5"
        cy="15.5"
        r="6.2"
        fill="#FDE047"
        stroke="#78350F"
        strokeWidth="2.4"
      />
      <circle cx="46.5" cy="15.5" r="2.4" fill="#F59E0B" />

      {/* Badan dompet kas RT */}
      <rect
        x="10"
        y="22"
        width="43"
        height="30"
        rx="8"
        fill="#FFFFFF"
        stroke="#78350F"
        strokeWidth="2.6"
      />
      {/* Garis aksen jahitan atas */}
      <path
        d="M15 28H46"
        stroke="#FDE68A"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray="4 4"
      />

      {/* Pengait dompet sebelah kanan */}
      <rect
        x="38"
        y="32"
        width="17"
        height="11"
        rx="5.5"
        fill="#F59E0B"
        stroke="#78350F"
        strokeWidth="2.5"
      />
      <circle cx="44" cy="37.5" r="2.3" fill="#FFFBEB" />
    </svg>
  );
}
