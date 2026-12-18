import { notificationApi } from "../../api/endpoints.js";
import Loading from "../../components/Loading.jsx";
import PageHeader from "../../components/PageHeader.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useResource } from "../../hooks/useResource.js";
import { dateTime } from "../../utils/format.js";

/** Dated notices; read state persists on the server across sessions. */
export default function Notifications() {
  const { setUnreadCount } = useAuth();
  const { data, error, loading, reload } = useResource(() =>
    notificationApi.list().then((d) => { setUnreadCount(d.unreadCount); return d; })
  );
  const notices = data?.notifications || [];

  const markRead = (id) => notificationApi.markRead(id).then(reload);
  const markAll = () => notificationApi.markAllRead().then(reload);

  return (
    <section className="page narrow">
      <PageHeader
        eyebrow="UPDATES"
        title="Notifications"
        actions={data?.unreadCount > 0 && <button className="btn light" onClick={markAll}>Mark all as read</button>}
      >
        {data ? `${data.unreadCount} unread` : ""}
      </PageHeader>
      <Loading loading={loading && !data} error={error}>
        <ul className="notice-list">
          {notices.map((n) => (
            <li key={n.id} className={n.read ? "" : "unread"}>
              <div>
                <b>{n.action}</b> · {n.eventCode}{n.teamName && ` · ${n.teamName}`}{n.entryId && ` · ${n.entryId}`}
                {n.detail && <p>{n.detail}</p>}
                <small className="muted block">{dateTime(n.issuedAt)}</small>
              </div>
              {!n.read && <button className="link-button" onClick={() => markRead(n.id)}>Mark as read</button>}
            </li>
          ))}
          {!notices.length && <li className="empty">No notifications yet.</li>}
        </ul>
      </Loading>
    </section>
  );
}
