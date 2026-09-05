import type { Express } from "express";
import type { DB } from "../db/database";
import { z } from "zod";
import { parseCsv, exportCsv } from "../../shared/csv";
import { assetInput } from "../../shared/validation";
import { endpoint, site, permit, rows, one, id, audit, Problem } from "../core";
export function csv(app: Express, db: DB) {
  app.get(
    "/api/sites/:siteId/assets.csv",
    endpoint(db, (c, r, res) => {
      site(c, String(r.params.siteId));
      const data = rows(
        db,
        "SELECT tag,name,category,location_id,serial,warranty_until FROM assets WHERE site_id=? ORDER BY tag",
        r.params.siteId,
      );
      res
        .type("text/csv")
        .attachment("assets.csv")
        .send(
          exportCsv([
            [
              "tag",
              "name",
              "category",
              "locationId",
              "serial",
              "warrantyUntil",
            ],
            ...data.map((a) => [
              a.tag,
              a.name,
              a.category,
              a.location_id,
              a.serial,
              a.warranty_until,
            ]),
          ]),
        );
    }),
  );
  app.post(
    "/api/sites/:siteId/assets/import",
    endpoint(db, (c, r) => {
      permit(c, ["admin", "manager"]);
      const sid = String(r.params.siteId);
      site(c, sid);
      const b = z.object({ csv: z.string().max(500000) }).parse(r.body);
      let data: string[][];
      try {
        data = parseCsv(b.csv);
      } catch (e) {
        throw new Problem(400, (e as Error).message);
      }
      if (
        data.length < 2 ||
        data.length > 501 ||
        data[0].join(",") !==
          "tag,name,category,locationId,serial,warrantyUntil"
      )
        throw new Problem(
          400,
          "Use the documented six-column header and 1–500 data rows",
        );
      return db.transaction(() => {
        for (const [index, row] of data.slice(1).entries()) {
          if (row.length !== 6)
            throw new Problem(400, `Row ${index + 2}: expected six fields`);
          const a = assetInput.parse({
            tag: row[0],
            name: row[1],
            category: row[2],
            locationId: row[3],
            serial: row[4],
            warrantyUntil: row[5] || null,
          });
          one(
            db,
            "SELECT id FROM locations WHERE id=? AND site_id=?",
            a.locationId,
            sid,
          );
          db.prepare(
            "INSERT INTO assets(id,site_id,location_id,tag,name,category,serial,warranty_until) VALUES (?,?,?,?,?,?,?,?)",
          ).run(
            id(),
            sid,
            a.locationId,
            a.tag,
            a.name,
            a.category,
            a.serial,
            a.warrantyUntil,
          );
        }
        audit(c, sid, "asset_import", sid, "imported", {
          count: data.length - 1,
        });
        return { imported: data.length - 1 };
      })();
    }),
  );
}
