export default function MenuNotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="text-xl font-semibold">Menü bulunamadı</h1>
      <p className="max-w-sm text-muted-foreground">
        Bu menü şu anda yayında değil veya adres hatalı. Lütfen masadaki QR kodu tekrar okutun ya da personelden yardım isteyin.
      </p>
    </main>
  );
}
