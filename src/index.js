export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // TEMPORARY LOADER: Visit /api/seed?chunk=0 through /api/seed?chunk=8
    if (url.pathname === "/api/seed") {
      try {
        const chunk = parseInt(url.searchParams.get("chunk") || "0", 10);
        const chunkSize = 20000;

        const host = ["raw", "githubusercontent", "com"].join(".");
        const path = "/dolph/dictionary/master/enable1.txt";
        const res = await fetch("https://" + host + path);
        const text = await res.text();

        const allWords = text
          .split(/\r?\n/)
          .map((w) => w.trim().toLowerCase())
          .filter((w) => /^[a-z]+$/.test(w));

        const slice = allWords.slice(chunk * chunkSize, (chunk + 1) * chunkSize);
        if (slice.length === 0) {
          return new Response("All chunks finished! Total words: " + allWords.length);
        }

        // 500 words per statement x 40 statements = 20,000 words (under 50 subrequest limit)
        const statements = [];
        for (let i = 0; i < slice.length; i += 500) {
          const group = slice.slice(i, i + 500);
          const values = group.map((w) => `('${w}')`).join(",");
          statements.push(
            env.DB.prepare(`INSERT OR IGNORE INTO words (word) VALUES ${values}`)
          );
        }

        await env.DB.batch(statements);
        return new Response(
          `Loaded chunk ${chunk} (${slice.length} words). Total dictionary size: ${allWords.length} words. Next: ?chunk=${chunk + 1}`
        );
      } catch (err) {
        return new Response("Error: " + err.message, { status: 500 });
      }
    }

    // Handle API requests to /api/word
    if (url.pathname === "/api/word") {
      const getCounts = async () => {
        const stats = await env.DB.prepare(
          "SELECT SUM(claimed) AS claimedCount, SUM(CASE WHEN claimed = 0 THEN 1 ELSE 0 END) AS remainingCount FROM words"
        ).first();
        return {
          claimedCount: stats?.claimedCount || 0,
          remainingCount: stats?.remainingCount || 0,
        };
      };

      if (request.method === "GET") {
        const counts = await getCounts();
        return Response.json(counts);
      }

      if (request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch {
          const counts = await getCounts();
          return Response.json({ status: "invalid", ...counts });
        }

        const cleanWord = (body.word || "").trim().toLowerCase();
        if (!cleanWord) {
          const counts = await getCounts();
          return Response.json({ status: "invalid", ...counts });
        }

        const existing = await env.DB.prepare(
          "SELECT claimed FROM words WHERE word = ?"
        )
          .bind(cleanWord)
          .first();

        let status = "invalid";

        if (existing) {
          if (existing.claimed === 1) {
            status = "already_said";
          } else {
            await env.DB.prepare("UPDATE words SET claimed = 1 WHERE word = ?")
              .bind(cleanWord)
              .run();
            status = "claimed";
          }
        }

        const counts = await getCounts();
        return Response.json({ status, ...counts });
      }

      return new Response("Method not allowed", { status: 405 });
    }

    return env.ASSETS.fetch(request);
  },
};
