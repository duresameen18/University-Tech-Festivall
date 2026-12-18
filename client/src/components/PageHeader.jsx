import { usePageTitle } from "../hooks/usePageTitle.js";

/** Eyebrow + title + description used at the top of every page; also sets the tab title. */
export default function PageHeader({ eyebrow, title, children, actions }) {
  usePageTitle(title);
  return (
    <div className="section-heading page-heading">
      <div>
        {eyebrow && <span className="eyebrow dark">{eyebrow}</span>}
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {actions}
    </div>
  );
}
