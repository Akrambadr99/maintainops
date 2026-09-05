import { useState } from "react";
import {
  api,
  ApiError,
  invalidateResources,
  type RecordData,
} from "../lib/api";
import { useDraft } from "../lib/useDraft";
import { Dialog } from "../components/Dialog";
import { Form } from "../components/ui";
export function AccessEditor({
  user,
  sites,
  onClose,
}: {
  user: RecordData;
  sites: RecordData[];
  onClose: () => void;
}) {
  const draft = useDraft(
      {
        role: user.role as string,
        active: !!user.active,
        siteIds: user.siteIds as string[],
      },
      user.version,
    ),
    [busy, setBusy] = useState(false);
  return (
    <Dialog
      title={`Access for ${user.name}`}
      dirty={draft.dirty}
      busy={busy}
      onClose={onClose}
    >
      <p>
        Reassign open work before removing a technician's site. Removed site
        memberships also remove team membership. Access changes sign this person
        out. Administrators can view all organization sites; listed memberships
        determine technician assignment eligibility.
      </p>
      {draft.conflict && (
        <p role="alert">
          Access changed elsewhere. Your draft is preserved; load the latest
          access before saving.
        </p>
      )}
      <Form
        label="Save access"
        disabled={draft.conflict}
        onSave={async () => {
          setBusy(true);
          try {
            await api(`/users/${user.id}`, "PATCH", {
              ...draft.values,
              version: draft.baseVersion,
            });
            onClose();
          } catch (e) {
            if (e instanceof ApiError && e.code === "STALE_VERSION")
              invalidateResources();
            throw e;
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Access role
          <select
            value={draft.values.role}
            onChange={(e) =>
              draft.update((v) => ({ ...v, role: e.target.value }))
            }
          >
            {["admin", "manager", "technician", "viewer"].map((role) => (
              <option key={role}>{role}</option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={draft.values.active}
            onChange={(e) =>
              draft.update((v) => ({ ...v, active: e.target.checked }))
            }
          />
          Account active
        </label>
        <fieldset>
          <legend>Site memberships</legend>
          {sites.map((s) => (
            <label key={s.id}>
              <input
                type="checkbox"
                checked={draft.values.siteIds.includes(s.id)}
                onChange={(e) =>
                  draft.update((v) => ({
                    ...v,
                    siteIds: e.target.checked
                      ? [...v.siteIds, s.id]
                      : v.siteIds.filter((id) => id !== s.id),
                  }))
                }
              />
              {s.name}
            </label>
          ))}
        </fieldset>
      </Form>
      <button type="button" disabled={busy} onClick={draft.reset}>
        Discard edits and load latest access
      </button>
    </Dialog>
  );
}
