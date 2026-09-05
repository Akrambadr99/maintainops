import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Select,
  str,
  Empty,
} from "../components/ui";
export function Administration({
  siteId,
  isAdmin,
  onChange,
}: {
  siteId: string;
  isAdmin: boolean;
  onChange: () => void;
}) {
  const teams = useResource<RecordData[]>(`/sites/${siteId}/teams`),
    members = useResource<RecordData[]>(`/sites/${siteId}/team`);
  return (
    <>
      <Panel title="Site configuration">
        <Form
          label="Create location"
          onSave={async (f) => {
            await api(`/sites/${siteId}/locations`, "POST", {
              name: str(f, "name"),
            });
            onChange();
          }}
        >
          <Field label="New location name" name="name" />
        </Form>
        <Form
          label="Create team"
          onSave={async (f) => {
            await api(`/sites/${siteId}/teams`, "POST", {
              name: str(f, "name"),
            });
            teams.reload();
          }}
        >
          <Field label="New team name" name="name" />
        </Form>
        <Form
          label="Add team member"
          onSave={async (f) => {
            await api(`/teams/${str(f, "teamId")}/members`, "POST", {
              userId: str(f, "userId"),
            });
            onChange();
            members.reload();
          }}
        >
          <Select label="Team" name="teamId">
            {teams.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          <Select label="Site member" name="userId">
            {members.data?.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Form>
      </Panel>
      {isAdmin && (
        <Users
          siteId={siteId}
          onChange={() => {
            onChange();
            members.reload();
          }}
        />
      )}
    </>
  );
}
function Users({ siteId, onChange }: { siteId: string; onChange: () => void }) {
  const users = useResource<RecordData[]>("/users");
  return (
    <>
      <Panel title="Organization access">
        <State {...users}>
          {users.data && (
            <>
              <Empty items={users.data} />
              {users.data.map((u) => (
                <article key={u.id}>
                  <h3>{u.name}</h3>
                  <p>
                    {u.email} · {u.active ? "Active" : "Inactive"}
                  </p>
                  <Form
                    label={`Update access for ${u.name}`}
                    onSave={async (f) => {
                      await api(`/users/${u.id}`, "PATCH", {
                        role: str(f, "role"),
                        active: str(f, "active") === "yes",
                      });
                      users.reload();
                      onChange();
                    }}
                  >
                    <Select
                      label={`Role for ${u.name}`}
                      name="role"
                      value={u.role}
                    >
                      {["admin", "manager", "technician", "viewer"].map(
                        (role) => (
                          <option key={role}>{role}</option>
                        ),
                      )}
                    </Select>
                    <Select
                      label={`Active access for ${u.name}`}
                      name="active"
                      value={u.active ? "yes" : "no"}
                    >
                      <option value="yes">Active</option>
                      <option value="no">Inactive</option>
                    </Select>
                  </Form>
                </article>
              ))}
            </>
          )}
        </State>
        <Form
          label="Grant site access"
          onSave={async (f) => {
            await api(`/sites/${siteId}/members`, "POST", {
              userId: str(f, "userId"),
            });
            onChange();
          }}
        >
          <Select label="Organization user" name="userId">
            {users.data
              ?.filter((u) => u.active)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </Select>
        </Form>
      </Panel>
      <Panel title="Create user at this site">
        <Form
          label="Create user"
          onSave={async (f) => {
            await api("/users", "POST", {
              name: str(f, "name"),
              email: str(f, "email"),
              password: str(f, "password"),
              role: str(f, "role"),
              siteIds: [siteId],
            });
            users.reload();
            onChange();
          }}
        >
          <Field label="Full name" name="name" />
          <Field label="User email" name="email" type="email" />
          <Field
            label="Initial password (12 or more characters)"
            name="password"
            type="password"
          />
          <Select label="Initial role" name="role">
            <option value="technician">Technician</option>
            <option value="manager">Manager</option>
            <option value="viewer">Viewer</option>
            <option value="admin">Administrator</option>
          </Select>
        </Form>
      </Panel>
    </>
  );
}
