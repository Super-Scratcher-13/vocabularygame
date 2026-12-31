export default {
  async fetch(request, env) {
    const url = new URL(request.url);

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

    // Serve static frontend from ./public
    return env.ASSETS.fetch(request);
  },
};
