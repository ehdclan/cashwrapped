"use client";

import { useState } from "react";

import Slides, { type WrappedData } from "./Slides";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export default function Home() {
  const [files, setFiles] = useState<File[]>([]);
  const [passwords, setPasswords] = useState<string[]>([]);
  const [result, setResult] = useState<{ wrapped: WrappedData } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function makeWrapped(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");

    // One password per file, in the same order ("" when a file has none)
    const form = new FormData();
    files.forEach((file, i) => {
      form.append("files", file);
      form.append("passwords", passwords[i] ?? "");
    });

    try {
      const response = await fetch(`${API_URL}/wrapped`, { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail);
      setResult(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (result) return <Slides data={result.wrapped} onRestart={() => setResult(null)} />;

  return (
    <main className="mx-auto w-full max-w-md px-6 py-12">
      <p className="font-mono text-xs tracking-wide uppercase">
        <span className="border border-current px-1 font-semibold">CR</span> Your year in money
      </p>
      <h1 className="mt-3 font-display text-[clamp(3rem,15vw,4.5rem)] leading-[0.85] uppercase">CashWrapped</h1>
      <p className="mt-4 text-lg">
        Upload your bank statements (PDF) and see where your money went: who you sent the most, your biggest day, and what
        your bank charged you.
      </p>

      <form onSubmit={makeWrapped} className="mt-8 space-y-5">
        <label className="block">
          <span className="font-mono text-xs tracking-wide uppercase">Statements · up to 5 PDFs</span>
          <input
            type="file"
            accept="application/pdf"
            multiple
            required
            className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-paper"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))}
          />
        </label>

        {files.map((file, i) => (
          <label key={file.name} className="block text-sm">
            Password for {file.name} (leave empty if it has none)
            <input
              type="password"
              className="mt-1 block w-full rounded-lg border border-ink/30 bg-white p-2"
              value={passwords[i] ?? ""}
              onChange={(e) => {
                const next = [...passwords];
                next[i] = e.target.value;
                setPasswords(next);
              }}
            />
          </label>
        ))}

        <button
          disabled={loading}
          className="w-full rounded-full bg-debit py-3 font-semibold text-paper disabled:opacity-60 focus-visible:outline-4 focus-visible:outline-marker"
        >
          {loading ? "Reading your statements… (up to 15 seconds)" : "Make my Wrapped"}
        </button>
      </form>

      {error && <p className="mt-4 rounded-lg bg-debit/10 p-3 text-debit">{error}</p>}

      <p className="mt-8 font-mono text-xs opacity-60">
        Your statements are read once to build your Wrapped, then thrown away. We never save them.
      </p>
    </main>
  );
}
