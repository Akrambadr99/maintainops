import { api } from "../lib/api";
import { Panel, Form, str } from "../components/ui";
export function Transfer({
  siteId,
  canManage,
}: {
  siteId: string;
  canManage: boolean;
}) {
  return (
    <>
      <Panel title="Export asset inventory">
        <p>
          Export includes all assets in the selected site. Spreadsheet formula
          characters are escaped.
        </p>
        <a className="button" href={`/api/sites/${siteId}/assets.csv`} download>
          Download assets CSV
        </a>
      </Panel>
      {canManage && (
        <Panel title="Import assets">
          <p>
            Import creates new assets atomically. Any invalid or duplicate row
            rejects the complete batch. Existing assets are preserved.
          </p>
          <p>
            Required header:{" "}
            <code>tag,name,category,locationId,serial,warrantyUntil</code>
          </p>
          <p>
            Use location identifiers from an export. Warranty dates use
            YYYY-MM-DD or an empty field. Maximum 500 rows.
          </p>
          <Form
            label="Import assets"
            onSave={async (f) => {
              await api(`/sites/${siteId}/assets/import`, "POST", {
                csv: str(f, "csv"),
              });
            }}
          >
            <label>
              CSV contents
              <textarea name="csv" required rows={10} spellCheck={false} />
            </label>
          </Form>
        </Panel>
      )}
    </>
  );
}
