import { useState } from "react";
import { AccessEditor } from "./AccessEditor";
import { api, useResource, type RecordData } from "../lib/api";
import {
  Panel,
  State,
  Form,
  Field,
  Select,
  str,
  Empty,
  Action,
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
        <State {...teams}>
          {teams.data?.map((t) => (
            <article key={t.id}>
              <h3>{t.name}</h3>
              <Form
                key={t.version}
                disabled={teams.refreshing}
                label={`Rename ${t.name}`}
                onSave={(f) =>
                  api(`/teams/${t.id}`, "PATCH", {
                    name: str(f, "name"),
                    version: t.version,
                  })
                }
              >
                <Field
                  label={`Team name for ${t.name}`}
                  name="name"
                  value={t.name}
                />
              </Form>
              <p>
                Removing team membership does not revoke site access or change
                assigned work.
              </p>
              {t.members.map((m: RecordData) => (
                <p key={m.id}>
                  {m.name}{" "}
                  <Action
                    run={() =>
                      api(`/teams/${t.id}/members/${m.id}`, "DELETE", {
                        version: t.version,
                      })
                    }
                  >
                    Remove {m.name} from {t.name}
                  </Action>
                </p>
              ))}
            </article>
          ))}
        </State>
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
  const users = useResource<RecordData[]>("/users"),
    sites = useResource<RecordData[]>("/sites"),
    [editing, setEditing] = useState<string | null>(null);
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
                  <p>
                    {u.role} /{" "}
                    {u.siteIds
                      .map(
                        (id: string) =>
                          sites.data?.find((s) => s.id === id)?.name || id,
                      )
                      .join(", ")}
                  </p>
                  <button
                    type="button"
                    disabled={
                      sites.loading || !!sites.error || users.refreshing
                    }
                    onClick={() => setEditing(u.id)}
                  >
                    Edit access for {u.name}
                  </button>
                  {editing === u.id && sites.data && (
                    <AccessEditor
                      key={u.id}
                      user={u}
                      sites={sites.data}
                      onClose={() => setEditing(null)}
                    />
                  )}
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
