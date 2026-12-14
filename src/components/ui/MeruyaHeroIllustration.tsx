/**
 * Ilustrasi vektor editorial custom bertema Kelurahan Meruya Utara
 * (suasana taman hijau RPTRA, deretan rumah rapi, kedai UMKM warga, dan tetangga saling sapa).
 * Ringan (< 4 KB), tajam sempurna di layar Retina/4K, dan tanpa beban unduh gambar besar.
 */
export function MeruyaHeroIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 420 190"
      fill="none"
      preserveAspectRatio="xMidYMax slice"
      className={className}
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="meruyaSky" x1="0" y1="0" x2="420" y2="190" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#047857" />
          <stop offset="55%" stopColor="#059669" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
        <linearGradient id="sunGlow" x1="210" y1="10" x2="210" y2="135" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Langit emerald-teal hangat */}
      <rect width="420" height="190" fill="url(#meruyaSky)" />

      {/* Lingkaran cahaya matahari hangat di belakang judul */}
      <circle cx="210" cy="64" r="76" fill="url(#sunGlow)" />
      <circle cx="352" cy="34" r="18" fill="#FDE68A" fillOpacity="0.22" />
      <circle cx="352" cy="34" r="10" fill="#FCD34D" fillOpacity="0.7" />

      {/* Awan minimalis halus */}
      <rect x="34" y="24" width="44" height="10" rx="5" fill="#FFFFFF" fillOpacity="0.16" />
      <rect x="52" y="18" width="22" height="8" rx="4" fill="#FFFFFF" fillOpacity="0.14" />
      <rect x="316" y="54" width="52" height="9" rx="4.5" fill="#FFFFFF" fillOpacity="0.14" />

      {/* Siluet perbukitan taman RPTRA di latar belakang */}
      <path
        d="M0 142C58 118 118 118 184 138C252 158 334 114 420 132V190H0V142Z"
        fill="#065F46"
        fillOpacity="0.55"
      />
      <path
        d="M0 156C88 134 166 154 248 142C324 131 376 142 420 152V190H0V156Z"
        fill="#10B981"
        fillOpacity="0.4"
      />

      {/* KIRI: Kedai / Kios UMKM Warga dengan kanopi bergaris ceria */}
      <g transform="translate(18, 88)">
        {/* Badan kios */}
        <rect x="10" y="26" width="66" height="44" rx="5" fill="#FFFBEB" />
        <rect x="17" y="37" width="24" height="18" rx="3" fill="#A7F3D0" />
        <rect x="48" y="37" width="18" height="33" rx="3" fill="#FDE68A" />
        <circle cx="62" cy="54" r="1.8" fill="#92400E" />
        {/* Kanopi atap kios */}
        <path d="M4 28L12 10H74L82 28H4Z" fill="#F59E0B" />
        <path d="M22 10L18 28H35L36 10H22Z" fill="#FEF3C7" />
        <path d="M51 10L53 28H69L65 10H51Z" fill="#FEF3C7" />
        <rect x="4" y="27" width="78" height="4" rx="2" fill="#D97706" />
        {/* Papan kecil atas kios */}
        <rect x="27" y="2" width="32" height="8" rx="4" fill="#FFFFFF" />
        <rect x="33" y="5" width="20" height="2.2" rx="1.1" fill="#059669" />
      </g>

      {/* Pohon rindang RPTRA di kiri-tengah */}
      <g transform="translate(106, 98)">
        <rect x="13" y="34" width="5" height="24" rx="2.5" fill="#78350F" />
        <circle cx="15.5" cy="24" r="16" fill="#34D399" />
        <circle cx="24" cy="30" r="11" fill="#6EE7B7" />
        <circle cx="8" cy="31" r="10" fill="#10B981" />
      </g>

      {/* KANAN: Deretan rumah warga Meruya Utara yang rapi & teduh */}
      <g transform="translate(306, 86)">
        {/* Rumah 1 */}
        <rect x="12" y="28" width="52" height="44" rx="4" fill="#ECFDF5" />
        <path d="M6 30L38 8L70 30H6Z" fill="#F97316" />
        <rect x="20" y="40" width="14" height="14" rx="2.5" fill="#BAE6FD" />
        <rect x="41" y="42" width="14" height="30" rx="3" fill="#047857" />
        {/* Rumah 2 kecil di belakang */}
        <rect x="64" y="38" width="34" height="34" rx="4" fill="#FEF3C7" />
        <path d="M60 40L81 24L102 40H60Z" fill="#0F766E" />
        <rect x="73" y="48" width="14" height="11" rx="2" fill="#FFFFFF" />
      </g>

      {/* Pohon hijau di kanan-tengah */}
      <g transform="translate(274, 102)">
        <rect x="11" y="30" width="4.5" height="24" rx="2.2" fill="#78350F" />
        <circle cx="13" cy="22" r="14" fill="#6EE7B7" />
        <circle cx="21" cy="28" r="9.5" fill="#34D399" />
      </g>

      {/* TENGAH: Dua Warga Ramah Saling Menyapa (Gotong Royong Meruya Utara) */}
      <g transform="translate(154, 104)">
        {/* Warga 1 (Ibu membawa tas belanja UMKM) */}
        <circle cx="26" cy="18" r="8.5" fill="#FDE68A" />
        <path d="M17.5 17C17.5 11.5 21.5 8 26 8C30.5 8 34.5 11.5 34.5 17C31.5 15.5 20.5 15.5 17.5 17Z" fill="#064E3B" />
        <path d="M14 48C14 35.5 19.2 28.5 26 28.5C32.8 28.5 38 35.5 38 48V56H14V48Z" fill="#FB923C" />
        {/* Tas belanja kecil */}
        <rect x="35" y="40" width="12" height="12" rx="3" fill="#FCD34D" />
        <path d="M38 40C38 37.5 44 37.5 44 40" stroke="#78350F" strokeWidth="1.8" strokeLinecap="round" />

        {/* Warga 2 (Bapak/Pemuda melambai ramah) */}
        <circle cx="82" cy="16" r="8.5" fill="#FDE68A" />
        <path d="M74 14.5C74 10 77.5 7 82 7C86.5 7 90 10 90 14.5H74Z" fill="#1E293B" />
        <path d="M69 48C69 34.5 74.8 27 82 27C89.2 27 95 34.5 95 48V56H69V48Z" fill="#FEF3C7" />
        <rect x="75" y="34" width="14" height="16" rx="4" fill="#34D399" />

        {/* Aksen balon sapaan kecil di antara kedua warga */}
        <rect x="46" y="10" width="18" height="12" rx="6" fill="#FFFFFF" fillOpacity="0.92" />
        <circle cx="52" cy="16" r="1.4" fill="#059669" />
        <circle cx="55.5" cy="16" r="1.4" fill="#059669" />
        <circle cx="59" cy="16" r="1.4" fill="#059669" />
      </g>

      {/* Bintang-bintang kilau dekoratif tipis */}
      <circle cx="122" cy="36" r="2.2" fill="#FDE68A" fillOpacity="0.8" />
      <circle cx="296" cy="30" r="2.5" fill="#A7F3D0" fillOpacity="0.85" />
      <circle cx="264" cy="76" r="1.8" fill="#FFFFFF" fillOpacity="0.65" />
      <circle cx="144" cy="74" r="1.8" fill="#FFFFFF" fillOpacity="0.65" />
    </svg>
  );
}
