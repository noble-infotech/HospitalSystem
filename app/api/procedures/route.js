import { ApiError, audit, readJson, route, text } from "@/lib/api";
import { query, tx } from "@/lib/db";
import { CATEGORIES } from "@/lib/rules";

export const GET = route(async () => ({
  procedures: await query("SELECT id, name, category, default_price, is_active FROM procedures_list ORDER BY category, name"),
}));

export const PUT = route(async ({ request, user }) => {
  const { items } = await readJson(request);
  if (!Array.isArray(items) || items.length > 500) throw new ApiError(400, "Invalid price list.");
  const rows = items.map((item) => {
    const name = text(item.name, 120);
    const price = Number(item.default_price);
    if (!name) throw new ApiError(400, "Every procedure needs a name.");
    if (String(item.default_price).trim() === "" || !(price >= 0 && price < 1e8)) throw new ApiError(400, `Enter a valid fee for ${name}.`);
    if (!CATEGORIES.some(([c]) => c === item.category)) throw new ApiError(400, `Choose a category for ${name}.`);
    return { id: Number(item.id) || null, values: [name, item.category, price.toFixed(2), item.is_active ? 1 : 0] };
  });
  try {
    await tx(async (q) => {
      for (const row of rows) {
        if (row.id) await q("UPDATE procedures_list SET name=?, category=?, default_price=?, is_active=? WHERE id=?", [...row.values, row.id]);
        else await q("INSERT INTO procedures_list (name, category, default_price, is_active) VALUES (?,?,?,?)", row.values);
      }
    });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") throw new ApiError(400, "Two procedures can't have the same name.");
    throw e;
  }
  await audit(request, user, "update", "Updated price list");
  return { ok: true };
}, { admin: true });
