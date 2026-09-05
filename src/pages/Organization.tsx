import { api, useResource, type RecordData } from "../lib/api";
import { Panel, State, Form, Field, str, Empty } from "../components/ui";
import { Administration } from "./Administration";
export function Organization({
  siteId,
  isAdmin,
  canManage,
  onSiteCreated,
}: {
  siteId: string;
  isAdmin: boolean;
  canManage: boolean;
  onSiteCreated: () => void;
}) {
  const team = useResource<RecordData[]>(`/sites/${siteId}/team`),
    org = useResource("/organization");
  return (
    <>
      <Panel title={org.data?.name || "Organization"}>
        <State {...team}>
          {team.data && (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Team</th>
                  </tr>
                </thead>
                <tbody>
                  {team.data.map((u) => (
                    <tr key={u.id}>
                      <td>{u.name}</td>
                      <td>{u.email}</td>
                      <td>{u.role}</td>
                      <td>{u.team || "No team"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Empty items={team.data} />
            </>
          )}
        </State>
      </Panel>
      {isAdmin && (
        <Panel title="Add operating site">
          <Form
            label="Create site"
            onSave={async (f) => {
              await api("/sites", "POST", {
                name: str(f, "name"),
                timezone: str(f, "timezone"),
              });
              onSiteCreated();
            }}
          >
            <Field name="name" label="Site name" />
            <Field name="timezone" label="IANA timezone" value="UTC" />
          </Form>
        </Panel>
      )}
      {canManage && (
        <Administration
          siteId={siteId}
          isAdmin={isAdmin}
          onChange={team.reload}
        />
      )}
    </>
  );
}
