import { useEffect } from "react";

/** Sets the browser tab title so every view is identifiable when bookmarked or shared. */
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · University Tech Fest` : "University Technology Festival";
  }, [title]);
}
