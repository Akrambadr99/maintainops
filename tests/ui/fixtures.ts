export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
export const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
export const assetFixture = {
  id: "asset-one",
  site_id: "site-one",
  location_id: "location-one",
  tag: "AST-100",
  name: "Cooling pump",
  category: "Cooling",
  status: "operational",
  serial: "CP-100",
  warranty_until: "2027-01-01",
  version: 1,
};
export const actorFixture = {
  id: "manager",
  name: "Test Manager",
  role: "manager",
  org_id: "org-one",
};
