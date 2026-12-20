import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { eventApi, festivalApi, task3Api, userApi } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import Field from "../../components/Field.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import StatTile from "../../components/StatTile.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { dateTime, fromPktInput, toPktInput } from "../../utils/format.js";

/** Festival configuration, clock control and platform totals. */
export default function AdminDashboard() {
  const { festival, refreshFestival } = useAuth();
  const { data: counts, reload: reloadCounts } = useResource(() => userApi.counts());
  const { data: events, reload: reloadEvents } = useResource(() => eventApi.list());
  const config = useAction();
  const clock = useAction();
  const [form, setForm] = useState({ title: "", firstDate: "", clock: "" });
  const [nextClock, setNextClock] = useState("");
  const [venue, setVenue] = useState({ code: "", name: "", seats: 1 });
  const venueAction = useAction();
  const [cancelCode, setCancelCode] = useState("");
  const cancelAction = useAction();
  const [payment, setPayment] = useState({ id: "", decision: "verify", reason: "" });
  const paymentAction = useAction();
  const [refund, setRefund] = useState({ entryId: "", transactionId: "", amount: "" });
  const refundAction = useAction();
  const [appeal, setAppeal] = useState({ id: "", decision: "reject", reason: "", certifiedScore: "" });
  const appealAction = useAction();

  useEffect(() => {
    setForm({ title: festival?.title || "", firstDate: festival?.firstDate || "", clock: toPktInput(festival?.clock) });
    setNextClock(toPktInput(festival?.clock));
  }, [festival]);

  const saveConfig = async (e) => {
    e.preventDefault();
    if (await config.run(() => festivalApi.configure({ ...form, clock: fromPktInput(form.clock) }), "Festival configuration saved.")) refreshFestival();
  };

  const advance = async (e) => {
    e.preventDefault();
    const ok = await clock.run(
      () => festivalApi.advanceClock(fromPktInput(nextClock)),
      ({ closedEvents }) => (closedEvents.length ? `Clock advanced. Closed: ${closedEvents.join(", ")}.` : "Clock advanced.")
    );
    if (ok) {
      refreshFestival();
      reloadEvents();
      reloadCounts();
    }
  };

  const list = events?.events || [];

  return (
    <section className="page">
      <PageHeader eyebrow="ADMINISTRATION" title="Admin Dashboard" actions={<Link className="btn light" to="/users"><Users size={17} /> Manage Users</Link>}>
        Configure the festival, advance the clock and review platform totals.
      </PageHeader>

      <div className="stats-grid four">
        {["Participant", "Organizer", "Judge", "Admin"].map((r) => <StatTile key={r} label={`${r} accounts`} value={counts ? counts.counts[r] || 0 : "—"} />)}
      </div>
      <div className="stats-grid four">
        {["Draft", "Upcoming", "Open", "Closed"].map((s) => <StatTile key={s} label={`${s} events`} value={events ? list.filter((e) => e.state === s).length : "—"} />)}
      </div>

      <div className="manage-layout">
        <form className="panel form-panel" onSubmit={saveConfig}>
          <h2>Festival configuration</h2>
          <Field label="Festival title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
          <Field label="First date"><input type="date" value={form.firstDate} onChange={(e) => setForm({ ...form, firstDate: e.target.value })} required disabled={festival?.datesLocked} /></Field>
          {!festival && (
            <Field label="Initial festival clock (PKT)"><input type="datetime-local" value={form.clock} onChange={(e) => setForm({ ...form, clock: e.target.value })} required /></Field>
          )}
          <Alert type={config.message.type}>{config.message.text}</Alert>
          <button className="btn primary" disabled={config.busy}>Save configuration</button>
          {festival?.datesLocked && <small className="muted block">Dates are locked after the first publication.</small>}
        </form>

        {festival && (
          <form className="panel form-panel" onSubmit={advance}>
            <h2>Festival clock</h2>
            <p>Current: <b>{dateTime(festival.clock)}</b></p>
            <Field label="Advance to (PKT)"><input type="datetime-local" value={nextClock} onChange={(e) => setNextClock(e.target.value)} required /></Field>
            <Alert type={clock.message.type}>{clock.message.text}</Alert>
            <button className="btn primary" disabled={clock.busy}>Advance clock</button>
            <small className="muted block">Every closing time crossed takes effect: waiting entries and invitations expire, confirmations stand.</small>
          </form>
        )}
      </div>

      <div className="manage-layout" style={{ marginTop: 18 }}>
        <form className="panel form-panel" onSubmit={async (e) => {
          e.preventDefault();
          if (await venueAction.run(() => task3Api.venues.create({ ...venue, seats: Number(venue.seats) }), "Venue saved.")) {
            setVenue({ code: "", name: "", seats: 1 });
          }
        }}>
          <h2>Venue management</h2>
          <Field label="Venue code"><input value={venue.code} onChange={(e) => setVenue({ ...venue, code: e.target.value.toUpperCase() })} required pattern="[A-Z0-9]+" /></Field>
          <Field label="Venue name"><input value={venue.name} onChange={(e) => setVenue({ ...venue, name: e.target.value })} required /></Field>
          <Field label="Seat count"><input type="number" min="1" value={venue.seats} onChange={(e) => setVenue({ ...venue, seats: Number(e.target.value) })} required /></Field>
          <Alert type={venueAction.message.type}>{venueAction.message.text}</Alert>
          <button className="btn primary" disabled={venueAction.busy}>Create venue</button>
        </form>

        <div className="panel form-panel">
          <h2>Cancellation and payments</h2>
          <Field label="Event code to cancel"><input value={cancelCode} onChange={(e) => setCancelCode(e.target.value.toUpperCase())} /></Field>
          <button className="btn light" disabled={cancelAction.busy} onClick={async () => {
            if (cancelCode && await cancelAction.run(() => task3Api.cancel(cancelCode), `${cancelCode} canceled.`)) reloadEvents();
          }}>Cancel published event</button>
          <Alert type={cancelAction.message.type}>{cancelAction.message.text}</Alert>
          <hr />
          <Field label="Payment ID"><input value={payment.id} onChange={(e) => setPayment({ ...payment, id: e.target.value })} /></Field>
          <Field label="Decision"><select value={payment.decision} onChange={(e) => setPayment({ ...payment, decision: e.target.value })}><option value="verify">Verify</option><option value="reject">Reject</option></select></Field>
          {payment.decision === "reject" && <Field label="Rejection reason"><input value={payment.reason} onChange={(e) => setPayment({ ...payment, reason: e.target.value })} /></Field>}
          <button className="btn primary" disabled={paymentAction.busy} onClick={async () => {
            if (payment.id) await paymentAction.run(() => task3Api.reviewPayment(payment.id, { decision: payment.decision, reason: payment.reason }), "Payment decision recorded.");
          }}>Apply payment decision</button>
          <Alert type={paymentAction.message.type}>{paymentAction.message.text}</Alert>
          <hr />
          <Field label="Entry ID for refund"><input value={refund.entryId} onChange={(e) => setRefund({ ...refund, entryId: e.target.value })} /></Field>
          <Field label="Distinct transaction ID"><input value={refund.transactionId} onChange={(e) => setRefund({ ...refund, transactionId: e.target.value })} /></Field>
          <Field label="Refund installment (PKR)"><input type="number" min="1" value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} /></Field>
          <button className="btn primary" disabled={refundAction.busy} onClick={async () => {
            if (refund.entryId) await refundAction.run(() => task3Api.settleRefund(refund.entryId, { transactionId: refund.transactionId, amount: Number(refund.amount) }), "Refund installment recorded.");
          }}>Settle refund</button>
          <Alert type={refundAction.message.type}>{refundAction.message.text}</Alert>
          <hr />
          <h3>Appeal ruling</h3>
          <Field label="Appeal ID"><input value={appeal.id} onChange={(e) => setAppeal({ ...appeal, id: e.target.value })} /></Field>
          <Field label="Decision"><select value={appeal.decision} onChange={(e) => setAppeal({ ...appeal, decision: e.target.value })}><option value="reject">Reject</option><option value="accept">Accept</option></select></Field>
          <Field label="Reason"><input value={appeal.reason} onChange={(e) => setAppeal({ ...appeal, reason: e.target.value })} /></Field>
          {appeal.decision === "accept" && <Field label="Certified whole score"><input type="number" min="0" max="100" value={appeal.certifiedScore} onChange={(e) => setAppeal({ ...appeal, certifiedScore: e.target.value })} /></Field>}
          <button className="btn primary" disabled={appealAction.busy} onClick={async () => {
            if (appeal.id) await appealAction.run(() => task3Api.ruleAppeal(appeal.id, {
              decision: appeal.decision,
              reason: appeal.reason,
              certifiedScore: Number(appeal.certifiedScore),
            }), "Appeal ruling recorded.");
          }}>Rule on appeal</button>
          <Alert type={appealAction.message.type}>{appealAction.message.text}</Alert>
        </div>
      </div>
    </section>
  );
}
