import { Link } from "react-router-dom";
import { useState } from "react";
import { entryApi, task3Api } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import ConfirmButton from "../../components/ConfirmButton.jsx";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatTile from "../../components/StatTile.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { dateTime, money, names } from "../../utils/format.js";

/** Confirmations, remaining allowance and full entry history. */
export default function ParticipantDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useResource(() => entryApi.mine());
  const { message, busy, run } = useAction();
  const entries = data?.entries || [];
  const active = (e) => e.status === "Confirmed" || e.status === "Waiting";
  const [payment, setPayment] = useState({});
  const [appeal, setAppeal] = useState({});

  const withdraw = async (entry) => {
    if (await run(() => entryApi.withdraw(entry.id), `${entry.entryId} withdrawn.`)) reload();
  };

  const submitPayment = async (entry) => {
    const current = payment[entry.id] || {};
    if (await run(() => task3Api.submitPayment(entry.id, { reference: current.reference, amount: Number(current.amount) }), "Payment submission recorded.")) reload();
  };

  const submitAppeal = async (entry) => {
    const current = appeal[entry.id] || {};
    if (await run(() => task3Api.appeal(entry.eventCode, entry.id, { criterion: current.criterion, grounds: current.grounds }), "Appeal filed.")) reload();
  };

  return (
    <section className="page">
      <PageHeader eyebrow="YOUR FESTIVAL SPACE" title="Participant Dashboard">
        Your confirmations, waiting entries and remaining allowance.
      </PageHeader>

      <Loading loading={loading && !data} error={error}>
        <div className="stats-grid">
          <StatTile label="Confirmed entries" value={data?.allowance.confirmed} hint={`of ${data?.allowance.limit}`} />
          <StatTile label="Remaining allowance" value={data?.allowance.remaining} />
          <StatTile label="On waiting lists" value={entries.filter((e) => e.status === "Waiting").length} />
        </div>

        <Alert type={message.type}>{message.text}</Alert>
        <h2 className="section-title">Entry history</h2>
        {entries.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Entry ID</th><th>Event</th><th>Team</th><th>Original roster</th><th>Captain</th><th>Submitted</th><th>Confirmed</th><th>Status</th><th>Fee / charge</th><th>Paid / balance</th><th>Refund / due</th><th /></tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="mono">{e.entryId}</td>
                    <td><Link to={`/events/${e.eventCode}`}>{e.eventCode}</Link></td>
                    <td>{e.teamId ? <Link to={`/teams/${e.teamId}`}>{e.teamName}</Link> : "—"}</td>
                    <td>{names(e.roster)}</td>
                    <td>{e.captain?.name}</td>
                    <td>{dateTime(e.submittedAt)}</td>
                    <td>{dateTime(e.confirmedAt)}</td>
                    <td><StatusBadge status={e.status} />{e.withdrawalReason && <small className="muted block">{e.withdrawalReason}</small>}</td>
                    <td>{money(e.originalFee)} / {money(e.charge)}{e.discountPercent ? ` (${e.discountPercent}% off)` : ""}</td>
                    <td>{money(e.verifiedAmount)} / {money(e.balance)}</td>
                    <td>{money(e.refundEntitlement)} / {money(e.refundStillDue)}</td>
                    <td>
                      {active(e) && e.captainId === user.id && <ConfirmButton label="Withdraw" prompt={`Withdraw ${e.entryId}?`} disabled={busy} onConfirm={() => withdraw(e)} />}
                      {e.status === "Confirmed" && e.balance > 0 && (
                        <div className="inline-form">
                          <input
                            placeholder="Payment reference"
                            value={payment[e.id]?.reference || ""}
                            onChange={(ev) => setPayment((old) => ({ ...old, [e.id]: { ...old[e.id], reference: ev.target.value } }))}
                          />
                          <input
                            type="number"
                            min="0"
                            placeholder={`Balance ${e.balance}`}
                            value={payment[e.id]?.amount ?? ""}
                            onChange={(ev) => setPayment((old) => ({ ...old, [e.id]: { ...old[e.id], amount: ev.target.value } }))}
                          />
                          <button className="link-button" disabled={busy} onClick={() => submitPayment(e)}>Pay balance</button>
                        </div>
                      )}
                      {e.status === "Confirmed" && e.format === "Competition" && e.captainId === user.id && (
                        <div className="inline-form">
                          <select value={appeal[e.id]?.criterion || "Design"} onChange={(ev) => setAppeal((old) => ({ ...old, [e.id]: { ...old[e.id], criterion: ev.target.value } }))}>
                            <option>Design</option><option>Execution</option><option>Impact</option>
                          </select>
                          <input
                            placeholder="Appeal grounds"
                            value={appeal[e.id]?.grounds || ""}
                            onChange={(ev) => setAppeal((old) => ({ ...old, [e.id]: { ...old[e.id], grounds: ev.target.value } }))}
                          />
                          <button className="link-button" disabled={busy} onClick={() => submitAppeal(e)}>Appeal</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">No entries yet. <Link to="/events">Browse open events</Link>.</div>
        )}
      </Loading>
    </section>
  );
}
