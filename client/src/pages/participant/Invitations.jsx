import { useState } from "react";
import { invitationApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import ConfirmButton from "../../components/ConfirmButton.jsx";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatusBadge from "../../components/StatusBadge.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { dateTime } from "../../utils/format.js";

/** Invitations received and sent, with their full outcome history. */
export default function Invitations() {
  const { data, error, loading, reload } = useResource(() => invitationApi.mine());
  const { message, busy, run } = useAction();
  const [tab, setTab] = useState("received");
  const rows = data?.[tab] || [];
  const act = async (action, text) => { if (await run(action, text)) reload(); };

  return (
    <section className="page">
      <PageHeader eyebrow="TEAMS" title="Invitations">Accept or decline invitations, and follow the ones you sent.</PageHeader>
      <div className="tabs" role="tablist">
        {["received", "sent"].map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
            {t === "received" ? "Received" : "Sent"} ({data?.[t]?.length ?? 0})
          </button>
        ))}
      </div>
      <Alert type={message.type}>{message.text}</Alert>
      <Loading loading={loading && !data} error={error}>
        {rows.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Competition</th><th>Team</th><th>From</th><th>To</th><th>Sent</th><th>Outcome</th><th>Updated</th><th /></tr></thead>
              <tbody>
                {rows.map((inv) => (
                  <tr key={inv.id}>
                    <td>{inv.eventCode}</td><td>{inv.teamName}</td><td>{inv.sender.name}</td><td>{inv.recipient.name}</td>
                    <td>{dateTime(inv.sentAt)}</td><td><StatusBadge status={inv.status} /></td><td>{dateTime(inv.respondedAt)}</td>
                    <td className="row-actions">
                      {inv.status === "Pending" && tab === "received" && (
                        <>
                          <button className="link-button" disabled={busy} onClick={() => act(() => invitationApi.accept(inv.id), `You joined ${inv.teamName}.`)}>Accept</button>
                          <ConfirmButton label="Decline" prompt="Decline?" disabled={busy} onConfirm={() => act(() => invitationApi.decline(inv.id), "Invitation declined.")} />
                        </>
                      )}
                      {inv.status === "Pending" && tab === "sent" && (
                        <ConfirmButton label="Revoke" prompt="Revoke?" disabled={busy} onConfirm={() => act(() => invitationApi.revoke(inv.id), "Invitation revoked.")} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty">No {tab} invitations.</div>}
      </Loading>
    </section>
  );
}
