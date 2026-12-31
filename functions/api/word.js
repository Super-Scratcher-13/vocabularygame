export async function onRequestGet(context) {
  const { env } = context;
  const claimed = await env.DB.prepare("SELECT COUNT(*) as count FROM words WHERE claimed = 1").first();
  const remaining = await env.DB.prepare("SELECT COUNT(*) as count FROM words WHERE claimed = 0").first();
  return Response.json({
    claimedCount: claimed.count,
    remainingCount: remaining.count
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const body = await request.json();
  const word = (body.word || "").trim().toLowerCase();

  const row = await env.DB.prepare("SELECT claimed FROM words WHERE word = ?").bind(word).first();

  let status = "invalid";
  if (row) {
    if (row.claimed === 1) {
      status = "already_said";
    } else {
      await env.DB.prepare("UPDATE words SET claimed = 1 WHERE word = ?").bind(word).run();
      status = "claimed";
    }
  }

  const claimed = await env.DB.prepare("SELECT COUNT(*) as count FROM words WHERE claimed = 1").first();
  const remaining = await env.DB.prepare("SELECT COUNT(*) as count FROM words WHERE claimed = 0").first();

  return Response.json({
    status,
    claimedCount: claimed.count,
    remainingCount: remaining.count
  });
}
