/**
 * Helper notifikasi ringan agar `sonner` tidak membebani bundle JS awal saat first load `/`.
 * Ketika pengguna menekan aksi (mis. simpan favorit), modul toast langsung dimuat secara instan.
 */
export function notifySuccess(message: string): void {
  void import('sonner')
    .then((mod) => {
      mod.toast.success(message);
    })
    .catch(() => undefined);
}

export function notifyError(message: string): void {
  void import('sonner')
    .then((mod) => {
      mod.toast.error(message);
    })
    .catch(() => undefined);
}
