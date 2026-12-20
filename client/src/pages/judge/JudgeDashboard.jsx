import { useState } from "react";
import { task3Api } from "../../api/endpoints.js";
import Alert from "../../components/Alert.jsx";
import Field from "../../components/Field.jsx";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import { useAction, useResource } from "../../hooks/useResource.js";
import { dateTime } from "../../utils/format.js";

export default function JudgeDashboard() {
  const { data, error, loading, reload } = useResource(() => task3Api.judgeAssignments());
  const action = useAction();
  const [scores, setScores] = useState({});

  const setScore = (entryId, criterion, value) => {
    setScores((old) => ({ ...old, [entryId]: { ...old[entryId], [criterion]: value } }));
  };

  const save = async (code, entryId, submit) => {
    const current = scores[entryId] || {};
    const body = submit
      ? { submit: true, Design: Number(current.Design), Execution: Number(current.Execution), Impact: Number(current.Impact) }
      : { submit: false, ...Object.fromEntries(Object.entries(current).map(([key, value]) => [key, Number(value)])) };
    if (await action.run(() => task3Api.saveEvaluation(code, entryId, body), submit ? "Score submitted." : "Draft saved.")) reload();
  };

  return (
    <section className="page">
      <PageHeader eyebrow="JUDGE SPACE" title="Assigned Competitions">
        View only your assignments, eligible teams and evaluation progress.
      </PageHeader>
      <Alert type={action.message.type}>{action.message.text}</Alert>
      <Loading loading={loading && !data} error={error}>
        {(data?.assignments || []).map(({ event, teams, attendanceFinal }) => (
          <div className="panel" key={event.code} style={{ marginBottom: 18 }}>
            <h2>{event.code} · {event.title}</h2>
            <p className="muted">{dateTime(event.sessionStart)} – {dateTime(event.sessionEnd)}</p>
            {!attendanceFinal && <p className="helper">Attendance is not final yet.</p>}
            {teams.map((team) => (
              <div className="owned-item" key={team.id}>
                <div>
                  <b>{team.teamName || team.entryId}</b>
                  <small>{team.submitted ? "Submitted" : team.draft ? "Draft saved" : "Not started"}</small>
                </div>
                {attendanceFinal && (
                  <div className="inline-form">
                    {["Design", "Execution", "Impact"].map((criterion) => (
                      <Field key={criterion} label={criterion}>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={scores[team.id]?.[criterion] ?? team.submitted?.[criterion] ?? team.draft?.[criterion] ?? ""}
                          onChange={(e) => setScore(team.id, criterion, e.target.value)}
                        />
                      </Field>
                    ))}
                    <button className="btn light" disabled={action.busy} onClick={() => save(event.code, team.id, false)}>Save draft</button>
                    <button className="btn primary" disabled={action.busy} onClick={() => save(event.code, team.id, true)}>Submit</button>
                  </div>
                )}
              </div>
            ))}
            {!teams.length && <div className="empty">No eligible teams are available.</div>}
          </div>
        ))}
        {!data?.assignments?.length && <div className="empty">No competitions are assigned to you.</div>}
      </Loading>
    </section>
  );
}
