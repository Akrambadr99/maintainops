import { useEffect, useState, useSyncExternalStore } from "react";
import { api, useResource, type RecordData } from "./lib/api";
import { Form, Field, State, str, Action } from "./components/ui";
import { Assets } from "./pages/Assets";
import { AssetDetail } from "./pages/AssetDetail";
import { WorkOrders } from "./pages/WorkOrders";
import { WorkDetail } from "./pages/WorkDetail";
import { Parts } from "./pages/Parts";
import { Purchasing } from "./pages/Purchasing";
import { Suppliers } from "./pages/Suppliers";
import { Plans } from "./pages/Plans";
import { Schedule } from "./pages/Schedule";
import { FieldWork } from "./pages/Field";
import { Incidents } from "./pages/Incidents";
import { Reports } from "./pages/Reports";
import { Activity } from "./pages/Activity";
import { Views } from "./pages/Views";
import { Transfer } from "./pages/Transfer";
import { Organization } from "./pages/Organization";
const navigation = [
  ["reports", "Overview"],
  ["assets", "Assets"],
  ["work-orders", "Work orders"],
  ["plans", "Preventive plans"],
  ["parts", "Parts & stock"],
  ["purchases", "Purchasing"],
  ["suppliers", "Suppliers"],
  ["schedule", "Technician schedule"],
  ["inspections", "Inspections"],
  ["meters", "Meter readings"],
  ["incidents", "Incidents"],
  ["notifications", "Notifications"],
  ["audit", "Audit history"],
  ["views", "Saved views"],
  ["transfer", "Import / export"],
  ["organization", "Organization"],
];
const subscribe = (fn: () => void) => {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
};
export function App() {
  const [user, setUser] = useState<RecordData | null>(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    api("/me")
      .then((u) => {
        if (active) setUser(u);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    const expire = () => setUser(null);
    window.addEventListener("session-expired", expire);
    return () => {
      active = false;
      window.removeEventListener("session-expired", expire);
    };
  }, []);
  if (loading) return <p role="status">Opening MaintainOps…</p>;
  if (!user)
    return (
      <main className="login">
        <div className="brandmark">M</div>
        <h1>MaintainOps</h1>
        <p>Keep your sites running.</p>
        <Form
          label="Sign in"
          onSave={async (f) => {
            await api("/login", "POST", {
              email: str(f, "email"),
              password: str(f, "password"),
            });
            setUser(await api("/me"));
          }}
        >
          <Field label="Email" name="email" type="email" />
          <Field label="Password" name="password" type="password" />
        </Form>
      </main>
    );
  return (
    <Workspace
      key={user.id}
      user={user}
      logout={async () => {
        await api("/logout", "POST", {});
        setUser(null);
      }}
    />
  );
}
function Workspace({
  user,
  logout,
}: {
  user: RecordData;
  logout: () => Promise<void>;
}) {
  const sites = useResource<RecordData[]>("/sites");
  const [chosen, setChosen] = useState(
    () => sessionStorage.getItem(`site:${user.id}`) || "",
  );
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1) || "reports",
  );
  const [route, id] = hash.split("?")[0].split("/");
  const siteId = sites.data?.some((s) => s.id === chosen)
    ? chosen
    : sites.data?.[0]?.id || "";
  const canManage = ["admin", "manager"].includes(user.role);
  const common = { siteId, canManage };
  let content;
  switch (route) {
    case "assets":
      content = <Assets {...common} />;
      break;
    case "asset":
      content = (
        <AssetDetail id={id} canManage={canManage} onSite={setChosen} />
      );
      break;
    case "work-orders":
      content = <WorkOrders {...common} />;
      break;
    case "work-order":
      content = <WorkDetail id={id} user={user} onSite={setChosen} />;
      break;
    case "parts":
      content = <Parts {...common} />;
      break;
    case "purchases":
      content = <Purchasing siteId={siteId} user={user} />;
      break;
    case "suppliers":
      content = <Suppliers canManage={canManage} />;
      break;
    case "plans":
      content = <Plans {...common} />;
      break;
    case "schedule":
      content = <Schedule {...common} />;
      break;
    case "inspections":
    case "meters":
      content = (
        <FieldWork
          siteId={siteId}
          canWrite={user.role !== "viewer"}
          canManage={canManage}
          mode={route}
        />
      );
      break;
    case "incidents":
      content = <Incidents siteId={siteId} user={user} />;
      break;
    case "notifications":
    case "audit":
      content = <Activity siteId={siteId} mode={route} />;
      break;
    case "views":
      content = <Views />;
      break;
    case "transfer":
      content = <Transfer {...common} />;
      break;
    case "organization":
      content = (
        <Organization
          siteId={siteId}
          isAdmin={user.role === "admin"}
          canManage={canManage}
          onSiteCreated={sites.reload}
        />
      );
      break;
    case "reports":
      content = <Reports siteId={siteId} />;
      break;
    default:
      content = (
        <p role="alert">
          Page not found. <a href="#reports">Return to overview</a>
        </p>
      );
  }
  return (
    <div className="workspace">
      <a
        className="skip"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        Skip to content
      </a>
      <aside>
        <a href="#reports" className="brand">
          <span className="brandmark">M</span> MaintainOps
        </a>
        <p className="eyebrow">OPERATIONS WORKSPACE</p>
        <nav aria-label="Main navigation">
          {navigation.map(([key, label]) => (
            <a
              key={key}
              href={`#${key}`}
              aria-current={route === key ? "page" : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
        <footer>
          Connected operations
          <br />
          Asset care, from request to resolution.
        </footer>
      </aside>
      <div className="main-column">
        <header>
          <label>
            Operating site
            <select
              value={siteId}
              onChange={(e) => {
                setChosen(e.target.value);
                sessionStorage.setItem(`site:${user.id}`, e.target.value);
                if (["asset", "work-order"].includes(route))
                  window.location.hash = "reports";
              }}
            >
              {sites.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="identity">
            <strong>{user.name}</strong>
            <small>{user.role}</small>
          </div>
          <Action run={logout}>Sign out</Action>
        </header>
        <main id="main-content" tabIndex={-1}>
          <div className="page-heading">
            <p className="eyebrow">
              MAINTAINOPS / {sites.data?.find((s) => s.id === siteId)?.name}
            </p>
            <h1>
              {navigation.find((n) => n[0] === route)?.[1] || "Record details"}
            </h1>
          </div>
          <State {...sites}>
            {siteId ? (
              <div key={`${siteId}/${hash}`} className="page-content">
                {content}
              </div>
            ) : (
              <p>No accessible sites are configured.</p>
            )}
          </State>
        </main>
      </div>
    </div>
  );
}
