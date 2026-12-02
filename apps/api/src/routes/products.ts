import { Hono } from "hono";
import { eq } from "drizzle-orm";
import type { Pool } from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "../db/schema";
import type { Env } from "../env";

export type AppDeps = { pool: Pool; env: Env; generateCode?: () => string };

export function productRoutes(deps: AppDeps): Hono {
  const db = drizzle(deps.pool, { schema, mode: "default" });

  const routes = new Hono();

  routes.get("/products", async (c) => {
    const rows = await db
      .select()
      .from(schema.products)
      .where(eq(schema.products.isActive, true));
    return c.json({
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        price: r.price,
        stock: r.stock,
        imageUrl: r.imageUrl,
        isActive: r.isActive,
      })),
    });
  });

  routes.get("/products/:id", async (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isInteger(id) || id <= 0) {
      return c.json({ error: "NOT_FOUND" }, 404);
    }
    const [row] = await db
      .select()
      .from(schema.products)
      .where(eq(schema.products.id, id))
      .limit(1);
    if (!row || !row.isActive) {
      return c.json({ error: "NOT_FOUND" }, 404);
    }
    return c.json({
      id: row.id,
      name: row.name,
      description: row.description,
      price: row.price,
      stock: row.stock,
      imageUrl: row.imageUrl,
      isActive: row.isActive,
    });
  });

  return routes;
}
