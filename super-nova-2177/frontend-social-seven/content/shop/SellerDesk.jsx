"use client";
import Link from "next/link";
import { IoStorefrontOutline } from "react-icons/io5";
import { useUser } from "@/content/profile/UserContext";
import { useEffect, useRef, useState } from "react";
import { sellerApi } from "./sellerApi";
import { money, editionLabel } from "./catalog";
import NewEdition from "./NewEdition";

function FileUpload({ piece, run, busy }) {
  async function upload(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await run(() => sellerApi("/pieces/" + piece.id + "/file", "PUT", data), "Download attached.");
  }
  return <form className="edition-upload" onSubmit={upload}><label>Buyer’s file, up to 10 MB<input type="file" name="file" required/></label>
    <div><button className="edition-outline" disabled={busy}>Attach file</button></div></form>;
}

function DeliveryInfo({ order }) {
  const [loading, setLoading] = useState(false);
  const [details, setDetails] = useState(null);
  const [error, setError] = useState("");
  async function show() {
    setLoading(true); setError("");
    try { setDetails(await sellerApi("/orders/" + order.id + "/delivery")); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }
  if (!details) return <><button type="button" className="edition-text-link" onClick={show} disabled={loading}>{loading ? "Loading…" : "View delivery details"}</button>{error && <p role="alert">{error}</p>}</>;
  const address = details.address;
  return <><button type="button" className="edition-text-link" onClick={() => setDetails(null)}>Hide delivery details</button><p>{details.name}<br/>{details.email}{address && <><br/>{[address.line1, address.line2, address.city, address.state, address.postal_code, address.country].filter(Boolean).join(", ")}</>}</p></>;
}

export default function SellerDesk() {
  const { authLoading, isAuthenticated, userData } = useUser();
  if (authLoading) return <p role="status">Loading your shop…</p>;
  if (!isAuthenticated) return (
    <div className="edition-panel">
      <h1><IoStorefrontOutline aria-hidden="true"/>My shop</h1>
      <p className="genesis-intro">Sign in to manage your editions, orders and payments.</p>
      <div className="edition-actions">
        <button type="button" className="edition-primary" onClick={() => window.dispatchEvent(new CustomEvent("supernova:open-account", { detail: { mode: "login" } }))}>Sign in</button>
        <Link className="edition-outline" href="/shop">Browse shop</Link>
      </div>
    </div>
  );
  return <ShopManager key={userData?.name} />;
}

function publicationBlock(shop, piece) {
  if (piece.published) return "";
  if (piece.kind === "digital" && !piece.has_file) return "Attach the buyer’s file before publishing.";
  if (!shop.enabled) return "Turn on “Show a shop on my profile” in Settings to publish.";
  if (!shop.can_connect || !shop.can_sell) return "Checkout is pending activation. You can still edit this draft.";
  if (!shop.ready) return "Finish Stripe setup in Payments to publish.";
  return "";
}

function ShopManager() {
  const [tab, setTab] = useState("Settings");
  const [refresh, setRefresh] = useState(0);
  const [stale, setStale] = useState(false);
  const create = useRef(null);
  const feedback = useRef(null);
  const [shop, setShop] = useState(null);
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function reload() {
    const result = await Promise.all([sellerApi(""), sellerApi("/orders")]);
    setShop(result[0]); setOrders(result[1]);
  }
  useEffect(() => {
    if (["refresh", "return"].includes(new URLSearchParams(location.search).get("connect"))) setTab("Payments");
  }, []);
  useEffect(() => {
    setError("");
    setBusy(true);
    reload().then(() => setStale(false)).catch(e => setError(e.message)).finally(() => setBusy(false));
  }, [refresh]);
  useEffect(() => {
    if (error || status) feedback.current?.scrollIntoView({ block: "nearest" });
  }, [error, status]);
  async function run(task, message) {
    setBusy(true); setError(""); setStatus("");
    try {
      await task();
      setStatus(message);
      try { await reload(); }
      catch {
        setStale(true);
        setError("Your change was saved. Refresh the shop to see the latest version.");
      }
    }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function save(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await run(() => sellerApi("", "PUT", { name: data.get("name"), contact: data.get("contact"),
      terms: data.get("terms"), enabled: data.get("enabled") === "on" }), "Shop settings saved.");
  }
  async function connect() {
    setBusy(true); setError(""); setStatus("");
    try { const result = await sellerApi("/connect", "POST"); window.location.assign(result.url); }
    catch (e) { setError(e.message); setBusy(false); }
  }
  const locked = busy || stale;
  return <div className="edition-panel">
    <div className="edition-title">
      <h1><IoStorefrontOutline aria-hidden="true"/>My shop</h1>
      {shop && <span>{shop.enabled ? "Visible on profile" : "Hidden from profile"}</span>}
      <Link href={shop?.enabled ? shop.path : "/shop"}>{shop?.enabled ? "View my shop" : "Browse shop"}</Link>
    </div>
    {shop && <div className="sn-switcher" role="group" aria-label="Manage shop">
      {["Settings", "Editions", "Orders", "Payments"].map(name =>
        <button key={name} type="button" aria-pressed={tab === name} disabled={locked}
          onClick={() => { if (!stale) { setStatus(""); setError(""); } setTab(name); }}>{name}</button>
      )}
    </div>}
    <div ref={feedback} className="sn-feedback">
      {error && <p className="edition-notice" role="alert">{error}</p>}
      {(!shop || stale) && error && <button className="edition-outline" disabled={busy} onClick={() => setRefresh(v => v + 1)}>Try again</button>}
      {status && !error && <p className="edition-notice" role="status">{status}</p>}
    </div>
    {!shop && !error && <p role="status">Loading your shop…</p>}
    {shop && <>
      <section hidden={tab !== "Settings"}><h2>Shop settings</h2><form onSubmit={save}><label>Shop name<input name="name" defaultValue={shop.name} maxLength="90" required/></label>
      <label>Public seller contact<input name="contact" type="email" defaultValue={shop.contact} required/></label>
      <label>Shipping times, returns, and customer support<textarea name="terms" defaultValue={shop.terms} maxLength="1200" required/></label>
      <label className="edition-check"><input name="enabled" type="checkbox" defaultChecked={shop.enabled}/>Show a shop on my profile</label>
      <div className="edition-actions"><button disabled={locked} className="edition-primary">Save settings</button></div></form>{shop.official && <a href="/shop/qr?target=about" download>Download the free contact magnet QR</a>}</section>
      <section hidden={tab !== "Payments"}><h2>Payments</h2><p>{shop.ready ? "Stripe is connected. Payouts go to your connected account." : shop.connected ? "Continue your Stripe setup to accept payments." : "Connect your own Stripe account to accept payments."}</p>
        {!shop.can_connect && <p>Platform payment setup is pending. You can prepare your editions now.</p>}
        {shop.can_connect && !shop.ready && <button className="edition-outline" onClick={connect} disabled={locked}>Continue with Stripe</button>}
        {shop.ready && <a href="https://dashboard.stripe.com" rel="noreferrer" target="_blank">Open Stripe Dashboard</a>}
        {shop.can_connect && !shop.can_sell && <p>Independent seller checkout is awaiting marketplace activation.</p>}</section>
      <section hidden={tab !== "Editions"}><h2>Your editions</h2>
        <details ref={create} className="edition-new">
          <summary>Create an edition</summary>
          <NewEdition shop={shop} run={run} busy={locked} onSaved={() => { create.current.open = false; }}/>
        </details>
        {!shop.pieces.length && <p>Your saved drafts will appear here.</p>}
        {shop.pieces.map(p => <article key={p.id}><h3>{p.title}</h3><p>{p.code} · {editionLabel(p)} · {money(p.price)} · {p.published ? "Published" : p.released ? "Archived" : "Draft"}</p>
          {shop.official && p.kind === "physical" && <label className="edition-check"><input type="checkbox" checked={p.pickup_enabled} disabled={locked}
            onChange={e => { const enabled = e.target.checked; run(() => sellerApi("/pieces/" + p.id + "/pickup?enabled=" + enabled, "PUT"), "Event inventory updated."); }}/>Bring this edition to the authorized Redwood City pickup</label>}
          {!p.released && <details><summary>Edit draft</summary><NewEdition shop={shop} run={run} busy={locked} piece={p}/></details>}
          {p.kind === "digital" && !p.released && <>{p.has_file && <p>A buyer’s file is attached.</p>}<FileUpload piece={p} run={run} busy={locked}/></>}
          {publicationBlock(shop, p) && <p className="edition-help">{publicationBlock(shop, p)}</p>}
          <div className="edition-actions"><button type="button" className="edition-outline" disabled={locked || !!publicationBlock(shop, p)}
            onClick={() => run(() => sellerApi("/pieces/" + p.id + "/visibility", "PUT", { published: !p.published }), p.published ? "Edition archived. Its story is still available." : "Edition published.")}>{p.published ? "Archive edition" : "Publish edition"}</button>
          {p.released && <><Link href={"/pieces/" + p.id}>Open edition</Link><a href={"/shop/qr?piece=" + p.id} download>Download print QR</a></>}</div></article>)}</section>
      <section hidden={tab !== "Orders"}><h2>Orders</h2>{!orders.length && <p>Your paid orders will appear here.</p>}
        {orders.map(o => <article key={o.id}><h3>{o.title}</h3><p>{new Date(o.date * 1000).toLocaleDateString()} · {o.delivery === "ship" ? "Ship" : o.delivery === "pickup" ? "Event pickup" : "Digital download"}</p>
          <p>Order {o.id} · {o.payment_state.replaceAll("_", " ")}</p>{tab === "Orders" && <DeliveryInfo order={o}/>}
          {o.delivery !== "digital" && (o.fulfilled ? <p>Fulfilled</p> : <button disabled={locked || !["paid","partially_refunded"].includes(o.payment_state)} className="edition-outline" onClick={() => run(() => sellerApi("/orders/" + o.id + "/fulfilled", "PUT"), "Order marked fulfilled.")}>Mark fulfilled</button>)}</article>)}</section>
    </>}</div>;
}
