/**
 * Utilitas Notifikasi Suara Ringan berbasis Web Audio API (100% lokal, 0 file MP3 eksternal).
 * Digunakan untuk memberi sinyal "ting-tong!" saat pesanan baru masuk di Mode Penjual (/toko)
 * serta sinyal halus saat status pesanan pembeli bergerak di /pesanan/:code.
 */

const SOUND_PREF_KEY = 'umkm_meruya_order_sound_v1';

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  if (sharedAudioContext.state === 'suspended') {
    void sharedAudioContext.resume().catch(() => undefined);
  }
  return sharedAudioContext;
}

export function isOrderSoundEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    if (raw === '0') return false;
    return true;
  } catch {
    return true;
  }
}

export function setOrderSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Abaikan jika browser membatasi localStorage
  }
}

/**
 * Memainkan dua nada naik lembut ("Ting-Tong!") khas kasir saat pesanan baru masuk.
 */
export function playNewOrderChime(force = false): void {
  if (!force && !isOrderSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 880, start: now, duration: 0.16, peak: 0.18 },
      { freq: 1174.66, start: now + 0.14, duration: 0.28, peak: 0.2 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, note.start);

      gain.gain.setValueAtTime(0.0001, note.start);
      gain.gain.exponentialRampToValueAtTime(note.peak, note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(note.start);
      osc.stop(note.start + note.duration + 0.02);
    }
  } catch {
    // Abaikan kebijakan autoplay bila browser belum menerima interaksi pengguna
  }
}

/**
 * Memainkan satu nada lembut saat status pesanan pembeli berubah secara live.
 */
export function playStatusUpdatePing(): void {
  if (!isOrderSoundEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(987.77, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // Abaikan jika dibatasi autoplay
  }
}
