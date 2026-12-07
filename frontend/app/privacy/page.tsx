import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy · CashWrapped" };

/** What happens to a statement you upload, in plain words. Keep this true when the backend changes. */
export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16 leading-relaxed">
      <Link href="/" className="font-mono text-sm underline underline-offset-4">← Back to CashWrapped</Link>
      <h1 className="mt-6 font-display text-6xl leading-none uppercase">How we handle your data</h1>
      <p className="mt-6 text-lg">
        Bank statements are private. Here is exactly what happens to yours.
      </p>

      <h2 className="mt-10 font-display text-3xl uppercase">What we read</h2>
      <p className="mt-3">
        Each transaction&apos;s date, description, and amount. From those, we work out your totals, who you sent money to,
        and the other facts on your slides. If your PDF has a password, we use it only to open the file.
      </p>

      <h2 className="mt-10 font-display text-3xl uppercase">What we keep</h2>
      <p className="mt-3">
        Nothing. Your statements are read in memory and thrown away as soon as your Wrapped is ready. They are never saved
        to a disk or a database, and never sent anywhere else.
      </p>
      <p className="mt-3">
        Your Wrapped lives only in your browser tab. When you close it, it&apos;s gone. Share images are made on your own
        phone or computer, and show first names only unless you choose full names.
      </p>

      <h2 className="mt-10 font-display text-3xl uppercase">What we log</h2>
      <ul className="mt-3 list-disc space-y-2 pl-6">
        <li>When a statement can&apos;t be opened: the type of error only, such as a wrong password. Never its content.</li>
        <li>When you tell us which bank you&apos;d like added: that bank&apos;s name, and nothing else.</li>
        <li>Your IP address, kept in memory for up to an hour, so nobody can send hundreds of uploads.</li>
      </ul>

      <h2 className="mt-10 font-display text-3xl uppercase">Who else is involved</h2>
      <p className="mt-3">
        This website is served by Cloudflare. When you make your Wrapped, your statement travels over an encrypted
        connection to our server on Google Cloud, where our code reads it. Like any web host, Cloudflare and Google
        keep basic request logs, such as the time and the address asked for, but never your statement. There are
        no ads, no trackers, and no cookies.
      </p>

      <h2 className="mt-10 font-display text-3xl uppercase">Questions</h2>
      <p className="mt-3">
        CashWrapped is open source, so you can read the code that handles your statement. Ask anything on{" "}
        <a href="https://github.com/ehdclan/cashwrapped/issues" className="underline underline-offset-2">GitHub</a>.
      </p>
    </main>
  );
}
