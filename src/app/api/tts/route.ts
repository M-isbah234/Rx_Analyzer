import { NextResponse } from "next/server";
import { z } from "zod";

const TTSRequestSchema = z.object({
  text: z.string().trim().min(1).max(5000),
  language: z.enum(["en", "ur"]),
});

function splitTextIntoChunks(text: string, maxLen = 180): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const word of words) {
    if (word.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let i = 0; i < word.length; i += maxLen) {
        chunks.push(word.slice(i, i + maxLen));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxLen) {
      if (current) chunks.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = TTSRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { detail: "Expected { text: string, language: 'en' | 'ur' }." },
      { status: 422 }
    );
  }

  const { text, language } = parsed.data;
  const chunks = splitTextIntoChunks(text);

  try {
    const buffers: Buffer[] = [];
    for (const chunk of chunks) {
      const url = new URL("https://translate.google.com/translate_tts");
      url.searchParams.set("ie", "UTF-8");
      url.searchParams.set("q", chunk);
      url.searchParams.set("tl", language);
      url.searchParams.set("client", "tw-ob");

      const ttsRes = await fetch(url.toString(), {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Referer: "https://translate.google.com/",
        },
      });

      if (!ttsRes.ok) {
        throw new Error(`Upstream TTS responded with ${ttsRes.status}`);
      }
      const arr = await ttsRes.arrayBuffer();
      buffers.push(Buffer.from(arr));
    }

    const combined = Buffer.concat(buffers);
    return new Response(combined, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Disposition": `inline; filename="rx-analyzer-${language}.mp3"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        detail: `Text-to-speech generation failed: ${
          err instanceof Error ? err.message : "Unknown error"
        }`,
      },
      { status: 502 }
    );
  }
}
